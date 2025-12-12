// Standard fantasy football scoring
export const calculateFantasyPoints = (stats) => {
  let points = 0;

  // Passing stats
  points += (stats.pass_yd || 0) * 0.04; // 1 point per 25 yards
  points += (stats.pass_td || 0) * 4;
  points -= (stats.pass_int || 0) * 2;

  // Rushing stats
  points += (stats.rush_yd || 0) * 0.1; // 1 point per 10 yards
  points += (stats.rush_td || 0) * 6;

  // Receiving stats
  points += (stats.rec || 0) * 1; // PPR - 1 point per reception
  points += (stats.rec_yd || 0) * 0.1; // 1 point per 10 yards
  points += (stats.rec_td || 0) * 6;

  // Bonus points
  if (stats.bonus_rush_yd_100) points += 3;
  if (stats.bonus_rec_yd_100) points += 3;
  if (stats.bonus_pass_yd_300) points += 3;

  // Fumbles
  points -= (stats.fum_lost || 0) * 2;

  return Math.round(points * 10) / 10; // Round to 1 decimal place
};

export const POSITIONS = {
  QB: "QB",
  WR1: "WR",
  WR2: "WR",
  RB1: "RB",
  RB2: "RB",
  TE: "TE",
};

export const POSITION_NAMES = {
  QB: "Quarterback",
  WR1: "Wide Receiver",
  WR2: "Wide Receiver",
  RB1: "Running Back",
  RB2: "Running Back",
  TE: "Tight End",
};

export const WEEKS = Array.from({ length: 18 }, (_, i) => i + 1);
