import { describe, expect, it } from 'vitest';
import { HERO_STATS, MODIFIER_IDS } from '../content/index';
import { FIXTURE_DAILY_SPEC } from '../content/fixtures';
import { SLOT_COUNT, type Command, type InputLog } from '../types';
import { createSim, replay, type SimConfig } from './index';
import { createRng, nextInt, nextUint32 } from './rng';

const scriptedWinningLog = (): InputLog => [
  // Wave 1 build phase (starts with 160 gold under Blessing)
  { tick: 0, cmd: { type: 'build', slot: 0, hero: 'pyromancer' } }, // 160 - 90 = 70
  { tick: 0, cmd: { type: 'build', slot: 1, hero: 'ranger' } }, // 70 - 60 = 10
  { tick: 0, cmd: { type: 'startWave' } }, // +40 -> 50
  // Wave 2 build phase
  { tick: 500, cmd: { type: 'build', slot: 2, hero: 'frostMage' } },
  { tick: 500, cmd: { type: 'startWave' } },
];

describe('determinism and replay equivalence (A-02..A-04)', () => {
  it('advances mulberry32 deterministically from seed', () => {
    const r1 = createRng(42);
    const r2 = createRng(42);
    const seq1 = Array.from({ length: 20 }, () => nextUint32(r1));
    const seq2 = Array.from({ length: 20 }, () => nextUint32(r2));
    expect(seq1).toEqual(seq2);
    expect(nextInt(r1, 5)).toBeGreaterThanOrEqual(0);
    expect(nextInt(r1, 5)).toBeLessThan(5);
  });

  it('executes a scripted 8-wave run twice with identical RunResult and matches live sim', () => {
    const config: SimConfig = { ...FIXTURE_DAILY_SPEC, isTutorial: false };

    // Play live with dynamic wave starts + scripted openings
    const liveSim = createSim(config);
    const log: InputLog = [];
    const initial = scriptedWinningLog();
    let idx = 0;

    while (!liveSim.done && liveSim.snapshot().tick < 25_000) {
      const snap = liveSim.snapshot();
      while (idx < initial.length && initial[idx]?.tick === snap.tick) {
        const entry = initial[idx]!;
        if (liveSim.apply(entry.cmd).ok) {
          log.push(entry);
        }
        idx += 1;
      }

      if (snap.phase === 'build' && snap.tick > 500) {
        // Promote pyromancer or build knight when affordable
        if (!snap.heroes[0]?.promoted && snap.gold >= HERO_STATS.pyromancer.promoteCost) {
          const cmd: Command = { type: 'promote', slot: 0 };
          if (liveSim.apply(cmd).ok) log.push({ tick: snap.tick, cmd });
        } else if (!snap.heroes[3] && snap.gold >= HERO_STATS.knight.cost) {
          const cmd: Command = { type: 'build', slot: 3, hero: 'knight' };
          if (liveSim.apply(cmd).ok) log.push({ tick: snap.tick, cmd });
        } else if (snap.gold >= HERO_STATS.frostMage.promoteCost && snap.heroes[2] && !snap.heroes[2].promoted) {
          const cmd: Command = { type: 'promote', slot: 2 };
          if (liveSim.apply(cmd).ok) log.push({ tick: snap.tick, cmd });
        }
        const startCmd: Command = { type: 'startWave' };
        if (liveSim.apply(startCmd).ok) {
          log.push({ tick: snap.tick, cmd: startCmd });
        }
      }

      if (liveSim.done) break;
      liveSim.step();
    }

    const finalLive = liveSim.snapshot();
    expect(liveSim.done).toBe(true);

    const r1 = replay(config, log);
    const r2 = replay(config, log);

    expect(r1).toEqual(r2);
    expect(r1.outcome).toBe(finalLive.phase === 'victory' ? 'victory' : 'defeat');
    expect(r1.castleHp).toBe(finalLive.castleHp);
    expect(r1.goldRemaining).toBe(finalLive.gold);
    expect(r1.waveReached).toBe(finalLive.waveIndex);
    expect(r1.ticks).toBe(finalLive.tick);
    expect(r1.score).toBe(
      r1.castleHp * 1000 + r1.goldRemaining + r1.killedRaidCost * 10,
    );
  });

  it('replays >= 200 randomized legal logs twice with identical RunResult', () => {
    const RUN_COUNT = 220;

    for (let i = 0; i < RUN_COUNT; i += 1) {
      const rng = createRng(10_000 + i * 7919);
      const modifier = MODIFIER_IDS[nextInt(rng, MODIFIER_IDS.length)] ?? 'blessing';
      const config: SimConfig = {
        ...FIXTURE_DAILY_SPEC,
        seed: (i + 1) * 2654435761,
        modifier,
        heroes: ['ranger', 'knight', 'frostMage', 'pyromancer'],
        isTutorial: false,
      };

      const sim = createSim(config);
      const log: InputLog = [];

      while (!sim.done && sim.snapshot().tick < 20_000) {
        const snap = sim.snapshot();

        // Take occasional randomized legal actions
        if (nextInt(rng, 45) === 0) {
          const actionRoll = nextInt(rng, 10);
          let cmd: Command | null = null;

          if (actionRoll < 4) {
            const slot = nextInt(rng, SLOT_COUNT);
            const hero = config.heroes[nextInt(rng, config.heroes.length)] ?? 'ranger';
            cmd = { type: 'build', slot, hero };
          } else if (actionRoll < 7) {
            const slot = nextInt(rng, SLOT_COUNT);
            cmd = { type: 'promote', slot };
          } else if (actionRoll === 7) {
            const slot = nextInt(rng, SLOT_COUNT);
            cmd = { type: 'sell', slot };
          } else if (snap.phase === 'build') {
            cmd = { type: 'startWave' };
          }

          if (cmd && sim.apply(cmd).ok) {
            log.push({ tick: snap.tick, cmd });
          }
        }

        if (sim.done) break;
        sim.step();
      }

      const finalLive = sim.snapshot();
      const resA = replay(config, log);
      const resB = replay(config, log);

      expect(resA).toEqual(resB);
      expect(resA.castleHp).toBe(finalLive.castleHp);
      expect(resA.goldRemaining).toBe(finalLive.gold);
      expect(resA.ticks).toBe(finalLive.tick);
      expect(resA.waveReached).toBe(finalLive.waveIndex);
      expect(resA.outcome).toBe(finalLive.phase === 'victory' ? 'victory' : 'defeat');
    }
  }, 25_000);
});
