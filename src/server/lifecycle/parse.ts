import {
  BOSS_IDS,
  HERO_IDS,
  MODIFIER_IDS,
  TRAIT_IDS,
  VILLAIN_IDS,
} from '../../shared/content';
import { validateRaid } from '../../shared/daily';
import type {
  DailySpec,
  HeroId,
  ModifierId,
  RaidSpec,
  SpawnSpec,
  TraitId,
  UnitId,
  Warlord,
  WaveSpec,
} from '../../shared/types';

export type ParsedRaidResult =
  | { raid: RaidSpec; errors: [] }
  | { raid: null; errors: string[] };

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isHeroId = (value: unknown): value is HeroId =>
  typeof value === 'string' && HERO_IDS.some((id) => id === value);

const isModifierId = (value: unknown): value is ModifierId =>
  typeof value === 'string' && MODIFIER_IDS.some((id) => id === value);

const isUnitId = (value: unknown): value is UnitId =>
  typeof value === 'string' &&
  (VILLAIN_IDS.some((id) => id === value) || BOSS_IDS.some((id) => id === value));

const isTraitId = (value: unknown): value is TraitId =>
  typeof value === 'string' && TRAIT_IDS.some((id) => id === value);

export const parseWaveSpecValue = (
  value: unknown
): { wave: WaveSpec; errors: [] } | { wave: null; errors: string[] } => {
  if (!isRecord(value) || !Array.isArray(value.units)) {
    return {
      wave: null,
      errors: ['Raid JSON must be an object with a "units" array.'],
    };
  }

  const errors: string[] = [];
  const units: SpawnSpec[] = [];

  for (const item of value.units) {
    if (!isRecord(item) || typeof item.unit !== 'string' || !Array.isArray(item.traits)) {
      errors.push('Each spawn entry must include a "unit" string and a "traits" array.');
      continue;
    }

    const traits: TraitId[] = [];
    let unitOk = true;

    if (!isUnitId(item.unit)) {
      errors.push(`Unknown unit: "${item.unit}".`);
      unitOk = false;
    }

    for (const rawTrait of item.traits) {
      if (typeof rawTrait !== 'string') {
        errors.push('Every trait in "traits" must be a string.');
        unitOk = false;
      } else if (!isTraitId(rawTrait)) {
        errors.push(`Unknown trait: "${rawTrait}".`);
        unitOk = false;
      } else {
        traits.push(rawTrait);
      }
    }

    if (unitOk && isUnitId(item.unit)) {
      units.push({ unit: item.unit, traits });
    }
  }

  if (errors.length > 0) {
    return { wave: null, errors };
  }

  return { wave: { units }, errors: [] };
};

export const parseRaidJson = (rawJson: string): ParsedRaidResult => {
  const trimmed = rawJson.trim();
  if (trimmed.length === 0) {
    return { raid: null, errors: ['Default raid JSON is required.'] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { raid: null, errors: ['Invalid JSON syntax.'] };
  }

  const waveParsed = parseWaveSpecValue(parsed);
  if (waveParsed.wave === null) {
    return { raid: null, errors: waveParsed.errors };
  }

  const validationErrors = validateRaid(waveParsed.wave);
  if (validationErrors.length > 0) {
    return { raid: null, errors: validationErrors };
  }

  return { raid: waveParsed.wave, errors: [] };
};

const parseWarlordValue = (value: unknown): Warlord | null => {
  if (!isRecord(value)) return null;
  if (
    typeof value.userId !== 'string' ||
    typeof value.username !== 'string' ||
    typeof value.day !== 'string'
  ) {
    return null;
  }
  return {
    userId: value.userId,
    username: value.username,
    day: value.day,
  };
};

export const parseDailySpec = (rawJson: string): DailySpec | null => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }

  if (!isRecord(parsed)) return null;
  if (
    typeof parsed.day !== 'string' ||
    typeof parsed.dayIndex !== 'number' ||
    typeof parsed.seed !== 'number' ||
    !isModifierId(parsed.modifier) ||
    !Array.isArray(parsed.heroes) ||
    parsed.heroes.length !== 4 ||
    !Array.isArray(parsed.waves)
  ) {
    return null;
  }

  const [h0, h1, h2, h3] = parsed.heroes;
  if (!isHeroId(h0) || !isHeroId(h1) || !isHeroId(h2) || !isHeroId(h3)) {
    return null;
  }

  const waves: WaveSpec[] = [];
  for (const rawWave of parsed.waves) {
    const waveParsed = parseWaveSpecValue(rawWave);
    if (waveParsed.wave === null) return null;
    waves.push(waveParsed.wave);
  }

  const raidParsed = parseWaveSpecValue(parsed.raid);
  if (raidParsed.wave === null) return null;

  let warlord: Warlord | undefined;
  if (parsed.warlord !== undefined) {
    const parsedWarlord = parseWarlordValue(parsed.warlord);
    if (parsedWarlord === null) return null;
    warlord = parsedWarlord;
  }

  return {
    day: parsed.day,
    dayIndex: parsed.dayIndex,
    seed: parsed.seed,
    heroes: [h0, h1, h2, h3],
    modifier: parsed.modifier,
    waves,
    raid: raidParsed.wave,
    ...(warlord !== undefined ? { warlord } : {}),
  };
};
