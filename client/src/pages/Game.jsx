import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { socket, connectSocket, disconnectSocket } from "../utils/socket";
import { POSITIONS, POSITION_NAMES } from "../utils/scoring";
import PlayerSearchModal from "../components/PlayerSearchModal";
import DraftBoard from "../components/DraftBoard";
import "./Game.css";

function Game() {
  const { roomCode } = useParams();
  const navigate = useNavigate();
  const [gameState, setGameState] = useState(null);
  const [playerId, setPlayerId] = useState(null);
  const [selectedPosition, setSelectedPosition] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState("");
  const [penalties, setPenalties] = useState({});
  const [showTimerMenu, setShowTimerMenu] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(null);

  useEffect(() => {
    const initializeGame = async () => {
      try {
        await connectSocket();
        setPlayerId(socket.id);
        socket.emit("joinRoom", roomCode);
      } catch (err) {
        console.error("Failed to connect:", err);
        setError("Failed to connect to server. Please try again.");
      }
    };

    initializeGame();

    const handleConnect = () => {
      setPlayerId(socket.id);
      // Join the room when connected
      socket.emit("joinRoom", roomCode);
    };

    const handleGameState = (state) => {
      console.log("Game state received:", state);
      console.log("singlePlayerMode from state:", state?.singlePlayerMode);
      console.log("Full state object keys:", Object.keys(state || {}));
      setGameState(state);
    };

    const handlePickMade = (data) => {
      console.log("Pick made:", data);
    };

    const handleGameComplete = (state) => {
      setGameState(state);
    };

    const handleError = (message) => {
      console.error("Socket error:", message);
      setError(message);
      setTimeout(() => setError(""), 3000);
    };

    const handlePlayerLeft = () => {
      alert("Opponent disconnected!");
      navigate("/");
    };

    const handleDisconnect = (reason) => {
      console.log("Disconnected:", reason);
      setError("Connection lost. Reconnecting...");
    };

    const handleReconnect = () => {
      console.log("Reconnected!");
      setError("");
      // Rejoin the room after reconnection
      socket.emit("joinRoom", roomCode);
    };

    const handleReconnectError = (error) => {
      console.error("Reconnection error:", error);
      setError("Failed to reconnect. Please refresh the page.");
    };

    // Set up listeners
    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("reconnect", handleReconnect);
    socket.on("reconnect_error", handleReconnectError);
    socket.on("gameState", handleGameState);
    socket.on("pickMade", handlePickMade);
    socket.on("gameComplete", handleGameComplete);
    socket.on("error", handleError);
    socket.on("playerLeft", handlePlayerLeft);

    return () => {
      // Clean up listeners
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("reconnect", handleReconnect);
      socket.off("reconnect_error", handleReconnectError);
      socket.off("gameState", handleGameState);
      socket.off("pickMade", handlePickMade);
      socket.off("gameComplete", handleGameComplete);
      socket.off("error", handleError);
      socket.off("playerLeft", handlePlayerLeft);
    };
  }, [navigate, roomCode]);

  // Timer countdown effect
  useEffect(() => {
    if (!gameState?.timerEnabled || !gameState?.timerStart) {
      setTimeRemaining(null);
      return;
    }

    // If paused, show the remaining time when paused
    if (gameState?.timerPaused) {
      const paused = Math.ceil(gameState.timerRemainingWhenPaused / 1000);
      setTimeRemaining(paused);
      return;
    }

    const interval = setInterval(() => {
      const elapsed = Date.now() - gameState.timerStart;
      const remaining = Math.max(
        0,
        gameState.timerSeconds - Math.floor(elapsed / 1000)
      );
      setTimeRemaining(remaining);

      if (remaining === 0) {
        clearInterval(interval);
      }
    }, 100);

    return () => clearInterval(interval);
  }, [
    gameState?.timerStart,
    gameState?.timerSeconds,
    gameState?.timerEnabled,
    gameState?.timerPaused,
    gameState?.timerRemainingWhenPaused,
  ]);

  const handlePositionClick = (position) => {
    if (!gameState || !gameState.started) {
      setError("Waiting for opponent...");
      return;
    }

    // For testing: Allow clicking any position
    setSelectedPosition(position);
    setShowModal(true);
  };

  const handlePlayerSelect = (player, week) => {
    socket.emit("makePick", {
      roomCode,
      player,
      week,
      position: selectedPosition,
    });
    setShowModal(false);
    setSelectedPosition(null);
  };

  const handleLockIn = () => {
    const myTeam = gameState.teams[playerId];
    const allPositionsFilled = Object.values(myTeam).every(
      (pos) => pos !== null
    );
    if (!allPositionsFilled) {
      setError("Complete your team before locking in!");
      return;
    }
    socket.emit("lockIn", roomCode);
  };

  const handleToggleScores = () => {
    console.log(
      "Toggle scores clicked, current state:",
      gameState?.scoresHidden
    );
    socket.emit("toggleScores", { roomCode });
  };

  const handleUndo = () => {
    socket.emit("undoLastPick", { roomCode });
  };

  const handleRestart = () => {
    if (window.confirm("Restart the game? All picks will be cleared.")) {
      socket.emit("restartGame", { roomCode });
    }
  };

  const handleRandomize = () => {
    if (
      window.confirm(
        "Randomize draft order? This will shuffle player positions."
      )
    ) {
      socket.emit("randomizeOrder", { roomCode });
    }
  };

  const handleTimerChange = (seconds) => {
    socket.emit("setTimer", { roomCode, seconds });
    setShowTimerMenu(false);
  };

  const handlePauseTimer = () => {
    console.log("Pause timer clicked, roomCode:", roomCode);
    socket.emit("pauseTimer", { roomCode });
  };

  const handleResumeTimer = () => {
    console.log("Resume timer clicked, roomCode:", roomCode);
    socket.emit("resumeTimer", { roomCode });
  };

  const handleRestartTimer = () => {
    console.log("Restart timer clicked, roomCode:", roomCode);
    socket.emit("restartTimer", { roomCode });
  };
  const handlePenalty = (teamId, position) => {
    const key = `${teamId}-${position}`;
    setPenalties((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const calculateTeamTotal = (team, teamId) => {
    if (!team) return 0;
    const pointsTotal = Object.entries(team).reduce(
      (total, [position, player]) => {
        if (!player) return total;
        const playerPoints = player.fantasy_points || 0;
        const penaltyKey = `${teamId}-${position}`;
        const penalty = penalties[penaltyKey] ? 10 : 0;
        return total + playerPoints - penalty;
      },
      0
    );
    return pointsTotal.toFixed(1);
  };

  const isMyTurn = () => {
    if (!gameState || !gameState.started) return false;
    const currentPlayerTurn = gameState.draftOrder[gameState.currentPickIndex];
    return currentPlayerTurn === playerId;
  };

  const getCurrentPickInfo = () => {
    if (!gameState || !gameState.started) return "Waiting for opponent...";
    const currentPlayerTurn = gameState.draftOrder[gameState.currentPickIndex];
    if (!currentPlayerTurn) return "Draft Complete!";

    const pickNumber = gameState.currentPickIndex + 1;
    const totalPicks = gameState.draftOrder.length;

    // In single player mode, show which team's turn it is
    if (gameState.singlePlayerMode) {
      const teamNumber = currentPlayerTurn === playerId ? "Team 1" : "Team 2";
      return `Pick ${pickNumber}/${totalPicks}: ${teamNumber}'s turn - Choose any position`;
    }

    const isMe = currentPlayerTurn === playerId;
    return isMe
      ? `Your turn (Pick ${pickNumber}/${totalPicks}): Choose any position`
      : `Opponent's turn (Pick ${pickNumber}/${totalPicks})`;
  };

  if (!gameState) {
    const currentPlayers = gameState?.players?.length || 1;
    const totalPlayers = gameState?.playerCount || 2;
    return (
      <div className="game loading">
        <div className="loading-container">
          <h2>Room Code: {roomCode}</h2>
          <p>Waiting for players to join...</p>
          <div className="player-count">
            {currentPlayers} / {totalPlayers} players
          </div>
          <div className="spinner"></div>
        </div>
      </div>
    );
  }

  const players = gameState.players;
  const isGameComplete = Object.keys(gameState.lockedIn).length === 2;

  return (
    <div className="game">
      <button className="btn-home" onClick={() => navigate("/")}>
        🏠 Home
      </button>
      <div className="timer-container">
        <button
          className="btn-timer"
          onClick={() => setShowTimerMenu(!showTimerMenu)}
        >
          ⏱️ Timer:{" "}
          {gameState?.timerEnabled ? `${gameState.timerSeconds}s` : "Off"}
        </button>
        {showTimerMenu && (
          <div className="timer-menu">
            <button onClick={() => handleTimerChange(0)}>Off</button>
            <button onClick={() => handleTimerChange(45)}>45s</button>
            <button onClick={() => handleTimerChange(60)}>60s</button>
            <button onClick={() => handleTimerChange(90)}>90s</button>
          </div>
        )}
      </div>
      <div className="top-right-buttons">
        <button className="btn-randomize" onClick={handleRandomize}>
          🎲 Randomize
        </button>
        <button className="btn-undo" onClick={handleUndo}>
          ↩️ Undo
        </button>
        <button className="btn-restart" onClick={handleRestart}>
          🔄 Restart
        </button>
      </div>
      <div className="game-header">
        <h1>Fantasy Draft Battle</h1>
        <div className="room-code">Room: {roomCode}</div>
        <div className={`turn-indicator ${isMyTurn() ? "my-turn" : ""}`}>
          {getCurrentPickInfo()}
          {gameState?.timerEnabled && timeRemaining !== null && (
            <div className="timer-controls">
              <div className="timer-display">{timeRemaining}s</div>
              {gameState?.timerPaused ? (
                <button
                  className="btn-timer-control"
                  onClick={handleResumeTimer}
                >
                  ▶️ Resume
                </button>
              ) : (
                <button
                  className="btn-timer-control"
                  onClick={handlePauseTimer}
                >
                  ⏸️ Pause
                </button>
              )}
              <button
                className="btn-timer-control btn-restart-timer"
                onClick={handleRestartTimer}
              >
                ⏮️ Restart
              </button>
            </div>
          )}
        </div>
        <button className="btn-reveal-scores" onClick={handleToggleScores}>
          {gameState?.scoresHidden ? "🔒 Reveal Scores" : "👁️ Hide Scores"}
        </button>
      </div>
      {error && <div className="error-banner">{error}</div>}
      <DraftBoard
        gameState={gameState}
        playerId={playerId}
        onPositionClick={handlePositionClick}
        calculateTeamTotal={calculateTeamTotal}
        onLockIn={handleLockIn}
        scoresHidden={gameState.scoresHidden}
        onPenalty={handlePenalty}
        penalties={penalties}
      />
      {isGameComplete && (
        <div className="game-complete">
          <h2>Game Complete!</h2>
          <div className="final-scores">
            <div className="score-card">
              <h3>You</h3>
              <p className="score">
                {calculateTeamTotal(gameState.teams[playerId])}
              </p>
            </div>
            <div className="score-card">
              <h3>Opponent</h3>
              <p className="score">
                {calculateTeamTotal(
                  gameState.teams[players.find((p) => p !== playerId)]
                )}
              </p>
            </div>
          </div>
          <button className="btn btn-primary" onClick={() => navigate("/")}>
            New Game
          </button>
        </div>
      )}
      {showModal && (
        <PlayerSearchModal
          position={POSITIONS[selectedPosition]}
          onSelect={handlePlayerSelect}
          onClose={() => setShowModal(false)}
          pickedPlayers={gameState.pickedPlayers}
        />
      )}
    </div>
  );
}

export default Game;
