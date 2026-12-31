// CERAPHIM 0.4 - shared constants. Units: metres, seconds. World origin = planet centre, +Y = north pole.
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z), D = Math.PI / 180;

export const WORLD = {
  planetR: 40000, shieldR: 44000, ringR: 58000,          // the orbital ring lies in the XZ plane
  start: V(-26000, 50000, 168000),
  detect: 128000, bounds: 230000                          // m from the planet centre
};
export const SUN = V(.78, .34, .52).normalize();         // direction TO the sun
export const onRing = (deg, r = WORLD.ringR, y = 0) => V(Math.sin(deg * D) * r, y, Math.cos(deg * D) * r);
const surf = (lat, lon) => V(Math.cos(lat * D) * Math.sin(lon * D), Math.sin(lat * D), Math.cos(lat * D) * Math.cos(lon * D)).multiplyScalar(WORLD.planetR);

// The strategic layout. angle 0 faces the probe's arrival side.
export const LAYOUT = {
  anchors: [-95, -34, 34, 95].map(a => ({ a, at: onRing(a) })),                               // shield anchors, on the ring
  relays: [-66, 0, 66].map((a, i) => ({ a, at: onRing(a, 63000, [13000, -14000, 13000][i]) })), // command relays, off the ring
  citadel: { at: V(0, 61000, 0) },                                                            // above the north pole
  taps: [surf(24, -22), surf(-12, 30), surf(38, 70)].map(at => ({ at }))                      // core taps, on the surface
};

// Colour language. Probe = cold and quiet. Civilization = warm, many, busy. Danger = vermilion.
export const COL = {
  ice: 0xdff4ff, probe: 0x9fdcff, amber: 0xffa24d, ember: 0xff5a24, danger: 0xff3418, gold: 0xffd08a,
  hullLight: 0xa9b0b4, hullMid: 0x6b747a, hullDark: 0x2c343a, stripe: 0xc8542a, magma: 0xff7a2a
};
// ships: size of the defence. pool: how many can be real at once, wrecks included. unit: ships in a normal formation; the rules are tuned to it.
// formations: most at one time
export const QUALITY = {
  low: { ships: 1900, pool: 1900, unit: 47, formations: 72, particles: 1400, bloom: true, planetTex: 1024, dust: 160 },
  high: { ships: 2560, pool: 2560, unit: 64, formations: 72, particles: 3200, bloom: true, planetTex: 2048, dust: 420 }
};
// Mass fleets (issue #17), off by default: opt.mass. So far only makes room; the far ships that will fill it do not exist yet
export const MASS = { pool: 3200, formations: 512 };
export const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

// Which relay feeds each anchor. Any two living relays feed the Citadel.
export const FEED = [0, 1, 1, 2];
