// Deterministic simulation (A-02..A-04). Owned by Dev A.
// The server replays logs through `replay`; this stub fixes the public API from PRD §4.4.
import type {
  Command, DailySpec, FusedHeroId, HeroId, InputLog, RunResult, SlotIndex, TraitId, UnitId,
} from '../types';

export type SimConfig = DailySpec & { isTutorial: boolean };

export type ApplyResult = { ok: true } | { ok: false; reason: string };

type Position = Readonly<{ x: number; y: number }>;

export type HeroSnapshot = Readonly<{
  hero: HeroId | FusedHeroId;
  promoted: boolean;
  cooldown: number;
  fusablePartners: readonly SlotIndex[];
}>;

export type VillainSnapshot = Position & Readonly<{
  id: number;
  unit: UnitId;
  hp: number;
  maxHp: number;
  /** Distance travelled in milli-tiles. */
  progress: number;
  traits: readonly TraitId[];
  flying: boolean;
  slowed: boolean;
  burning: boolean;
  shieldLeft: number;
  stunned: boolean;
}>;

export type ProjectileSnapshot = Readonly<{
  id: number;
  from: Position;
  to: Position;
  kind: 'arrow' | 'frost' | 'fire' | 'lightning';
}>;

export type SimEvent = Readonly<
  | ({ type: 'hit'; id: number; damage: number } & Position)
  | ({ type: 'death'; id: number; unit: UnitId } & Position)
  | ({ type: 'leak'; id: number; damage: number } & Position)
  | { type: 'build'; slot: SlotIndex; hero: HeroId }
  | { type: 'promote'; slot: SlotIndex }
  | { type: 'sell'; slot: SlotIndex }
  | { type: 'fuse'; slot: SlotIndex; with: SlotIndex; hero: FusedHeroId }
  | { type: 'waveStart' | 'waveEnd'; waveIndex: number }
  | ({ type: 'summon'; id: number; unit: UnitId; summonerId: number } & Position)
>;

/** Render view. All positions are in milli-tiles and cooldowns are in ticks. */
export type SimSnapshot = Readonly<{
  tick: number;
  phase: 'build' | 'wave' | 'victory' | 'defeat';
  /** 1-based wave number. */
  waveIndex: number;
  buildTicksLeft: number;
  gold: number;
  castleHp: number;
  waitingForFirstBuild: boolean;
  /** Indexed by build slot. Empty slots are null. */
  heroes: readonly (HeroSnapshot | null)[];
  villains: readonly VillainSnapshot[];
  projectiles: readonly ProjectileSnapshot[];
  /** VFX events since the previous snapshot. */
  events: readonly SimEvent[];
}>;

export type Sim = {
  apply(cmd: Command): ApplyResult;
  step(): void;
  snapshot(): SimSnapshot;
  readonly done: boolean;
};

export const createSim = (_config: SimConfig): Sim => {
  throw new Error('createSim: not implemented (A-02)');
};

export const replay = (_config: SimConfig, _log: InputLog): RunResult => {
  throw new Error('replay: not implemented (A-04)');
};
