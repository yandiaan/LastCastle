import { describe, expect, it } from 'vitest';
import { FIXTURE_DAILY_SPEC } from '../../shared/content/fixtures';
import { createSim } from '../../shared/sim';
import { createFakeSim } from './dev/fakeSim';
import { SiegeSession } from './session';

const config = { ...FIXTURE_DAILY_SPEC, isTutorial: false };

describe('SiegeSession', () => {
  it('steps at 30 Hz, doubles speed, and freezes the snapshot while paused', () => {
    const run = new SiegeSession(createFakeSim(config));
    run.advance(50);
    expect([run.previous.tick, run.current.tick, run.alpha]).toEqual([0, 1, 0.5]);
    run.speed = 2;
    run.advance(75);
    expect([run.previous.tick, run.current.tick, run.alpha]).toEqual([5, 6, 0]);
    run.paused = true;
    run.advance(100);
    expect(run.current.tick).toBe(6);
    expect(run.log).toEqual([]);
  });

  it('logs accepted commands at their exact ticks and in input order', () => {
    const run = new SiegeSession(createFakeSim(config));
    expect(run.apply({ type: 'sell', slot: 0 }).ok).toBe(false);
    run.advance(100);
    const build = { type: 'build', slot: 0, hero: 'ranger' } as const;
    const promote = { type: 'promote', slot: 0 } as const;
    expect(run.apply(build).ok).toBe(true);
    expect(run.apply(promote).ok).toBe(true);
    expect(run.apply({ type: 'promote', slot: 0 }).ok).toBe(false);
    expect(run.log).toEqual([{ tick: 3, cmd: build }, { tick: 3, cmd: promote }]);
    expect(run.current.gold).toBe(28);
  });

  it('logs a fusion command with the selected partner', () => {
    const waves = [...config.waves.slice(0, 4).map(() => ({ units: [] })), ...config.waves.slice(4)];
    const run = new SiegeSession(createSim({ ...config, waves }));
    for (let wave = 0; wave < 4; wave += 1) {
      expect(run.apply({ type: 'startWave' }).ok).toBe(true);
      run.advance(34);
    }
    const first = { type: 'build', slot: 0, hero: 'ranger' } as const;
    const second = { type: 'build', slot: 1, hero: 'pyromancer' } as const;
    expect(run.apply(first).ok).toBe(true);
    expect(run.apply({ type: 'promote', slot: 0 }).ok).toBe(true);
    expect(run.apply(second).ok).toBe(true);
    expect(run.apply({ type: 'promote', slot: 1 }).ok).toBe(true);
    const gold = run.current.gold;
    const fuse = { type: 'fuse', slot: 0, with: 1 } as const;
    expect(run.apply(fuse).ok).toBe(true);
    expect(run.log.at(-1)).toEqual({ tick: run.current.tick, cmd: fuse });
    expect(run.current.gold).toBe(gold - 60);
    expect(run.current.heroes[0]?.hero).toBe('flameArcher');
    expect(run.current.heroes[1]).toBeNull();
  });

  it('waits for the first tutorial placement without aging the input log', () => {
    const run = new SiegeSession(createFakeSim({ ...config, isTutorial: true }));
    run.advance(100);
    expect(run.current.tick).toBe(0);
    const cmd = { type: 'build', slot: 0, hero: 'ranger' } as const;
    expect(run.apply(cmd).ok).toBe(true);
    expect(run.log).toEqual([{ tick: 0, cmd }]);
    run.advance(100);
    expect(run.current.tick).toBe(3);
  });

  it('stops on defeat and reports terminal wave and castle damage', () => {
    const sim = createFakeSim({ ...config, waves: Array.from({ length: 8 }, () => config.raid) });
    const run = new SiegeSession(sim);
    for (let frame = 0; frame < 1_000 && !sim.done; frame++) {
      run.advance(250);
    }
    expect(sim.result).toMatchObject({ outcome: 'defeat', castleHp: 0, waveReached: 2 });
    const tick = run.current.tick;
    run.advance(250);
    expect(run.current.tick).toBe(tick);
  });

  it('buffers sim events across multi-tick frames until consumed', () => {
    const sim = createSim({ ...FIXTURE_DAILY_SPEC, isTutorial: false });
    const run = new SiegeSession(sim);
    expect(run.apply({ type: 'build', slot: 0, hero: 'ranger' }).ok).toBe(true);
    expect(run.apply({ type: 'startWave' }).ok).toBe(true);
    run.speed = 2;
    run.advance(100);
    const events = run.consumeEvents();
    expect(events.some((event) => event.type === 'build')).toBe(true);
    expect(events.some((event) => event.type === 'waveStart')).toBe(true);
    expect(run.consumeEvents()).toEqual([]);
  });
});
