import type { DailySpec, RaidSpec, SpawnSpec, TraitId, UnitId } from '../types';

const spawn = (unit: UnitId, ...traits: TraitId[]): SpawnSpec => ({ unit, traits });

const raid: RaidSpec = {
  units: [
    spawn('skeletonBrute'),
    spawn('imp', 'shielded'),
    spawn('necromancer'),
    spawn('goblin', 'swift'),
    spawn('imp', 'shielded'),
    spawn('skeletonBrute'),
  ],
};

/** Fixed launch-day siege for local play and headless tests. */
export const FIXTURE_DAILY_SPEC: DailySpec = {
  day: '2026-12-04',
  dayIndex: 1,
  seed: 3_089_027_504,
  heroes: ['ranger', 'knight', 'frostMage', 'pyromancer'],
  modifier: 'blessing',
  waves: [
    { units: [spawn('goblin'), spawn('wolfRider'), spawn('goblin'), spawn('imp')] },
    { units: [spawn('goblin', 'swift'), spawn('skeletonBrute'), spawn('ghost')] },
    { units: [spawn('skeletonBrute'), spawn('imp', 'shielded'), spawn('skeletonBrute')] },
    { units: [
      spawn('skeletonBrute'), spawn('ghost', 'swift'), spawn('necromancer'),
      spawn('imp', 'shielded'), spawn('skeletonBrute'),
    ] },
    { units: [
      spawn('skeletonBrute'), spawn('ghost'), spawn('skeletonBrute'), spawn('ghost'),
      spawn('skeletonBrute'),
    ] },
    { units: [
      spawn('skeletonBrute'), spawn('ghost', 'swift'), spawn('imp'),
      spawn('skeletonBrute'), spawn('ghost', 'swift'), spawn('skeletonBrute'),
    ] },
    { units: [
      spawn('skeletonBrute'), spawn('ghost', 'swift'), spawn('skeletonBrute'),
      spawn('imp'), spawn('skeletonBrute'), spawn('ghost', 'swift'), spawn('skeletonBrute'),
    ] },
    raid,
  ],
  raid,
};
