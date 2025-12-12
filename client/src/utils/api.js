const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";

export const searchPlayers = async (query, position, week) => {
  try {
    let url = `${API_URL}/players/search/${query}`;
    const params = [];
    if (position) params.push(`position=${position}`);
    if (week) params.push(`week=${week}`);
    if (params.length > 0) url += `?${params.join("&")}`;

    const response = await fetch(url);
    const data = await response.json();
    return data;
  } catch (error) {
    console.error("Error searching players:", error);
    return [];
  }
};

export const getPlayersByPosition = async (position) => {
  try {
    const response = await fetch(`${API_URL}/players/${position}`);
    const data = await response.json();
    return data;
  } catch (error) {
    console.error("Error fetching players:", error);
    return [];
  }
};
