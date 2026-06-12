import React from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Path, Circle, Text as SvgText, Line } from 'react-native-svg';
import { COLORS, FONT, SPACING } from '../utils/theme';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

interface Point { level: number; date: string }

const PAD = { top: 16, right: 12, bottom: 6, left: 34 };

export function EloChart({ data }: { data: Point[] }) {
  const { width: screenWidth } = useWindowDimensions();
  const W = screenWidth - 32;
  const H = 130;

  if (!data || data.length < 2) {
    return (
      <View style={[styles.wrap, { height: 80, justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={styles.empty}>Juega más partidos para ver el historial ELO</Text>
      </View>
    );
  }

  const levels = data.map(d => d.level);
  const minL = Math.min(...levels) - 1;
  const maxL = Math.max(...levels) + 1;
  const range = maxL - minL;

  const toX = (i: number) =>
    PAD.left + (i / (data.length - 1)) * (W - PAD.left - PAD.right);
  const toY = (l: number) =>
    PAD.top + (1 - (l - minL) / range) * (H - PAD.top - PAD.bottom);

  const pts = data.map((d, i) => ({ x: toX(i), y: toY(d.level), level: d.level }));
  const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const baseY = H - PAD.bottom;
  const fillD = `${lineD} L${pts[pts.length - 1].x.toFixed(1)},${baseY} L${pts[0].x.toFixed(1)},${baseY} Z`;

  const trend = data[data.length - 1].level - data[0].level;

  const gridLevels = [minL + 1, (minL + maxL) / 2, maxL - 1];

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={styles.title}>Historial ELO</Text>
        <View style={[styles.badge, { backgroundColor: trend >= 0 ? COLORS.win + '22' : COLORS.loss + '22' }]}>
          <Text style={[styles.badgeText, { color: trend >= 0 ? COLORS.win : COLORS.loss }]}>
            {trend >= 0 ? '↑' : '↓'} {Math.abs(trend).toFixed(1)}
          </Text>
        </View>
      </View>

      <Svg width={W} height={H}>
        {/* Grid */}
        {gridLevels.map((gl, idx) => {
          const gy = toY(gl);
          return (
            <React.Fragment key={idx}>
              <Line x1={PAD.left} y1={gy} x2={W - PAD.right} y2={gy}
                stroke={COLORS.border} strokeWidth={1} opacity={0.6} />
              <SvgText x={PAD.left - 4} y={gy + 4} textAnchor="end"
                fill={COLORS.textMuted} fontSize={9}>
                {gl.toFixed(0)}
              </SvgText>
            </React.Fragment>
          );
        })}

        {/* Fill + line */}
        <Path d={fillD} fill={COLORS.primary} opacity={0.1} />
        <Path d={lineD} stroke={COLORS.primary} strokeWidth={2.5}
          fill="none" strokeLinejoin="round" strokeLinecap="round" />

        {/* Points */}
        {pts.map((p, i) => (
          <Circle key={i} cx={p.x} cy={p.y} r={i === 0 || i === pts.length - 1 ? 4 : 2.5}
            fill={COLORS.primary}
            stroke={i === pts.length - 1 ? '#fff' : 'none'} strokeWidth={1.5} />
        ))}

        {/* First / last labels */}
        <SvgText x={pts[0].x} y={pts[0].y - 8} textAnchor="middle"
          fill={COLORS.textSecondary} fontSize={9}>
          {data[0].level.toFixed(1)}
        </SvgText>
        <SvgText x={pts[pts.length - 1].x} y={pts[pts.length - 1].y - 8} textAnchor="middle"
          fill={COLORS.text} fontSize={10} fontWeight="bold">
          {data[data.length - 1].level.toFixed(1)}
        </SvgText>
      </Svg>

      <View style={styles.xRow}>
        <Text style={styles.xLabel}>
          {format(new Date(data[0].date), 'dd/MM', { locale: es })}
        </Text>
        <Text style={styles.xLabel}>
          {format(new Date(data[data.length - 1].date), 'dd/MM', { locale: es })}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: COLORS.surface, borderRadius: 16,
    padding: SPACING.md, marginHorizontal: SPACING.md, marginBottom: SPACING.sm,
  },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  title: { fontSize: FONT.sizes.md, fontWeight: '700', color: COLORS.text },
  badge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontSize: FONT.sizes.xs, fontWeight: '700' },
  empty: { color: COLORS.textSecondary, fontSize: FONT.sizes.sm, textAlign: 'center' },
  xRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 34, marginTop: 4 },
  xLabel: { fontSize: FONT.sizes.xs, color: COLORS.textMuted },
});
