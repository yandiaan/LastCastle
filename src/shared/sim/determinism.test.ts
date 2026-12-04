import { describe, expect, it } from 'vitest';
import { HERO_STATS, MODIFIER_IDS } from '../content/index';
import { FIXTURE_DAILY_SPEC } from '../content/fixtures';
import { SLOT_COUNT, WAVE_COUNT, type Command, type FusedHeroId, type InputLog, type WaveSpec } from '../types';
import { createSim, getFusablePartners, replay, type SimConfig, type SimSnapshot } from './index';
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

const fusionRun = (
  heroes: SimConfig['heroes'],
  combatWaves: readonly WaveSpec['units'][] = [],
) => {
  const waves = Array.from({ length: WAVE_COUNT }, (_, index) => ({ units: combatWaves[index - 4] ?? [] }));
  const config: SimConfig = {
    ...FIXTURE_DAILY_SPEC,
    heroes,
    waves,
    raid: waves[WAVE_COUNT - 1] ?? { units: [] },
    isTutorial: false,
  };
  const sim = createSim(config);
  const log: InputLog = [];
  const apply = (cmd: Command) => {
    const { tick } = sim.snapshot();
    expect(sim.apply(cmd)).toEqual({ ok: true });
    log.push({ tick, cmd });
  };
  const fund = (waveCount: number) => {
    for (let index = 0; index < waveCount; index += 1) {
      apply({ type: 'startWave' });
      sim.step();
    }
  };
  const promotePair = (slot: number, partner: number) => {
    apply({ type: 'build', slot, hero: heroes[0] });
    apply({ type: 'build', slot: partner, hero: heroes[1] });
    apply({ type: 'promote', slot });
    apply({ type: 'promote', slot: partner });
  };
  const fuse = (hero: FusedHeroId, slot: number, partner: number) => {
    const before = sim.snapshot();
    expect(before.heroes[slot]?.fusablePartners).toEqual([partner]);
    expect(before.heroes[partner]?.fusablePartners).toEqual([slot]);
    apply({ type: 'fuse', slot, with: partner });
    const after = sim.snapshot();
    expect(after.gold).toBe(before.gold - 60);
    expect(after.heroes[slot]).toMatchObject({ hero, fusablePartners: [] });
    expect(after.heroes[partner]).toBeNull();
    expect(after.events).toContainEqual({ type: 'fuse', slot, with: partner, hero });
  };
  const finish = (observe: (snap: SimSnapshot) => void) => {
    let final = sim.snapshot();
    while (!sim.done && final.tick < 10_000) {
      if (final.phase === 'build') apply({ type: 'startWave' });
      sim.step();
      final = sim.snapshot();
      observe(final);
    }
    const result = replay(config, log);
    expect(replay(config, log)).toEqual(result);
    expect(final.phase).toBe('victory');
    expect(result).toMatchObject({
      outcome: 'victory', castleHp: final.castleHp, ticks: final.tick, goldRemaining: final.gold,
    });
    return result;
  };
  return { sim, apply, fund, promotePair, fuse, finish };
};

describe('fusion replay equivalence (A-12)', () => {
  it('replays Flame Archer physical damage followed by armor-ignoring burn', () => {
    const fight = fusionRun(['ranger', 'pyromancer', 'frostMage', 'knight'], [
      [{ unit: 'orcShieldbearer', traits: ['armored'] }],
    ]);
    fight.fund(4);
    fight.promotePair(0, 1);
    fight.fuse('flameArcher', 0, 1);
    const hits: number[] = [];
    const result = fight.finish((snap) => {
      for (const event of snap.events) if (event.type === 'hit') hits.push(event.damage);
    });
    expect(hits.slice(0, 3)).toEqual([8, 1, 1]);
    expect(result.killedRaidCost).toBe(5);
  });

  it('replays Paladin cleave, adjacent aura and a run-wide cap of 3 actual castle HP', () => {
    const ghosts: WaveSpec['units'] = [{ unit: 'ghost', traits: [] }, { unit: 'ghost', traits: [] }];
    const fight = fusionRun(['cleric', 'knight', 'ranger', 'rogue'], [
      [{ unit: 'skeletonBrute', traits: [] }, { unit: 'skeletonBrute', traits: [] }, ...ghosts],
      ghosts, ghosts, ghosts,
    ]);
    fight.fund(4);
    fight.promotePair(1, 0);
    fight.fuse('paladin', 0, 1);
    fight.apply({ type: 'build', slot: 1, hero: 'ranger' });
    let leakedHp = 0;
    let cleavedTwo = false;
    let sawAura = false;
    const healedByWave: number[] = [];
    const result = fight.finish((snap) => {
      const hits = snap.events.filter((event) => event.type === 'hit' && event.damage === 24);
      if (hits.length === 2) cleavedTwo = true;
      if (snap.heroes[1]?.cooldown === 12) sawAura = true;
      for (const event of snap.events) {
        if (event.type === 'leak') leakedHp += event.damage;
        if (event.type === 'waveEnd') healedByWave.push(snap.castleHp - (20 - leakedHp));
      }
    });
    expect(cleavedTwo).toBe(true);
    expect(sawAura).toBe(true);
    expect(healedByWave).toEqual([1, 2, 3, 3]);
    expect(result.hpLostWave8).toBe(2);
  });

  it('replays Storm Sage chaining magic into 5 distinct flying targets', () => {
    const imps: WaveSpec['units'] = Array.from({ length: 6 }, () => ({ unit: 'imp', traits: ['armored'] }));
    const fight = fusionRun(['frostMage', 'pyromancer', 'ranger', 'knight'], [imps]);
    fight.fund(4);
    fight.promotePair(6, 7);
    fight.fuse('stormSage', 6, 7);
    let mostHits = 0;
    fight.finish((snap) => {
      const hits = snap.events.flatMap((event) => event.type === 'hit' ? [event] : []);
      expect(hits.every((hit) => hit.damage === 12)).toBe(true);
      expect(new Set(hits.map((hit) => hit.id)).size).toBe(hits.length);
      mostHits = Math.max(mostHits, hits.length);
    });
    expect(mostHits).toBe(5);
  });

  it('replays Shadow Hunter killing a Ghost and collecting 6 bonus gold', () => {
    const fight = fusionRun(['rogue', 'ranger', 'frostMage', 'knight'], [[{ unit: 'ghost', traits: [] }]]);
    fight.fund(4);
    fight.promotePair(0, 1);
    fight.fuse('shadowHunter', 0, 1);
    const result = fight.finish(() => {});
    expect(result.castleHp).toBe(20);
    expect(result.killedRaidCost).toBe(3);
    expect(result.goldRemaining).toBe(531);
  });

  it('rejects malformed or ineligible pairs without spending gold and refunds both ingredients on sale', () => {
    const fight = fusionRun(['knight', 'cleric', 'ranger', 'rogue']);
    const reject = (slot: number, partner: number) => {
      const { gold, heroes } = fight.sim.snapshot();
      expect(fight.sim.apply({ type: 'fuse', slot, with: partner }).ok).toBe(false);
      expect(fight.sim.snapshot()).toMatchObject({ gold, heroes, events: [] });
    };
    fight.fund(3);
    fight.apply({ type: 'build', slot: 0, hero: 'knight' });
    fight.apply({ type: 'build', slot: 1, hero: 'cleric' });
    fight.apply({ type: 'promote', slot: 0 });
    reject(0, 1);
    fight.apply({ type: 'promote', slot: 1 });
    expect(fight.sim.snapshot().heroes[0]?.fusablePartners).toEqual([]);
    reject(0, 1);
    fight.fund(1);
    reject(0, 0);
    reject(0, 0.5);
    reject(0, SLOT_COUNT);
    reject(0, 2);
    fight.fuse('paladin', 0, 1);
    expect(fight.sim.apply({ type: 'promote', slot: 0 }).ok).toBe(false);
    const beforeSale = fight.sim.snapshot().gold;
    fight.apply({ type: 'sell', slot: 0 });
    expect(fight.sim.snapshot().gold - beforeSale).toBe(273);
  });

  it('only offers adjacent promoted recipe partners when the fee is affordable and the run is active', () => {
    const board: Parameters<typeof getFusablePartners>[0] = {
      heroes: [{ hero: 'knight', promoted: true }, { hero: 'cleric', promoted: true }],
      gold: 60,
      phase: 'wave',
    };
    const [knight = null, cleric = null] = board.heroes;
    expect(getFusablePartners(board, 0)).toEqual([1]);
    expect(getFusablePartners({ ...board, gold: 59 }, 0)).toEqual([]);
    expect(getFusablePartners({ ...board, phase: 'victory' }, 0)).toEqual([]);
    expect(getFusablePartners({ ...board, heroes: [knight, null, cleric] }, 0)).toEqual([]);
    expect(getFusablePartners({ ...board, heroes: [knight, { hero: 'ranger', promoted: true }] }, 0)).toEqual([]);
  });

  it('replays a full-health wave without consuming a Paladin heal', () => {
    const ghosts: WaveSpec['units'] = [{ unit: 'ghost', traits: [] }, { unit: 'ghost', traits: [] }];
    const fight = fusionRun(['knight', 'cleric', 'ranger', 'rogue'], [[], ghosts, ghosts, ghosts]);
    fight.fund(4);
    fight.promotePair(0, 1);
    fight.fuse('paladin', 0, 1);
    const waveEndHp: number[] = [];
    const result = fight.finish((snap) => {
      if (snap.events.some((event) => event.type === 'waveEnd')) waveEndHp.push(snap.castleHp);
    });
    expect(waveEndHp).toEqual([20, 19, 18, 17]);
    expect(result.hpLostWave8).toBe(2);
  });
});
