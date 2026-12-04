// LAST CASTLE — shared contracts (X-03).
// Frozen after Day 0: any change needs approval from both Dev A and Dev B (see docs/TASKS.md).
// Units: positions in milli-tiles, percentages in basis points, time in ticks (30 Hz) unless noted.

export const TICKS_PER_SECOND = 30;
export const WAVE_COUNT = 8;
export const CASTLE_MAX_HP = 20;
export const RAID_BUDGET = 30;
export const RAID_MAX_UNITS = 12;
export const RAID_MAX_BOSSES = 1;
export const SLOT_COUNT = 8;

/** `YYYY-MM-DD` in UTC. */
export type DayKey = string;

// ---------------------------------------------------------------------------
// Content ids
// ---------------------------------------------------------------------------

export type HeroId = 'ranger' | 'knight' | 'rogue' | 'frostMage' | 'pyromancer' | 'cleric';

export type FusedHeroId = 'flameArcher' | 'paladin' | 'stormSage' | 'shadowHunter';

export type VillainId =
  | 'goblin'
  | 'wolfRider'
  | 'imp'
  | 'skeletonBrute'
  | 'orcShieldbearer'
  | 'ghost'
  | 'slime'
  | 'darkPriest';

export type BossId = 'necromancer' | 'ogreWarlord';

export type UnitId = VillainId | BossId;

export type TraitId = 'swift' | 'armored' | 'shielded' | 'regenerating';

export type ModifierId = 'night' | 'goldRush' | 'swarm' | 'ironTide' | 'haste' | 'blessing';

/** Build slot index, 0..SLOT_COUNT-1. */
export type SlotIndex = number;

// ---------------------------------------------------------------------------
// Sim input
// ---------------------------------------------------------------------------

export type Command =
  | { type: 'build'; slot: SlotIndex; hero: HeroId }
  | { type: 'promote'; slot: SlotIndex }
  | { type: 'sell'; slot: SlotIndex }
  /** Fuses the hero in `slot` with the hero in adjacent slot `with`; result stays in `slot`. */
  | { type: 'fuse'; slot: SlotIndex; with: SlotIndex }
  | { type: 'startWave' };

export type InputLogEntry = { tick: number; cmd: Command };

/** Ticks are non-decreasing. Speed and pause are client-only and never logged. */
export type InputLog = InputLogEntry[];

// ---------------------------------------------------------------------------
// Waves, raids, daily spec
// ---------------------------------------------------------------------------

/** One spawned unit. Traits never apply to bosses. */
export type SpawnSpec = { unit: UnitId; traits: TraitId[] };

/** Units spawn in order along the path. */
export type WaveSpec = { units: SpawnSpec[] };

/** A Warlord raid: same shape as a wave, max RAID_MAX_UNITS units, cost <= RAID_BUDGET. */
export type RaidSpec = WaveSpec;

export type Warlord = { userId: string; username: string; day: DayKey };

export type DailySpec = {
  day: DayKey;
  /** 1-based day number since launch, shown as "Day N". */
  dayIndex: number;
  /** uint32 seed derived from `day`. */
  seed: number;
  heroes: [HeroId, HeroId, HeroId, HeroId];
  modifier: ModifierId;
  /** Waves 1–7 generated from the seed, followed by the raid as wave 8. Length === WAVE_COUNT. */
  waves: WaveSpec[];
  raid: RaidSpec;
  /** Absent when the default raid is used. */
  warlord?: Warlord;
};

// ---------------------------------------------------------------------------
// Sim output
// ---------------------------------------------------------------------------

export type RunOutcome = 'victory' | 'defeat';

export type RunResult = {
  outcome: RunOutcome;
  /** 0..CASTLE_MAX_HP. */
  castleHp: number;
  goldRemaining: number;
  /** Σ raid cost of killed villains (traits included). */
  killedRaidCost: number;
  /** Castle HP lost during wave 8 only (raid stats). */
  hpLostWave8: number;
  /** Last wave reached, 1..WAVE_COUNT. */
  waveReached: number;
  ticks: number;
  /** castleHp × 1000 + goldRemaining + killedRaidCost × 10. */
  score: number;
};

// ---------------------------------------------------------------------------
// API (see PRD §4.5)
// ---------------------------------------------------------------------------

export type ApiError = { status: 'error'; message: string };

export type LeaderboardEntry = { rank: number; username: string; score: number };

export type RaidStats = { runs: number; hpDestroyed: number; breached: number; fallen: number };

export type TodayResponse = {
  day: DayKey;
  dayIndex: number;
  seed: number;
  heroes: DailySpec['heroes'];
  modifier: ModifierId;
  /** Waves 1–7 plus raid; lets the client build SimConfig without regenerating. */
  waves: WaveSpec[];
  raid: RaidSpec;
  warlord?: Warlord;
  /** Yesterday's raid result, for "u/xyz's raid: X breached, Y fallen". */
  warlordStats?: RaidStats;
  me: {
    username?: string;
    rankedUsed: boolean;
    score?: number;
    rank?: number;
    tutorialDone: boolean;
    streak: number;
    hasRaid: boolean;
    settings: UserSettings;
  };
  top3: LeaderboardEntry[];
};

export type UserSettings = { sound: boolean; reducedMotion: boolean };

export type RunStartRequest = { mode: 'auto' };
export type RunStartResponse = { runId: string; ranked: boolean; tutorial: boolean };

export type RunSubmitRequest = { runId: string; log: InputLog; clientScore: number };
export type RunSubmitResponse = {
  score: number;
  rank?: number;
  verified: boolean;
  result: RunResult;
};

export type LeaderboardScope = 'today' | 'warlords';

export type WarlordHallEntry = {
  rank: number;
  day: DayKey;
  username: string;
  /** Average castle HP destroyed per ranked run, ×100 as int. */
  avgHpDestroyed100: number;
  runs: number;
};

export type LeaderboardResponse =
  | { scope: 'today'; entries: LeaderboardEntry[]; me?: LeaderboardEntry }
  | { scope: 'warlords'; entries: WarlordHallEntry[] };

export type RaidMineResponse = { raid: RaidSpec | null };

export type RaidSaveRequest = RaidSpec;
export type RaidSaveResponse = { ok: boolean; errors?: string[] };

export type ShareRequest = { runId: string };
export type ShareResponse = { commentUrl: string };

export type SettingsSaveRequest = UserSettings;

/** Post `postData` (≤ 2 KB). */
export type PostData = { day: DayKey; seed: number };
