// The evolution tree: 40 nodes, one connected web around the probe. You take a node that touches one you own.
// Small nodes are passive and change numbers in rules.js. Large ones change what the probe does; game.js, strike.js and powers.js ask for them by id.
import { T, POWERS } from './rules.js';

// mod: what a small node does to a rule. '*1.2' multiplies, '+1' adds. A dot reaches into a group; POWERS.x.cost is a power's price
const DOMAINS = [
  { name: 'Propulsion', a: ['Field lines', 'Fly 20% faster between strikes', { cruise: '*1.2' }],
    b: ['Loose grip', 'Containment falls off 30% faster', { release: '*1.3' }], c: ['Far sight', 'Strike targets 25% farther away', { strikeReach: '*1.25' }],
    P: ['slip', 'Slip', 'Pass through a target without touching it. Shield walls, mines and tethers do not exist for you, and you come out behind.'],
    M: ['snap', 'Vector snap', 'Turn all momentum to where you look, at once. Breaks a lance lock.'],
    d: ['Thin trace', 'Slip costs 3 less energy and takes 10 more containment off', { 'POWERS.slip.cost': '-3', slipFree: '+10' }], e: ['Long dash', 'Dash 40% farther', { dash: '*1.4' }],
    Z: ['deep', 'Deep strike', 'You strike at 39,600 m/s. Enough for an intact shield.'] },
  { name: 'Material', a: ['Dense core', 'Structures take a quarter less of your speed', { toll: '~.75' }],
    b: ['Hard edge', 'Hit structures 15% harder', { mass: '*1.15' }], c: ['Broad front', 'A strike hits ships 15% farther to each side', { strikeShock: '*1.15' }],
    P: ['mass', 'Mass', 'Become four times as heavy for one target. It breaks stations and opens a wide path, but takes most of your speed.'],
    M: ['chain', 'Momentum transfer', 'Every ship you ram takes its neighbours with it.'],
    d: ['Quick return', 'Mass costs 4 less energy and leaves you half your speed', { 'POWERS.mass.cost': '-4', massToll: '+.15' }], e: ['Smooth surface', 'Rounds take 30% less energy and hold you 30% less', { slugDrain: '*.7', slugHold: '*.7' }],
    Z: ['skin', 'Strong-force skin', 'Rounds no longer cost energy. Plating and shield walls no longer stop you.'] },
  { name: 'Physics', a: ['Vacuum tap', 'Energy returns 15% faster', { regen: '*1.15' }],
    b: ['Deep field', 'Gravity pulse reaches 25% farther', { pulseR: '*1.25' }], c: ['Resonance', 'Gravity pulse costs 6 less energy', { pulseCost: '-6' }],
    P: ['well', 'Gravity well', 'Leave a singularity in a target. It drags every fleet within nine kilometres together, then collapses.'],
    M: ['wake', 'Gravity wake', 'What you pass tears nearby ships out of formation.'],
    d: ['Steeper well', 'Gravity well reaches 25% farther', { wellR: '*1.25' }], e: ['Second reservoir', 'Hold 20 more energy', { energy: '+20' }],
    Z: ['crush', 'Singular pulse', 'The pulse crushes everything close instead of pushing it.'] },
  { name: 'Cognition', a: ['Slow second', 'One more second to think in every strike', { focus: '+1' }],
    b: ['Clean line', 'Each target costs 1 less energy', { strikeCost: '-1' }], c: ['Quick read', 'Scans cost half the energy', { scanCost: '*.5' }],
    P: ['recur', 'Recursion', 'Cut four formations in one strike and the next strike needs no energy for its targets.'],
    M: ['multi', 'Parallel thought', 'Three more targets in every strike.'],
    d: ['Short loop', 'Recursion needs only three formations', { recur: '-1' }], e: ['Known flaws', 'Analyzed structures take 20% more damage', { analyzedMul: '*1.2' }],
    Z: ['insight', 'Structural insight', 'Every target is analyzed on sight. Weak points take double.'] },
  { name: 'Influence', a: ['Hard to hold', 'Tethers hold you 20% less', { tetherHold: '*.8' }],
    b: ['Lasting thought', 'Turned formations fight for you 10 seconds longer', { turnTime: '+10' }], c: ['Lingering fear', 'Frightened formations recover 40% slower', { 'nerve.mend': '*.6' }],
    P: ['turn', 'Turn', 'Pass through a formation and leave a thought in it. It fights its own side for 30 seconds.'],
    M: ['dread', 'Dread', 'Every strike frightens those who see it twice as much. Whole wings break before you reach them.', { 'nerve.seen': '*2' }],
    d: ['Soft voice', 'Turn costs 4 less energy', { 'POWERS.turn.cost': '-4' }], e: ['Second guess', 'The lance needs 25% longer to charge', { lanceCharge: '*1.25' }],
    Z: ['echo', 'False echo', 'The pulse leaves an echo. For 9 seconds they fight that instead.'] }
];
// Where each slot sits: degrees from the middle of its domain, distance from the probe
const SLOT = { a: [0, 78], b: [-17, 138], c: [17, 138], P: [-19, 212], M: [19, 212], d: [-21, 286], e: [21, 286], Z: [0, 330] };

export const NODES = [], AREAS = [];
DOMAINS.forEach((D, i) => {
  const mid = i * 72 - 90, id = s => 'PMZ'.includes(s) ? D[s][0] : 'abcde'.includes(s) ? D.name.slice(0, 3).toLowerCase() + '-' + s : s, prev = DOMAINS[(i + 4) % 5];
  AREAS.push({ name: D.name, mid });
  for (const s in SLOT) {
    const big = 'PMZ'.includes(s), w = (mid + SLOT[s][0]) * Math.PI / 180, r = SLOT[s][1], n = big ? { id: D[s][0], name: D[s][1], text: D[s][2], mod: D[s][3] } : { id: id(s), name: D[s][0], text: D[s][1], mod: D[s][2] };
    NODES.push(Object.assign(n, { domain: D.name, kind: POWERS[n.id] ? 'power' : big ? 'major' : 'minor', x: Math.cos(w) * r, y: Math.sin(w) * r, links: { a: ['core'], b: [id('a')], c: [id('a')], P: [id('b')], M: [id('c')], d: [id('P'), prev.name.slice(0, 3).toLowerCase() + '-e'], e: [id('M')], Z: [id('d'), id('e')] }[s] }));
  }
});
const byId = new Map(NODES.map(n => [n.id, n])); export const node = id => byId.get(id);
for (const n of NODES) for (const l of n.links) if (l !== 'core' && !byId.get(l).links.includes(n.id)) byId.get(l).links.push(n.id); // links go both ways

// The shortest way from what is owned to a node: the ids still to take, in order. Empty if it is owned
export function path(owned, id) {
  if (owned[id]) return []; const from = new Map(), queue = [];
  for (const n of NODES) if (!owned[n.id] && n.links.some(l => l === 'core' || owned[l])) { from.set(n.id, null); queue.push(n.id); }
  for (let i = 0; i < queue.length; i++) { const c = queue[i]; if (c === id) { const p = []; for (let k = c; k; k = from.get(k)) p.unshift(k); return p; } for (const l of byId.get(c).links) if (l !== 'core' && !owned[l] && !from.has(l)) { from.set(l, c); queue.push(l); } }
  return [];
}

// Passive effects: the rules always start from their original values, so taking nodes back is exact
const base = structuredClone(T), prices = structuredClone(POWERS);
export function apply(owned) {
  const put = (to, was) => { for (const k in was) if (was[k] && typeof was[k] === 'object') put(to[k], was[k]); else to[k] = was[k]; }; put(T, base); put(POWERS, prices);
  for (const n of NODES) if (owned[n.id] && n.mod) for (const key in n.mod) {
    const op = n.mod[key], keys = key.split('.'), last = keys.pop(); let o = T; if (keys[0] === 'POWERS') { keys.shift(); o = POWERS; } for (const k of keys) o = o[k];
    if (op[0] === '~') for (const k in o[last]) o[last][k] = 1 - (1 - o[last][k]) * +op.slice(1); else if (op[0] === '*') o[last] *= +op.slice(1); else o[last] += +op;
  }
}
