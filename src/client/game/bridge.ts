// Siege <-> screens contract. Dev B's screens call `runSiege`; Dev A implements it (A-05).
// Until then the placeholder resolves immediately so the out-of-siege flow can be built and demoed.
import type { SimConfig } from '../../shared/sim';
import type { InputLog } from '../../shared/types';

export type SiegeOutcome = {
  log: InputLog;
  /** Client-side score, advisory only; the server replays `log`. */
  clientScore: number;
};

export type SiegeOptions = {
  /** Element the siege may render into (full expanded view). */
  root: HTMLElement;
  config: SimConfig;
  /** Lets the siege abort back to the briefing (e.g. practice quit). */
  signal?: AbortSignal;
};

export const runSiege = async (_opts: SiegeOptions): Promise<SiegeOutcome> => {
  return { log: [{ tick: 0, cmd: { type: 'startWave' } }], clientScore: 0 };
};
