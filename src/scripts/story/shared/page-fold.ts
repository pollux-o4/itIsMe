// The geometry of a page turned by its bottom outer corner about a spine on its left edge, as CSS transforms.
// No DOM here: page-leaf.ts samples these into keyframes. The flat page is only clipped along the fold, never
// transformed: on a fractional device scale (125%) a transformed layer is resampled, so its text would blur the moment a
// turn starts and sharpen as it lands, which reads as a jolt. Only the back and the shadows, which carry no text, move.
//
// The corner swings over in a shallow arc; the fold is the line the paper bends along, halfway between where the corner
// was and where it is. The part on the spine side stays a page (clipped along the fold); the part past the fold is
// reflected over it and shows the back. One page is one motion: only the fold moves it, so it never reads as two sheets.

type M2 = number[]; // CSS matrix(): x' = a x + c y + e, y' = b x + d y + f
const mul = (m: M2, n: M2): M2 => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const inv = (m: M2): M2 => {
  const det = m[0] * m[3] - m[1] * m[2];
  const a = m[3] / det, b = -m[1] / det, c = -m[2] / det, d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
};
const tr = (x: number, y: number): M2 => [1, 0, 0, 1, x, y];
const rot = (r: number): M2 => [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0];
const round = (v: number, k: number) => Math.round(v * k) / k;
// Full precision: the clip box sits thousands of px from the page, and the box and its inverse must cancel exactly, or
// the compositor resamples the flat page and its text blurs (rounding to even 7 decimals left 1/1000 px and a visible blur).
export const css2 = (m: M2) => `matrix(${m.join(',')})`;
/** A 100×100 box stretched to w×h at (x, y), then placed by m. */
const box = (m: M2, x: number, y: number, w: number, h: number) => mul(m, [w / 100, 0, 0, h / 100, x, y]);

export interface FoldFrame {
  opacity: number; // the turned page fades as it settles past the spine, where no page lies beneath it
  front: string; // the spine side of the fold, still the page: a clip-path, so the page itself never moves or resamples
  unclip: string; // undoes the back's fold box, so the folded part is drawn from page coordinates
  back: string; verso: string; // the folded part, standing up about the fold and showing the page's back
  crease: string; creaseOpacity: number; // shade and highlight along the bend, on the back
  cast: string; castOpacity: number; // the folded part's shadow on the rest of its page
  under: string; underOpacity: number; // the leaf's shadow on the page it uncovers
}

/** The side of the box that clips a W×H leaf along any of its folds. */
export const foldReach = (W: number, H: number) => Math.ceil(3 * (2 * W + H));

/** The reader's eye over a W×H leaf, as a transform prefix in page coordinates. Only the folded part stands in 3D; the
 *  flat page keeps a 2D transform, so it is drawn pixel for pixel as it was at rest. */
const eye = (W: number, H: number) => {
  const x = W / 2, y = H * 0.45;
  return `translate(${x}px,${y}px) perspective(${Math.round(3 * Math.max(H, 1.4 * W))}px) translate(${-x}px,${-y}px)`;
};

/** A W×H leaf t (0..1) of the way over. */
export function foldAt(t: number, W: number, H: number): FoldFrame {
  const L = foldReach(W, H);
  const lift = Math.sin(Math.PI * t);
  // The corner rises less on a wide page, so the fold leans rather than peels.
  const rise = 0.3 * W * Math.min(1, H / W) * lift;
  let px = W - 2 * W * t, py = H - rise;
  // Paper does not stretch: the corner stays within a page's width of the spine's foot and a diagonal of its head.
  let dx = px, dy = py - H, r = Math.hypot(dx, dy);
  if (r > W) { px = (dx * W) / r; py = H + (dy * W) / r; }
  const D = Math.hypot(W, H);
  dx = px; dy = py; r = Math.hypot(dx, dy);
  if (r > D) { px = (dx * D) / r; py = (dy * D) / r; }

  let nx = W - px, ny = H - py;
  const len = Math.hypot(nx, ny) || 1e-6;
  nx /= len; ny /= len;
  const phi = Math.atan2(ny, nx);
  const mx = (W + px) / 2, my = (H + py) / 2;
  const frame = mul(tr(mx, my), rot(phi));
  const clip = mul(frame, tr(-L, -L / 2));
  // Reflect across the fold and read from behind: the two mirrorings make a rotation by 2φ.
  const c2 = Math.cos(2 * phi), s2 = Math.sin(2 * phi);
  const qx = W - mx, qy = -my;
  const back: M2 = [c2, s2, -s2, c2, mx - c2 * qx - s2 * qy, my - s2 * qx + c2 * qy];
  const depth = len / 2;

  // The folded part stands up off the page, most in the middle of the turn.
  const air = 0.6 * Math.pow(lift, 0.85);
  const fold = css2(clip);
  const sh = Math.sin(air);
  const cw = Math.max(1, Math.min(depth, W * 0.5));
  const uw = Math.max(1, Math.min(depth * 0.9, W * 0.4) * (0.3 + 0.7 * lift));
  return {
    // The leaf is clipped at the spine (slides.css), so the page sweeps out of sight by itself; the fade only hides the
    // last two frames, where a semi-transparent sliver would read as a grey ghost on the spine.
    opacity: round(Math.min(1, (1 - t) / 0.03), 1e3),
    front: `polygon(${[[0, 0], [L, 0], [L, L], [0, L]].map(([x, y]) => `${clip[0] * x + clip[2] * y + clip[4]}px ${clip[1] * x + clip[3] * y + clip[5]}px`).join(',')})`,
    unclip: css2(inv(clip)),
    back: `${eye(W, H)} ${fold} translateX(${L}px) rotateY(${round((air * 180) / Math.PI, 1e3)}deg) translateX(${-L}px)`, verso: css2(back),
    crease: css2(mul(inv(back), box(frame, -cw, -D, cw, 2 * D))), creaseOpacity: round(0.35 + 0.65 * lift, 1e3),
    cast: css2(mul(tr(4 + 10 * sh, 6 + 14 * sh), back)), castOpacity: round(0.9 * sh, 1e3),
    under: css2(box(frame, 0, -D, uw, 2 * D)), underOpacity: round(0.25 + 0.75 * lift, 1e3),
  };
}
