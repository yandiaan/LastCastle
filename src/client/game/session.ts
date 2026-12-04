import type { ApplyResult, Sim, SimEvent, SimSnapshot } from '../../shared/sim';
import { TICKS_PER_SECOND } from '../../shared/types';
import type { Command, InputLog } from '../../shared/types';

export class SiegeSession {
  previous: SimSnapshot;
  current: SimSnapshot;
  speed: 1 | 2 = 1;
  paused = false;
  private readonly entries: InputLog = [];
  private readonly eventQueue: SimEvent[] = [];
  private elapsed = 0;

  constructor(private readonly sim: Sim) {
    this.current = this.previous = sim.snapshot();
    this.enqueueEvents(this.current.events);
  }

  private enqueueEvents(events: readonly SimEvent[]): void {
    if (events.length === 0) return;
    this.eventQueue.push(...events);
    if (this.eventQueue.length > 512) {
      this.eventQueue.splice(0, this.eventQueue.length - 512);
    }
  }

  consumeEvents(): readonly SimEvent[] {
    if (this.eventQueue.length === 0) return [];
    return this.eventQueue.splice(0, this.eventQueue.length);
  }

  get log(): InputLog {
    return this.entries.slice();
  }

  get alpha(): number {
    return this.sim.done ? 1 : this.elapsed / 1000;
  }

  advance(deltaMs: number): void {
    if (this.paused || this.current.waitingForFirstBuild || this.sim.done) return;

    // Ignore time spent suspended or stalled instead of fast-forwarding after a tab switch.
    this.elapsed += Math.min(deltaMs, 250) * TICKS_PER_SECOND * this.speed;
    while (this.elapsed >= 1000 && !this.sim.done) {
      this.elapsed -= 1000;
      this.previous = this.current;
      this.sim.step();
      this.current = this.sim.snapshot();
      this.enqueueEvents(this.current.events);
    }
  }

  apply(cmd: Command): ApplyResult {
    if (this.paused) return { ok: false, reason: 'Resume the siege first.' };

    const { tick } = this.current;
    const result = this.sim.apply(cmd);
    if (result.ok) {
      this.entries.push({ tick, cmd });
      this.current = this.sim.snapshot();
      this.enqueueEvents(this.current.events);
    }
    return result;
  }
}
