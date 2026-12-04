import { FIXTURE_DAILY_SPEC } from '../../../shared/content/fixtures';
import type { SimConfig } from '../../../shared/sim';
import type { SpawnSpec, TraitId, UnitId } from '../../../shared/types';
import { playSiege } from '../bridge';
import { createFakeSim } from './fakeSim';

const root = document.querySelector<HTMLElement>('#siege-preview');

if (root && import.meta.env.DEV) {
  const params = new URL(document.URL).searchParams;
  const useFake = params.has('fake');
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
    useFake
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
