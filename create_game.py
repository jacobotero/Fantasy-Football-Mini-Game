game_content = """import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { socket, connectSocket, disconnectSocket } from '../utils/socket';
import { POSITIONS, POSITION_NAMES } from '../utils/scoring';
import PlayerSearchModal from '../components/PlayerSearchModal';
import DraftBoard from '../components/DraftBoard';
import './Game.css';

function Game() {
  const { roomCode } = useParams();
  const navigate = useNavigate();
  const [gameState, setGameState] = useState(null);
  const [playerId, setPlayerId] = useState(null);
  const [selectedPosition, setSelectedPosition] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    connectSocket();
    socket.on('connect', () => setPlayerId(socket.id));
    socket.on('gameState', (state) => setGameState(state));
    socket.on('pickMade', (data) => console.log('Pick made:', data));
    socket.on('gameComplete', (state) => setGameState(state));
    socket.on('error', (message) => {
      setError(message);
      setTimeout(() => setError(''), 3000);
    });
    socket.on('playerLeft', () => {
      alert('Opponent disconnected!');
      navigate('/');
    });
    return () => disconnectSocket();
  }, [navigate]);

  const handlePositionClick = (position) => {
    if (!gameState || !gameState.started) {
      setError('Waiting for opponent...');
      return;
    }
    const currentPick = gameState.draftOrder[gameState.currentPickIndex];
    if (!currentPick) {
      setError('Draft is complete!');
      return;
    }
    if (currentPick.player !== playerId) {
      setError("Not your turn!");
      return;
    }
    if (currentPick.position !== position) {
      setError(`You need to pick ${POSITION_NAMES[currentPick.position]} next`);
      return;
    }
    setSelectedPosition(position);
    setShowModal(true);
  };

  const handlePlayerSelect = (player, week) => {
    socket.emit('makePick', { roomCode, player, week, position: selectedPosition });
    setShowModal(false);
    setSelectedPosition(null);
  };

  const handleLockIn = () => {
    const myTeam = gameState.teams[playerId];
    const allPositionsFilled = Object.values(myTeam).every(pos => pos !== null);
    if (!allPositionsFilled) {
      setError('Complete your team before locking in!');
      return;
    }
    socket.emit('lockIn', roomCode);
  };

  const calculateTeamTotal = (team) => {
    if (!team) return 0;
    return Object.values(team).reduce((total, player) => {
      if (!player || !player.stats) return total;
      return total + (player.fantasy_points || Math.random() * 20);
    }, 0).toFixed(1);
  };

  const isMyTurn = () => {
    if (!gameState || !gameState.started) return false;
    const currentPick = gameState.draftOrder[gameState.currentPickIndex];
    return currentPick && currentPick.player === playerId;
  };

  const getCurrentPickInfo = () => {
    if (!gameState || !gameState.started) return 'Waiting for opponent...';
    const currentPick = gameState.draftOrder[gameState.currentPickIndex];
    if (!currentPick) return 'Draft Complete!';
    const isMe = currentPick.player === playerId;
    const positionName = POSITION_NAMES[currentPick.position];
    return isMe ? `Your turn: Pick ${positionName}` : `Opponent's turn: ${positionName}`;
  };

  if (!gameState) {
    return (
      <div className="game loading">
        <div className="loading-container">
          <h2>Room Code: {roomCode}</h2>
          <p>Waiting for opponent to join...</p>
          <div className="spinner"></div>
        </div>
      </div>
    );
  }

  const players = gameState.players;
  const isGameComplete = Object.keys(gameState.lockedIn).length === 2;

  return (
    <div className="game">
      <div className="game-header">
        <h1>Fantasy Draft Battle</h1>
        <div className="room-code">Room: {roomCode}</div>
        <div className={`turn-indicator ${isMyTurn() ? 'my-turn' : ''}`}>
          {getCurrentPickInfo()}
        </div>
      </div>
      {error && <div className="error-banner">{error}</div>}
      <DraftBoard 
        gameState={gameState} 
        playerId={playerId} 
        onPositionClick={handlePositionClick} 
        calculateTeamTotal={calculateTeamTotal} 
        onLockIn={handleLockIn} 
      />
      {isGameComplete && (
        <div className="game-complete">
          <h2>Game Complete!</h2>
          <div className="final-scores">
            <div className="score-card">
              <h3>You</h3>
              <p className="score">{calculateTeamTotal(gameState.teams[playerId])}</p>
            </div>
            <div className="score-card">
              <h3>Opponent</h3>
              <p className="score">
                {calculateTeamTotal(gameState.teams[players.find(p => p !== playerId)])}
              </p>
            </div>
          </div>
          <button className="btn btn-primary" onClick={() => navigate('/')}>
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
"""

with open(r"c:\Users\Jacob\OneDrive\Desktop\Fantasy Trivia\client\src\pages\Game.jsx", "w", encoding="utf-8") as f:
    f.write(game_content)

print("Game.jsx created successfully!")
