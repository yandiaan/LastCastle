/// <reference types="vite/client" />
import { AUTO, Game, Scale } from 'phaser';
import { MAP_HEIGHT, MAP_WIDTH, TILE_SIZE_PX } from '../../shared/content/map';
import { createSim, replay } from '../../shared/sim';
import type { Sim, SimConfig } from '../../shared/sim';
import type { InputLog, RunResult } from '../../shared/types';
import { Siege } from '../scenes/Siege';
import { getTodayState, updateSettings } from '../screens/state';
import { toast } from '../ui/dom';
import { PALETTE } from '../ui/palette';
import { applyReducedMotion, isReducedMotion } from '../ui/preferences';
import { createFeedbackTracker } from './feedback';
import { mountHud } from './hud';
import { SiegeSession } from './session';
import './siege.css';

export type SiegeOutcome = { log: InputLog; clientScore: number };

export type SiegeOptions = {
  root: HTMLElement;
  config: SimConfig;
  streak?: number;
  signal?: AbortSignal;
  reducedMotion?: boolean;
  onReducedMotionChange?: (reducedMotion: boolean) => void;
};

type RunSource = { sim: Sim; result(log: InputLog): RunResult };

function prefersSystemReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export async function playSiege(
  { root, config, streak, signal, reducedMotion, onReducedMotionChange }: SiegeOptions,
  createRun: (config: SimConfig) => RunSource = (daily) => ({
    sim: createSim(daily),
    result: (log) => replay(daily, log),
  }),
): Promise<{ log: InputLog; result: RunResult }> {
  signal?.throwIfAborted();
  const source = createRun(config);
  const run = new SiegeSession(source.sim);
  const feedback = createFeedbackTracker();
  let reducedMotionState = reducedMotion ?? (isReducedMotion() || prefersSystemReducedMotion());
  const motion = {
    get reducedMotion() {
      return reducedMotionState;
    },
    setReducedMotion(next: boolean) {
      reducedMotionState = next;
      applyReducedMotion(next);
      onReducedMotionChange?.(next);
    },
  };
  const hud = mountHud(root, run, config, motion, streak);

  return new Promise((resolve, reject) => {
    let game: Game | undefined;
    let disposed = false;
    let finishing = false;

    function dispose(): void {
      if (disposed) return;
      disposed = true;
      signal?.removeEventListener('abort', abort);
      game?.destroy(true);
      hud.destroy();
    }

    function abort(): void {
      if (disposed) return;
      dispose();
      reject(signal?.reason);
    }

    function finish(): void {
      if (finishing || disposed) return;
      finishing = true;
      let outcome: { log: InputLog; result: RunResult };
      try {
        const log = run.log;
        outcome = { log, result: source.result(log) };
      } catch (error) {
        dispose();
        reject(error);
        return;
      }
      hud.showSummary(
        {
          outcome: outcome.result.outcome,
          score: outcome.result.score,
          stats: feedback.stats(),
        },
        () => {
          if (disposed) return;
          dispose();
          resolve(outcome);
        },
      );
    }

    signal?.addEventListener('abort', abort, { once: true });
    try {
      game = new Game({
        type: AUTO,
        parent: hud.canvas,
        width: MAP_WIDTH * TILE_SIZE_PX,
        height: MAP_HEIGHT * TILE_SIZE_PX,
        backgroundColor: PALETTE.nightDeep,
        scale: { mode: Scale.NONE },
        pixelArt: true,
        scene: [
          new Siege(
            run,
            hud.render,
            finish,
            () => motion.reducedMotion,
            (snapshot, events) => {
              const signals = feedback.update(snapshot, events);
              if (signals.length > 0) hud.applyFeedback(signals);
            },
          ),
        ],
      });
    } catch (error) {
      dispose();
      reject(error);
    }
  });
}

export const runSiege = async (opts: SiegeOptions): Promise<SiegeOutcome> => {
  let settingsSave = Promise.resolve();
  const { log, result } = await playSiege({
    ...opts,
    onReducedMotionChange: opts.onReducedMotionChange ?? ((reducedMotion) => {
      const me = getTodayState()?.me;
      if (me?.username === undefined) return;
      // Keep rapid toggles in order when saving the user preference.
      settingsSave = settingsSave.then(() => updateSettings({ ...me.settings, reducedMotion }))
        .catch(() => { toast('Could not save reduced motion', { variant: 'error' }); });
    }),
  });
  return { log, clientScore: result.score };
};
