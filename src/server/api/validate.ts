// Pure structural parsing and sanity validation for untrusted /api/* inputs (B-03, B-04, B-07, B-12).
import { BOSS_IDS, HERO_IDS, MODIFIER_IDS, TRAIT_IDS, VILLAIN_IDS } from '../../shared/content';
import {
  SLOT_COUNT,
  WAVE_COUNT,
  type Command,
  type DailySpec,
  type HeroId,
  type InputLog,
  type InputLogEntry,
  type LeaderboardScope,
  type ModifierId,
  type RaidSpec,
  type RunStartRequest,
  type RunSubmitRequest,
  type SlotIndex,
  type SpawnSpec,
  type TraitId,
  type UnitId,
  type UserSettings,
  type Warlord,
  type WaveSpec,
} from '../../shared/types';

export const MAX_LOG_ENTRIES = 20_000;
export const MIN_LEADERBOARD_LIMIT = 1;
export const MAX_LEADERBOARD_LIMIT = 50;
export const DEFAULT_LEADERBOARD_LIMIT = 10;

const MAX_RAW_RAID_UNITS = 100;
const MAX_RAW_SPAWN_TRAITS = 32;
const MAX_RUN_ID_LENGTH = 128;

const ALL_UNIT_IDS: readonly UnitId[] = [...VILLAIN_IDS, ...BOSS_IDS];

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

export type RaidParseResult =
  | { ok: true; value: RaidSpec }
  | { ok: false; kind: 'malformed'; message: string }
  | { ok: false; kind: 'invalid'; errors: string[] };

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const isHeroId = (value: unknown): value is HeroId =>
  typeof value === 'string' && HERO_IDS.some((id) => id === value);

export const isUnitId = (value: unknown): value is UnitId =>
  typeof value === 'string' && ALL_UNIT_IDS.some((id) => id === value);

export const isTraitId = (value: unknown): value is TraitId =>
  typeof value === 'string' && TRAIT_IDS.some((id) => id === value);

export const isModifierId = (value: unknown): value is ModifierId =>
  typeof value === 'string' && MODIFIER_IDS.some((id) => id === value);

export const isValidSlot = (value: unknown): value is SlotIndex =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= 0 &&
  value < SLOT_COUNT;

export const parseNonNegInt = (raw: string | undefined): number => {
  if (raw === undefined || raw.length === 0) {
    return 0;
  }
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0) {
    return 0;
  }
  return n;
};

export const parseRunStartBody = (body: unknown): ParseResult<RunStartRequest> => {
  if (!isRecord(body) || body.mode !== 'auto') {
    return { ok: false, error: 'Expected { mode: "auto" }' };
  }
  return { ok: true, value: { mode: 'auto' } };
};

export const parseCommand = (
  raw: unknown,
  allowedHeroes: readonly HeroId[]
): ParseResult<Command> => {
  if (!isRecord(raw) || typeof raw.type !== 'string') {
    return { ok: false, error: 'Command must be an object with a string type' };
  }

  switch (raw.type) {
    case 'build': {
      if (!isValidSlot(raw.slot)) {
        return { ok: false, error: 'Build command has invalid slot' };
      }
      if (!isHeroId(raw.hero)) {
        return { ok: false, error: 'Build command has unknown hero' };
      }
      if (!allowedHeroes.includes(raw.hero)) {
        return { ok: false, error: `Hero "${raw.hero}" is not available today` };
      }
      return { ok: true, value: { type: 'build', slot: raw.slot, hero: raw.hero } };
    }
    case 'promote': {
      if (!isValidSlot(raw.slot)) {
        return { ok: false, error: 'Promote command has invalid slot' };
      }
      return { ok: true, value: { type: 'promote', slot: raw.slot } };
    }
    case 'sell': {
      if (!isValidSlot(raw.slot)) {
        return { ok: false, error: 'Sell command has invalid slot' };
      }
      return { ok: true, value: { type: 'sell', slot: raw.slot } };
    }
    case 'fuse': {
      if (!isValidSlot(raw.slot)) {
        return { ok: false, error: 'Fuse command has invalid slot' };
      }
      if (!isValidSlot(raw.with)) {
        return { ok: false, error: 'Fuse command has invalid target slot' };
      }
      return { ok: true, value: { type: 'fuse', slot: raw.slot, with: raw.with } };
    }
    case 'startWave': {
      return { ok: true, value: { type: 'startWave' } };
    }
    default: {
      return { ok: false, error: `Unknown command type: "${raw.type}"` };
    }
  }
};

export const validateInputLog = (
  rawLog: unknown,
  allowedHeroes: readonly HeroId[]
): ParseResult<InputLog> => {
  if (!Array.isArray(rawLog)) {
    return { ok: false, error: 'Input log must be an array' };
  }
  if (rawLog.length > MAX_LOG_ENTRIES) {
    return { ok: false, error: `Input log exceeds maximum of ${MAX_LOG_ENTRIES} entries` };
  }

  const entries: InputLogEntry[] = [];
  let prevTick = 0;

  for (let i = 0; i < rawLog.length; i++) {
    const rawEntry: unknown = rawLog[i];
    if (!isRecord(rawEntry)) {
      return { ok: false, error: `Log entry ${i} must be an object` };
    }

    const tick = rawEntry.tick;
    if (
      typeof tick !== 'number' ||
      !Number.isInteger(tick) ||
      !Number.isSafeInteger(tick) ||
      tick < 0
    ) {
      return { ok: false, error: `Log entry ${i} has invalid tick` };
    }
    if (tick < prevTick) {
      return { ok: false, error: `Log ticks must be non-decreasing (entry ${i})` };
    }
    prevTick = tick;

    const cmdResult = parseCommand(rawEntry.cmd, allowedHeroes);
    if (!cmdResult.ok) {
      return { ok: false, error: `Log entry ${i}: ${cmdResult.error}` };
    }

    entries.push({ tick, cmd: cmdResult.value });
  }

  return { ok: true, value: entries };
};

export type RunSubmitEnvelope = {
  runId: string;
  log: unknown;
  clientScore: number;
};

export const parseRunSubmitEnvelope = (body: unknown): ParseResult<RunSubmitEnvelope> => {
  if (!isRecord(body)) {
    return { ok: false, error: 'Submit body must be an object' };
  }
  const { runId, log, clientScore } = body;
  if (typeof runId !== 'string' || runId.length === 0 || runId.length > MAX_RUN_ID_LENGTH) {
    return { ok: false, error: 'Invalid runId' };
  }
  if (!Array.isArray(log)) {
    return { ok: false, error: 'Input log must be an array' };
  }
  if (typeof clientScore !== 'number' || !Number.isFinite(clientScore)) {
    return { ok: false, error: 'Invalid clientScore' };
  }
  return { ok: true, value: { runId, log, clientScore } };
};

export const parseRunSubmitBody = (
  body: unknown,
  allowedHeroes: readonly HeroId[]
): ParseResult<RunSubmitRequest> => {
  const envelope = parseRunSubmitEnvelope(body);
  if (!envelope.ok) {
    return envelope;
  }
  const logResult = validateInputLog(envelope.value.log, allowedHeroes);
  if (!logResult.ok) {
    return logResult;
  }
  return {
    ok: true,
    value: {
      runId: envelope.value.runId,
      log: logResult.value,
      clientScore: envelope.value.clientScore,
    },
  };
};

export const parseRaidBody = (body: unknown): RaidParseResult => {
  if (!isRecord(body)) {
    return { ok: false, kind: 'malformed', message: 'Raid body must be an object' };
  }
  if (!Array.isArray(body.units)) {
    return { ok: false, kind: 'malformed', message: 'Raid units must be an array' };
  }
  if (body.units.length > MAX_RAW_RAID_UNITS) {
    return { ok: false, kind: 'malformed', message: 'Raid units array is too large' };
  }

  const units: SpawnSpec[] = [];
  const errors: string[] = [];

  for (let i = 0; i < body.units.length; i++) {
    const rawSpawn: unknown = body.units[i];
    if (!isRecord(rawSpawn)) {
      return { ok: false, kind: 'malformed', message: `Spawn entry ${i} must be an object` };
    }
    const rawUnit = rawSpawn.unit;
    const rawTraits = rawSpawn.traits;

    if (typeof rawUnit !== 'string') {
      return { ok: false, kind: 'malformed', message: `Spawn entry ${i} unit must be a string` };
    }
    if (!Array.isArray(rawTraits) || rawTraits.length > MAX_RAW_SPAWN_TRAITS) {
      return { ok: false, kind: 'malformed', message: `Spawn entry ${i} traits must be an array` };
    }

    const traits: TraitId[] = [];
    for (let j = 0; j < rawTraits.length; j++) {
      const rawTrait: unknown = rawTraits[j];
      if (typeof rawTrait !== 'string') {
        return {
          ok: false,
          kind: 'malformed',
          message: `Spawn entry ${i} trait ${j} must be a string`,
        };
      }
      if (isTraitId(rawTrait)) {
        traits.push(rawTrait);
      } else {
        errors.push(`Unknown trait: "${rawTrait}".`);
      }
    }

    if (isUnitId(rawUnit)) {
      units.push({ unit: rawUnit, traits });
    } else {
      errors.push(`Unknown unit: "${rawUnit}".`);
    }
  }

  if (errors.length > 0) {
    return { ok: false, kind: 'invalid', errors };
  }

  return { ok: true, value: { units } };
};

export const parseStoredRaidJson = (raw: string | undefined): RaidSpec | null => {
  if (raw === undefined || raw.length === 0) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    const raidResult = parseRaidBody(parsed);
    return raidResult.ok ? raidResult.value : null;
  } catch {
    return null;
  }
};

export const parseWarlordUsernameFromSpecJson = (raw: string | undefined): string => {
  if (raw === undefined || raw.length === 0) {
    return 'unknown';
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !isRecord(parsed.warlord)) {
      return 'unknown';
    }
    const username = parsed.warlord.username;
    return typeof username === 'string' && username.length > 0 ? username : 'unknown';
  } catch {
    return 'unknown';
  }
};

export const parseDailySpecJson = (raw: string | undefined): DailySpec | null => {
  if (raw === undefined || raw.length === 0) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) {
      return null;
    }
    if (
      typeof parsed.day !== 'string' ||
      typeof parsed.dayIndex !== 'number' ||
      !Number.isInteger(parsed.dayIndex) ||
      typeof parsed.seed !== 'number' ||
      !Number.isInteger(parsed.seed) ||
      !isModifierId(parsed.modifier) ||
      !Array.isArray(parsed.heroes) ||
      parsed.heroes.length !== 4 ||
      !Array.isArray(parsed.waves) ||
      parsed.waves.length !== WAVE_COUNT
    ) {
      return null;
    }

    const [h0, h1, h2, h3] = parsed.heroes;
    if (!isHeroId(h0) || !isHeroId(h1) || !isHeroId(h2) || !isHeroId(h3)) {
      return null;
    }

    const waves: WaveSpec[] = [];
    for (const rawWave of parsed.waves) {
      const waveResult = parseRaidBody(rawWave);
      if (!waveResult.ok) {
        return null;
      }
      waves.push(waveResult.value);
    }

    const raidResult = parseRaidBody(parsed.raid);
    if (!raidResult.ok) {
      return null;
    }

    let warlord: Warlord | undefined;
    if (parsed.warlord !== undefined) {
      if (
        !isRecord(parsed.warlord) ||
        typeof parsed.warlord.userId !== 'string' ||
        typeof parsed.warlord.username !== 'string' ||
        typeof parsed.warlord.day !== 'string'
      ) {
        return null;
      }
      warlord = {
        userId: parsed.warlord.userId,
        username: parsed.warlord.username,
        day: parsed.warlord.day,
      };
    }

    return {
      day: parsed.day,
      dayIndex: parsed.dayIndex,
      seed: parsed.seed,
      heroes: [h0, h1, h2, h3],
      modifier: parsed.modifier,
      waves,
      raid: raidResult.value,
      ...(warlord !== undefined ? { warlord } : {}),
    };
  } catch {
    return null;
  }
};

export const parseSettingsBody = (body: unknown): ParseResult<UserSettings> => {
  if (!isRecord(body)) {
    return { ok: false, error: 'Settings body must be an object' };
  }
  if (typeof body.sound !== 'boolean' || typeof body.reducedMotion !== 'boolean') {
    return { ok: false, error: 'Expected boolean sound and reducedMotion' };
  }
  return {
    ok: true,
    value: {
      sound: body.sound,
      reducedMotion: body.reducedMotion,
    },
  };
};

export type ParsedLeaderboardQuery = {
  scope: LeaderboardScope;
  limit: number;
};

export const parseLeaderboardQuery = (
  scopeRaw: string | undefined,
  limitRaw: string | undefined
): ParseResult<ParsedLeaderboardQuery> => {
  const scope: LeaderboardScope | undefined =
    scopeRaw === undefined || scopeRaw === '' || scopeRaw === 'today'
      ? 'today'
      : scopeRaw === 'warlords'
        ? 'warlords'
        : undefined;

  if (scope === undefined) {
    return { ok: false, error: 'Invalid leaderboard scope; expected "today" or "warlords"' };
  }

  if (limitRaw === undefined || limitRaw === '') {
    return { ok: true, value: { scope, limit: DEFAULT_LEADERBOARD_LIMIT } };
  }

  const numeric = Number(limitRaw);
  if (!Number.isFinite(numeric)) {
    return { ok: false, error: 'Invalid leaderboard limit' };
  }

  const clamped = Math.min(
    MAX_LEADERBOARD_LIMIT,
    Math.max(MIN_LEADERBOARD_LIMIT, Math.trunc(numeric))
  );
  return { ok: true, value: { scope, limit: clamped } };
};
