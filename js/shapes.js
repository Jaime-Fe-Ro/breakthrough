/* A cube of any number of dimensions, flattened onto the screen. 0 is a dot, 1 a line, 2 a square,
   3 a cube, 4 a tesseract. Returns points in -1..1 and the edges between them. */
export function ncube(n, { turn = 0, grow = 1, deep = 1 } = {}) {   // deep: more is less perspective
  const points = [], edges = [];
  for (let i = 0; i < 1 << n; i++) {
    const p = [0, 0, 0, 0, 0];
    for (let k = 0; k < n; k++) p[k] = (i >> k & 1 ? 1 : -1)*(k === n - 1 ? grow : 1);
    points.push(flatten(p, n, turn, deep));
    for (let k = 0; k < n; k++) if (!(i >> k & 1)) edges.push([i, i | 1 << k]);
  }
  return { points, edges };
}

function spin(p, a, b, angle) {
  const c = Math.cos(angle), s = Math.sin(angle), x = p[a], y = p[b];
  p[a] = x*c - y*s; p[b] = x*s + y*c;
}

function flatten(p, n, turn, deep) {
  if (n >= 5) { spin(p, 0, 4, turn*.7); const s = 3.2*deep/(3.2*deep - p[4]); for (let k = 0; k < 4; k++) p[k] *= s; }
  if (n >= 4) { spin(p, 0, 3, turn); const s = 2.6*deep/(2.6*deep - p[3]); for (let k = 0; k < 3; k++) p[k] *= s; }
  if (n >= 3) { spin(p, 0, 2, n > 3 ? .5 : .55 + Math.sin(turn)*.25); spin(p, 1, 2, .4); }
  const s = n >= 3 ? 4.5/(4.5 - p[2]) : 1;
  const fit = [1, 1, 1, .75, .5, .38][n];
  return [p[0]*s*fit, -p[1]*s*fit];
}
