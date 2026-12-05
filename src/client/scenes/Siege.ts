import { Scene, TintModes } from 'phaser';
import type { GameObjects } from 'phaser';
import { isBoss } from '../../shared/content';
import { BUILD_SLOTS, MILLI_TILES_PER_TILE, PATH_WAYPOINTS, TILE_SIZE_PX } from '../../shared/content/map';
import type { ProjectileSnapshot, SimEvent, SimSnapshot, VillainSnapshot } from '../../shared/sim';
import { SLOT_COUNT } from '../../shared/types';
import { playSfx } from '../audio/sfx';
import {
  ATLAS_TEXTURE_KEY,
  MAP_TEXTURE_KEY,
  buildSiegeTextures,
  castleFrameKey,
  flagFrameKey,
  heroFrameKey,
  villainFrameKey,
} from '../game/art/atlas';
import type { SiegeSession } from '../game/session';
import { SiegeVfx } from '../game/vfx';

const tileSize = TILE_SIZE_PX;
const px = tileSize / MILLI_TILES_PER_TILE;
const WALK_FRAMES = [0, 1, 2, 3] as const;

export class Siege extends Scene {
  private underlay!: GameObjects.Graphics;
  private overlay!: GameObjects.Graphics;
  private castleImage!: GameObjects.Image;
  private flagImage!: GameObjects.Image;
  private heroImages: GameObjects.Image[] = [];
  private readonly villainImages = new Map<number, GameObjects.Image>();
  private readonly villainPool: GameObjects.Image[] = [];
  private readonly activeVillainIds = new Set<number>();
  private readonly vfx = new SiegeVfx();
  private readonly prevVillains = new Map<number, VillainSnapshot>();
  private readonly prevProjectiles = new Map<number, ProjectileSnapshot>();
  private finished = false;

  constructor(
    private readonly run: SiegeSession,
    private readonly refreshHud: () => void,
    private readonly finish: () => void,
    private readonly isReducedMotion: () => boolean = () => false,
    private readonly onTickEvents: (snapshot: SimSnapshot, events: readonly SimEvent[]) => void = () => undefined,
  ) {
    super('Siege');
  }

  create(): void {
    buildSiegeTextures(this);
    this.add.image(0, 0, MAP_TEXTURE_KEY).setOrigin(0, 0).setDepth(0);
    this.underlay = this.add.graphics().setDepth(1);

    const castleTile = PATH_WAYPOINTS.at(-1);
    const castleX = (castleTile?.x ?? 4) * tileSize;
    const castleY = (castleTile?.y ?? 15) * tileSize;
    this.castleImage = this.add.image(castleX, castleY, ATLAS_TEXTURE_KEY, 'castle:0').setOrigin(0, 0).setDepth(2);
    this.flagImage = this.add.image(castleX + 9, castleY, ATLAS_TEXTURE_KEY, 'flag:0').setOrigin(0, 0).setDepth(2.5);

    this.heroImages = Array.from({ length: SLOT_COUNT }, () =>
      this.add.image(0, 0, ATLAS_TEXTURE_KEY, 'hero:ranger:0')
        .setOrigin(0.5, 1)
        .setDepth(3)
        .setVisible(false),
    );
    this.overlay = this.add.graphics().setDepth(10);
    this.drawActors(this.run.current, this.isReducedMotion());
  }

  override update(): void {
    if (this.finished) return;
    const before = this.run.current;
    this.run.advance(this.game.loop.rawDelta);
    const state = this.run.current;
    const events = this.run.consumeEvents();
    const reducedMotion = this.isReducedMotion();

    this.vfx.update(this.game.loop.rawDelta, events, state, reducedMotion);
    this.onTickEvents(state, events);
    const shake = this.vfx.getShakeOffset();
    this.cameras.main.setScroll(shake.x, shake.y);

    this.drawActors(state, reducedMotion);
    if (state !== before) this.refreshHud();

    if (state.phase === 'defeat' || state.phase === 'victory') {
      this.finished = true;
      this.cameras.main.setScroll(0, 0);
      playSfx(state.phase === 'victory' ? 'win' : 'lose');
      this.finish();
    }
  }

  private acquireVillainImage(id: number): GameObjects.Image {
    const existing = this.villainImages.get(id);
    if (existing) return existing;
    const pooled = this.villainPool.pop();
    const image = pooled ?? this.add.image(0, 0, ATLAS_TEXTURE_KEY, 'villain:goblin:0').setOrigin(0.5, 1);
    this.villainImages.set(id, image);
    return image;
  }

  private drawActors(state: SimSnapshot, reducedMotion: boolean): void {
    const underlay = this.underlay.clear();
    const overlay = this.overlay.clear();
    const elapsedMs = this.vfx.getElapsedMs();

    this.castleImage.setFrame(castleFrameKey(state.castleHp));
    if (this.vfx.isCastleFlashing()) {
      this.castleImage.setTint(0xe84855).setTintMode(TintModes.FILL);
    } else {
      this.castleImage.clearTint();
    }

    if (state.castleHp > 0) {
      this.flagImage
        .setVisible(true)
        .setFrame(flagFrameKey(this.vfx.getFlagFrame()))
        .setTint(state.castleHp > 6 ? 0xf2b632 : 0xe84855)
        .setTintMode(TintModes.MULTIPLY);
    } else {
      this.flagImage.setVisible(false);
    }

    state.heroes.forEach((hero, slot) => {
      const sprite = this.heroImages[slot];
      const tile = BUILD_SLOTS[slot];
      if (!sprite) return;
      if (!tile || !hero) {
        sprite.setVisible(false);
        return;
      }

      const squash = this.vfx.getHeroSquash(slot);
      const idleFrame: 0 | 1 = reducedMotion
        ? 0
        : Math.floor((elapsedMs + slot * 170) / 480) % 2 === 0
          ? 0
          : 1;
      if (hero.promoted) {
        underlay.fillStyle(0xf2b632, 0.45).fillRect(tile.x * tileSize + 2, tile.y * tileSize + 12, 12, 3);
        underlay.fillStyle(0xffe382, 0.9).fillRect(tile.x * tileSize + 3, tile.y * tileSize + 13, 10, 1);
      }

      sprite
        .setVisible(true)
        .setFrame(heroFrameKey(hero.hero, hero.promoted, idleFrame))
        .setPosition(tile.x * tileSize + 8, tile.y * tileSize + 15 + squash.offsetY)
        .setScale(squash.w / 8, squash.h / 9);
    });

    this.prevVillains.clear();
    for (const villain of this.run.previous.villains) {
      this.prevVillains.set(villain.id, villain);
    }
    const alpha = this.run.alpha;
    this.activeVillainIds.clear();

    for (const villain of state.villains) {
      this.activeVillainIds.add(villain.id);
      const old = this.prevVillains.get(villain.id) ?? villain;
      const dx = villain.x - old.x;
      const x = (old.x + dx * alpha) * px;
      const y = (old.y + (villain.y - old.y) * alpha) * px;
      const boss = isBoss(villain.unit);
      const baseSize = boss ? 14 : 8;
      const squash = this.vfx.getVillainSquash(villain.id, villain.progress, baseSize);
      const walkFrame =
        reducedMotion || villain.stunned ? 0 : (WALK_FRAMES[Math.floor(villain.progress / 220) % 4] ?? 0);

      const sprite = this.acquireVillainImage(villain.id);
      const footY = y + (boss ? 12 : 7) + squash.hopY;
      sprite
        .setVisible(true)
        .setFrame(villainFrameKey(villain.unit, walkFrame))
        .setPosition(Math.round(x), Math.round(footY))
        .setScale(squash.w / baseSize, squash.h / baseSize)
        .setDepth(4 + y / 1000);

      if (dx < -1) sprite.setFlipX(true);
      else if (dx > 1) sprite.setFlipX(false);

      const flashing = this.vfx.isVillainFlashing(villain.id);
      const regenPulse = villain.traits.includes('regenerating')
        && (reducedMotion || Math.floor(elapsedMs / 260) % 2 === 0);
      if (flashing) {
        sprite.setTint(0xf7f0e2).setTintMode(TintModes.FILL);
      } else if (villain.slowed) {
        sprite.setTint(0x9be8f5).setTintMode(TintModes.MULTIPLY);
      } else if (regenPulse) {
        sprite.setTint(0x82d96c).setTintMode(TintModes.MULTIPLY);
      } else if (villain.traits.includes('armored')) {
        sprite.setTint(0x9ca2b8).setTintMode(TintModes.MULTIPLY);
      } else {
        sprite.clearTint();
      }

      const spriteHalf = boss ? 14 : 7;
      const spriteTop = Math.round(footY - (boss ? 30 : 14));
      if (!reducedMotion && villain.traits.includes('swift')) {
        const tailX = dx < 0 ? Math.round(x) + spriteHalf + 1 : Math.round(x) - spriteHalf - 3;
        overlay.fillStyle(0x9be8f5).fillRect(tailX, spriteTop + 4, 2, 1).fillRect(tailX, spriteTop + 8, 2, 1);
      }
      if (villain.shieldLeft > 0) {
        overlay.lineStyle(1, 0x9be8f5, 0.9).strokeRect(
          Math.round(x) - spriteHalf,
          spriteTop,
          spriteHalf * 2,
          boss ? 28 : 14,
        );
      }
      if (villain.burning) {
        overlay.fillStyle(0xd96b1f).fillRect(Math.round(x) - 1, spriteTop - 2, 2, 2);
      }
      if (villain.traits.includes('regenerating')) {
        overlay.fillStyle(0x82d96c).fillRect(Math.round(x) + spriteHalf - 2, spriteTop, 2, 2);
      }
      if (villain.hp < villain.maxHp) {
        const barW = boss ? 18 : 10;
        const barLeft = Math.round(x - barW / 2);
        const barTop = spriteTop - 4;
        const fillWidth = Math.max(1, Math.round((barW * villain.hp) / villain.maxHp));
        overlay.fillStyle(0x0b0c14).fillRect(barLeft, barTop, barW, 2);
        overlay.fillStyle(0x82d96c).fillRect(barLeft, barTop, fillWidth, 1);
      }
    }

    for (const [id, sprite] of this.villainImages) {
      if (this.activeVillainIds.has(id)) continue;
      sprite.setVisible(false).clearTint();
      this.villainPool.push(sprite);
      this.villainImages.delete(id);
    }

    this.drawProjectiles(overlay, state, alpha, reducedMotion);
    this.drawParticles(overlay);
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
