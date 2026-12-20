import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Ellipse, G, Path } from 'react-native-svg';
import { useAppTheme } from '@/src/theme/palette';

interface FootprintPathConnectorProps {
  fromOffset: number;
  toOffset: number;
  isCompleted: boolean;
  /** Alterna qual pé começa o trecho para dar continuidade entre segmentos */
  segmentIndex: number;
}

const SVG_WIDTH = 280;
const SVG_HEIGHT = 132;
const CENTER_X = SVG_WIDTH / 2;
const STEP_TS = [0.16, 0.39, 0.61, 0.84];
const LATERAL_STRIDE = 10.5;
const FOOTPRINT_SCALE = 1.85;

interface Point {
  x: number;
  y: number;
}

function cubicBezierPoint(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  t: number
): Point {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x:
      mt2 * mt * p0.x +
      3 * mt2 * t * p1.x +
      3 * mt * t2 * p2.x +
      t2 * t * p3.x,
    y:
      mt2 * mt * p0.y +
      3 * mt2 * t * p1.y +
      3 * mt * t2 * p2.y +
      t2 * t * p3.y,
  };
}

function cubicBezierTangent(
  p0: Point,
  p1: Point,
  p2: Point,
  p3: Point,
  t: number
): Point {
  const mt = 1 - t;
  return {
    x:
      3 * mt * mt * (p1.x - p0.x) +
      6 * mt * t * (p2.x - p1.x) +
      3 * t * t * (p3.x - p2.x),
    y:
      3 * mt * mt * (p1.y - p0.y) +
      6 * mt * t * (p2.y - p1.y) +
      3 * t * t * (p3.y - p2.y),
  };
}

/**
 * Conector vetorial em curva S com pegadas alternadas (pé esquerdo / direito),
 * simbolizando a caminhada cristã de uma lição até a próxima no mapa.
 */
export function FootprintPathConnector({
  fromOffset,
  toOffset,
  isCompleted,
  segmentIndex,
}: FootprintPathConnectorProps) {
  const theme = useAppTheme();
  const color = isCompleted
    ? theme.colors.trailLineDone
    : theme.isDark
    ? '#5E4F43'
    : '#BFB09A';

  const { curvePath, footprints } = useMemo(() => {
    const p0: Point = { x: CENTER_X + fromOffset, y: 8 };
    const p3: Point = { x: CENTER_X + toOffset, y: SVG_HEIGHT - 8 };
    const dx = p3.x - p0.x;
    const isNearlyVertical = Math.abs(dx) < 14;
    const sway = segmentIndex % 2 === 0 ? 30 : -30;

    // Pontos de controle formando uma curva em S suave e orgânica
    const p1: Point = {
      x: isNearlyVertical ? p0.x + sway : p0.x + dx * 0.06,
      y: SVG_HEIGHT * 0.54,
    };
    const p2: Point = {
      x: isNearlyVertical ? p3.x - sway : p3.x - dx * 0.06,
      y: SVG_HEIGHT * 0.46,
    };

    const d = `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} C ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}, ${p3.x.toFixed(1)} ${p3.y.toFixed(1)}`;

    const steps = STEP_TS.map((t, i) => {
      const pt = cubicBezierPoint(p0, p1, p2, p3, t);
      const tan = cubicBezierTangent(p0, p1, p2, p3, t);
      const len = Math.hypot(tan.x, tan.y) || 1;
      // Normal perpendicular à direita da direção da caminhada
      const nx = tan.y / len;
      const ny = -tan.x / len;

      const side: 1 | -1 = (i + segmentIndex) % 2 === 0 ? -1 : 1;
      const x = pt.x + nx * LATERAL_STRIDE * side;
      const y = pt.y + ny * LATERAL_STRIDE * side;

      // Footprint local aponta para +Y (baixo); ajusta ângulo pela tangente
      const angleDeg = (Math.atan2(tan.y, tan.x) * 180) / Math.PI - 90;

      return { x, y, angleDeg, side, key: `${segmentIndex}-${i}` };
    });

    return { curvePath: d, footprints: steps };
  }, [fromOffset, toOffset, segmentIndex]);

  return (
    <View style={styles.container} pointerEvents="none">
      <Svg width={SVG_WIDTH} height={SVG_HEIGHT} viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}>
        {/* Guia tracejada ultra-suave acompanhando a curva em S */}
        <Path
          d={curvePath}
          fill="none"
          stroke={color}
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeDasharray="3 7"
          opacity={isCompleted ? 0.42 : 0.34}
        />

        {/* Pegadas alternadas ao longo da curva */}
        {footprints.map((fp) => (
          <G
            key={fp.key}
            transform={`translate(${fp.x.toFixed(1)}, ${fp.y.toFixed(1)}) rotate(${fp.angleDeg.toFixed(1)}) scale(${(fp.side * FOOTPRINT_SCALE).toFixed(2)}, ${FOOTPRINT_SCALE})`}
            opacity={isCompleted ? 0.96 : 0.88}
          >
            {/* Sola orgânica com leve arco interno */}
            <Path
              d="M -2.1 -4.7 C -2.7 -2.7 -1.7 -0.6 -2.3 1.5 C -2.7 3.1 -1.1 4.0 0.5 3.7 C 2.3 3.4 3.0 1.9 2.5 0.2 C 2.0 -1.5 1.7 -3.1 1.5 -4.7 C 1.2 -6.3 -1.5 -6.4 -2.1 -4.7 Z"
              fill={color}
            />
            {/* 5 dedos delicados acompanhando a curvatura do pé */}
            <Ellipse cx={-1.95} cy={5.6} rx={1.1} ry={1.3} fill={color} />
            <Ellipse cx={-0.3} cy={5.8} rx={0.78} ry={1.0} fill={color} />
            <Ellipse cx={0.95} cy={5.4} rx={0.7} ry={0.88} fill={color} />
            <Ellipse cx={2.0} cy={4.75} rx={0.62} ry={0.78} fill={color} />
            <Ellipse cx={2.85} cy={3.9} rx={0.54} ry={0.68} fill={color} />
          </G>
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 2,
  },
});
