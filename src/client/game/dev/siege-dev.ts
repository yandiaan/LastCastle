import { VILLAIN_STATS } from '../../../shared/content';
import { FIXTURE_DAILY_SPEC } from '../../../shared/content/fixtures';
import type { HeroSnapshot, Sim, SimConfig, VillainSnapshot } from '../../../shared/sim';
import { TOTAL_PATH_LENGTH, positionAtProgress } from '../../../shared/sim/path';
import type { SpawnSpec, TraitId, UnitId } from '../../../shared/types';
import { playSiege } from '../bridge';
import { createFakeSim } from './fakeSim';

const SHOWCASE_HEROES: readonly (readonly HeroSnapshot[])[] = [
  [
    { hero: 'ranger', promoted: false, cooldown: 0, fusablePartners: [] },
    { hero: 'ranger', promoted: true, cooldown: 0, fusablePartners: [] },
    { hero: 'knight', promoted: false, cooldown: 0, fusablePartners: [] },
    { hero: 'knight', promoted: true, cooldown: 0, fusablePartners: [] },
    { hero: 'rogue', promoted: false, cooldown: 0, fusablePartners: [] },
    { hero: 'frostMage', promoted: false, cooldown: 0, fusablePartners: [] },
    { hero: 'pyromancer', promoted: false, cooldown: 0, fusablePartners: [] },
    { hero: 'cleric', promoted: false, cooldown: 0, fusablePartners: [] },
  ],
  [
    { hero: 'rogue', promoted: true, cooldown: 0, fusablePartners: [] },
    { hero: 'frostMage', promoted: true, cooldown: 0, fusablePartners: [] },
    { hero: 'pyromancer', promoted: true, cooldown: 0, fusablePartners: [] },
    { hero: 'cleric', promoted: true, cooldown: 0, fusablePartners: [] },
    { hero: 'flameArcher', promoted: true, cooldown: 0, fusablePartners: [] },
    { hero: 'paladin', promoted: true, cooldown: 0, fusablePartners: [] },
    { hero: 'stormSage', promoted: true, cooldown: 0, fusablePartners: [] },
    { hero: 'shadowHunter', promoted: true, cooldown: 0, fusablePartners: [] },
  ],
];

const SHOWCASE_UNITS: readonly SpawnSpec[] = [
  { unit: 'goblin', traits: [] },
  { unit: 'wolfRider', traits: ['swift'] },
  { unit: 'imp', traits: [] },
  { unit: 'skeletonBrute', traits: ['armored'] },
  { unit: 'orcShieldbearer', traits: [] },
  { unit: 'ghost', traits: [] },
  { unit: 'slime', traits: ['regenerating'] },
  { unit: 'darkPriest', traits: ['shielded'] },
  { unit: 'necromancer', traits: [] },
  { unit: 'ogreWarlord', traits: [] },
];

function createShowcaseSim(setIndex: number, castleHp: number): Sim {
  let tick = 0;
  const heroes = (SHOWCASE_HEROES[setIndex] ?? SHOWCASE_HEROES[0] ?? []).slice();
  return {
    done: false,
    apply: () => ({ ok: false, reason: 'Showcase mode.' }),
    step: () => { tick += 1; },
    snapshot: () => {
      const villains: VillainSnapshot[] = SHOWCASE_UNITS.map((spec, index) => {
        const base = ((index + 0.5) / SHOWCASE_UNITS.length) * (TOTAL_PATH_LENGTH - 2500);
        const progress = (base + tick * 25) % (TOTAL_PATH_LENGTH - 1500);
        const pos = positionAtProgress(progress);
        const stats = VILLAIN_STATS[spec.unit];
        return {
          id: index + 1,
          unit: spec.unit,
          hp: spec.unit === 'ogreWarlord' ? Math.floor(stats.hp / 2) : stats.hp,
          maxHp: stats.hp,
          progress,
          x: pos.x,
          y: pos.y,
          traits: spec.traits,
          flying: stats.flying,
          slowed: spec.unit === 'ghost',
          burning: spec.unit === 'goblin',
          shieldLeft: spec.traits.includes('shielded') ? 40 : 0,
          stunned: false,
        };
      });
      return {
        tick,
        phase: 'wave',
        waveIndex: 8,
        buildTicksLeft: 0,
        gold: 200,
        castleHp,
        waitingForFirstBuild: false,
        heroes,
        villains,
        projectiles: [],
        events: [],
      };
    },
  };
}

const root = document.querySelector<HTMLElement>('#siege-preview');

if (root && import.meta.env.DEV) {
  const params = new URL(document.URL).searchParams;
  const useFake = params.has('fake');
  const showcaseParam = params.get('showcase');
  const showcaseHp = Number(params.get('castleHp') ?? '20');
  const isTutorial = params.get('tutorial') !== '0';
  const warlordName = params.get('warlord');
  const reducedMotionParam = params.get('reducedMotion');
  const wave8Stress = params.has('wave8');

  const stressWaveUnits: SpawnSpec[] = wave8Stress
    ? Array.from({ length: 40 }, (_, i): SpawnSpec => {
        if (i === 10) return { unit: 'necromancer', traits: [] };
        const units: readonly UnitId[] = ['goblin', 'wolfRider', 'imp', 'skeletonBrute', 'ghost'];
        const unit = units[i % units.length] ?? 'goblin';
        const traits: TraitId[] = i % 7 === 0 ? ['swift'] : i % 9 === 0 ? ['shielded'] : [];
        return { unit, traits };
      })
    : [];

  const config: SimConfig = {
    ...FIXTURE_DAILY_SPEC,
    isTutorial,
    ...(warlordName ? { warlord: { userId: 'dev-warlord', username: warlordName, day: FIXTURE_DAILY_SPEC.day } } : {}),
    ...(wave8Stress
      ? {
          waves: [
            ...FIXTURE_DAILY_SPEC.waves.slice(0, 7),
            { units: stressWaveUnits },
          ],
          raid: { units: stressWaveUnits },
        }
      : {}),
  };

  const reducedMotionOption =
    reducedMotionParam === '1'
      ? { reducedMotion: true }
      : reducedMotionParam === '0'
        ? { reducedMotion: false }
        : {};

  void playSiege(
    { root, config, ...reducedMotionOption },
    showcaseParam
      ? () => ({
          sim: createShowcaseSim(showcaseParam === '2' ? 1 : 0, Number.isFinite(showcaseHp) ? showcaseHp : 20),
          result: () => { throw new Error('Showcase mode.'); },
        })
      : useFake
        ? (daily) => {
            const sim = createFakeSim(daily);
            return {
              sim,
              result: () => {
                if (!sim.result) throw new Error('Siege still in progress.');
                return sim.result;
              },
            };
          }
        : undefined,
  ).then(({ result }) => {
    const summary = document.createElement('section');
    summary.className = 'siege-result';
    const title = document.createElement('h1');
    title.textContent = result.outcome === 'victory' ? 'Victory' : 'Defeat';
    const numbers = document.createElement('dl');
    for (const [label, value] of [
      ['Score', result.score], ['Castle HP', result.castleHp], ['Gold', result.goldRemaining],
      ['Wave reached', result.waveReached], ['Raid points defeated', result.killedRaidCost],
      ['Wave 8 HP lost', result.hpLostWave8], ['Ticks', result.ticks],
    ] as const) {
      const name = document.createElement('dt');
      name.textContent = label;
      const reading = document.createElement('dd');
      reading.textContent = String(value);
      numbers.append(name, reading);
    }
    summary.append(title, numbers);
    root.replaceChildren(summary);
  }).catch((error: unknown) => {
    root.textContent = error instanceof Error ? error.message : 'The siege could not start.';
  });
}
