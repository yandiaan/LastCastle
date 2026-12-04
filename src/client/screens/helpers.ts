// Pure, deterministic helpers for expanded-view screens (Briefing, Siege hand-off, Result, Leaderboards).
import { BOSS_IDS, VILLAIN_IDS, isBoss } from '../../shared/content';
import type { SimConfig } from '../../shared/sim';
import {
  CASTLE_MAX_HP,
  type RaidSpec,
  type RaidStats,
  type RunResult,
  type TodayResponse,
  type UnitId,
  type Warlord,
  type WaveSpec,
} from '../../shared/types';

export const HEART_COUNT = 10;

const CANONICAL_UNIT_ORDER: readonly UnitId[] = [...BOSS_IDS, ...VILLAIN_IDS];

export type RaidPreviewItem = {
  unit: UnitId;
  count: number;
  isBoss: boolean;
};

export type NextRunMode = 'tutorial' | 'ranked' | 'practice';

export type RunModeNotice = {
  mode: NextRunMode;
  label: string;
  isWarning: boolean;
};

export type HeartsState = {
  filled: number;
  total: number;
  hp: number;
  maxHp: number;
};

export type ScoreBreakdown = {
  castleHp: number;
  castlePoints: number;
  goldRemaining: number;
  goldPoints: number;
  killedRaidCost: number;
  killPoints: number;
  total: number;
};

function cloneWave(wave: WaveSpec): WaveSpec {
  return {
    units: wave.units.map((spawn) => ({
      unit: spawn.unit,
      traits: [...spawn.traits],
    })),
  };
}

/**
 * Builds a clean SimConfig from TodayResponse without leaking optional `undefined` keys
 * under `exactOptionalPropertyTypes`.
 */
export function buildSimConfig(today: TodayResponse, isTutorial: boolean): SimConfig {
  const [hero0, hero1, hero2, hero3] = today.heroes;
  const base = {
    day: today.day,
    dayIndex: today.dayIndex,
    seed: today.seed,
    heroes: [hero0, hero1, hero2, hero3] satisfies SimConfig['heroes'],
    modifier: today.modifier,
    waves: today.waves.map(cloneWave),
    raid: cloneWave(today.raid),
    isTutorial,
  };

  if (today.warlord !== undefined) {
    return {
      ...base,
      warlord: { ...today.warlord },
    };
  }

  return base;
}

/**
 * Canonical grouping of distinct unit types in `raid.units`.
 * Ordered by roster (bosses first, then villains), never by spawn order (PRD §2.3).
 */
export function summarizeRaidPreview(raid: RaidSpec): RaidPreviewItem[] {
  const counts = new Map<UnitId, number>();
  for (const spawn of raid.units) {
    counts.set(spawn.unit, (counts.get(spawn.unit) ?? 0) + 1);
  }

  const items: RaidPreviewItem[] = [];
  for (const unit of CANONICAL_UNIT_ORDER) {
    const count = counts.get(unit);
    if (count !== undefined && count > 0) {
      items.push({
        unit,
        count,
        isBoss: isBoss(unit),
      });
    }
  }
  return items;
}

export function isLoggedIn(me: TodayResponse['me']): boolean {
  return typeof me.username === 'string' && me.username.trim().length > 0;
}

export function getNextRunMode(me: TodayResponse['me']): NextRunMode {
  if (!isLoggedIn(me)) {
    return 'practice';
  }
  if (!me.tutorialDone) {
    return 'tutorial';
  }
  if (!me.rankedUsed) {
    return 'ranked';
  }
  return 'practice';
}

export function getRunModeNotice(me: TodayResponse['me']): RunModeNotice {
  const mode = getNextRunMode(me);
  if (mode === 'ranked') {
    return {
      mode: 'ranked',
      label: 'This run is RANKED - leaving forfeits it',
      isWarning: true,
    };
  }
  if (mode === 'tutorial') {
    return {
      mode: 'tutorial',
      label: 'Tutorial',
      isWarning: false,
    };
  }
  return {
    mode: 'practice',
    label: 'Practice run',
    isWarning: false,
  };
}

/**
 * Maps castle HP (0..20) onto 10 hearts (2 HP each) using `Math.ceil` so any surviving
 * castle (>= 1 HP) keeps at least 1 filled heart and 0 HP shows 0 filled hearts.
 */
export function computeHearts(castleHp: number, maxHp: number = CASTLE_MAX_HP): HeartsState {
  const safeMax = Math.max(1, Math.round(maxHp));
  const hp = Math.max(0, Math.min(safeMax, Math.round(castleHp)));
  const filled = hp <= 0 ? 0 : Math.min(HEART_COUNT, Math.ceil((hp / safeMax) * HEART_COUNT));
  return {
    filled,
    total: HEART_COUNT,
    hp,
    maxHp: safeMax,
  };
}

export function computeScoreBreakdown(result: RunResult, verifiedScore?: number): ScoreBreakdown {
  const castlePoints = result.castleHp * 1000;
  const goldPoints = result.goldRemaining;
  const killPoints = result.killedRaidCost * 10;
  const total = verifiedScore ?? result.score;
  return {
    castleHp: result.castleHp,
    castlePoints,
    goldRemaining: result.goldRemaining,
    goldPoints,
    killedRaidCost: result.killedRaidCost,
    killPoints,
    total,
  };
}

/** Deterministic integer formatting with thousands separators (`20412` -> `'20,412'`). */
export function formatInt(value: number): string {
  const rounded = Math.trunc(value);
  const negative = rounded < 0;
  const digits = String(Math.abs(rounded));
  let out = '';
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) {
      out += ',';
    }
    out += digits[i] ?? '';
  }
  return negative ? `-${out}` : out;
}

/** Formats integer `avgHpDestroyed100` (e.g. `1420` -> `'14.2 HP'`). */
export function formatAvgHp(avgHpDestroyed100: number): string {
  const safe = Math.max(0, Math.round(avgHpDestroyed100));
  const tenths = Math.round(safe / 10);
  const whole = Math.floor(tenths / 10);
  const frac = tenths % 10;
  return `${formatInt(whole)}.${frac} HP`;
}

export function formatWarlordName(warlord: Warlord | undefined): string {
  return warlord !== undefined ? `u/${warlord.username}` : 'The horde';
}

export function formatWarlordRaidLine(
  warlord: Warlord | undefined,
  stats: RaidStats | undefined,
): string {
  const leader = warlord !== undefined ? `u/${warlord.username}'s raid` : "The horde's raid";
  if (stats !== undefined) {
    return `${leader}: ${formatInt(stats.breached)} castles breached, ${formatInt(stats.fallen)} fallen`;
  }
  return warlord !== undefined
    ? `u/${warlord.username} leads Wave 8 today`
    : 'The horde leads Wave 8 today';
}
