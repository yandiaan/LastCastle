import { describe, expect, it } from 'vitest';
import {
  BOSS_IDS,
  FUSED_HERO_STATS,
  FUSION_FEE,
  FUSION_RECIPES,
  HERO_IDS,
  HERO_STATS,
  TRAIT_EFFECTS,
  TRAIT_IDS,
  TRAIT_RAID_COST,
  UNIT_RAID_COST,
  VILLAIN_IDS,
  VILLAIN_STATS,
} from '../../../shared/content';
import { TICKS_PER_SECOND } from '../../../shared/types';
import { wikiEntries, type WikiEntry } from './entries';

const rows = (entry: WikiEntry) => Object.fromEntries(
  entry.stats.map(({ label, value }) => [label, value]),
);

describe('wiki entries', () => {
  it('covers each content ID exactly once with a name and description', () => {
    expect(wikiEntries.heroes.map(({ id }) => id)).toEqual(HERO_IDS);
    expect(wikiEntries.fusions.map(({ id }) => id).sort()).toEqual(Object.keys(FUSED_HERO_STATS).sort());
    expect(wikiEntries.villains.map(({ id }) => id)).toEqual([...VILLAIN_IDS, ...BOSS_IDS]);
    expect(wikiEntries.traits.map(({ id }) => id)).toEqual(TRAIT_IDS);

    const entries = Object.values(wikiEntries).flat();
    expect(new Set(entries.map(({ id }) => id)).size).toBe(entries.length);
    for (const { name, description } of entries) {
      expect(name.trim()).not.toBe('');
      expect(description.trim()).not.toBe('');
    }
  });

  it('uses base hero and fusion combat values from content', () => {
    for (const entry of [...wikiEntries.heroes, ...wikiEntries.fusions]) {
      const hero = entry.kind === 'hero' ? HERO_STATS[entry.id] : undefined;
      const combat = entry.kind === 'fusion' ? FUSED_HERO_STATS[entry.id] : HERO_STATS[entry.id].base;
      expect(entry.name).toBe(entry.kind === 'hero' ? HERO_STATS[entry.id].name : FUSED_HERO_STATS[entry.id].name);
      expect(rows(entry)).toMatchObject({
        [hero ? 'Cost' : 'Fusion fee']: `${hero?.cost ?? FUSION_FEE} gold`,
        Damage: String(combat.damage),
        Range: `${combat.range / 1000} tiles`,
        'Attack speed': combat.attackIntervalTicks
          ? `${Number((combat.attackIntervalTicks / TICKS_PER_SECOND).toFixed(2))} s / hit`
          : 'No attack',
        'Damage type': expect.stringMatching(new RegExp(`^${combat.damageType}$`, 'i')),
        'Targets air': combat.targetsAir ? 'Yes' : 'No',
        Special: expect.stringMatching(/\S/),
      });
    }

    expect(wikiEntries.heroes.find(({ id }) => id === 'rogue')?.stats).toContainEqual({
      label: 'Special',
      value: `+${HERO_STATS.rogue.base.extraGoldPerKill} gold per kill`,
    });
  });

  it('uses the two valid promoted heroes in each fusion recipe', () => {
    expect(wikiEntries.fusions.map(({ id }) => id).sort()).toEqual(Object.keys(FUSION_RECIPES).sort());
    for (const entry of wikiEntries.fusions) {
      expect(entry.recipe).toEqual(FUSION_RECIPES[entry.id]);
      expect(entry.recipe).toHaveLength(2);
      expect(new Set(entry.recipe).size).toBe(2);
      for (const hero of entry.recipe) expect(HERO_IDS).toContain(hero);
    }
  });

  it('uses shared villain stats and describes boss abilities', () => {
    for (const entry of wikiEntries.villains) {
      const unit = VILLAIN_STATS[entry.id];
      expect(rows(entry)).toMatchObject({
        HP: String(unit.hp),
        Speed: `${unit.speedPerSecond / 1000} tiles/s`,
        Armor: String(unit.armor),
        'Leak damage': String(unit.leakDamage),
        'Raid cost': `${UNIT_RAID_COST[entry.id]} pts`,
        Flying: unit.flying ? 'Yes' : 'No',
        'Physical immune': unit.physicalImmune ? 'Yes' : 'No',
        Special: expect.stringMatching(/\S/),
      });
    }

    const summon = VILLAIN_STATS.necromancer.summon;
    const necromancer = wikiEntries.villains.find(({ id }) => id === 'necromancer');
    expect(summon && necromancer && rows(necromancer).Special)
      .toBe(summon && `Summons Goblin every ${summon.intervalTicks / TICKS_PER_SECOND} s`);
  });

  it('uses shared trait costs and effect magnitudes', () => {
    const effects = {
      swift: `Speed ×${TRAIT_EFFECTS.swift.speedBp / 10_000}`,
      armored: `+${TRAIT_EFFECTS.armored.bonusArmor} armor`,
      shielded: `Absorbs the first ${TRAIT_EFFECTS.shielded.shieldHp} damage`,
      regenerating: `Heals ${TRAIT_EFFECTS.regenerating.regenMaxHpBpPerSecond / 100}% max HP/s`,
    };
    for (const entry of wikiEntries.traits) {
      expect(rows(entry)).toEqual({
        'Raid cost': `+${TRAIT_RAID_COST[entry.id]} pts`,
        Effect: effects[entry.id],
      });
    }
  });
});
