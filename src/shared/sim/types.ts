import type {
  FusedHeroId,
  HeroId,
  ModifierId,
  SpawnSpec,
  TraitId,
  UnitId,
} from '../types';
import type { RngState } from './rng';
import type { SimConfig, SimEvent } from './index';

export type HeroEntity = {
  hero: HeroId | FusedHeroId;
  promoted: boolean;
  fused: boolean;
  totalSpent: number;
  cooldown: number;
  stunTicksLeft: number;
};

export type VillainEntity = {
  id: number;
  unit: UnitId;
  isSummoned: boolean;
  traits: readonly TraitId[];
  hp: number;
  maxHp: number;
  armor: number;
  baseSpeedPerSecond: number;
  bounty: number;
  raidCost: number;
  flying: boolean;
  physicalImmune: boolean;
  leakDamage: number;
  progress: number;
  moveRemainder: number;
  x: number;
  y: number;
  shieldLeft: number;
  slowBp: number;
  slowTicksLeft: number;
  burnDamagePerSecond: number;
  burnTicksLeft: number;
  burnRemainder: number;
  regenRemainder: number;
  summonCooldown: number;
  stompCooldown: number;
  healCooldown: number;
  alive: boolean;
};

export type ProjectileKind = 'arrow' | 'frost' | 'fire' | 'lightning';

export type ProjectileEntity = {
  id: number;
  kind: ProjectileKind;
  originX: number;
  originY: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  targetId: number;
  ticksElapsed: number;
  totalTicks: number;
  damage: number;
  damageType: 'physical' | 'magic';
  targetsAir: boolean;
  piercesPhysicalImmunity: boolean;
  extraGoldPerKill: number;
  chainJumps: number;
  chainRange: number;
  aoeRadius: number;
  slow: { bp: number; durationTicks: number; radius: number } | null;
  burn: { damagePerSecond: number; durationTicks: number } | null;
};

export type SimPhase = 'build' | 'wave' | 'victory' | 'defeat';

export type SimState = {
  config: SimConfig;
  modifier: ModifierId;
  rng: RngState;
  tick: number;
  phase: SimPhase;
  waveIndex: number;
  buildTicksLeft: number;
  waitingForFirstBuild: boolean;
  gold: number;
  castleHp: number;
  castleHpHealed: number;
  killedRaidCost: number;
  hpLostWave8: number;
  done: boolean;
  nextEntityId: number;
  heroes: (HeroEntity | null)[];
  villains: VillainEntity[];
  projectiles: ProjectileEntity[];
  spawnQueue: SpawnSpec[];
  spawnCooldown: number;
  recordEvents: boolean;
  pendingEvents: SimEvent[];
};

export type SimContext = {
  state: SimState;
  emit: (event: SimEvent) => void;
  spawnVillain: (spec: SpawnSpec, progress: number, summoner?: { id: number; hp?: number }) => void;
};
