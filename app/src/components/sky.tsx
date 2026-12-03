import { StyleSheet } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

/** A soft sky behind a full screen: glow rising from the bottom into a deep top. */
export function Sky({ colors }: { colors: [string, string, string] }) {
  const [deep, mid, glow] = colors;
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" pointerEvents="none">
      <Defs>
        <RadialGradient id="sky" cx="50%" cy="110%" rx="120%" ry="80%" fx="50%" fy="110%">
          <Stop offset="0" stopColor={glow} />
          <Stop offset="0.45" stopColor={mid} />
          <Stop offset="1" stopColor={deep} />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill="url(#sky)" />
    </Svg>
  );
}
