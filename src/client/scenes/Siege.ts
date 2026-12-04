import { Scene } from 'phaser';
import type { GameObjects } from 'phaser';
import { isBoss } from '../../shared/content';
import { BUILD_SLOTS, MAP_HEIGHT, MAP_WIDTH, MILLI_TILES_PER_TILE, PATH_WAYPOINTS, TILE_SIZE_PX } from '../../shared/content/map';
import type { Tile } from '../../shared/content/map';
import type { ProjectileSnapshot, SimSnapshot, VillainSnapshot } from '../../shared/sim';
import { isFusedHeroId } from '../../shared/sim/fusion';
import type { FusedHeroId, HeroId, UnitId } from '../../shared/types';
import { playSfx } from '../audio/sfx';
import type { SiegeSession } from '../game/session';
import { SiegeVfx } from '../game/vfx';

const tileSize = TILE_SIZE_PX;
const px = tileSize / MILLI_TILES_PER_TILE;
const trail = 0x54586c;

const HERO_COLORS: Record<HeroId | FusedHeroId, { body: number; trim: number }> = {
  ranger: { body: 0x3fa34d, trim: 0x82d96c },
  knight: { body: 0x9ca2b8, trim: 0xc9cfe0 },
  frostMage: { body: 0x1e5a73, trim: 0x9be8f5 },
  pyromancer: { body: 0xd96b1f, trim: 0xffe382 },
  rogue: { body: 0x3e2059, trim: 0xc285f0 },
  cleric: { body: 0xe6d8bc, trim: 0xf2b632 },
  flameArcher: { body: 0xd96b1f, trim: 0x82d96c },
  paladin: { body: 0xf7f0e2, trim: 0xf2b632 },
  stormSage: { body: 0x45b6d6, trim: 0xc285f0 },
  shadowHunter: { body: 0x7c42b0, trim: 0x82d96c },
};

const VILLAIN_COLORS: Record<UnitId, number> = {
  goblin: 0x3fa34d,
  wolfRider: 0xd96b1f,
  imp: 0xc285f0,
  skeletonBrute: 0xe6d8bc,
  orcShieldbearer: 0x9ca2b8,
  ghost: 0x9be8f5,
  slime: 0x82d96c,
  darkPriest: 0x7c42b0,
  necromancer: 0x7c42b0,
  ogreWarlord: 0xb82535,
};

function drawCastle(
  graphics: GameObjects.Graphics,
  tile: Tile,
  hp: number,
  flashing: boolean,
  flagFrame: 0 | 1,
): void {
  const x = tile.x * tileSize;
  const y = tile.y * tileSize;
  const wallColor = flashing
    ? 0xe84855
    : hp > 12
      ? 0xc9cfe0
      : hp > 6
        ? 0x9ca2b8
        : hp > 0
          ? 0x54586c
          : 0x353746;

  graphics.fillStyle(wallColor);
  graphics.fillRect(x + 1, y + 5, 14, 11);
  for (const turret of [1, 7, 13]) graphics.fillRect(x + turret, y + 2, 2, 3);
  graphics.fillStyle(0x22232c).fillRect(x + 6, y + 10, 4, 6);

  // Damage cracks at <= 12 HP and <= 6 HP (PRD 4.8: 3 damage states).
  if (!flashing && hp <= 12 && hp > 0) {
    graphics.fillStyle(0x22232c).fillRect(x + 3, y + 7, 1, 4).fillRect(x + 4, y + 9, 1, 2);
  }
  if (!flashing && hp <= 6) {
    graphics.fillStyle(0x141826).fillRect(x + 11, y + 6, 2, 4).fillRect(x + 12, y + 10, 1, 3);
  }

  // Flag loop on the center turret.
  if (hp > 0) {
    graphics.fillStyle(0xf7f0e2).fillRect(x + 8, y, 1, 3);
    graphics.fillStyle(hp > 6 ? 0xf2b632 : 0xe84855);
    graphics.fillRect(x + 9, flagFrame === 0 ? y : y + 1, 3, 2);
  }
}

function drawMap(graphics: GameObjects.Graphics): void {
  for (let y = 0; y < MAP_HEIGHT; y++) {
    for (let x = 0; x < MAP_WIDTH; x++) {
      graphics.fillStyle((x + y) % 2 ? 0x1f273d : 0x141826);
      graphics.fillRect(x * tileSize, y * tileSize, tileSize, tileSize);
    }
  }
  graphics.fillStyle(trail);
  for (let index = 1; index < PATH_WAYPOINTS.length; index++) {
    const from = PATH_WAYPOINTS[index - 1];
    const to = PATH_WAYPOINTS[index];
    if (!from || !to) continue;
    graphics.fillRect(
      Math.min(from.x, to.x) * tileSize, Math.min(from.y, to.y) * tileSize,
      (Math.abs(from.x - to.x) + 1) * tileSize, (Math.abs(from.y - to.y) + 1) * tileSize,
    );
  }
  for (const { x, y } of BUILD_SLOTS) {
    graphics.fillStyle(0x9ca2b8).fillRect(x * tileSize + 1, y * tileSize + 1, 14, 14);
    graphics.fillStyle(0x324163).fillRect(x * tileSize + 2, y * tileSize + 2, 12, 12);
  }
}

export class Siege extends Scene {
  private actors: GameObjects.Graphics;
  private readonly vfx = new SiegeVfx();
  private readonly prevVillains = new Map<number, VillainSnapshot>();
  private readonly prevProjectiles = new Map<number, ProjectileSnapshot>();
  private finished = false;

  constructor(
    private readonly run: SiegeSession,
    private readonly refreshHud: () => void,
    private readonly finish: () => void,
    private readonly isReducedMotion: () => boolean = () => false,
  ) {
    super('Siege');
  }

  create(): void {
    drawMap(this.add.graphics());
    this.actors = this.add.graphics();
    this.drawActors(this.run.current, false);
  }

  override update(): void {
    const before = this.run.current;
    this.run.advance(this.game.loop.rawDelta);
    const state = this.run.current;
    const events = this.run.consumeEvents();
    const reducedMotion = this.isReducedMotion();

    this.vfx.update(this.game.loop.rawDelta, events, state, reducedMotion);
    const shake = this.vfx.getShakeOffset();
    this.cameras.main.setScroll(shake.x, shake.y);

    this.drawActors(state, reducedMotion);
    if (state !== before) this.refreshHud();

    if (!this.finished && (state.phase === 'defeat' || state.phase === 'victory')) {
      this.finished = true;
      this.cameras.main.setScroll(0, 0);
      playSfx(state.phase === 'victory' ? 'win' : 'lose');
      this.finish();
    }
  }

  private drawActors(state: SimSnapshot, reducedMotion: boolean): void {
    const graphics = this.actors.clear();
    const castleTile = PATH_WAYPOINTS.at(-1);
    if (castleTile) {
      drawCastle(
        graphics,
        castleTile,
        state.castleHp,
        this.vfx.isCastleFlashing(),
        this.vfx.getFlagFrame(),
      );
    }

    state.heroes.forEach((hero, slot) => {
      const tile = BUILD_SLOTS[slot];
      if (!tile || !hero) return;
      const squash = this.vfx.getHeroSquash(slot);
      const colors = HERO_COLORS[hero.hero];
      const baseX = tile.x * tileSize + 8;
      const footY = tile.y * tileSize + 13;
      const left = Math.round(baseX - squash.w / 2);
      const top = Math.round(footY - squash.h + squash.offsetY);

      if (hero.promoted) {
        graphics.fillStyle(0xf2b632).fillRect(tile.x * tileSize + 3, tile.y * tileSize + 12, 10, 2);
      }
      graphics.fillStyle(colors.body).fillRect(left, top, squash.w, squash.h);
      graphics.fillStyle(colors.trim).fillRect(left + 1, top, Math.max(2, squash.w - 2), 2);
      graphics.fillStyle(0x141826).fillRect(left + 1, top + 3, Math.max(2, squash.w - 2), 2);
      if (hero.promoted) {
        graphics.fillStyle(0xffe382).fillRect(baseX - 2, top - 2, 4, 2);
      }
      if (isFusedHeroId(hero.hero)) {
        graphics.fillStyle(colors.trim).fillRect(baseX - 1, top + 3, 2, 2);
      }
    });

    this.prevVillains.clear();
    for (const villain of this.run.previous.villains) {
      this.prevVillains.set(villain.id, villain);
    }
    const alpha = this.run.alpha;

    for (const villain of state.villains) {
      const old = this.prevVillains.get(villain.id) ?? villain;
      const x = (old.x + (villain.x - old.x) * alpha) * px;
      const y = (old.y + (villain.y - old.y) * alpha) * px;
      const boss = isBoss(villain.unit);
      const baseSize = boss ? 14 : 8;
      const squash = this.vfx.getVillainSquash(villain.id, villain.progress, baseSize);
      const left = Math.round(x - squash.w / 2);
      const top = Math.round(y + baseSize / 2 - squash.h + squash.hopY);

      const flashing = this.vfx.isVillainFlashing(villain.id);
      const bodyColor = flashing
        ? 0xf7f0e2
        : villain.slowed
          ? 0x45b6d6
          : VILLAIN_COLORS[villain.unit];

      if (!reducedMotion && villain.traits.includes('swift')) {
        graphics.fillStyle(0x9be8f5).fillRect(left - 3, top + 2, 2, 1).fillRect(left - 2, top + 5, 2, 1);
      }

      graphics.fillStyle(bodyColor).fillRect(left, top, squash.w, squash.h);

      if (!flashing && villain.traits.includes('armored')) {
        graphics.fillStyle(0xc9cfe0).fillRect(left, top, squash.w, 2);
      }
      if (boss && !flashing) {
        graphics.fillStyle(0xffe382).fillRect(left + 3, top - 2, squash.w - 6, 2);
      }
      if (villain.flying) {
        graphics.fillStyle(flashing ? 0xf7f0e2 : 0xe6d8bc)
          .fillRect(left - 2, top + 2, 2, 4)
          .fillRect(left + squash.w, top + 2, 2, 4);
      }
      if (villain.shieldLeft > 0) {
        graphics.lineStyle(1, 0x9be8f5, 1).strokeRect(left - 1, top - 1, squash.w + 2, squash.h + 2);
      }
      if (villain.burning) {
        graphics.fillStyle(0xd96b1f).fillRect(Math.round(x) - 1, top - 2, 2, 2);
      }
      if (villain.traits.includes('regenerating')) {
        graphics.fillStyle(0x82d96c).fillRect(left + squash.w - 2, top, 2, 2);
      }

      if (villain.hp < villain.maxHp) {
        const barLeft = Math.round(x - baseSize / 2);
        const barTop = top - 4;
        const fillWidth = Math.max(1, Math.round((baseSize * villain.hp) / villain.maxHp));
        graphics.fillStyle(0x0b0c14).fillRect(barLeft, barTop, baseSize, 2);
        graphics.fillStyle(0x82d96c).fillRect(barLeft, barTop, fillWidth, 1);
      }
    }

    this.drawProjectiles(graphics, state, alpha, reducedMotion);
    this.drawParticles(graphics);
  }

  private drawProjectiles(
    graphics: GameObjects.Graphics,
    state: SimSnapshot,
    alpha: number,
    reducedMotion: boolean,
  ): void {
    this.prevProjectiles.clear();
    for (const proj of this.run.previous.projectiles) {
      this.prevProjectiles.set(proj.id, proj);
    }

    for (const proj of state.projectiles) {
      const old = this.prevProjectiles.get(proj.id) ?? proj;
      const x = Math.round((old.from.x + (proj.from.x - old.from.x) * alpha) * px);
      const y = Math.round((old.from.y + (proj.from.y - old.from.y) * alpha) * px);

      switch (proj.kind) {
        case 'arrow': {
          const dx = proj.to.x - proj.from.x;
          const dy = proj.to.y - proj.from.y;
          const len = Math.hypot(dx, dy) || 1;
          const tx = Math.round((dx / len) * 2);
          const ty = Math.round((dy / len) * 2);
          if (!reducedMotion) {
            graphics.fillStyle(0xc4b08b).fillRect(x - tx, y - ty, 2, 2);
          }
          graphics.fillStyle(0xf7f0e2).fillRect(x, y, 2, 2);
          break;
        }
        case 'frost': {
          graphics.fillStyle(0x45b6d6).fillRect(x - 1, y - 1, 3, 3);
          graphics.fillStyle(0x9be8f5).fillRect(x, y, 1, 1);
          break;
        }
        case 'fire': {
          graphics.fillStyle(0xd96b1f).fillRect(x - 2, y - 2, 4, 4);
          graphics.fillStyle(0xffe382).fillRect(x - 1, y - 1, 2, 2);
          break;
        }
        case 'lightning': {
          graphics.fillStyle(0xc285f0).fillRect(x - 1, y - 1, 3, 3);
          graphics.fillStyle(0xffe382).fillRect(x, y, 1, 1);
          break;
        }
      }
    }
  }

  private drawParticles(graphics: GameObjects.Graphics): void {
    for (const particle of this.vfx.particles) {
      if (!particle.active) continue;
      const lifeRatio = 1 - particle.ageMs / particle.lifeMs;
      const size = lifeRatio > 0.45 ? particle.size : 1;
      graphics.fillStyle(particle.color).fillRect(
        Math.round(particle.x - size / 2),
        Math.round(particle.y - size / 2),
        size,
        size,
      );
    }
  }
}
