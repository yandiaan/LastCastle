import { describe, expect, it } from 'vitest';
import { FIXTURE_DAILY_SPEC } from '../content/fixtures';
import { WAVE_COUNT, type InputLog, type WaveSpec } from '../types';
import { createSim, replay, type SimConfig, type SimSnapshot } from './index';

const configFor = (units: WaveSpec['units'], wave = 1): SimConfig => ({
  ...FIXTURE_DAILY_SPEC,
  heroes: ['rogue', 'ranger', 'cleric', 'pyromancer'],
  waves: Array.from({ length: WAVE_COUNT }, (_, index) => ({
    units: index === wave - 1 ? units : [],
  })),
  raid: { units: [] },
  isTutorial: false,
});

const run = (
  config: SimConfig,
  log: InputLog,
  observe: (snapshot: SimSnapshot) => void = () => {},
) => {
  const sim = createSim(config);
  let nextCommand = 0;
  let snapshot = sim.snapshot();
  while (!sim.done && snapshot.tick < 10_000) {
    let entry = log[nextCommand];
    while (entry && entry.tick === snapshot.tick) {
      expect(sim.apply(entry.cmd)).toEqual({ ok: true });
      nextCommand += 1;
      entry = log[nextCommand];
    }
    sim.step();
    snapshot = sim.snapshot();
    observe(snapshot);
  }
  expect(nextCommand).toBe(log.length);
  expect(snapshot.phase).toBe('victory');
  const result = replay(config, log);
  expect(replay(config, log)).toEqual(result);
  expect(result).toMatchObject({
    outcome: 'victory', castleHp: snapshot.castleHp, goldRemaining: snapshot.gold, ticks: snapshot.tick,
  });
  return result;
};

const buildAndStart = (hero: SimConfig['heroes'][number], promoted = false): InputLog => {
  const log: InputLog = [{ tick: 0, cmd: { type: 'build', slot: 0, hero } }];
  if (promoted) log.push({ tick: 0, cmd: { type: 'promote', slot: 0 } });
  log.push({ tick: 0, cmd: { type: 'startWave' } });
  return log;
};

describe('Should units and traits (A-11)', () => {
  it.each([
    { slot: 1, promoted: false, interval: 14 },
    { slot: 1, promoted: true, interval: 12 },
    { slot: 2, promoted: true, interval: 18 },
  ])('replays a Cleric in slot $slot (promoted=$promoted) at the expected attack interval', ({
    slot, promoted, interval,
  }) => {
    const log: InputLog = [
      { tick: 0, cmd: { type: 'build', slot: 0, hero: 'ranger' } },
      { tick: 0, cmd: { type: 'build', slot, hero: 'cleric' } },
      { tick: 0, cmd: { type: 'startWave' } },
      { tick: 1, cmd: { type: 'startWave' } },
    ];
    if (promoted) log.push({ tick: 2, cmd: { type: 'promote', slot } });
    log.push({ tick: 2, cmd: { type: 'startWave' } });
    const cooldowns: number[] = [];
    run(configFor([{ unit: 'goblin', traits: [] }], 3), log, (snapshot) => {
      const cooldown = snapshot.heroes[0]?.cooldown ?? 0;
      cooldowns.push(cooldown);
      expect(snapshot.heroes[slot]?.cooldown).toBe(0);
    });
    expect(Math.max(...cooldowns)).toBe(interval);
  });

  it.each([
    { promoted: false, gold: 495 },
    { promoted: true, gold: 437 },
  ])('replays the per-kill Rogue bounty (promoted=$promoted)', ({ promoted, gold }) => {
    const result = run(configFor([{ unit: 'goblin', traits: [] }]), buildAndStart('rogue', promoted));
    expect(result.killedRaidCost).toBe(1);
    expect(result.goldRemaining).toBe(gold);
  });

  it('replays Orc Shieldbearer health, movement, armor and castle damage', () => {
    const hits: number[] = [];
    const result = run(configFor([{ unit: 'orcShieldbearer', traits: [] }]), buildAndStart('rogue'), (snapshot) => {
      if (snapshot.tick === 30) expect(snapshot.villains[0]).toMatchObject({ maxHp: 110, progress: 800 });
      for (const event of snapshot.events) if (event.type === 'hit') hits.push(event.damage);
    });
    expect(hits.length).toBeGreaterThan(0);
    expect(new Set(hits)).toEqual(new Set([1]));
    expect(result.castleHp).toBe(18);
  });

  it('replays the Armored trait reducing Ranger arrows by 3', () => {
    const hits: number[] = [];
    const result = run(configFor([{ unit: 'goblin', traits: ['armored'] }]), buildAndStart('ranger'), (snapshot) => {
      for (const event of snapshot.events) if (event.type === 'hit') hits.push(event.damage);
    });
    expect(hits).toEqual([5, 5, 5, 5, 5, 5]);
    expect(result.killedRaidCost).toBe(2);
  });

  it('replays one Slime split into two 20 HP children which pay no gold or score', () => {
    const children = new Set<number>();
    const deaths: number[] = [];
    const result = run(configFor([{ unit: 'slime', traits: [] }]), buildAndStart('pyromancer'), (snapshot) => {
      for (const villain of snapshot.villains) {
        if (villain.maxHp !== 20 || children.has(villain.id)) continue;
        expect(villain.hp).toBe(20);
        children.add(villain.id);
      }
      for (const event of snapshot.events) if (event.type === 'death') deaths.push(event.id);
    });
    expect(children.size).toBe(2);
    expect(deaths).toHaveLength(3);
    expect(deaths.slice(1).sort()).toEqual([...children].sort());
    expect(result.goldRemaining).toBe(456);
    expect(result.killedRaidCost).toBe(3);
  });

  it('replays a Necromancer summon kill without paying gold or score', () => {
    let summonedKills = 0;
    const result = run(configFor([{ unit: 'necromancer', traits: [] }]), buildAndStart('pyromancer'), (snapshot) => {
      for (const event of snapshot.events) {
        if (event.type === 'death' && event.unit === 'goblin') summonedKills += 1;
      }
    });
    expect(summonedKills).toBeGreaterThan(0);
    expect(result.goldRemaining).toBe(450);
    expect(result.killedRaidCost).toBe(0);
  });

  it('replays Dark Priest pulses of 5 HP within 1.5 tiles', () => {
    let previous: SimSnapshot | undefined;
    let sawFullPulse = false;
    let sawWoundedAllyOutsideRadius = false;
    run(configFor([
      { unit: 'orcShieldbearer', traits: [] },
      { unit: 'orcShieldbearer', traits: [] },
      { unit: 'darkPriest', traits: [] },
    ]), buildAndStart('ranger'), (snapshot) => {
      const priest = previous?.villains.find((villain) => villain.unit === 'darkPriest');
      for (const villain of snapshot.villains) {
        const old = previous?.villains.find(({ id }) => id === villain.id);
        if (!old) continue;
        const damage = snapshot.events.reduce((total, event) =>
          event.type === 'hit' && event.id === villain.id ? total + event.damage : total, 0);
        const pulse = priest && priest.id !== villain.id && (snapshot.tick - 60) % 30 === 0;
        const inRange = priest && (priest.x - old.x) ** 2 + (priest.y - old.y) ** 2 <= 1500 ** 2;
        const restored = pulse && inRange ? Math.min(5, old.maxHp - old.hp) : 0;
        if (restored === 5) sawFullPulse = true;
        if (pulse && !inRange && old.hp < old.maxHp) sawWoundedAllyOutsideRadius = true;
        expect(villain.hp + damage - old.hp).toBe(restored);
      }
      previous = snapshot;
    });
    expect(sawFullPulse).toBe(true);
    expect(sawWoundedAllyOutsideRadius).toBe(true);
  });

  it('replays fractional Regenerating healing for a 110 HP Orc at 2% per second', () => {
    let damage = 0;
    let firstHitTick = 0;
    let healed = 0;
    run(configFor([{ unit: 'orcShieldbearer', traits: ['regenerating'] }]), buildAndStart('ranger'), (snapshot) => {
      for (const event of snapshot.events) {
        if (event.type !== 'hit') continue;
        firstHitTick ||= snapshot.tick;
        damage += event.damage;
      }
      if (firstHitTick && snapshot.tick === firstHitTick + 150) {
        healed = (snapshot.villains[0]?.hp ?? 0) + damage - 110;
      }
    });
    expect(healed).toBe(11);
  });
});
