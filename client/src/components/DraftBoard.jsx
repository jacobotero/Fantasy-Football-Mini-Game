import "./DraftBoard.css";

function DraftBoard({
  gameState,
  playerId,
  onPositionClick,
  calculateTeamTotal,
  onLockIn,
  scoresHidden = false,
  onPenalty,
  penalties = {},
}) {
  console.log("DraftBoard - gameState:", gameState);
  console.log("DraftBoard - singlePlayerMode:", gameState?.singlePlayerMode);
  console.log("DraftBoard - currentPickIndex:", gameState?.currentPickIndex);
  console.log(
    "DraftBoard - currentPick:",
    gameState?.draftOrder?.[gameState?.currentPickIndex]
  );

  const players = gameState.players;
  const player1Id = players[0];
  const player2Id = players[1];
  const player3Id = players[2];
  const player4Id = players[3];
  const playerCount = gameState.playerCount || 2;

  console.log("Player 1 ID:", player1Id);
  console.log("Player 2 ID:", player2Id);
  console.log("Player 3 ID:", player3Id);
  console.log("Player 4 ID:", player4Id);
  console.log("Player Count:", playerCount);
  console.log("Current playerId:", playerId);
  console.log("Team 1:", gameState.teams[player1Id]);
  console.log("Team 2:", gameState.teams[player2Id]);
  if (player3Id) console.log("Team 3:", gameState.teams[player3Id]);
  if (player4Id) console.log("Team 4:", gameState.teams[player4Id]);

  // Find which team belongs to the current player
  const myTeamId = playerId;
  const myTeam = gameState.teams[myTeamId];

  // Get opponent teams
  const opponentTeams = players
    .filter((p) => p !== playerId)
    .map((p) => ({ id: p, team: gameState.teams[p] }));

  const isPositionTurn = (teamId, position) => {
    if (!gameState.started) return false;
    const currentPlayerTurn = gameState.draftOrder[gameState.currentPickIndex];
    return currentPlayerTurn === teamId && !gameState.teams[teamId][position];
  };

  const renderPositionBox = (position, player, isMyTeam, teamId) => {
    const positionLabel =
      position === "WR1" || position === "WR2"
        ? "WR"
        : position === "RB1" || position === "RB2"
        ? "RB"
        : position;

    // Only allow clicking if it's this player's turn and the position is empty
    const isClickable = isMyTeam && !player && isPositionTurn(teamId, position);
    const isActive = isPositionTurn(teamId, position);
    const penaltyKey = `${teamId}-${position}`;
    const hasPenalty = penalties[penaltyKey];

    return (
      <div
        key={position}
        className={`position-box ${isClickable ? "clickable" : ""} ${
          isActive ? "active" : ""
        } ${player ? "filled" : ""}`}
        onClick={() => isClickable && onPositionClick(position)}
      >
        <div className="position-label">{positionLabel}</div>
        {player ? (
          <div className="player-info">
            <div className="player-name">
              {player.full_name || player.first_name + " " + player.last_name}
            </div>
            <div className="player-team">
              {player.team} - Week {player.week}
            </div>
            <div className="player-bottom-row">
              {!scoresHidden && (
                <div className="player-points">
                  {player.fantasy_points?.toFixed(1) || "0.0"} pts
                </div>
              )}
              <button
                className={`btn-penalty ${hasPenalty ? "active" : ""}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onPenalty(teamId, position);
                }}
                title="Toggle -10 point penalty"
              >
                {hasPenalty ? "✓ -10" : "-10"}
              </button>
            </div>
          </div>
        ) : (
          <div className="empty-slot">{isActive ? "← Your Pick" : "Empty"}</div>
        )}
      </div>
    );
  };

  const isMyTeamLocked = gameState.lockedIn[myTeamId];
  const canLockIn =
    myTeam &&
    Object.values(myTeam).every((pos) => pos !== null) &&
    !isMyTeamLocked;

  return (
    <div className="draft-board">
      <div
        className={`teams-container ${playerCount === 3 ? "three-teams" : ""} ${
          playerCount === 4 ? "four-teams" : ""
        }`}
      >
        {/* Your Team */}
        <div className="team-column">
          <div className="team-header">
            <h2>You ({gameState.playerNames[myTeamId]})</h2>
            {isMyTeamLocked && <span className="locked-badge">🔒 Locked</span>}
          </div>
          <div className="positions">
            {renderPositionBox("QB", myTeam?.QB, true, myTeamId)}
            {renderPositionBox("WR1", myTeam?.WR1, true, myTeamId)}
            {renderPositionBox("WR2", myTeam?.WR2, true, myTeamId)}
            {renderPositionBox("RB1", myTeam?.RB1, true, myTeamId)}
            {renderPositionBox("RB2", myTeam?.RB2, true, myTeamId)}
            {renderPositionBox("TE", myTeam?.TE, true, myTeamId)}
          </div>
          <div className="team-total">
            <strong>Total Points:</strong>{" "}
            {scoresHidden ? "???" : calculateTeamTotal(myTeam, myTeamId)}
          </div>
          {canLockIn && (
            <button className="btn-lock-in" onClick={onLockIn}>
              Lock In Team
            </button>
          )}
        </div>

        {playerCount === 2 ? (
          <div className="vs-divider">VS</div>
        ) : (
          <div className="vs-divider-small">VS</div>
        )}

        {/* Opponent Teams */}
        {opponentTeams.map((opponent, index) => (
          <div key={opponent.id}>
            {index > 0 && <div className="vs-divider-small">VS</div>}
            <div className="team-column">
              <div className="team-header">
                <h2>{gameState.playerNames[opponent.id]}</h2>
                {gameState.lockedIn[opponent.id] && (
                  <span className="locked-badge">🔒 Locked</span>
                )}
              </div>
              <div className="positions">
                {renderPositionBox("QB", opponent.team?.QB, false, opponent.id)}
                {renderPositionBox(
                  "WR1",
                  opponent.team?.WR1,
                  false,
                  opponent.id
                )}
                {renderPositionBox(
                  "WR2",
                  opponent.team?.WR2,
                  false,
                  opponent.id
                )}
                {renderPositionBox(
                  "RB1",
                  opponent.team?.RB1,
                  false,
                  opponent.id
                )}
                {renderPositionBox(
                  "RB2",
                  opponent.team?.RB2,
                  false,
                  opponent.id
                )}
                {renderPositionBox("TE", opponent.team?.TE, false, opponent.id)}
              </div>
              <div className="team-total">
                <strong>Total Points:</strong>{" "}
                {scoresHidden
                  ? "???"
                  : calculateTeamTotal(opponent.team, opponent.id)}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default DraftBoard;
