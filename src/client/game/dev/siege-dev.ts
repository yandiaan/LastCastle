import { FIXTURE_DAILY_SPEC } from '../../../shared/content/fixtures';
import { playSiege } from '../bridge';
import { createFakeSim } from './fakeSim';

const root = document.querySelector<HTMLElement>('#siege-preview');

if (root && import.meta.env.DEV) {
  const useFake = new URL(document.URL).searchParams.has('fake');
  void playSiege({ root, config: { ...FIXTURE_DAILY_SPEC, isTutorial: true } }, useFake ? (config) => {
    const sim = createFakeSim(config);
    return {
      sim,
      result: () => {
        if (!sim.result) throw new Error('Siege still in progress.');
        return sim.result;
      },
    };
  } : undefined).then(({ result }) => {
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
