// Compass maths for the qibla screen.

/**
 * Which way the phone points (0-360, clockwise from north) from its earth-frame angles.
 * Held flat or tilted (the usual way to use a qibla compass) that is the top edge;
 * held upright the top points at the sky, so it is the way the back of the phone faces.
 * Each is the device axis projected onto the ground; the flatter one (longer projection) wins.
 * `screen` is the screen's rotation (screen.orientation.angle): in landscape the edge at the top
 * of the screen is a side of the phone, so that axis is turned; the back faces the same way.
 */
export function compassHeading(alpha: number, beta: number, gamma: number, screen = 0) {
  const r = Math.PI / 180;
  const [cX, sX] = [Math.cos(beta * r), Math.sin(beta * r)];
  const [cY, sY] = [Math.cos(gamma * r), Math.sin(gamma * r)];
  const [cZ, sZ] = [Math.cos(alpha * r), Math.sin(alpha * r)];
  // [east, north] of the device's top edge (y axis), its right edge (x axis) and its back (-z axis).
  const y = [-sZ * cX, cZ * cX];
  const x = [cZ * cY - sZ * sX * sY, sZ * cY + cZ * sX * sY];
  // The top of the screen: the y axis turned clockwise (seen from the front) by the screen angle.
  const [sS, cS] = [Math.sin(screen * r), Math.cos(screen * r)];
  const top = [sS * x[0] + cS * y[0], sS * x[1] + cS * y[1]];
  const back = [-cZ * sY - sZ * sX * cY, -sZ * sY + cZ * sX * cY];
  const [e, n] = Math.hypot(top[0], top[1]) >= Math.hypot(back[0], back[1]) ? top : back;
  return ((Math.atan2(e, n) * 180) / Math.PI + 360) % 360;
}

/** The signed turn (-180..180) from angle `from` to angle `to`, the short way round. */
export const shortTurn = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;
