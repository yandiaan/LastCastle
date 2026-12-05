// LAST CASTLE — Pure, deterministic state & layout helpers for the 8-bit Home Hub.
import type { TodayResponse } from '../../shared/types';

export const GREENVALE_NODE_COUNT = 20;

export type HomeLevel = {
  level: number;
  progressPct: number;
};

export type NodeState = 'visited' | 'today' | 'future';

export type HeaderLevelDisplay = {
  level: number;
  progressPct: number;
};

export type HeaderDisplayState = {
  displayName: string;
  isGuest: boolean;
  showStreak: boolean;
  streakHighlighted: boolean;
  streakCount: number;
  rankLabel: string | null;
  dayLabel: string;
  levelBadge: HeaderLevelDisplay | null;
};

export type RegionId = 'greenvale' | 'frostpeak' | 'emberforge' | 'shadowfen' | 'sunscarDunes';

export type RegionBiome = 'meadow' | 'snow' | 'volcano' | 'swamp' | 'desert';

export type RegionMeta = {
  id: RegionId;
  name: string;
  biome: RegionBiome;
  unlocked: boolean;
  previousRegionName: string | null;
  markerXPct: number;
  markerYPct: number;
};

/** Canonical progression order across the 5 continent regions. */
export const REGION_ORDER: readonly RegionId[] = [
  'greenvale',
  'frostpeak',
  'emberforge',
  'shadowfen',
  'sunscarDunes',
];

export const REGIONS: readonly RegionMeta[] = [
  {
    id: 'greenvale',
    name: 'Greenvale',
    biome: 'meadow',
    unlocked: true,
    previousRegionName: null,
    markerXPct: 48,
    markerYPct: 53,
  },
  {
    id: 'frostpeak',
    name: 'Frostpeak',
    biome: 'snow',
    unlocked: false,
    previousRegionName: 'Greenvale',
    markerXPct: 48,
    markerYPct: 17,
  },
  {
    id: 'emberforge',
    name: 'Emberforge',
    biome: 'volcano',
    unlocked: false,
    previousRegionName: 'Frostpeak',
    markerXPct: 78,
    markerYPct: 44,
  },
  {
    id: 'shadowfen',
    name: 'Shadowfen',
    biome: 'swamp',
    unlocked: false,
    previousRegionName: 'Emberforge',
    markerXPct: 22,
    markerYPct: 48,
  },
  {
    id: 'sunscarDunes',
    name: 'Sunscar Dunes',
    biome: 'desert',
    unlocked: false,
    previousRegionName: 'Shadowfen',
    markerXPct: 55,
    markerYPct: 81,
  },
];

export type MapNodePosition = {
  index: number;
  xPct: number;
  yPct: number;
};

function safeInt(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.trunc(value);
}

export function getRegionById(id: RegionId): RegionMeta | undefined {
  return REGIONS.find((region) => region.id === id);
}

export function isRegionUnlocked(id: RegionId): boolean {
  return getRegionById(id)?.unlocked ?? false;
}

export function getRegionPopupMessage(region: RegionMeta): string {
  if (region.unlocked || region.previousRegionName === null) {
    return region.name;
  }
  return `Locked - clear ${region.previousRegionName} to unlock (coming soon)`;
}

/** Ordered `[from, to]` pairs for dotted bridges connecting the 5 continent regions. */
export function getRegionPathPairs(): ReadonlyArray<readonly [RegionMeta, RegionMeta]> {
  const pairs: Array<readonly [RegionMeta, RegionMeta]> = [];
  for (let i = 0; i < REGION_ORDER.length - 1; i++) {
    const fromId = REGION_ORDER[i];
    const toId = REGION_ORDER[i + 1];
    if (fromId === undefined || toId === undefined) continue;
    const from = getRegionById(fromId);
    const to = getRegionById(toId);
    if (from && to) {
      pairs.push([from, to]);
    }
  }
  return pairs;
}

/**
 * Maps a 1-based `dayIndex` onto the 20-node region trail (`((dayIndex - 1) % 20) + 1`).
 */
export function getActiveNodeIndex(dayIndex: number): number {
  const safeDay = Math.max(1, safeInt(dayIndex, 1));
  return ((safeDay - 1) % GREENVALE_NODE_COUNT) + 1;
}

export function getNodeState(nodeIndex: number, activeNodeIndex: number): NodeState {
  if (nodeIndex < activeNodeIndex) return 'visited';
  if (nodeIndex === activeNodeIndex) return 'today';
  return 'future';
}

export function deriveHeaderState(
  today: TodayResponse,
  level?: HomeLevel,
): HeaderDisplayState {
  const rawName = typeof today.me.username === 'string' ? today.me.username.trim() : '';
  const isGuest = rawName.length === 0;
  const displayName = isGuest ? 'Guest' : `u/${rawName}`;

  const streakCount = Math.max(0, safeInt(today.me.streak, 0));
  const showStreak = streakCount >= 1;
  const streakHighlighted = streakCount >= 2;

  const rawRank = today.me.rank;
  const rankLabel =
    typeof rawRank === 'number' && Number.isFinite(rawRank) && rawRank >= 1
      ? `#${Math.trunc(rawRank)}`
      : null;

  const safeDay = Math.max(1, safeInt(today.dayIndex, 1));
  const dayLabel = `Day ${safeDay}`;

  const levelBadge =
    level !== undefined
      ? {
          level: Math.max(1, safeInt(level.level, 1)),
          progressPct: Math.max(
            0,
            Math.min(100, Math.round(Number.isFinite(level.progressPct) ? level.progressPct : 0)),
          ),
        }
      : null;

  return {
    displayName,
    isGuest,
    showStreak,
    streakHighlighted,
    streakCount,
    rankLabel,
    dayLabel,
    levelBadge,
  };
}

/**
 * Computes a compact 4-row x 5-col serpentine layout for Day 1..20
 * that fits on a single screen without scrolling.
 * Day 1 starts bottom-left and winds up to Day 20 at top-left, aiming toward Frostpeak.
 */
export function getCompactSnakePositions(): readonly MapNodePosition[] {
  const cols = 5;
  const rows = 4;
  const xCols = [13, 31.5, 50, 68.5, 87] as const;
  const yRows = [84, 62, 40, 18] as const;

  const positions: MapNodePosition[] = [];
  for (let i = 0; i < GREENVALE_NODE_COUNT; i++) {
    const row = Math.floor(i / cols);
    const colInRow = i % cols;
    const col = row % 2 === 0 ? colInRow : cols - 1 - colInRow;
    const xPct = xCols[col] ?? 50;
    const yPct = yRows[Math.min(rows - 1, row)] ?? 50;
    positions.push({ index: i + 1, xPct, yPct });
  }
  return positions;
}
