import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { socket, connectSocket } from "../utils/socket";
import "./Home.css";

function Home() {
  const [roomCode, setRoomCode] = useState("");
  const [error, setError] = useState("");
  const [showModeSelection, setShowModeSelection] = useState(false);
  const navigate = useNavigate();

  const handleCreateRoom = async (playerCount) => {
    console.log("handleCreateRoom called with playerCount:", playerCount);

    try {
      // Wait for socket to connect before proceeding
      await connectSocket();
      console.log("Socket connected successfully");

      // Leave any previous rooms
      socket.emit("leaveAllRooms");

      // Remove any previous listeners to avoid duplicates
      socket.off("roomCreated");
      socket.off("error");

      socket.on("roomCreated", ({ roomCode }) => {
        console.log("Room created:", roomCode);
        navigate(`/game/${roomCode}`);
      });

      socket.on("error", (message) => {
        console.error("Socket error:", message);
        setError(message);
        setTimeout(() => setError(""), 3000);
      });

      // Emit createRoom now that we're connected
      console.log("Emitting createRoom with playerCount:", playerCount);
      socket.emit("createRoom", { playerCount });
    } catch (err) {
      console.error("Failed to connect:", err);
      setError(
        "Failed to connect to server. Please make sure the server is running."
      );
      setTimeout(() => setError(""), 5000);
    }
  };

  const handleJoinRoom = async () => {
    if (!roomCode.trim()) {
      setError("Please enter a room code");
      return;
    }

    try {
      // Wait for socket to connect before proceeding
      await connectSocket();
      console.log("Socket connected successfully");

      // Remove any previous listeners to avoid duplicates
      socket.off("gameState");
      socket.off("error");

      socket.on("gameState", () => {
        navigate(`/game/${roomCode.toUpperCase()}`);
      });

      socket.on("error", (message) => {
        setError(message);
        setTimeout(() => setError(""), 3000);
      });

      // Emit joinRoom now that we're connected
      socket.emit("joinRoom", roomCode.toUpperCase());
    } catch (err) {
      console.error("Failed to connect:", err);
      setError(
        "Failed to connect to server. Please make sure the server is running."
      );
      setTimeout(() => setError(""), 5000);
    }
  };

  return (
    <div className="home">
      <div className="home-container">
        <h1 className="title">Fantasy Football Draft Battle</h1>
        <p className="subtitle">Compete with friends in a snake draft!</p>

        {!showModeSelection ? (
          <div className="buttons-container">
            <button
              className="btn btn-primary"
              onClick={() => setShowModeSelection(true)}
            >
              Create New Game
            </button>
            <div className="join-section">
              <input
                type="text"
                placeholder="Enter Room Code"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                className="room-input"
                maxLength={6}
              />
              <button className="btn btn-secondary" onClick={handleJoinRoom}>
                Join Game
              </button>
            </div>
          </div>
        ) : (
          <div className="mode-selection">
            <h2>Select Game Mode</h2>
            <div className="mode-buttons">
              <button
                className="btn btn-mode"
                onClick={() => handleCreateRoom(2)}
              >
                <div className="mode-title">2 Player</div>
                <div className="mode-desc">1v1 Head-to-Head</div>
              </button>
              <button
                className="btn btn-mode"
                onClick={() => handleCreateRoom(3)}
              >
                <div className="mode-title">3 Player</div>
                <div className="mode-desc">Three-Way Battle</div>
              </button>
              <button
                className="btn btn-mode"
                onClick={() => handleCreateRoom(4)}
              >
                <div className="mode-title">4 Player</div>
                <div className="mode-desc">Four-Way Showdown</div>
              </button>
            </div>
            <button
              className="btn btn-back"
              onClick={() => setShowModeSelection(false)}
            >
              ← Back
            </button>
          </div>
        )}

        {error && <div className="error-message">{error}</div>}
        <div className="rules">
          <h3>How It Works:</h3>
          <ul>
            <li>Players compete in a snake draft</li>
            <li>Build your team: 1 QB, 2 WR, 2 RB, 1 TE</li>
            <li>Select players and choose their specific week performance</li>
            <li>No duplicate players allowed!</li>
            <li>Highest total points wins</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

export default Home;
