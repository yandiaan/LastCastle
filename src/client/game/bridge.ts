/// <reference types="vite/client" />
import { AUTO, Game, Scale } from 'phaser';
import { MAP_HEIGHT, MAP_WIDTH, TILE_SIZE_PX } from '../../shared/content/map';
import { createSim, replay } from '../../shared/sim';
import type { Sim, SimConfig } from '../../shared/sim';
import type { InputLog, RunResult } from '../../shared/types';
import { Siege } from '../scenes/Siege';
import { mountHud } from './hud';
import { SiegeSession } from './session';
import './siege.css';

export type SiegeOutcome = { log: InputLog; clientScore: number };

export type SiegeOptions = { root: HTMLElement; config: SimConfig; signal?: AbortSignal };

type RunSource = { sim: Sim; result(log: InputLog): RunResult };

export async function playSiege(
  { root, config, signal }: SiegeOptions,
  createRun: (config: SimConfig) => RunSource = (daily) => ({
    sim: createSim(daily),
    result: (log) => replay(daily, log),
  }),
): Promise<{ log: InputLog; result: RunResult }> {
  signal?.throwIfAborted();
  const source = createRun(config);
  const run = new SiegeSession(source.sim);
  const hud = mountHud(root, run, config);

  return new Promise((resolve, reject) => {
    let game: Game | undefined;
    let settled = false;

    function dispose(): void {
      settled = true;
      signal?.removeEventListener('abort', abort);
      game?.destroy(true);
      hud.destroy();
    }

    function abort(): void {
      dispose();
      reject(signal?.reason);
    }

    function finish(): void {
      if (settled) return;
      dispose();
      try {
        const log = run.log;
        resolve({ log, result: source.result(log) });
      } catch (error) {
        reject(error);
      }
    }

    signal?.addEventListener('abort', abort, { once: true });
    try {
      game = new Game({
        type: AUTO,
        parent: hud.canvas,
        width: MAP_WIDTH * TILE_SIZE_PX,
        height: MAP_HEIGHT * TILE_SIZE_PX,
        scale: { mode: Scale.NONE },
        pixelArt: true,
        scene: [new Siege(run, hud.render, finish)],
      });
    } catch (error) {
      dispose();
      reject(error);
    }
  });
}

export const runSiege = async (opts: SiegeOptions): Promise<SiegeOutcome> => {
  const { log, result } = await playSiege(opts);
  return { log, clientScore: result.score };
};
