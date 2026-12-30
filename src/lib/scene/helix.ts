// Both renderers use the same pitch and begin at the near crossing.
export const turns = 7, basesPerTurn = 14, helixRadius = 33.5;
export const pairs = turns * basesPerTurn;

// Break between adjacent pairs on the visible front branch. The signed
// taper moves both halves independently and stays continuous at s = 0/1.
export const cut = (pairs - 6.5) / pairs;
export function recoil(s: number, bank: number) {
  const delta = s - cut - Math.round(s - cut);
  const x = Math.min(1, Math.abs(delta) / .093);
  return (delta === 0 ? bank : Math.sign(delta)) * (1 - x * x * (3 - 2 * x));
}

// Invert arc length so that consecutive base pairs are evenly spaced,
// including the two tight bends. The final sample closes the loop.
export function arcSamples(steps: number, curve: (u: number) => { x: number; y: number; z: number }) {
  const lengths = [0], samples = steps * 4;
  let last = curve(.25);
  for (let i = 1; i <= samples; i++) {
    const next = curve(.25 + i / samples);
    lengths.push(lengths[i - 1] + Math.hypot(next.x - last.x, next.y - last.y, next.z - last.z));
    last = next;
  }
  const length = lengths[samples];
  let j = 1;
  const params = Array.from({ length: steps + 1 }, (_, i) => {
    const d = i / steps * length;
    while (j < samples && lengths[j] < d) ++j;
    return .25 + (j - (lengths[j] - d) / (lengths[j] - lengths[j - 1])) / samples;
  });
  return { length, params };
}
