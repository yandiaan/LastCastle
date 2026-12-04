export type Tile = Readonly<{ x: number; y: number }>;

export const MAP_WIDTH = 9;
export const MAP_HEIGHT = 16;
export const TILE_SIZE_PX = 16;
export const MILLI_TILES_PER_TILE = 1000;

/** Ordered tile centers from the north entry to the castle, 31 tiles apart along the path. */
export const PATH_WAYPOINTS: readonly Tile[] = [
  { x: 4, y: 0 },
  { x: 4, y: 2 },
  { x: 1, y: 2 },
  { x: 1, y: 5 },
  { x: 7, y: 5 },
  { x: 7, y: 8 },
  { x: 3, y: 8 },
  { x: 3, y: 11 },
  { x: 5, y: 11 },
  { x: 5, y: 13 },
  { x: 4, y: 13 },
  { x: 4, y: 15 },
];

/** Array indexes are the slot IDs used by build and fusion commands. */
export const BUILD_SLOTS: readonly Tile[] = [
  { x: 3, y: 3 }, { x: 4, y: 3 },
  { x: 2, y: 6 }, { x: 3, y: 6 },
  { x: 5, y: 7 }, { x: 6, y: 7 },
  { x: 3, y: 12 }, { x: 4, y: 12 },
];

export const SLOT_ADJACENCY: readonly (readonly number[])[] = [
  [1], [0], [3], [2], [5], [4], [7], [6],
];
