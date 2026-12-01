import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

/** A QR code drawn on the device (no server needed), always dark on white so any phone camera reads it. */
export function QrCode({ value, size = 200, label }: { value: string; size?: number; label?: string }) {
  const [xml, setXml] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    QRCode.toString(value, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0b1f1a', light: '#ffffff' } }).then(
      (x) => live && setXml(x),
      () => live && setXml(null),
    );
    return () => {
      live = false;
    };
  }, [value]);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label ?? `QR code for ${value}`} style={{ backgroundColor: '#ffffff', padding: 8, borderRadius: 12, width: size + 16, height: size + 16 }}>
      {xml ? <SvgXml xml={xml} width={size} height={size} /> : null}
    </View>
  );
}
