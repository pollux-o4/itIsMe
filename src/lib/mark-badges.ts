// Where each figure mark's number sits (SPEC 2.11): in the margin beside the picture, on the picture edge
// nearest the mark and level with the mark's centre along that edge, so it covers no part of the picture
// and reads as belonging to that mark. When that spot is taken, the next nearest edge; failing all, the nearest.

export interface Mark { x: number; y: number; w: number; h: number }
export type BadgeSide = 'left' | 'right' | 'top' | 'bottom';

/** The badge (case.css --badge) as a share of the narrowest frame it is drawn on (~240px on a 320px phone). */
export const BADGE_SPAN = 20 / 240;

/** Gaps from the mark to each picture edge, in picture-width units. */
export const edgeGaps = (mark: Mark, ratio: number): Record<BadgeSide, number> => ({
  left: mark.x,
  right: 1 - mark.x - mark.w,
  top: mark.y / ratio,
  bottom: (1 - mark.y - mark.h) / ratio,
});

/** Decided in picture-width units, so numbers apart on the narrowest frame stay apart when it grows. */
export function badgeSides(marks: readonly Mark[], ratio: number): BadgeSide[] {
  const used: Record<BadgeSide, number[]> = { left: [], right: [], top: [], bottom: [] };
  return marks.map(mark => {
    const along: Record<BadgeSide, number> = {
      left: (mark.y + mark.h / 2) / ratio, right: (mark.y + mark.h / 2) / ratio,
      top: mark.x + mark.w / 2, bottom: mark.x + mark.w / 2,
    };
    const gaps = edgeGaps(mark, ratio);
    const order = (Object.keys(gaps) as BadgeSide[]).sort((a, b) => gaps[a] - gaps[b]);
    const side = order.find(s => used[s].every(other => Math.abs(other - along[s]) >= BADGE_SPAN)) ?? order[0];
    used[side].push(along[side]);
    return side;
  });
}
