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
  pingInterval: 25000, // Send ping every 25 seconds
  pingTimeout: 60000, // Wait 60 seconds for pong response before disconnecting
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

// Handle timer expiry - skip current player's turn
function handleTimerExpiry(roomCode) {
  const game = games.get(roomCode);

  if (!game || !game.timerEnabled || !game.started || game.timerPaused) return;

  const currentPlayerTurn = game.draftOrder[game.currentPickIndex];

  // Find which position they need to fill
  const positions = ["QB", "WR1", "WR2", "RB1", "RB2", "TE"];
  let skippedPosition = null;

  for (const pos of positions) {
    if (!game.teams[currentPlayerTurn][pos]) {
      skippedPosition = pos;
      break;
    }
  }

  if (skippedPosition) {
    // Record the skipped pick
    game.skippedPicks.push({
      playerId: currentPlayerTurn,
      position: skippedPosition,
    });

    // Move to next pick
    game.currentPickIndex++;

    // Start timer for next player if not at end
    if (game.currentPickIndex < game.draftOrder.length) {
      game.timerStart = Date.now();
      setTimeout(() => {
        handleTimerExpiry(roomCode);
      }, game.timerSeconds * 1000);
    }

    io.to(roomCode).emit("gameState", game);
    console.log(
      `Timer expired for ${currentPlayerTurn} - skipped ${skippedPosition}`
    );
  }
}

// Socket.io connection handling
io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  // Handle ping to keep connection alive
  socket.on("ping", () => {
    socket.emit("pong");
  });

  // Leave all rooms (for creating fresh lobby)
  socket.on("leaveAllRooms", () => {
    const rooms = Array.from(socket.rooms);
    rooms.forEach((room) => {
      if (room !== socket.id) {
        socket.leave(room);
        console.log(`Socket ${socket.id} left room ${room}`);
      }
    });
  });

  // Create new game room
  socket.on("createRoom", ({ playerCount = 2 } = {}) => {
    const roomCode = generateRoomCode();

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

    const gameState = {
      roomCode,
      players,
      playerNames,
      teams,
      draftOrder: [],
      currentPickIndex: 0,
      pickedPlayers: [],
      lockedIn: {},
      started: false, // Don't start until all players join
      playerCount, // How many players needed
      scoresHidden: true, // Scores hidden by default for all players
      timerEnabled: false,
      timerSeconds: 0,
      timerStart: null,
      timerPaused: false,
      timerRemainingWhenPaused: null,
      skippedPicks: [], // Track {playerId, position} for picks skipped due to timeout
    };

    games.set(roomCode, gameState);
    socket.join(roomCode);
    socket.emit("roomCreated", { roomCode, playerId: socket.id });
    socket.emit("gameState", gameState);
    console.log(
      `Room created (${playerCount} player mode):`,
      roomCode,
      "- Waiting for players"
    );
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
      `joinRoom attempt: socket=${socket.id}, room=${roomCode}, current players=${game.players.length}/${game.playerCount}`
    );

    // Check if player is already in the game (reconnecting)
    if (game.players.includes(socket.id)) {
      console.log("Player already in room, re-joining:", socket.id);
      socket.join(roomCode);
      socket.emit("gameState", game);
      return;
    }

    // Check if room is full
    if (game.players.length >= game.playerCount) {
      console.log("Room is full! Cannot join.");
      socket.emit("error", "Room is full");
      return;
    }

    // Add the new player
    const playerNumber = game.players.length + 1;
    game.players.push(socket.id);
    game.playerNames[socket.id] = `Player ${playerNumber}`;
    game.teams[socket.id] = {
      QB: null,
      WR1: null,
      WR2: null,
      RB1: null,
      RB2: null,
      TE: null,
    };

    socket.join(roomCode);

    // Check if room is now full - start the game!
    if (game.players.length === game.playerCount) {
      // Generate snake draft order based on player count
      const draftOrder = [];
      const totalPicks = 6; // Each player picks 6 positions

      for (let pick = 0; pick < totalPicks; pick++) {
        if (pick % 2 === 0) {
          // Forward order
          for (let i = 0; i < game.playerCount; i++) {
            draftOrder.push(game.players[i]);
          }
        } else {
          // Reverse order (snake)
          for (let i = game.playerCount - 1; i >= 0; i--) {
            draftOrder.push(game.players[i]);
          }
        }
      }

      game.draftOrder = draftOrder;
      game.started = true;
      console.log(
        `Game starting! Room ${roomCode} is full with ${game.playerCount} players`
      );
    }

    io.to(roomCode).emit("gameState", game);
    console.log(
      "Player joined room:",
      roomCode,
      "- Total players:",
      game.players.length,
      "/",
      game.playerCount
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

    // Restart timer for next pick if enabled
    if (game.timerEnabled && game.currentPickIndex < game.draftOrder.length) {
      game.timerStart = Date.now();
      setTimeout(() => {
        handleTimerExpiry(roomCode);
      }, game.timerSeconds * 1000);
    }

    // Check if main draft is complete and there are skipped picks
    if (
      game.currentPickIndex >= game.draftOrder.length &&
      game.skippedPicks.length > 0
    ) {
      console.log(
        "Main draft complete, entering makeup round for skipped picks"
      );
    }

    // Broadcast updated game state
    io.to(roomCode).emit("gameState", game);
    io.to(roomCode).emit("pickMade", {
      playerId: socket.id,
      player,
      week,
      position,
    });
  });

  // Set timer
  socket.on("setTimer", ({ roomCode, seconds }) => {
    const game = games.get(roomCode);

    if (!game) {
      socket.emit("error", "Game not found");
      return;
    }

    game.timerEnabled = seconds > 0;
    game.timerSeconds = seconds;
    game.timerStart = seconds > 0 ? Date.now() : null;
    game.timerPaused = false;
    game.timerRemainingWhenPaused = null;

    io.to(roomCode).emit("gameState", game);
    console.log(`Timer set to ${seconds}s in room ${roomCode}`);

    // Start timer countdown if enabled
    if (seconds > 0 && game.started) {
      setTimeout(() => {
        handleTimerExpiry(roomCode);
      }, seconds * 1000);
    }
  });

  // Pause timer
  socket.on("pauseTimer", ({ roomCode }) => {
    const game = games.get(roomCode);

    if (!game || !game.timerEnabled || game.timerPaused || !game.timerStart) {
      console.log(
        `Pause blocked - game: ${!!game}, enabled: ${
          game?.timerEnabled
        }, paused: ${game?.timerPaused}, start: ${!!game?.timerStart}`
      );
      return;
    }

    const elapsed = Date.now() - game.timerStart;
    game.timerRemainingWhenPaused = Math.max(
      0,
      game.timerSeconds * 1000 - elapsed
    );
    game.timerPaused = true;

    io.to(roomCode).emit("gameState", game);
    console.log(
      `Timer paused in room ${roomCode}, remaining: ${game.timerRemainingWhenPaused}ms`
    );
  });

  // Resume timer
  socket.on("resumeTimer", ({ roomCode }) => {
    const game = games.get(roomCode);

    if (!game || !game.timerEnabled || !game.timerPaused) {
      console.log(
        `Resume blocked - game: ${!!game}, enabled: ${
          game?.timerEnabled
        }, paused: ${game?.timerPaused}`
      );
      return;
    }

    game.timerPaused = false;
    game.timerStart =
      Date.now() - (game.timerSeconds * 1000 - game.timerRemainingWhenPaused);
    game.timerRemainingWhenPaused = null;

    io.to(roomCode).emit("gameState", game);
    console.log(`Timer resumed in room ${roomCode}`);

    const remainingMs =
      game.timerSeconds * 1000 - (Date.now() - game.timerStart);
    setTimeout(() => {
      handleTimerExpiry(roomCode);
    }, remainingMs + 100);
  });

  // Restart timer
  socket.on("restartTimer", ({ roomCode }) => {
    const game = games.get(roomCode);

    if (!game || !game.timerEnabled) {
      console.log(
        `Restart blocked - game: ${!!game}, enabled: ${game?.timerEnabled}`
      );
      return;
    }

    game.timerStart = Date.now();
    game.timerPaused = false;
    game.timerRemainingWhenPaused = null;

    io.to(roomCode).emit("gameState", game);
    console.log(`Timer restarted in room ${roomCode}`);

    if (game.started) {
      setTimeout(() => {
        handleTimerExpiry(roomCode);
      }, game.timerSeconds * 1000 + 100);
    }
  });

  // Toggle scores visibility for all players
  socket.on("toggleScores", ({ roomCode }) => {
    const game = games.get(roomCode);

    if (!game) {
      socket.emit("error", "Game not found");
      return;
    }

    game.scoresHidden = !game.scoresHidden;
    io.to(roomCode).emit("gameState", game);
    console.log(
      `Scores ${game.scoresHidden ? "hidden" : "revealed"} in room ${roomCode}`
    );
  });

  // Restart game - clear all picks and reset state
  socket.on("restartGame", ({ roomCode }) => {
    const game = games.get(roomCode);

    if (!game) {
      socket.emit("error", "Game not found");
      return;
    }

    // Reset all teams
    game.players.forEach((playerId) => {
      game.teams[playerId] = {
        QB: null,
        WR1: null,
        WR2: null,
        RB1: null,
        RB2: null,
        TE: null,
      };
    });

    // Reset game state
    game.currentPickIndex = 0;
    game.pickedPlayers = [];
    game.lockedIn = {};
    game.scoresHidden = true;
    game.timerStart = game.timerEnabled ? Date.now() : null;
    game.timerPaused = false;
    game.timerRemainingWhenPaused = null;

    io.to(roomCode).emit("gameState", game);
    console.log(`Game restarted in room ${roomCode}`);

    // Restart timer if enabled
    if (game.timerEnabled) {
      setTimeout(() => {
        handleTimerExpiry(roomCode);
      }, game.timerSeconds * 1000 + 100);
    }
  });

  // Randomize draft order
  socket.on("randomizeOrder", ({ roomCode }) => {
    const game = games.get(roomCode);

    if (!game) {
      socket.emit("error", "Game not found");
      return;
    }

    // Shuffle players array
    const shuffledPlayers = [...game.players].sort(() => Math.random() - 0.5);
    game.players = shuffledPlayers;

    // Regenerate draft order with shuffled players
    const draftOrder = [];
    const totalPicks = 6;

    for (let pick = 0; pick < totalPicks; pick++) {
      if (pick % 2 === 0) {
        for (let i = 0; i < game.playerCount; i++) {
          draftOrder.push(game.players[i]);
        }
      } else {
        for (let i = game.playerCount - 1; i >= 0; i--) {
          draftOrder.push(game.players[i]);
        }
      }
    }

    game.draftOrder = draftOrder;

    // Update player names to reflect new order
    game.players.forEach((playerId, index) => {
      game.playerNames[playerId] = `Player ${index + 1}`;
    });

    io.to(roomCode).emit("gameState", game);
    console.log(`Draft order randomized in room ${roomCode}`);
  });

  // Undo last pick
  socket.on("undoLastPick", ({ roomCode }) => {
    const game = games.get(roomCode);

    if (!game) {
      socket.emit("error", "Game not found");
      return;
    }

    if (game.currentPickIndex === 0) {
      socket.emit("error", "No picks to undo");
      return;
    }

    // Get the previous pick index
    game.currentPickIndex--;
    const lastPlayerTurn = game.draftOrder[game.currentPickIndex];

    // Find which position was last filled
    const positions = ["QB", "WR1", "WR2", "RB1", "RB2", "TE"];
    let lastPickedPlayer = null;
    let lastPickedPosition = null;

    // Find the most recently filled position by checking in order
    for (const pos of positions) {
      if (game.teams[lastPlayerTurn][pos]) {
        lastPickedPlayer = game.teams[lastPlayerTurn][pos];
        lastPickedPosition = pos;
      }
    }

    if (lastPickedPlayer && lastPickedPosition) {
      // Remove the player from the team
      game.teams[lastPlayerTurn][lastPickedPosition] = null;

      // Remove from picked players
      game.pickedPlayers = game.pickedPlayers.filter(
        (p) => p.player_id !== lastPickedPlayer.player_id
      );

      console.log(
        `Undo: Removed ${lastPickedPlayer.full_name} from ${lastPlayerTurn}'s ${lastPickedPosition}`
      );
    }

    io.to(roomCode).emit("gameState", game);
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
        console.log("Player left game:", roomCode);
        io.to(roomCode).emit("playerLeft", {
          playerId: socket.id,
          playerName: game.playerNames[socket.id],
        });
      }
    }
  });
});

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
