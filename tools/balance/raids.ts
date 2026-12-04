// Raid set for the balance simulator. Every raid is checked with `validateRaid` at load time.
import { BUILTIN_DEFAULT_RAID, validateRaid } from '../../src/shared/daily/index';
import type { RaidSpec, SpawnSpec, TraitId, UnitId } from '../../src/shared/types';

export type NamedRaid = { name: string; description: string; raid: RaidSpec };

const units = (count: number, unit: UnitId, traits: TraitId[] = []): SpawnSpec[] =>
  Array.from({ length: count }, () => ({ unit, traits: [...traits] }));

export const RAIDS: readonly NamedRaid[] = [
  { name: 'default', description: 'BUILTIN_DEFAULT_RAID (necromancer + escorts)', raid: BUILTIN_DEFAULT_RAID },
  {
    name: 'horde',
    description: 'no boss: 12 mixed regular units, 5 swift',
    raid: {
      units: [
        ...units(4, 'goblin'),
        ...units(3, 'wolfRider', ['swift']),
        ...units(2, 'imp', ['swift']),
        ...units(2, 'skeletonBrute'),
        ...units(1, 'ghost'),
      ],
    },
  },
  {
    name: 'max-boss',
    description: 'necromancer + 3 shielded brutes',
    raid: { units: [...units(1, 'necromancer'), ...units(3, 'skeletonBrute', ['shielded'])] },
  },
  {
    name: 'all-flying',
    description: '12 imps, 6 swift',
    raid: { units: [...units(6, 'imp', ['swift']), ...units(6, 'imp')] },
  },
  {
    name: 'shield-wall',
    description: '5 shielded skeleton brutes',
    raid: { units: units(5, 'skeletonBrute', ['shielded']) },
  },
  {
    name: 'armored-wall',
    description: '6 armored skeleton brutes (armored is outside MUST_TRAITS)',
    raid: { units: units(6, 'skeletonBrute', ['armored']) },
  },
  {
    name: 'swift-swarm',
    description: '12 swift goblins/wolf riders',
    raid: { units: [...units(6, 'goblin', ['swift']), ...units(6, 'wolfRider', ['swift'])] },
  },
  {
    name: 'ghosts',
    description: '10 ghosts (physical immune)',
    raid: { units: units(10, 'ghost') },
  },
];

for (const { name, raid } of RAIDS) {
  const errors = validateRaid(raid);
  if (errors.length > 0) {
    throw new Error(`Balance raid "${name}" is invalid: ${errors.join(' ')}`);
  }
}
