import { validateRaid } from '../../shared/daily';
import type { DayKey, RaidSpec, Warlord } from '../../shared/types';
import { parseRaidJson, parseWaveSpecValue } from './parse';

export type WarlordCandidate = {
  userId: string;
  username: string;
  lastWarlordDay?: DayKey;
  raid?: RaidSpec | string | null;
};

export type SelectedWarlord = {
  warlord: Warlord;
  raid: RaidSpec;
};

const resolveValidRaid = (raw: RaidSpec | string | null | undefined): RaidSpec | null => {
  if (raw === undefined || raw === null) {
    return null;
  }
  if (typeof raw === 'string') {
    const parsed = parseRaidJson(raw);
    return parsed.raid;
  }
  const shaped = parseWaveSpecValue(raw);
  if (shaped.wave === null) {
    return null;
  }
  return validateRaid(shaped.wave).length === 0 ? shaped.wave : null;
};

/**
 * Selects tomorrow's Warlord from the closing day's descending leaderboard (PRD §2.5).
 * First candidate with a valid raid who was not Warlord of `closingDay` wins.
 */
export const selectWarlord = (
  closingDay: DayKey,
  candidates: readonly WarlordCandidate[]
): SelectedWarlord | null => {
  for (const candidate of candidates) {
    if (candidate.lastWarlordDay === closingDay) {
      continue;
    }
    const raid = resolveValidRaid(candidate.raid);
    if (raid === null) {
      continue;
    }
    return {
      warlord: {
        userId: candidate.userId,
        username: candidate.username,
        day: closingDay,
      },
      raid,
    };
  }
  return null;
};
