import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";
import fetch from "node-fetch";

const app = express();
const httpServer = createServer(app);

// CORS configuration - allow localhost and all Vercel deployments
const corsOptions = {
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps or curl)
    if (!origin) return callback(null, true);
    
    // Allow localhost
    if (origin.startsWith("http://localhost:")) {
      return callback(null, true);
    }
    
    // Allow all Vercel deployments (preview and production)
    if (origin.endsWith(".vercel.app")) {
      return callback(null, true);
    }
    
    // Allow specific frontend URL if set
    if (process.env.FRONTEND_URL && origin === process.env.FRONTEND_URL) {
      return callback(null, true);
    }
    
    callback(new Error("Not allowed by CORS"));
  },
  credentials: true,
  methods: ["GET", "POST"],
};

const io = new Server(httpServer, {
  cors: corsOptions,
});

app.use(cors(corsOptions));
app.use(express.json());

// Store active games in memory
const games = new Map();
let playersCache = null;
let playersCacheTime = null;
let statsCache = {};
let nflStateCache = null;
let nflStateCacheTime = null;

// Generate random room code
function generateRoomCode() {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

// Fetch current NFL state (season and week)
async function getNFLState() {
  const now = Date.now();
  // Cache for 10 minutes
  if (nflStateCache && nflStateCacheTime && now - nflStateCacheTime < 600000) {
    return nflStateCache;
  }

  try {
    const response = await fetch("https://api.sleeper.app/v1/state/nfl");
    const data = await response.json();
    nflStateCache = data;
    nflStateCacheTime = now;
    console.log("NFL State:", data);
    return data;
  } catch (error) {
    console.error("Error fetching NFL state:", error);
    return nflStateCache || { season: "2025", week: 1 };
  }
}

// Fetch and cache NFL players from Sleeper API
async function getPlayers() {
  const now = Date.now();
  // Cache for 1 hour
  if (playersCache && playersCacheTime && now - playersCacheTime < 3600000) {
    return playersCache;
  }

  try {
    const response = await fetch("https://api.sleeper.app/v1/players/nfl");
    const data = await response.json();
    playersCache = data;
    playersCacheTime = now;
    console.log("Players cached:", Object.keys(data).length);
    return data;
  } catch (error) {
    console.error("Error fetching players:", error);
    return playersCache || {};
  }
}

// Fetch stats for a specific week
async function getStats(season, week) {
  const cacheKey = `${season}_${week}`;

  if (statsCache[cacheKey]) {
    console.log(`Using cached stats for ${season} week ${week}`);
    return statsCache[cacheKey];
  }

  try {
    const url = `https://api.sleeper.app/v1/stats/nfl/regular/${season}/${week}`;
    console.log(`Fetching stats from: ${url}`);
    const response = await fetch(url);

    if (!response.ok) {
      console.error(
        `Stats API returned status ${response.status} for ${season} week ${week}`
      );
      return {};
    }

    const data = await response.json();
    statsCache[cacheKey] = data;
    console.log(
      `Stats cached for ${season} week ${week}: ${
        Object.keys(data).length
      } players with stats`
    );
    return data;
  } catch (error) {
    console.error(`Error fetching stats for ${season} week ${week}:`, error);
    return {};
  }
}

// API endpoint to get players by position
app.get("/api/players/:position", async (req, res) => {
  try {
    const { position } = req.params;
    const players = await getPlayers();

    const filtered = Object.values(players).filter(
      (player) =>
        player.position === position.toUpperCase() &&
        player.active === true &&
        player.team
    );

    res.json(filtered);
  } catch (error) {
    console.error("Error filtering players:", error);
    res.status(500).json({ error: "Failed to fetch players" });
  }
});

// API endpoint to search players with stats
app.get("/api/players/search/:query", async (req, res) => {
  try {
    const { query } = req.params;
    const { position, week } = req.query;
    console.log(
      `Search request: query="${query}", position="${position}", week="${week}"`
    );

    const players = await getPlayers();
    const nflState = await getNFLState();

    // Use the requested week or default to current week
    const selectedWeek = week || nflState.week;
    const season = "2025"; // Use 2025 season
    console.log(`Using season: ${season}, week: ${selectedWeek}`);

    // Get stats for the selected week
    const stats = await getStats(season, selectedWeek);
    console.log(`Fetching stats for season ${season} week ${selectedWeek}`);

    let filtered = Object.values(players).filter(
      (player) =>
        player.active === true &&
        player.team &&
        (player.full_name?.toLowerCase().includes(query.toLowerCase()) ||
          player.first_name?.toLowerCase().includes(query.toLowerCase()) ||
          player.last_name?.toLowerCase().includes(query.toLowerCase()))
    );

    if (position) {
      filtered = filtered.filter((p) => p.position === position.toUpperCase());
    }

    // Add stats to each player
    filtered = filtered.map((player) => {
      const playerStats = stats[player.player_id] || {};

      // Log first player for debugging
      if (filtered.indexOf(player) === 0) {
        console.log("First player:", player.full_name, "ID:", player.player_id);
        console.log("Stats keys sample:", Object.keys(stats).slice(0, 5));
        console.log("Player stats:", JSON.stringify(playerStats, null, 2));
        console.log("Calculated points:", calculateFantasyPoints(playerStats));
      }

      return {
        ...player,
        stats: playerStats,
        fantasy_points: calculateFantasyPoints(playerStats),
        week: selectedWeek,
        season: season,
      };
    });

    // Sort by fantasy points descending
    filtered.sort((a, b) => (b.fantasy_points || 0) - (a.fantasy_points || 0));

    res.json(filtered.slice(0, 50)); // Limit to 50 results
  } catch (error) {
    console.error("Error searching players:", error);
    res.status(500).json({ error: "Failed to search players" });
  }
});

// Calculate fantasy points from stats
function calculateFantasyPoints(stats) {
  if (!stats || Object.keys(stats).length === 0) return 0;

  let points = 0;

  // Passing
  points += (stats.pass_yd || 0) * 0.04; // 1 point per 25 yards
  points += (stats.pass_td || 0) * 4;
  points += (stats.pass_int || 0) * -2;

  // Rushing
  points += (stats.rush_yd || 0) * 0.1; // 1 point per 10 yards
  points += (stats.rush_td || 0) * 6;

  // Receiving
  points += (stats.rec || 0) * 1; // PPR
  points += (stats.rec_yd || 0) * 0.1; // 1 point per 10 yards
  points += (stats.rec_td || 0) * 6;

  // Fumbles
  points += (stats.fum_lost || 0) * -2;

  return Math.round(points * 10) / 10; // Round to 1 decimal
}

// Socket.io connection handling
io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  // Create new game room
  socket.on("createRoom", ({ playerCount = 2 } = {}) => {
    const roomCode = generateRoomCode();

    // Create dummy players for testing
    const players = [socket.id];
    const playerNames = { [socket.id]: "Player 1" };
    const teams = {
      [socket.id]: {
        QB: null,
        WR1: null,
        WR2: null,
        RB1: null,
        RB2: null,
        TE: null,
      },
    };

    // Add dummy players
    for (let i = 2; i <= playerCount; i++) {
      const dummyId = `PLAYER_${i}_DUMMY`;
      players.push(dummyId);
      playerNames[dummyId] = `Player ${i}`;
      teams[dummyId] = {
        QB: null,
        WR1: null,
        WR2: null,
        RB1: null,
        RB2: null,
        TE: null,
      };
    }

    // Generate snake draft order based on player count
    const draftOrder = [];
    const totalPicks = 6; // Each player picks 6 positions

    for (let pick = 0; pick < totalPicks; pick++) {
      if (pick % 2 === 0) {
        // Forward order: P1, P2, P3
        for (let i = 0; i < playerCount; i++) {
          draftOrder.push(players[i]);
        }
      } else {
        // Reverse order: P3, P2, P1
        for (let i = playerCount - 1; i >= 0; i--) {
          draftOrder.push(players[i]);
        }
      }
    }

    const gameState = {
      roomCode,
      players,
      playerNames,
      teams,
      draftOrder,
      currentPickIndex: 0,
      pickedPlayers: [],
      lockedIn: {},
      started: true, // Start immediately
      singlePlayerMode: true, // Flag for single player testing
      playerCount,
    };

    games.set(roomCode, gameState);
    socket.join(roomCode);
    socket.emit("roomCreated", { roomCode, playerId: socket.id });
    socket.emit("gameState", gameState);
    console.log(`Room created (${playerCount} player mode):`, roomCode);
  });

  // Join existing game room
  socket.on("joinRoom", (roomCode) => {
    const game = games.get(roomCode);

    if (!game) {
      socket.emit("error", "Room not found");
      console.log("Room not found:", roomCode);
      return;
    }

    console.log(
      `joinRoom attempt: socket=${socket.id}, room=${roomCode}, current players=${game.players.length}`,
      game.players
    );

    // Check if player is already in the game
    if (game.players.includes(socket.id)) {
      console.log("Player already in room, re-joining:", socket.id);
      console.log("singlePlayerMode property:", game.singlePlayerMode);
      console.log("Game keys:", Object.keys(game));
      socket.join(roomCode);
      socket.emit("gameState", game);
      return;
    }

    if (game.players.length >= 2) {
      console.log("Room is full! Cannot join.");
      socket.emit("error", "Room is full");
      return;
    }

    game.players.push(socket.id);
    game.playerNames[socket.id] = "Player 2";
    game.teams[socket.id] = {
      QB: null,
      WR1: null,
      WR2: null,
      RB1: null,
      RB2: null,
      TE: null,
    };

    // Initialize snake draft order: P1, P2, P2, P1, P1, P2, P2, P1, P1, P2, P2, P1
    game.draftOrder = [
      game.players[0], // Pick 1
      game.players[1], // Pick 2
      game.players[1], // Pick 3
      game.players[0], // Pick 4
      game.players[0], // Pick 5
      game.players[1], // Pick 6
      game.players[1], // Pick 7
      game.players[0], // Pick 8
      game.players[0], // Pick 9
      game.players[1], // Pick 10
      game.players[1], // Pick 11
      game.players[0], // Pick 12
    ];
    game.started = true;

    socket.join(roomCode);
    io.to(roomCode).emit("gameState", game);
    console.log(
      "Player joined room:",
      roomCode,
      "- Total players:",
      game.players.length
    );
  });

  // Make a draft pick
  socket.on("makePick", ({ roomCode, player, week, position }) => {
    const game = games.get(roomCode);

    if (!game) {
      socket.emit("error", "Game not found");
      return;
    }

    const currentPlayerTurn = game.draftOrder[game.currentPickIndex];
    console.log(
      `Pick attempt - Turn: ${currentPlayerTurn}, Position: ${position}, Pick #${
        game.currentPickIndex + 1
      }`
    );
    console.log("Available teams:", Object.keys(game.teams));

    // In single player mode, allow picking for both teams
    if (!game.singlePlayerMode) {
      // Validate it's this player's turn
      if (currentPlayerTurn !== socket.id) {
        socket.emit("error", "Not your turn");
        return;
      }
    }

    // Check if position is already filled
    if (game.teams[currentPlayerTurn][position]) {
      console.log("Position already filled!");
      socket.emit("error", "Position already filled");
      return;
    }

    // Check if player already picked
    if (game.pickedPlayers.some((p) => p.player_id === player.player_id)) {
      console.log("Player already selected!");
      socket.emit("error", "Player already selected");
      return;
    }

    // Add pick to game state
    console.log(
      `Adding ${player.full_name} to ${currentPlayerTurn}'s ${position}`
    );
    game.teams[currentPlayerTurn][position] = { ...player, week };
    game.pickedPlayers.push(player);
    game.currentPickIndex++;

    console.log(`Pick successful! Next pick index: ${game.currentPickIndex}`);

    // Broadcast updated game state
    io.to(roomCode).emit("gameState", game);
    io.to(roomCode).emit("pickMade", {
      playerId: socket.id,
      player,
      week,
      position,
    });
  });

  // Lock in team
  socket.on("lockIn", (roomCode) => {
    const game = games.get(roomCode);

    if (!game) {
      socket.emit("error", "Game not found");
      return;
    }

    // In single player mode, lock in both teams at once
    if (game.singlePlayerMode) {
      game.lockedIn[game.players[0]] = true;
      game.lockedIn[game.players[1]] = true;
    } else {
      game.lockedIn[socket.id] = true;
    }

    io.to(roomCode).emit("gameState", game);

    // Check if both players locked in
    if (Object.keys(game.lockedIn).length === 2) {
      io.to(roomCode).emit("gameComplete", game);
    }
  });

  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);

    // Clean up games where this player was involved
    for (const [roomCode, game] of games.entries()) {
      if (game.players.includes(socket.id)) {
        io.to(roomCode).emit("playerLeft", socket.id);
        // Could implement reconnection logic here
      }
    }
  });
});

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
