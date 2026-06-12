interface LevelParams {
  currentLevel: number;
  result: 'WIN' | 'DRAW' | 'LOSS';
  avgOpponentLevel: number;
  attitudeRating: number;
  goalsReceived: number;
}

const K = 20; // Factor K del ELO

export function calculateLevel({
  currentLevel,
  result,
  avgOpponentLevel,
  attitudeRating,
  goalsReceived,
}: LevelParams): number {
  // Probabilidad esperada de victoria (ELO estándar)
  const expected = 1 / (1 + Math.pow(10, (avgOpponentLevel - currentLevel) / 50));

  // Score real
  const actual = result === 'WIN' ? 1 : result === 'DRAW' ? 0.5 : 0;

  // Cambio base ELO
  let delta = K * (actual - expected);

  // Modificador de actitud
  if (attitudeRating >= 4) delta += 0.3;
  else if (attitudeRating <= 2) delta -= 0.5;

  // Penalización por goles recibidos (porteros)
  if (goalsReceived > 0) {
    delta -= goalsReceived * 0.2;
  }

  const newLevel = Math.max(1, Math.min(100, currentLevel + delta));
  return Math.round(newLevel * 100) / 100;
}

// Penalización por inactividad (>15 días)
export function applyInactivityPenalty(currentLevel: number, daysSinceLastGame: number): number {
  if (daysSinceLastGame <= 15) return currentLevel;
  const penalty = Math.min((daysSinceLastGame - 15) * 0.05, 5); // máx -5 puntos
  return Math.max(1, Math.round((currentLevel - penalty) * 100) / 100);
}
