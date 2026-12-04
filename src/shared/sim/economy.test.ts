import { describe, expect, it } from 'vitest';
import {
  BUILD_PHASE_TICKS,
  HERO_STATS,
  STARTING_GOLD,
} from '../content/index';
import { FIXTURE_DAILY_SPEC } from '../content/fixtures';
import {
  CASTLE_MAX_HP,
  TICKS_PER_SECOND,
  WAVE_COUNT,
  type HeroId,
  type ModifierId,
  type WaveSpec,
} from '../types';
import { createSim, replay, type SimConfig } from './index';
import { MAX_RUN_TICKS } from './sim';

const emptyWaves = (first?: WaveSpec): WaveSpec[] =>
  Array.from({ length: WAVE_COUNT }, (_, i) => (i === 0 && first ? first : { units: [] }));

const makeConfig = (overrides: Partial<SimConfig> = {}): SimConfig => ({
  ...FIXTURE_DAILY_SPEC,
  isTutorial: false,
  ...overrides,
});

describe('economy, commands, modifiers, tutorial, and replay (A-02 & A-04)', () => {
  it('validates build, promote, sell, fuse, and startWave commands', () => {
    const sim = createSim(makeConfig({ modifier: 'blessing' })); // 120 + 40 = 160 gold
    expect(sim.snapshot().gold).toBe(160);

    // Invalid hero not in rotation
    expect(sim.apply({ type: 'build', slot: 0, hero: 'cleric' }).ok).toBe(false);
    // Invalid slot
    expect(sim.apply({ type: 'build', slot: -1, hero: 'ranger' }).ok).toBe(false);
    expect(sim.apply({ type: 'build', slot: 8, hero: 'ranger' }).ok).toBe(false);

    // Valid build: Ranger costs 60 -> 100 left
    expect(sim.apply({ type: 'build', slot: 0, hero: 'ranger' })).toEqual({ ok: true });
    expect(sim.snapshot().gold).toBe(100);

    // Occupied slot
    expect(sim.apply({ type: 'build', slot: 0, hero: 'knight' }).ok).toBe(false);

    // Not enough gold for Pyromancer (90) after Knight (70 -> 30 left)
    expect(sim.apply({ type: 'build', slot: 1, hero: 'knight' })).toEqual({ ok: true });
    expect(sim.snapshot().gold).toBe(30);
    expect(sim.apply({ type: 'build', slot: 2, hero: 'pyromancer' }).ok).toBe(false);

    // Promote empty slot fails
    expect(sim.apply({ type: 'promote', slot: 5 }).ok).toBe(false);
    // Promote Ranger costs 72 -> fails with 30 gold
    expect(sim.apply({ type: 'promote', slot: 0 }).ok).toBe(false);

    // Sell Knight (spent 70) -> refunds 70% = 49 gold -> 30 + 49 = 79 gold
    expect(sim.apply({ type: 'sell', slot: 1 })).toEqual({ ok: true });
    expect(sim.snapshot().gold).toBe(79);
    expect(sim.snapshot().heroes[1]).toBeNull();
    // Sell empty slot fails
    expect(sim.apply({ type: 'sell', slot: 1 }).ok).toBe(false);

    // Promote Ranger (72) -> 7 gold left, promoted = true
    expect(sim.apply({ type: 'promote', slot: 0 })).toEqual({ ok: true });
    expect(sim.snapshot().gold).toBe(7);
    expect(sim.snapshot().heroes[0]?.promoted).toBe(true);
    // Promoting again fails
    expect(sim.apply({ type: 'promote', slot: 0 }).ok).toBe(false);

    // Sell promoted Ranger (spent 60 + 72 = 132) -> 70% = floor(132 * 0.7) = 92 -> 7 + 92 = 99 gold
    expect(sim.apply({ type: 'sell', slot: 0 })).toEqual({ ok: true });
    expect(sim.snapshot().gold).toBe(99);

    // Fusion requires two occupied slots.
    expect(sim.apply({ type: 'fuse', slot: 0, with: 1 })).toEqual({
      ok: false,
      reason: 'both slots must contain a hero',
    });
    expect(sim.snapshot().gold).toBe(99);

    // startWave grants early start bonus (capped at +40) and rejects second startWave during wave
    expect(sim.apply({ type: 'startWave' })).toEqual({ ok: true });
    expect(sim.snapshot().gold).toBe(99 + 40);
    expect(sim.snapshot().phase).toBe('wave');
    expect(sim.apply({ type: 'startWave' }).ok).toBe(false);
  });

  it('caps early-start bonus at +40 and awards +5 per remaining whole second', () => {
    const sim = createSim(makeConfig({ modifier: 'night' })); // 120 gold
    // Advance 10.5 seconds = 315 ticks -> 135 ticks left = 4 whole seconds -> +20 gold
    for (let i = 0; i < 315; i += 1) sim.step();
    expect(sim.snapshot().buildTicksLeft).toBe(BUILD_PHASE_TICKS - 315);
    expect(sim.apply({ type: 'startWave' })).toEqual({ ok: true });
    expect(sim.snapshot().gold).toBe(STARTING_GOLD + 20);
  });

  it('awards end-of-wave bonus 20 + 5*wave and extra gold on Haste', () => {
    const sim = createSim(
      makeConfig({
        modifier: 'haste',
        waves: emptyWaves({ units: [{ unit: 'goblin', traits: [] }] }),
      }),
    );
    expect(sim.apply({ type: 'build', slot: 0, hero: 'ranger' })).toEqual({ ok: true }); // 120 - 60 = 60
    expect(sim.apply({ type: 'startWave' })).toEqual({ ok: true }); // +40 -> 100

    for (let t = 0; t < 1000; t += 1) {
      sim.step();
      if (sim.snapshot().waveIndex === 2) break;
    }

    expect(sim.snapshot().waveIndex).toBe(2);
    // +3 goblin bounty + (20 + 5*1 + 25 haste wave bonus) = +53 -> 153
    expect(sim.snapshot().gold).toBe(153);
  });

  it('gates tutorial wave 1 until the first hero is built', () => {
    const sim = createSim(makeConfig({ isTutorial: true, modifier: 'night' }));
    expect(sim.snapshot().waitingForFirstBuild).toBe(true);
    expect(sim.apply({ type: 'startWave' }).ok).toBe(false);

    // Wait 30 seconds -> still waiting for first build!
    for (let t = 0; t < 900; t += 1) sim.step();
    expect(sim.snapshot().phase).toBe('build');
    expect(sim.snapshot().waveIndex).toBe(1);
    expect(sim.snapshot().buildTicksLeft).toBe(BUILD_PHASE_TICKS);
    expect(sim.snapshot().waitingForFirstBuild).toBe(true);

    // Building first hero unblocks countdown and startWave
    expect(sim.apply({ type: 'build', slot: 0, hero: 'ranger' })).toEqual({ ok: true });
    expect(sim.snapshot().waitingForFirstBuild).toBe(false);
    sim.step();
    expect(sim.snapshot().buildTicksLeft).toBe(BUILD_PHASE_TICKS - 1);
    expect(sim.apply({ type: 'startWave' })).toEqual({ ok: true });
    expect(sim.snapshot().phase).toBe('wave');
  });

  it('applies daily modifiers: Night, Gold Rush, Swarm, Iron Tide, Blessing', () => {
    const modifiers: readonly ModifierId[] = ['night', 'goldRush', 'swarm', 'ironTide', 'blessing'];
    for (const mod of modifiers) {
      const sim = createSim(makeConfig({ modifier: mod, waves: emptyWaves({ units: [{ unit: 'goblin', traits: [] }, { unit: 'goblin', traits: [] }, { unit: 'goblin', traits: [] }] }) }));
      if (mod === 'blessing') {
        expect(sim.snapshot().gold).toBe(160);
      } else {
        expect(sim.snapshot().gold).toBe(120);
      }
      if (mod === 'swarm') {
        sim.apply({ type: 'startWave' });
        for (let t = 0; t < 200; t += 1) sim.step();
        // 3 goblins * 1.4 -> 4 goblins with 21 HP each
        expect(sim.snapshot().villains.length).toBe(4);
        expect(sim.snapshot().villains[0]?.maxHp).toBe(21);
      }
    }

    // Gold Rush: +30% bounty (goblin 3 -> 4)
    const grSim = createSim(
      makeConfig({
        modifier: 'goldRush',
        waves: emptyWaves({ units: [{ unit: 'goblin', traits: [] }] }),
      }),
    );
    expect(grSim.apply({ type: 'build', slot: 0, hero: 'ranger' })).toEqual({ ok: true }); // 60
    expect(grSim.apply({ type: 'startWave' })).toEqual({ ok: true }); // +40 = 100
    for (let t = 0; t < 500; t += 1) {
      grSim.step();
      if (grSim.snapshot().waveIndex === 2) break;
    }
    expect(grSim.snapshot().gold).toBe(100 + 4 + 25);

    // Iron Tide: +1 armor (Ranger 8 vs Goblin base 0+1 = 1 armor -> 7 damage)
    const itSim = createSim(
      makeConfig({
        modifier: 'ironTide',
        waves: emptyWaves({ units: [{ unit: 'goblin', traits: [] }] }),
      }),
    );
    expect(itSim.apply({ type: 'build', slot: 0, hero: 'ranger' })).toEqual({ ok: true });
    expect(itSim.apply({ type: 'startWave' })).toEqual({ ok: true });
    let dmg = -1;
    for (let t = 0; t < 200; t += 1) {
      itSim.step();
      const ev = itSim.snapshot().events.find((e) => e.type === 'hit');
      if (ev && ev.type === 'hit') {
        dmg = ev.damage;
        break;
      }
    }
    expect(dmg).toBe(7);

    // Night: -20% hero range (Knight 1200 -> 960, cannot reach tile (4,2) which is 1000 away!)
    const nightSim = createSim(
      makeConfig({
        modifier: 'night',
        waves: emptyWaves({ units: [{ unit: 'goblin', traits: [] }] }),
      }),
    );
    expect(nightSim.apply({ type: 'build', slot: 1, hero: 'knight' })).toEqual({ ok: true });
    expect(nightSim.apply({ type: 'startWave' })).toEqual({ ok: true });
    let nightHit = false;
    for (let t = 0; t < 1200; t += 1) {
      nightSim.step();
      if (nightSim.snapshot().events.some((e) => e.type === 'hit')) {
        nightHit = true;
      }
      if (nightSim.snapshot().waveIndex === 2) break;
    }
    expect(nightHit).toBe(false);
  });

  it('tracks defeat, hpLostWave8, and score formula accurately', () => {
    // Let wave 8 leak 1 Necromancer (5 dmg) + 3 Skeleton Brutes (6 dmg) + 1 Goblin (1 dmg) = 12 dmg
    const wave8Heavy: WaveSpec = {
      units: [
        { unit: 'necromancer', traits: [] },
        { unit: 'skeletonBrute', traits: [] },
        { unit: 'skeletonBrute', traits: [] },
        { unit: 'skeletonBrute', traits: [] },
        { unit: 'goblin', traits: [] },
      ],
    };
    const waves: WaveSpec[] = Array.from({ length: WAVE_COUNT }, (_, i) =>
      i === 7 ? wave8Heavy : { units: [] },
    );
    const config = makeConfig({ modifier: 'night', waves, raid: wave8Heavy });

    // Start all 8 waves immediately with no heroes
    const sim = createSim(config);
    const log = [];
    while (!sim.done) {
      const snap = sim.snapshot();
      if (snap.phase === 'build') {
        sim.apply({ type: 'startWave' });
        log.push({ tick: snap.tick, cmd: { type: 'startWave' as const } });
      }
      sim.step();
    }

    const res = replay(config, log);
    expect(res.waveReached).toBe(8);
    expect(res.castleHp).toBeLessThan(CASTLE_MAX_HP);
    expect(res.hpLostWave8).toBe(CASTLE_MAX_HP - res.castleHp);
    expect(res.score).toBe(
      res.castleHp * 1000 + res.goldRemaining + res.killedRaidCost * 10,
    );
  });

  it('rejects non-monotonic ticks and illegal commands in replay, and caps stalled logs', () => {
    const config = makeConfig();

    // Non-monotonic ticks
    expect(() =>
      replay(config, [
        { tick: 10, cmd: { type: 'build', slot: 0, hero: 'ranger' } },
        { tick: 5, cmd: { type: 'startWave' } },
      ]),
    ).toThrow(/Non-monotonic/);

    // Illegal command
    expect(() =>
      replay(config, [{ tick: 0, cmd: { type: 'promote', slot: 0 } }]),
    ).toThrow(/Illegal command/);

    // Hero not in daily rotation
    const badHero: HeroId = 'cleric';
    expect(() =>
      replay(config, [{ tick: 0, cmd: { type: 'build', slot: 0, hero: badHero } }]),
    ).toThrow(/Illegal command/);

    // Trailing command after game end (empty waves win after 8 * 15s = 3600 ticks)
    const fastConfig = makeConfig({ waves: emptyWaves() });
    expect(() =>
      replay(fastConfig, [{ tick: 5000, cmd: { type: 'startWave' } }]),
    ).toThrow(/Trailing command/);

    // Stalled tutorial log (no build command) terminates at MAX_RUN_TICKS
    const stalled = replay(makeConfig({ isTutorial: true }), []);
    expect(stalled.ticks).toBe(MAX_RUN_TICKS);
    expect(stalled.outcome).toBe('defeat');
    expect(HERO_STATS.ranger.cost).toBe(60);
    expect(TICKS_PER_SECOND).toBe(30);
  });
});
