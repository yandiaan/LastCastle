// Deterministic simulation (A-02..A-04). Owned by Dev A.
// The server replays logs through `replay`; this stub fixes the public API from PRD §4.4.
import type { Command, DailySpec, InputLog, RunResult } from '../types';

export type SimConfig = DailySpec & { isTutorial: boolean };

export type ApplyResult = { ok: true } | { ok: false; reason: string };

export type Sim = {
  apply(cmd: Command): ApplyResult;
  step(): void;
  readonly done: boolean;
};

export const createSim = (_config: SimConfig): Sim => {
  throw new Error('createSim: not implemented (A-02)');
};

export const replay = (_config: SimConfig, _log: InputLog): RunResult => {
  throw new Error('replay: not implemented (A-04)');
};
