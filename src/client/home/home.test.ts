import { describe, expect, it } from 'vitest';
import { FIXTURE_TODAY } from '../fixtures/today';
import type { TodayResponse } from '../../shared/types';
import {
  areMarkersOnLand,
  buildContinentData,
  canReachAllRegions,
} from './continent';
import {
  GREENVALE_NODE_COUNT,
  REGIONS,
  REGION_ORDER,
  deriveHeaderState,
  getActiveNodeIndex,
  getCompactSnakePositions,
  getNodeState,
  getRegionById,
  getRegionPathPairs,
  getRegionPopupMessage,
  isRegionUnlocked,
} from './model';

function makeToday(overrides?: {
  dayIndex?: number;
  username?: string | undefined;
  streak?: number;
  rank?: number | undefined;
}): TodayResponse {
  const meBase = { ...FIXTURE_TODAY.me };
  if (overrides && 'username' in overrides) {
    if (overrides.username === undefined) {
      delete meBase.username;
    } else {
      meBase.username = overrides.username;
    }
  }
  if (overrides && overrides.streak !== undefined) {
    meBase.streak = overrides.streak;
  }
  if (overrides && 'rank' in overrides) {
    if (overrides.rank === undefined) {
      delete meBase.rank;
    } else {
      meBase.rank = overrides.rank;
    }
  }

  return {
    ...FIXTURE_TODAY,
    dayIndex: overrides?.dayIndex ?? FIXTURE_TODAY.dayIndex,
    me: meBase,
  };
}

describe('regions & unlock progression', () => {
  it('orders the 5 continent regions with only Greenvale unlocked', () => {
    expect(REGION_ORDER).toEqual([
      'greenvale',
      'frostpeak',
      'emberforge',
      'shadowfen',
      'sunscarDunes',
    ]);
    expect(isRegionUnlocked('greenvale')).toBe(true);
    expect(isRegionUnlocked('frostpeak')).toBe(false);
    expect(isRegionUnlocked('emberforge')).toBe(false);
    expect(isRegionUnlocked('shadowfen')).toBe(false);
    expect(isRegionUnlocked('sunscarDunes')).toBe(false);
  });

  it('builds 4 ordered bridge pairs connecting regions in unlock order', () => {
    const pairs = getRegionPathPairs();
    expect(pairs).toHaveLength(4);
    expect(pairs.map(([a, b]) => `${a.id}->${b.id}`)).toEqual([
      'greenvale->frostpeak',
      'frostpeak->emberforge',
      'emberforge->shadowfen',
      'shadowfen->sunscarDunes',
    ]);
  });

  it('formats the locked popup message referencing the previous region', () => {
    const frostpeak = getRegionById('frostpeak');
    const emberforge = getRegionById('emberforge');
    const shadowfen = getRegionById('shadowfen');
    const sunscar = getRegionById('sunscarDunes');
    expect(frostpeak && getRegionPopupMessage(frostpeak)).toBe(
      'Locked - clear Greenvale to unlock (coming soon)',
    );
    expect(emberforge && getRegionPopupMessage(emberforge)).toBe(
      'Locked - clear Frostpeak to unlock (coming soon)',
    );
    expect(shadowfen && getRegionPopupMessage(shadowfen)).toBe(
      'Locked - clear Emberforge to unlock (coming soon)',
    );
    expect(sunscar && getRegionPopupMessage(sunscar)).toBe(
      'Locked - clear Shadowfen to unlock (coming soon)',
    );
  });

  it('keeps all 5 region markers inside safe continent bounds', () => {
    expect(REGIONS).toHaveLength(5);
    for (const region of REGIONS) {
      expect(region.markerXPct).toBeGreaterThanOrEqual(12);
      expect(region.markerXPct).toBeLessThanOrEqual(88);
      expect(region.markerYPct).toBeGreaterThanOrEqual(12);
      expect(region.markerYPct).toBeLessThanOrEqual(88);
    }
  });
});

describe('continent landmass & connectivity', () => {
  it('places every region marker on dry land', () => {
    const continent = buildContinentData();
    expect(areMarkersOnLand(continent, REGIONS)).toBe(true);
  });

  it('connects Greenvale to every region marker via land or bridge tiles', () => {
    const continent = buildContinentData();
    expect(canReachAllRegions(continent, REGIONS)).toBe(true);
  });

  it('produces deterministic landmass, biomes, rivers, lake, and ocean bands', () => {
    const first = buildContinentData();
    const second = buildContinentData();
    expect(first).toEqual(second);

    const terrains = new Set(first.cells.map((c) => c.terrain));
    expect(terrains.has('land')).toBe(true);
    expect(terrains.has('river')).toBe(true);
    expect(terrains.has('lake')).toBe(true);
    expect(terrains.has('shallowWater')).toBe(true);
    expect(terrains.has('coastalBlue')).toBe(true);
    expect(terrains.has('midOcean')).toBe(true);
    expect(terrains.has('deepOcean')).toBe(true);

    const features = new Set(first.cells.map((c) => c.feature));
    expect(features.has('beach')).toBe(true);
    expect(features.has('mountain')).toBe(true);
    expect(features.has('forest')).toBe(true);
  });
});

describe('getActiveNodeIndex & getNodeState', () => {
  it('maps days 1..20 directly and wraps > 20 modulo 20', () => {
    expect(getActiveNodeIndex(1)).toBe(1);
    expect(getActiveNodeIndex(13)).toBe(13);
    expect(getActiveNodeIndex(20)).toBe(20);
    expect(getActiveNodeIndex(21)).toBe(1);
    expect(getActiveNodeIndex(25)).toBe(5);
    expect(getActiveNodeIndex(0)).toBe(1);
    expect(getActiveNodeIndex(Number.NaN)).toBe(1);
  });

  it('marks nodes before active as visited, active as today, and later as future', () => {
    expect(getNodeState(1, 5)).toBe('visited');
    expect(getNodeState(4, 5)).toBe('visited');
    expect(getNodeState(5, 5)).toBe('today');
    expect(getNodeState(6, 5)).toBe('future');
    expect(getNodeState(20, 5)).toBe('future');
  });
});

describe('getCompactSnakePositions', () => {
  it('returns 20 ordered nodes inside bounds with no overlaps', () => {
    const nodes = getCompactSnakePositions();
    expect(nodes).toHaveLength(GREENVALE_NODE_COUNT);

    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      expect(a?.index).toBe(i + 1);
      expect(a?.xPct).toBeGreaterThanOrEqual(10);
      expect(a?.xPct).toBeLessThanOrEqual(90);
      expect(a?.yPct).toBeGreaterThanOrEqual(12);
      expect(a?.yPct).toBeLessThanOrEqual(88);

      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        if (!a || !b) continue;
        const dx = Math.abs(a.xPct - b.xPct);
        const dy = Math.abs(a.yPct - b.yPct);
        // At 336x280 stage, 17% X (~57px) or 20% Y (~56px) guarantees zero node overlap.
        expect(dx >= 17 || dy >= 20).toBe(true);
      }
    }
  });
});

describe('deriveHeaderState', () => {
  it('shows Guest when logged out and formats username when logged in', () => {
    const guest = deriveHeaderState(makeToday({ username: undefined }));
    expect(guest.isGuest).toBe(true);
    expect(guest.displayName).toBe('Guest');

    const user = deriveHeaderState(makeToday({ username: 'castle_keeper' }));
    expect(user.isGuest).toBe(false);
    expect(user.displayName).toBe('u/castle_keeper');
  });

  it('hides level badge when undefined and clamps progress when present', () => {
    expect(deriveHeaderState(makeToday()).levelBadge).toBeNull();
    expect(deriveHeaderState(makeToday(), { level: 7, progressPct: 140 }).levelBadge).toEqual({
      level: 7,
      progressPct: 100,
    });
  });

  it('shows streak only when >= 1 and highlights when >= 2', () => {
    expect(deriveHeaderState(makeToday({ streak: 0 })).showStreak).toBe(false);
    const one = deriveHeaderState(makeToday({ streak: 1 }));
    expect(one.showStreak).toBe(true);
    expect(one.streakHighlighted).toBe(false);
    const seven = deriveHeaderState(makeToday({ streak: 7 }));
    expect(seven.showStreak).toBe(true);
    expect(seven.streakHighlighted).toBe(true);
  });

  it('formats rank only when present and always formats Day N', () => {
    const noRank = deriveHeaderState(makeToday({ dayIndex: 13, rank: undefined }));
    expect(noRank.rankLabel).toBeNull();
    expect(noRank.dayLabel).toBe('Day 13');
    expect(deriveHeaderState(makeToday({ dayIndex: 25, rank: 4 })).rankLabel).toBe('#4');
  });
});
