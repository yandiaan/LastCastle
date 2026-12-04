import { BUILD_SLOTS, MILLI_TILES_PER_TILE, PATH_WAYPOINTS } from '../content/map';
import type { SlotIndex } from '../types';

export type MilliPosition = Readonly<{ x: number; y: number }>;

type PathSegment = Readonly<{
  startX: number;
  startY: number;
  dx: number; // -1, 0, or 1
  dy: number; // -1, 0, or 1
  length: number;
  startProgress: number;
  endProgress: number;
}>;

const tileCenterMilli = (tileCoord: number): number =>
  tileCoord * MILLI_TILES_PER_TILE + Math.floor(MILLI_TILES_PER_TILE / 2);

const buildSegments = (): { segments: readonly PathSegment[]; totalLength: number } => {
  const segments: PathSegment[] = [];
  let accum = 0;

  for (let i = 0; i < PATH_WAYPOINTS.length - 1; i += 1) {
    const a = PATH_WAYPOINTS[i];
    const b = PATH_WAYPOINTS[i + 1];
    if (!a || !b) continue;

    const startX = tileCenterMilli(a.x);
    const startY = tileCenterMilli(a.y);
    const endX = tileCenterMilli(b.x);
    const endY = tileCenterMilli(b.y);
    const diffX = endX - startX;
    const diffY = endY - startY;
    const length = Math.abs(diffX) + Math.abs(diffY);
    const dx = Math.sign(diffX);
    const dy = Math.sign(diffY);

    segments.push({
      startX,
      startY,
      dx,
      dy,
      length,
      startProgress: accum,
      endProgress: accum + length,
    });
    accum += length;
  }

  return { segments, totalLength: accum };
};

const BUILT_PATH = buildSegments();

export const TOTAL_PATH_LENGTH = BUILT_PATH.totalLength;
export const PATH_SEGMENTS = BUILT_PATH.segments;

const FIRST_WAYPOINT = PATH_WAYPOINTS[0];
const LAST_WAYPOINT = PATH_WAYPOINTS[PATH_WAYPOINTS.length - 1];

export const PATH_START_POS: MilliPosition = FIRST_WAYPOINT
  ? { x: tileCenterMilli(FIRST_WAYPOINT.x), y: tileCenterMilli(FIRST_WAYPOINT.y) }
  : { x: 0, y: 0 };

export const CASTLE_POS: MilliPosition = LAST_WAYPOINT
  ? { x: tileCenterMilli(LAST_WAYPOINT.x), y: tileCenterMilli(LAST_WAYPOINT.y) }
  : { x: 0, y: 0 };

const SLOT_POSITIONS: readonly MilliPosition[] = BUILD_SLOTS.map((tile) => ({
  x: tileCenterMilli(tile.x),
  y: tileCenterMilli(tile.y),
}));

export const slotPosition = (slot: SlotIndex): MilliPosition =>
  SLOT_POSITIONS[slot] ?? { x: 0, y: 0 };

/** Converts path progress in milli-tiles [0, TOTAL_PATH_LENGTH] to (x, y) milli-tiles. */
export const positionAtProgress = (progress: number): MilliPosition => {
  if (progress <= 0) return PATH_START_POS;
  if (progress >= TOTAL_PATH_LENGTH) return CASTLE_POS;

  for (const seg of PATH_SEGMENTS) {
    if (progress <= seg.endProgress) {
      const offset = progress - seg.startProgress;
      return {
        x: seg.startX + seg.dx * offset,
        y: seg.startY + seg.dy * offset,
      };
    }
  }

  return CASTLE_POS;
};
