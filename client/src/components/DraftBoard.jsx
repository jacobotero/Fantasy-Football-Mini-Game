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

  // In single player mode or for display, use all teams
  const myTeam = gameState.teams[player1Id];
  const opponent1Team = gameState.teams[player2Id];
  const opponent2Team = player3Id ? gameState.teams[player3Id] : null;
  const opponent3Team = player4Id ? gameState.teams[player4Id] : null;

  const isPositionTurn = (position) => {
    // For testing: Allow all positions to be clickable
    return true;
  };

  const renderPositionBox = (position, player, isMyTeam, teamId) => {
    const positionLabel =
      position === "WR1" || position === "WR2"
        ? "WR"
        : position === "RB1" || position === "RB2"
        ? "RB"
        : position;

    // For testing: Make all empty positions clickable
    const isClickable = !player;
    const isActive = true;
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

  const isMyTeamLocked = gameState.lockedIn[player1Id];
  const isOpponent1Locked = gameState.lockedIn[player2Id];
  const isOpponent2Locked = player3Id ? gameState.lockedIn[player3Id] : false;
  const isOpponent3Locked = player4Id ? gameState.lockedIn[player4Id] : false;
  const canLockIn =
    myTeam &&
    Object.values(myTeam).every((pos) => pos !== null) &&
    !isMyTeamLocked;

  return (
    <div className="draft-board">
      <div
        className={`teams-container ${playerCount === 3 ? "three-teams" : ""} ${playerCount === 4 ? "four-teams" : ""}`}
      >
        <div className="team-column">
          <div className="team-header">
            <h2>Team 1</h2>
            {isMyTeamLocked && <span className="locked-badge">🔒 Locked</span>}
          </div>
          <div className="positions">
            {renderPositionBox("QB", myTeam?.QB, true, player1Id)}
            {renderPositionBox("WR1", myTeam?.WR1, true, player1Id)}
            {renderPositionBox("WR2", myTeam?.WR2, true, player1Id)}
            {renderPositionBox("RB1", myTeam?.RB1, true, player1Id)}
            {renderPositionBox("RB2", myTeam?.RB2, true, player1Id)}
            {renderPositionBox("TE", myTeam?.TE, true, player1Id)}
          </div>
          <div className="team-total">
            <strong>Total Points:</strong>{" "}
            {scoresHidden ? "???" : calculateTeamTotal(myTeam, player1Id)}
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

        <div className="team-column">
          <div className="team-header">
            <h2>Team 2</h2>
            {isOpponent1Locked && (
              <span className="locked-badge">🔒 Locked</span>
            )}
          </div>
          <div className="positions">
            {renderPositionBox("QB", opponent1Team?.QB, false, player2Id)}
            {renderPositionBox("WR1", opponent1Team?.WR1, false, player2Id)}
            {renderPositionBox("WR2", opponent1Team?.WR2, false, player2Id)}
            {renderPositionBox("RB1", opponent1Team?.RB1, false, player2Id)}
            {renderPositionBox("RB2", opponent1Team?.RB2, false, player2Id)}
            {renderPositionBox("TE", opponent1Team?.TE, false, player2Id)}
          </div>
          <div className="team-total">
            <strong>Total Points:</strong>{" "}
            {scoresHidden
              ? "???"
              : calculateTeamTotal(opponent1Team, player2Id)}
          </div>
        </div>

        {playerCount >= 3 && opponent2Team && (
          <>
            <div className="vs-divider-small">VS</div>
            <div className="team-column">
              <div className="team-header">
                <h2>Team 3</h2>
                {isOpponent2Locked && (
                  <span className="locked-badge">🔒 Locked</span>
                )}
              </div>
              <div className="positions">
                {renderPositionBox("QB", opponent2Team?.QB, false, player3Id)}
                {renderPositionBox("WR1", opponent2Team?.WR1, false, player3Id)}
                {renderPositionBox("WR2", opponent2Team?.WR2, false, player3Id)}
                {renderPositionBox("RB1", opponent2Team?.RB1, false, player3Id)}
                {renderPositionBox("RB2", opponent2Team?.RB2, false, player3Id)}
                {renderPositionBox("TE", opponent2Team?.TE, false, player3Id)}
              </div>
              <div className="team-total">
                <strong>Total Points:</strong>{" "}
                {scoresHidden
                  ? "???"
                  : calculateTeamTotal(opponent2Team, player3Id)}
              </div>
            </div>
          </>
        )}

        {playerCount === 4 && opponent3Team && (
          <>
            <div className="vs-divider-small">VS</div>
            <div className="team-column">
              <div className="team-header">
                <h2>Team 4</h2>
                {isOpponent3Locked && (
                  <span className="locked-badge">🔒 Locked</span>
                )}
              </div>
              <div className="positions">
                {renderPositionBox("QB", opponent3Team?.QB, false, player4Id)}
                {renderPositionBox("WR1", opponent3Team?.WR1, false, player4Id)}
                {renderPositionBox("WR2", opponent3Team?.WR2, false, player4Id)}
                {renderPositionBox("RB1", opponent3Team?.RB1, false, player4Id)}
                {renderPositionBox("RB2", opponent3Team?.RB2, false, player4Id)}
                {renderPositionBox("TE", opponent3Team?.TE, false, player4Id)}
              </div>
              <div className="team-total">
                <strong>Total Points:</strong>{" "}
                {scoresHidden
                  ? "???"
                  : calculateTeamTotal(opponent3Team, player4Id)}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default DraftBoard;
