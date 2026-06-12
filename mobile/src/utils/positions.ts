export type Position = 'GOALKEEPER' | 'CENTER' | 'LATERAL' | 'FORWARD';

export const POSITION_LABELS: Record<Position, { label: string; emoji: string }> = {
  GOALKEEPER: { label: 'Portero',   emoji: '🧤' },
  CENTER:     { label: 'Centro',    emoji: '⚙️' },
  LATERAL:    { label: 'Lateral',   emoji: '🔄' },
  FORWARD:    { label: 'Delantero', emoji: '⚽' },
};

export const ALL_POSITIONS: Position[] = ['GOALKEEPER', 'CENTER', 'LATERAL', 'FORWARD'];
