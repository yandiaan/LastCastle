import { Scene } from 'phaser';
import type { GameObjects } from 'phaser';
import { isBoss } from '../../shared/content';
import { BUILD_SLOTS, MAP_HEIGHT, MAP_WIDTH, MILLI_TILES_PER_TILE, PATH_WAYPOINTS, TILE_SIZE_PX } from '../../shared/content/map';
import type { Tile } from '../../shared/content/map';
import type { SimSnapshot } from '../../shared/sim';
import type { SiegeSession } from '../game/session';

const tileSize = TILE_SIZE_PX;
const px = tileSize / MILLI_TILES_PER_TILE;
const trail = 0x54586c;

function castle(graphics: GameObjects.Graphics, tile: Tile, hp: number): void {
  const x = tile.x * tileSize;
  const y = tile.y * tileSize;
  graphics.fillStyle(hp > 10 ? 0xc9cfe0 : hp > 0 ? 0x9ca2b8 : 0x54586c);
  graphics.fillRect(x + 1, y + 5, 14, 11);
  for (const turret of [1, 7, 13]) graphics.fillRect(x + turret, y + 2, 2, 3);
  graphics.fillStyle(0x22232c).fillRect(x + 6, y + 10, 4, 6);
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

  constructor(
    private readonly run: SiegeSession,
    private readonly refreshHud: () => void,
    private readonly finish: () => void,
  ) {
    super('Siege');
  }

  create(): void {
    drawMap(this.add.graphics());
    this.actors = this.add.graphics();
    this.drawActors(this.run.current);
  }

  override update(): void {
    const before = this.run.current;
    this.run.advance(this.game.loop.rawDelta);
    const state = this.run.current;
    this.drawActors(state);
    if (state !== before) this.refreshHud();
    if (state.phase === 'defeat' || state.phase === 'victory') this.finish();
  }

  private drawActors(state: SimSnapshot): void {
    const graphics = this.actors.clear();
    const castleTile = PATH_WAYPOINTS.at(-1);
    if (castleTile) castle(graphics, castleTile, state.castleHp);
    state.heroes.forEach((hero, slot) => {
      const tile = BUILD_SLOTS[slot];
      if (!tile || !hero) return;
      const x = tile.x * tileSize;
      const y = tile.y * tileSize;
      graphics.fillStyle(hero.promoted ? 0xf2b632 : 0x45b6d6).fillRect(x + 4, y + 4, 8, 9);
      graphics.fillStyle(0x141826).fillRect(x + 5, y + 6, 6, 2);
      if (hero.promoted) graphics.fillStyle(0xffe382).fillRect(x + 6, y + 2, 4, 2);
    });

    const previous = new Map(this.run.previous.villains.map((villain) => [villain.id, villain]));
    const alpha = this.run.alpha;
    for (const villain of state.villains) {
      const old = previous.get(villain.id) ?? villain;
      const x = (old.x + (villain.x - old.x) * alpha) * px;
      const y = (old.y + (villain.y - old.y) * alpha) * px;
      const size = isBoss(villain.unit) ? 16 : 8;
      const left = x - size / 2;
      graphics.fillStyle(villain.flying ? 0xc285f0 : 0xe84855).fillRect(left, y - size / 2, size, size);
      if (villain.flying) {
        graphics.fillStyle(0xf7f0e2).fillRect(left - 2, y - 2, 2, 4).fillRect(left + size, y - 2, 2, 4);
      }
      if (villain.hp < villain.maxHp) {
        graphics.fillStyle(0x0b0c14).fillRect(left, y - size / 2 - 3, size, 2);
        graphics.fillStyle(0x82d96c).fillRect(left, y - size / 2 - 3, size * villain.hp / villain.maxHp, 1);
      }
    }
  }
}
