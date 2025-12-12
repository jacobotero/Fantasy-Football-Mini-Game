import { useState, useEffect } from "react";
import { searchPlayers } from "../utils/api";
import { WEEKS } from "../utils/scoring";
import "./PlayerSearchModal.css";

function PlayerSearchModal({ position, onSelect, onClose, pickedPlayers }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [players, setPlayers] = useState([]);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [selectedWeek, setSelectedWeek] = useState(1);
  const [loading, setLoading] = useState(false);

  const handleSearch = async () => {
    setLoading(true);
    try {
      console.log(
        "Searching for:",
        searchQuery,
        "Position:",
        position,
        "Week:",
        selectedWeek
      );
      const results = await searchPlayers(searchQuery, position, selectedWeek);
      console.log("Search results:", results);
      const pickedIds = pickedPlayers.map((p) => p.player_id);
      const filtered = results.filter((p) => !pickedIds.includes(p.player_id));
      setPlayers(filtered);
    } catch (error) {
      console.error("Search error:", error);
      setPlayers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (searchQuery.length >= 2) {
      handleSearch();
    } else {
      setPlayers([]);
    }
    // Clear selected player when week changes so new stats are used
    setSelectedPlayer(null);
  }, [searchQuery, selectedWeek]);

  const handleConfirm = () => {
    if (selectedPlayer && selectedWeek) {
      onSelect(selectedPlayer, selectedWeek);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Select {position}</h2>
          <button className="close-btn" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="search-section">
          <input
            type="text"
            placeholder={`Search for ${position}...`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="search-input"
            autoFocus
          />
        </div>
        <div className="players-list">
          {loading && <div className="loading-spinner">Searching...</div>}
          {!loading && searchQuery.length < 2 && (
            <div className="search-hint">
              Type at least 2 characters to search
            </div>
          )}
          {!loading && players.length === 0 && searchQuery.length >= 2 && (
            <div className="no-results">No players found</div>
          )}
          {players.map((player) => (
            <div
              key={player.player_id}
              className={`player-item ${
                selectedPlayer?.player_id === player.player_id ? "selected" : ""
              }`}
              onClick={() => setSelectedPlayer(player)}
            >
              <div className="player-details">
                <div className="player-name">
                  {player.full_name ||
                    `${player.first_name} ${player.last_name}`}
                </div>
                <div className="player-meta">
                  {player.team} • {player.position} • #{player.number || "N/A"}
                </div>
              </div>
              {selectedPlayer?.player_id === player.player_id && (
                <div className="checkmark">✓</div>
              )}
            </div>
          ))}
        </div>
        {selectedPlayer && (
          <div className="week-selector">
            <label>Select Week:</label>
            <select
              value={selectedWeek}
              onChange={(e) => setSelectedWeek(Number(e.target.value))}
              className="week-dropdown"
            >
              {WEEKS.map((week) => (
                <option key={week} value={week}>
                  Week {week}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="modal-footer">
          <button className="btn-cancel" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn-confirm"
            onClick={handleConfirm}
            disabled={!selectedPlayer}
          >
            Confirm Selection
          </button>
        </div>
      </div>
    </div>
  );
}

export default PlayerSearchModal;
