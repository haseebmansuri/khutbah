import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';

/** Eight-pointed star lattice, the classic girih motif, as a soft backdrop. */
export function Pattern({ color, opacity = 0.14, size = 56, style }: { color: string; opacity?: number; size?: number; style?: StyleProp<ViewStyle> }) {
  const h = size / 2;
  const q = size / 4;
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><defs><pattern id="g" width="${size}" height="${size}" patternUnits="userSpaceOnUse"><g fill="none" stroke="${color}" stroke-width="1" opacity="${opacity}"><rect x="${q}" y="${q}" width="${h}" height="${h}"/><rect x="${q}" y="${q}" width="${h}" height="${h}" transform="rotate(45 ${h} ${h})"/><circle cx="${h}" cy="${h}" r="${size / 9}"/><path d="M0 0L${q} ${q}M${size} 0L${size - q} ${q}M0 ${size}L${q} ${size - q}M${size} ${size}L${size - q} ${size - q}"/></g></pattern></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <SvgXml xml={xml} width="100%" height="100%" />
    </View>
  );
}

/** Mihrab arch outline, used as a frame on the home hero. */
export function Arch({ color, width = 120, height = 150, opacity = 0.5 }: { color: string; width?: number; height?: number; opacity?: number }) {
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 150" width="${width}" height="${height}"><g fill="none" stroke="${color}" opacity="${opacity}" stroke-width="1.4"><path d="M8 150V62C8 34 34 14 60 2C86 14 112 34 112 62V150"/><path d="M20 150V66C20 44 40 28 60 18C80 28 100 44 100 66V150"/><circle cx="60" cy="56" r="7"/></g></svg>`;
  return <SvgXml xml={xml} width={width} height={height} />;
}

/** Small eight-pointed star, used as an ornament and for verse numbers. */
export function Star({ color, size = 28, children }: { color: string; size?: number; children?: React.ReactNode }) {
  const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="${size}" height="${size}"><g fill="none" stroke="${color}" stroke-width="1.6"><rect x="8" y="8" width="24" height="24"/><rect x="8" y="8" width="24" height="24" transform="rotate(45 20 20)"/></g></svg>`;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={StyleSheet.absoluteFill}>
        <SvgXml xml={xml} width={size} height={size} />
      </View>
      {children}
    </View>
  );
}
