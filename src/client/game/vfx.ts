import { isBoss } from '../../shared/content';
import { BUILD_SLOTS, MILLI_TILES_PER_TILE, TILE_SIZE_PX } from '../../shared/content/map';
import type { SimEvent, SimSnapshot } from '../../shared/sim';
import { SLOT_COUNT, type UnitId } from '../../shared/types';
import { playSfx } from '../audio/sfx';

const PX = TILE_SIZE_PX / MILLI_TILES_PER_TILE;
const HIT_FLASH_MS = 95;
const HIT_SQUASH_MS = 120;
const HERO_ATTACK_MS = 140;
const HERO_POP_MS = 220;
const CASTLE_SHAKE_MS = 220;
const CASTLE_FLASH_MS = 110;
const MAX_PARTICLES = 128;

// Hex numbers matching PALETTE in src/client/ui/palette.ts
const COLOR_FLASH = 0xf7f0e2;
const COLOR_SMOKE_LIGHT = 0xc9cfe0;
const COLOR_SMOKE_DARK = 0x9ca2b8;
const COLOR_GOLD = 0xffe382;
const COLOR_EMBER = 0xd96b1f;
const COLOR_BLOOD = 0xe84855;
const COLOR_FROST = 0x9be8f5;
const COLOR_MAGIC = 0xc285f0;
const COLOR_SLIME = 0x82d96c;

const SHAKE_PATTERN: readonly Readonly<{ x: number; y: number }>[] = [
  { x: -2, y: 1 },
  { x: 2, y: -2 },
  { x: -2, y: -1 },
  { x: 2, y: 1 },
  { x: -1, y: 1 },
  { x: 1, y: -1 },
];

export type PuffParticle = {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ageMs: number;
  lifeMs: number;
  size: number;
  color: number;
};

type HeroAnimState = {
  attackMs: number;
  popMs: number;
  lastCooldown: number;
};

function deathAccentColor(unit: UnitId): number {
  switch (unit) {
    case 'slime':
    case 'goblin':
      return COLOR_SLIME;
    case 'ghost':
    case 'darkPriest':
    case 'necromancer':
      return COLOR_MAGIC;
    case 'imp':
    case 'ogreWarlord':
      return COLOR_BLOOD;
    case 'wolfRider':
      return COLOR_EMBER;
    case 'skeletonBrute':
    case 'orcShieldbearer':
      return COLOR_SMOKE_LIGHT;
  }
}

export class SiegeVfx {
  readonly particles: PuffParticle[] = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    ageMs: 0,
    lifeMs: 1,
    size: 1,
    color: COLOR_SMOKE_LIGHT,
  }));

  private readonly villainHitMs = new Map<number, number>();
  private readonly heroAnims: HeroAnimState[] = Array.from({ length: SLOT_COUNT }, () => ({
    attackMs: 0,
    popMs: 0,
    lastCooldown: 0,
  }));

  private nextParticleCursor = 0;
  private castleShakeMs = 0;
  private castleFlashMs = 0;
  private elapsedMs = 0;
  private lastHitSfxAt = -1000;
  private lastDeathSfxAt = -1000;
  private lastReducedMotion = false;

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    lifeMs: number,
    size: number,
    color: number,
  ): void {
    const slot = this.particles[this.nextParticleCursor];
    this.nextParticleCursor = (this.nextParticleCursor + 1) % MAX_PARTICLES;
    if (!slot) return;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.vx = vx;
    slot.vy = vy;
    slot.ageMs = 0;
    slot.lifeMs = Math.max(1, lifeMs);
    slot.size = size;
    slot.color = color;
  }

  private spawnBurst(
    x: number,
    y: number,
    count: number,
    speedPxPerSec: number,
    lifeMs: number,
    size: number,
    primaryColor: number,
    secondaryColor: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (i % 2) * 0.35;
      const speed = speedPxPerSec * (0.65 + (i % 3) * 0.25);
      this.spawnParticle(
        x,
        y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 6,
        lifeMs,
        size,
        i % 2 === 0 ? primaryColor : secondaryColor,
      );
    }
  }

  private spawnSlotBurst(
    slot: number,
    count: number,
    speed: number,
    lifeMs: number,
    primary: number,
    secondary: number,
    yRatio = 0.5,
  ): void {
    const tile = BUILD_SLOTS[slot];
    if (!tile || this.lastReducedMotion) return;
    this.spawnBurst(
      (tile.x + 0.5) * TILE_SIZE_PX,
      (tile.y + yRatio) * TILE_SIZE_PX,
      count,
      speed,
      lifeMs,
      2,
      primary,
      secondary,
    );
  }

  private clearMotionEffects(): void {
    this.castleShakeMs = 0;
    this.castleFlashMs = 0;
    this.villainHitMs.clear();
    for (const anim of this.heroAnims) {
      anim.attackMs = 0;
      anim.popMs = 0;
    }
    for (const particle of this.particles) {
      if (particle.active && (particle.vx !== 0 || particle.vy !== 0)) {
        particle.active = false;
      }
    }
  }

  update(
    rawDeltaMs: number,
    events: readonly SimEvent[],
    snapshot: SimSnapshot,
    reducedMotion: boolean,
  ): void {
    const deltaMs = Math.min(Math.max(0, rawDeltaMs), 100);
    this.elapsedMs += deltaMs;
    if (reducedMotion && !this.lastReducedMotion) this.clearMotionEffects();
    this.lastReducedMotion = reducedMotion;

    if (this.castleShakeMs > 0) this.castleShakeMs = Math.max(0, this.castleShakeMs - deltaMs);
    if (this.castleFlashMs > 0) this.castleFlashMs = Math.max(0, this.castleFlashMs - deltaMs);

    for (const [id, remaining] of this.villainHitMs) {
      const next = remaining - deltaMs;
      if (next <= 0) this.villainHitMs.delete(id);
      else this.villainHitMs.set(id, next);
    }

    const dtSec = deltaMs / 1000;
    for (const particle of this.particles) {
      if (!particle.active) continue;
      particle.ageMs += deltaMs;
      if (particle.ageMs >= particle.lifeMs) {
        particle.active = false;
        continue;
      }
      particle.x += particle.vx * dtSec;
      particle.y += particle.vy * dtSec;
    }

    for (let slot = 0; slot < SLOT_COUNT; slot++) {
      const anim = this.heroAnims[slot];
      if (!anim) continue;
      if (anim.attackMs > 0) anim.attackMs = Math.max(0, anim.attackMs - deltaMs);
      if (anim.popMs > 0) anim.popMs = Math.max(0, anim.popMs - deltaMs);

      const hero = snapshot.heroes[slot] ?? null;
      if (hero) {
        if (hero.cooldown > anim.lastCooldown && !reducedMotion) {
          anim.attackMs = HERO_ATTACK_MS;
        }
        anim.lastCooldown = hero.cooldown;
      } else {
        anim.lastCooldown = 0;
      }
    }

    for (const event of events) {
      switch (event.type) {
        case 'hit': {
          if (this.elapsedMs - this.lastHitSfxAt >= 80) {
            this.lastHitSfxAt = this.elapsedMs;
            playSfx('hit');
          }
          if (!reducedMotion) {
            this.villainHitMs.set(event.id, HIT_SQUASH_MS);
            const px = event.x * PX;
            const py = event.y * PX;
            const sparkColor = event.damage === 0 ? COLOR_FROST : COLOR_GOLD;
            this.spawnBurst(px, py, 2, 18, 130, 1, sparkColor, COLOR_FLASH);
          }
          break;
        }
        case 'death': {
          this.villainHitMs.delete(event.id);
          if (this.elapsedMs - this.lastDeathSfxAt >= 65) {
            this.lastDeathSfxAt = this.elapsedMs;
            playSfx('death');
          }
          const px = event.x * PX;
          const py = event.y * PX;
          const accent = deathAccentColor(event.unit);
          if (reducedMotion) {
            this.spawnParticle(px - 1, py - 1, 0, 0, 220, 2, COLOR_SMOKE_DARK);
          } else {
            const count = isBoss(event.unit) ? 12 : 6;
            const speed = isBoss(event.unit) ? 34 : 24;
            this.spawnBurst(px, py, count, speed, 280, 2, COLOR_SMOKE_LIGHT, accent);
          }
          break;
        }
        case 'summon': {
          if (!reducedMotion) {
            this.spawnBurst(event.x * PX, event.y * PX, 4, 20, 240, 2, COLOR_MAGIC, COLOR_SMOKE_LIGHT);
          }
          break;
        }
        case 'leak': {
          playSfx('leak');
          if (!reducedMotion) {
            this.castleShakeMs = CASTLE_SHAKE_MS;
            this.castleFlashMs = CASTLE_FLASH_MS;
            this.spawnBurst(event.x * PX, event.y * PX, 6, 26, 240, 2, COLOR_BLOOD, COLOR_EMBER);
          }
          break;
        }
        case 'build': {
          playSfx('build');
          const anim = this.heroAnims[event.slot];
          if (anim && !reducedMotion) anim.popMs = HERO_POP_MS;
          this.spawnSlotBurst(event.slot, 5, 18, 210, COLOR_SMOKE_LIGHT, COLOR_GOLD, 0.6);
          break;
        }
        case 'promote': {
          playSfx('promote');
          const anim = this.heroAnims[event.slot];
          if (anim && !reducedMotion) anim.popMs = HERO_POP_MS;
          this.spawnSlotBurst(event.slot, 7, 22, 260, COLOR_GOLD, COLOR_FLASH);
          break;
        }
        case 'sell': {
          playSfx('sell');
          const anim = this.heroAnims[event.slot];
          if (anim) {
            anim.attackMs = 0;
            anim.popMs = 0;
            anim.lastCooldown = 0;
          }
          break;
        }
        case 'fuse': {
          playSfx('fuse');
          const anim = this.heroAnims[event.slot];
          if (anim && !reducedMotion) anim.popMs = HERO_POP_MS;
          const consumed = this.heroAnims[event.with];
          if (consumed) {
            consumed.attackMs = 0;
            consumed.popMs = 0;
            consumed.lastCooldown = 0;
          }
          this.spawnSlotBurst(event.with, 4, 16, 200, COLOR_MAGIC, COLOR_SMOKE_LIGHT);
          this.spawnSlotBurst(event.slot, 9, 24, 280, COLOR_GOLD, COLOR_MAGIC);
          break;
        }
        case 'waveStart': {
          playSfx('waveStart');
          break;
        }
        case 'waveEnd':
          break;
      }
    }
  }

  getShakeOffset(): Readonly<{ x: number; y: number }> {
    if (this.lastReducedMotion || this.castleShakeMs <= 0) return { x: 0, y: 0 };
    const step = Math.floor((CASTLE_SHAKE_MS - this.castleShakeMs) / 36) % SHAKE_PATTERN.length;
    return SHAKE_PATTERN[step] ?? { x: 0, y: 0 };
  }

  isCastleFlashing(): boolean {
    return !this.lastReducedMotion && this.castleFlashMs > 0;
  }

  getFlagFrame(): 0 | 1 {
    if (this.lastReducedMotion) return 0;
    return Math.floor(this.elapsedMs / 320) % 2 === 0 ? 0 : 1;
  }

  getElapsedMs(): number {
    return this.elapsedMs;
  }

  isVillainFlashing(id: number): boolean {
    if (this.lastReducedMotion) return false;
    const remaining = this.villainHitMs.get(id) ?? 0;
    return remaining > HIT_SQUASH_MS - HIT_FLASH_MS;
  }

  getVillainSquash(
    id: number,
    progress: number,
    baseSize: number,
  ): Readonly<{ w: number; h: number; hopY: number }> {
    if (this.lastReducedMotion) {
      return { w: baseSize, h: baseSize, hopY: 0 };
    }
    const hitRemaining = this.villainHitMs.get(id) ?? 0;
    if (hitRemaining > 0) {
      return { w: baseSize + 2, h: Math.max(4, baseSize - 2), hopY: 0 };
    }
    const stride = Math.floor(progress / 450) % 2;
    if (stride === 1) {
      return { w: baseSize + 1, h: baseSize - 1, hopY: -1 };
    }
    return { w: baseSize, h: baseSize, hopY: 0 };
  }

  getHeroSquash(slot: number): Readonly<{ w: number; h: number; offsetY: number }> {
    if (this.lastReducedMotion) {
      return { w: 8, h: 9, offsetY: 0 };
    }
    const anim = this.heroAnims[slot];
    if (!anim) return { w: 8, h: 9, offsetY: 0 };
    if (anim.popMs > 0) {
      if (anim.popMs > HERO_POP_MS * 0.55) return { w: 10, h: 7, offsetY: 1 };
      return { w: 7, h: 11, offsetY: -1 };
    }
    if (anim.attackMs > 0) {
      return { w: 7, h: 11, offsetY: -1 };
    }
    const bob = Math.floor((this.elapsedMs + slot * 170) / 550) % 2 === 0 ? 0 : -1;
    return { w: 8, h: 9, offsetY: bob };
  }
}
