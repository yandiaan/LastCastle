import { describe, expect, it } from 'vitest';
import { HERO_STATS, VILLAIN_STATS } from '../content/index';
import { BUILD_SLOTS } from '../content/map';
import { WAVE_COUNT, type HeroId, type ModifierId, type WaveSpec } from '../types';
import { createSim, type SimConfig } from './index';
import { distSq } from './math';
import { slotPosition } from './path';

const makeWaves = (wave1: WaveSpec): WaveSpec[] =>
  Array.from({ length: WAVE_COUNT }, (_, idx) => (idx === 0 ? wave1 : { units: [] }));

const makeConfig = (
  wave1: WaveSpec,
  overrides: Partial<{
    heroes: [HeroId, HeroId, HeroId, HeroId];
    modifier: ModifierId;
    seed: number;
    isTutorial: boolean;
  }> = {},
): SimConfig => ({
  day: '2026-12-04',
  dayIndex: 1,
  seed: overrides.seed ?? 12345,
  heroes: overrides.heroes ?? ['ranger', 'knight', 'frostMage', 'pyromancer'],
  modifier: overrides.modifier ?? 'blessing',
  waves: makeWaves(wave1),
  raid: { units: [] },
  isTutorial: overrides.isTutorial ?? false,
});

const stepTicks = (sim: ReturnType<typeof createSim>, ticks: number): void => {
  for (let i = 0; i < ticks; i += 1) {
    sim.step();
  }
};

describe('combat rules (A-03 & A-07)', () => {
  it('reduces physical damage by flat armor with a minimum of 1', () => {
    // Slot 2 is (2, 6), adjacent to path at (3, 8)/(1, 5). Slot 0 is (3, 3), right below path y=2 and right of x=4.
    // Rogue deals 5 physical; Orc Shieldbearer has 5 armor -> min 1 damage per hit.
    const config = makeConfig(
      { units: [{ unit: 'orcShieldbearer', traits: [] }] },
      { heroes: ['rogue', 'ranger', 'knight', 'frostMage'], modifier: 'blessing' },
    );
    const sim = createSim(config);
    expect(sim.apply({ type: 'build', slot: 0, hero: 'rogue' })).toEqual({ ok: true });
    expect(sim.apply({ type: 'startWave' })).toEqual({ ok: true });

    let hitDamages: number[] = [];
    for (let t = 0; t < 300; t += 1) {
      sim.step();
      const snap = sim.snapshot();
      for (const ev of snap.events) {
        if (ev.type === 'hit') hitDamages.push(ev.damage);
      }
      if (hitDamages.length >= 2) break;
    }

    expect(hitDamages.length).toBeGreaterThanOrEqual(1);
    expect(hitDamages[0]).toBe(1);

    // Ranger deals 8 physical vs Skeleton Brute (armor 2) -> 6 damage per arrow.
    const sim2 = createSim(
      makeConfig({ units: [{ unit: 'skeletonBrute', traits: [] }] }, { modifier: 'blessing' }),
    );
    expect(sim2.apply({ type: 'build', slot: 0, hero: 'ranger' })).toEqual({ ok: true });
    expect(sim2.apply({ type: 'startWave' })).toEqual({ ok: true });

    hitDamages = [];
    for (let t = 0; t < 300; t += 1) {
      sim2.step();
      const snap = sim2.snapshot();
      for (const ev of snap.events) {
        if (ev.type === 'hit') hitDamages.push(ev.damage);
      }
      if (hitDamages.length >= 1) break;
    }
    expect(hitDamages[0]).toBe(8 - VILLAIN_STATS.skeletonBrute.armor);
  });

  it('magic damage ignores armor', () => {
    const config = makeConfig(
      { units: [{ unit: 'orcShieldbearer', traits: [] }] },
      { modifier: 'blessing' },
    );
    const sim = createSim(config);
    expect(sim.apply({ type: 'build', slot: 0, hero: 'frostMage' })).toEqual({ ok: true });
    expect(sim.apply({ type: 'startWave' })).toEqual({ ok: true });

    let firstHit = -1;
    for (let t = 0; t < 300; t += 1) {
      sim.step();
      for (const ev of sim.snapshot().events) {
        if (ev.type === 'hit') {
          firstHit = ev.damage;
          break;
        }
      }
      if (firstHit >= 0) break;
    }

    expect(firstHit).toBe(HERO_STATS.frostMage.base.damage);
  });

  it('ghost is immune to physical damage but takes magic damage', () => {
    const ghostOnly = makeConfig(
      { units: [{ unit: 'ghost', traits: [] }] },
      { modifier: 'blessing' },
    );

    const physSim = createSim(ghostOnly);
    expect(physSim.apply({ type: 'build', slot: 0, hero: 'ranger' })).toEqual({ ok: true });
    expect(physSim.apply({ type: 'build', slot: 1, hero: 'knight' })).toEqual({ ok: true });
    expect(physSim.apply({ type: 'startWave' })).toEqual({ ok: true });

    let sawZeroHit = false;
    let leaked = false;
    for (let t = 0; t < 1500; t += 1) {
      physSim.step();
      const snap = physSim.snapshot();
      for (const ev of snap.events) {
        if (ev.type === 'hit' && ev.damage === 0) sawZeroHit = true;
        if (ev.type === 'leak') leaked = true;
      }
      if (leaked) break;
    }
    expect(sawZeroHit).toBe(true);
    expect(leaked).toBe(true);
    expect(physSim.snapshot().castleHp).toBe(19);

    const magicSim = createSim(ghostOnly);
    expect(magicSim.apply({ type: 'build', slot: 0, hero: 'pyromancer' })).toEqual({ ok: true });
    expect(magicSim.apply({ type: 'startWave' })).toEqual({ ok: true });

    let killed = false;
    for (let t = 0; t < 1500; t += 1) {
      magicSim.step();
      for (const ev of magicSim.snapshot().events) {
        if (ev.type === 'death' && ev.unit === 'ghost') killed = true;
      }
      if (killed) break;
    }
    expect(killed).toBe(true);
    expect(magicSim.snapshot().castleHp).toBe(20);
  });

  it('flying villains can only be hit by targetsAir heroes', () => {
    const impOnly = makeConfig(
      { units: [{ unit: 'imp', traits: [] }] },
      { modifier: 'blessing' },
    );

    // Knight has targetsAir: false -> cannot hit Imp at all.
    const knightSim = createSim(impOnly);
    expect(knightSim.apply({ type: 'build', slot: 1, hero: 'knight' })).toEqual({ ok: true });
    expect(knightSim.apply({ type: 'startWave' })).toEqual({ ok: true });

    let anyHit = false;
    let leaked = false;
    for (let t = 0; t < 1500; t += 1) {
      knightSim.step();
      for (const ev of knightSim.snapshot().events) {
        if (ev.type === 'hit') anyHit = true;
        if (ev.type === 'leak') leaked = true;
      }
      if (leaked) break;
    }
    expect(anyHit).toBe(false);
    expect(leaked).toBe(true);

    // Ranger has targetsAir: true -> kills Imp.
    const rangerSim = createSim(impOnly);
    expect(rangerSim.apply({ type: 'build', slot: 1, hero: 'ranger' })).toEqual({ ok: true });
    expect(rangerSim.apply({ type: 'startWave' })).toEqual({ ok: true });

    let impKilled = false;
    for (let t = 0; t < 1500; t += 1) {
      rangerSim.step();
      for (const ev of rangerSim.snapshot().events) {
        if (ev.type === 'death' && ev.unit === 'imp') impKilled = true;
      }
      if (impKilled) break;
    }
    expect(impKilled).toBe(true);
    expect(rangerSim.snapshot().castleHp).toBe(20);
  });

  it('targets the villain furthest along the path ("first") and spawns deterministic projectiles', () => {
    // Two goblins spawn 30 ticks apart; Ranger in slot 0 hits the leading goblin (id 1) first.
    const config = makeConfig(
      {
        units: [
          { unit: 'goblin', traits: [] },
          { unit: 'goblin', traits: [] },
        ],
      },
      { modifier: 'blessing' },
    );
    const sim = createSim(config);
    expect(sim.apply({ type: 'build', slot: 0, hero: 'ranger' })).toEqual({ ok: true });
    expect(sim.apply({ type: 'startWave' })).toEqual({ ok: true });

    let sawProjectile = false;
    let firstHitId = -1;
    for (let t = 0; t < 200; t += 1) {
      sim.step();
      const snap = sim.snapshot();
      if (snap.projectiles.length > 0) sawProjectile = true;
      for (const ev of snap.events) {
        if (ev.type === 'hit' && firstHitId === -1) {
          firstHitId = ev.id;
        }
      }
      if (sawProjectile && firstHitId !== -1) break;
    }

    expect(sawProjectile).toBe(true);
    expect(firstHitId).toBe(1);
  });

  it('promoted Ranger fires 2 arrows per attack', () => {
    const config = makeConfig(
      { units: [{ unit: 'skeletonBrute', traits: [] }] },
      { modifier: 'blessing' },
    );
    const sim = createSim(config);
    expect(sim.apply({ type: 'build', slot: 0, hero: 'ranger' })).toEqual({ ok: true });
    expect(sim.apply({ type: 'promote', slot: 0 })).toEqual({ ok: true });
    expect(sim.apply({ type: 'startWave' })).toEqual({ ok: true });

    let maxArrowsInFlight = 0;
    for (let t = 0; t < 150; t += 1) {
      sim.step();
      const snap = sim.snapshot();
      if (snap.projectiles.length > maxArrowsInFlight) {
        maxArrowsInFlight = snap.projectiles.length;
      }
      if (maxArrowsInFlight >= 2) break;
    }
    expect(maxArrowsInFlight).toBe(2);
  });

  it('applies Frost Mage single-target slow and Archmage area slow', () => {
    // Base Frost Mage: slows only primary target, not the second goblin behind it.
    const twoGoblins = makeConfig(
      {
        units: [
          { unit: 'goblin', traits: [] },
          { unit: 'goblin', traits: [] },
        ],
      },
      { modifier: 'blessing' },
    );
    const baseSim = createSim(twoGoblins);
    expect(baseSim.apply({ type: 'build', slot: 0, hero: 'frostMage' })).toEqual({ ok: true });
    expect(baseSim.apply({ type: 'startWave' })).toEqual({ ok: true });

    // Wait until both goblins are spawned and at least one is slowed
    stepTicks(baseSim, 60);
    const baseSnap = baseSim.snapshot();
    expect(baseSnap.villains).toHaveLength(2);
    const slowedCountBase = baseSnap.villains.filter((v) => v.slowed).length;
    expect(slowedCountBase).toBe(1);
    const leadBase = baseSnap.villains.find((v) => v.slowed);
    const trailBase = baseSnap.villains.find((v) => !v.slowed);
    expect(leadBase).toBeDefined();
    expect(trailBase).toBeDefined();
    // Slowed goblin (65% speed) covers less progress over next 10 ticks than un-slowed (650 vs 1000).
    const p1Before = leadBase!.progress;
    const p2Before = trailBase!.progress;
    stepTicks(baseSim, 10);
    const afterBase = baseSim.snapshot();
    const p1Delta = (afterBase.villains.find((v) => v.id === leadBase!.id)?.progress ?? 0) - p1Before;
    const p2Delta = (afterBase.villains.find((v) => v.id === trailBase!.id)?.progress ?? 0) - p2Before;
    expect(p1Delta).toBeLessThan(p2Delta);

    // Promoted Archmage: area slow (r = 1000 milli-tiles).
    // Two skeletonBrutes walk at 600 milli-tiles/s, so 30 ticks apart = 600 milli-tiles apart (< 1000 radius!).
    const archWave2Config: SimConfig = {
      ...makeConfig({ units: [{ unit: 'goblin', traits: [] }] }, { modifier: 'blessing' }),
      waves: [
        { units: [{ unit: 'goblin', traits: [] }] },
        {
          units: [
            { unit: 'skeletonBrute', traits: [] },
            { unit: 'skeletonBrute', traits: [] },
          ],
        },
        { units: [] },
        { units: [] },
        { units: [] },
        { units: [] },
        { units: [] },
        { units: [] },
      ],
    };
    const simArch = createSim(archWave2Config);
    expect(simArch.apply({ type: 'build', slot: 0, hero: 'frostMage' })).toEqual({ ok: true });
    expect(simArch.apply({ type: 'startWave' })).toEqual({ ok: true });
    // Clear wave 1 (goblin dies, +3 bounty + 25 wave bonus -> gold >= 80 + 28 = 108 >= 96 promoteCost)
    for (let t = 0; t < 600; t += 1) {
      simArch.step();
      if (simArch.snapshot().waveIndex === 2) break;
    }
    expect(simArch.snapshot().waveIndex).toBe(2);
    expect(simArch.apply({ type: 'promote', slot: 0 })).toEqual({ ok: true });
    expect(simArch.apply({ type: 'startWave' })).toEqual({ ok: true });

    // Wait until both skeletonBrutes are within 600 milli-tiles of each other and Archmage hits #1
    let bothSlowed = false;
    for (let t = 0; t < 200; t += 1) {
      simArch.step();
      const snap = simArch.snapshot();
      if (snap.villains.length === 2 && snap.villains.every((v) => v.slowed)) {
        bothSlowed = true;
        break;
      }
    }
    expect(bothSlowed).toBe(true);
  });

  it('applies base Pyromancer AoE + burn and Flamecaller stronger AoE + burn', () => {
    // Base Pyromancer: 10 magic dmg AoE (r=1000) + 3 dmg/s burn for 90 ticks (9 burn dmg -> 19 total).
    const bruteConfig = makeConfig(
      {
        units: [
          { unit: 'skeletonBrute', traits: [] },
          { unit: 'skeletonBrute', traits: [] },
        ],
      },
      { modifier: 'blessing' },
    );
    const pyroSim = createSim(bruteConfig);
    // Slot 2 is further along the path so both Brutes have spawned (600 milli-tiles apart) before entering range.
    expect(pyroSim.apply({ type: 'build', slot: 2, hero: 'pyromancer' })).toEqual({ ok: true });
    expect(pyroSim.apply({ type: 'startWave' })).toEqual({ ok: true });

    // Wait until both skeletonBrutes are hit by the first blast, then sell pyro.
    let bothHit = false;
    for (let t = 0; t < 400; t += 1) {
      pyroSim.step();
      const snap = pyroSim.snapshot();
      const hitsThisTick = snap.events.filter((e) => e.type === 'hit');
      if (hitsThisTick.length === 2 && snap.villains.length === 2) {
        bothHit = true;
        break;
      }
    }
    expect(bothHit).toBe(true);
    for (const v of pyroSim.snapshot().villains) {
      expect(v.burning).toBe(true);
      expect(v.hp).toBe(150); // 160 - 10 AoE magic dmg
    }

    expect(pyroSim.apply({ type: 'sell', slot: 2 })).toEqual({ ok: true });
    stepTicks(pyroSim, 95); // Let full 3s burn finish
    for (const v of pyroSim.snapshot().villains) {
      expect(v.burning).toBe(false);
      expect(v.hp).toBe(141); // 150 - 9 burn damage
    }

    // Promoted Flamecaller: AoE r=1000 hitting 2 clustered Skeleton Brutes + 5 dmg/s burn on both.
    const flameConfig: SimConfig = {
      ...makeConfig({ units: [{ unit: 'goblin', traits: [] }] }, { modifier: 'blessing' }),
      waves: [
        { units: [{ unit: 'goblin', traits: [] }, { unit: 'goblin', traits: [] }] },
        { units: [{ unit: 'goblin', traits: [] }, { unit: 'goblin', traits: [] }] },
        {
          units: [
            { unit: 'skeletonBrute', traits: [] },
            { unit: 'skeletonBrute', traits: [] },
          ],
        },
        { units: [] },
        { units: [] },
        { units: [] },
        { units: [] },
        { units: [] },
      ],
    };
    const flameSim = createSim(flameConfig);
    expect(flameSim.apply({ type: 'build', slot: 0, hero: 'pyromancer' })).toEqual({ ok: true });
    for (let w = 1; w <= 2; w += 1) {
      expect(flameSim.apply({ type: 'startWave' })).toEqual({ ok: true });
      for (let t = 0; t < 600; t += 1) {
        flameSim.step();
        if (flameSim.snapshot().waveIndex > w) break;
      }
    }
    expect(flameSim.snapshot().waveIndex).toBe(3);
    expect(flameSim.apply({ type: 'promote', slot: 0 })).toEqual({ ok: true });
    expect(flameSim.apply({ type: 'startWave' })).toEqual({ ok: true });

    let bothHitAndBurning = false;
    for (let t = 0; t < 200; t += 1) {
      flameSim.step();
      const snap = flameSim.snapshot();
      if (
        snap.villains.length === 2 &&
        snap.villains.every((v) => v.hp < 160 && v.burning)
      ) {
        bothHitAndBurning = true;
        break;
      }
    }
    expect(bothHitAndBurning).toBe(true);
  });

  it('Knight cleaves all ground villains in radius', () => {
    // Slot 1 is tile (4, 3). Path passes (4,2), (3,2), (2,2), (4,1)...
    // Multiple skeleton brutes within 1200 milli-tiles of slot 1 get hit by a single cleave!
    const config = makeConfig(
      {
        units: [
          { unit: 'skeletonBrute', traits: [] },
          { unit: 'skeletonBrute', traits: [] },
        ],
      },
      { modifier: 'blessing' },
    );
    const sim = createSim(config);
    expect(sim.apply({ type: 'build', slot: 1, hero: 'knight' })).toEqual({ ok: true });
    expect(sim.apply({ type: 'startWave' })).toEqual({ ok: true });

    let cleavedBoth = false;
    for (let t = 0; t < 300; t += 1) {
      sim.step();
      const snap = sim.snapshot();
      const hitsThisTick = snap.events.filter((e) => e.type === 'hit');
      if (hitsThisTick.length === 2) {
        cleavedBoth = true;
        break;
      }
    }
    expect(cleavedBoth).toBe(true);

    // Verify slot 1 distance sanity check
    expect(BUILD_SLOTS[1]).toEqual({ x: 4, y: 3 });
    const pos = slotPosition(1);
    expect(distSq(pos.x, pos.y, 4500, 2500)).toBe(1000 * 1000);
  });

  it('Necromancer summons 1 Goblin behind itself every 4 s (A-07)', () => {
    const config = makeConfig(
      { units: [{ unit: 'necromancer', traits: [] }] },
      { modifier: 'blessing' },
    );
    const sim = createSim(config);
    expect(sim.apply({ type: 'startWave' })).toEqual({ ok: true });

    // Run 250 ticks (over 8 seconds -> should summon at tick 120 and 240 of wave)
    const summonEvents: Array<{ tick: number; progressGap: number }> = [];
    for (let t = 0; t < 250; t += 1) {
      sim.step();
      const snap = sim.snapshot();
      for (const ev of snap.events) {
        if (ev.type === 'summon') {
          expect(ev.unit).toBe('goblin');
          const necro = snap.villains.find((v) => v.id === ev.summonerId);
          const goblin = snap.villains.find((v) => v.id === ev.id);
          expect(necro).toBeDefined();
          expect(goblin).toBeDefined();
          if (necro && goblin) {
            expect(goblin.progress).toBeLessThan(necro.progress);
            summonEvents.push({
              tick: snap.tick,
              progressGap: necro.progress - goblin.progress,
            });
          }
        }
      }
    }

    expect(summonEvents).toHaveLength(2);
    expect(summonEvents[1]!.tick - summonEvents[0]!.tick).toBe(120);
  });

  it('applies Swift (1.4x speed) and Shielded (absorbs first 40 damage) traits (A-07)', () => {
    const config = makeConfig(
      {
        units: [
          { unit: 'goblin', traits: ['swift'] },
          { unit: 'goblin', traits: ['shielded'] },
        ],
      },
      { modifier: 'blessing' },
    );
    const sim = createSim(config);
    expect(sim.apply({ type: 'startWave' })).toEqual({ ok: true });

    // Wait 31 ticks so both spawn
    stepTicks(sim, 31);
    const snap = sim.snapshot();
    const swiftGoblin = snap.villains.find((v) => v.id === 1);
    const shieldedGoblin = snap.villains.find((v) => v.id === 2);
    expect(swiftGoblin?.traits).toEqual(['swift']);
    expect(shieldedGoblin?.shieldLeft).toBe(40);
    // Swift goblin moves at 1400 milli-tiles/s -> after 31 ticks >= 1400 milli-tiles
    expect(swiftGoblin?.progress).toBeGreaterThanOrEqual(1400);

    // Build Ranger to test Shielded absorbs first 40 damage on a single shielded Brute
    const shieldSim = createSim(
      makeConfig({ units: [{ unit: 'skeletonBrute', traits: ['shielded'] }] }, { modifier: 'blessing' }),
    );
    expect(shieldSim.apply({ type: 'build', slot: 0, hero: 'pyromancer' })).toEqual({ ok: true });
    expect(shieldSim.apply({ type: 'startWave' })).toEqual({ ok: true });

    // Pyromancer hits for 10 magic damage -> shield drops from 40 to 30, HP stays 160!
    let hitObserved = false;
    for (let t = 0; t < 200; t += 1) {
      shieldSim.step();
      const s = shieldSim.snapshot();
      if (s.events.some((e) => e.type === 'hit')) {
        expect(s.villains[0]?.shieldLeft).toBe(30);
        expect(s.villains[0]?.hp).toBe(160);
        hitObserved = true;
        break;
      }
    }
    expect(hitObserved).toBe(true);
  });
});
