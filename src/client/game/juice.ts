import { MAP_HEIGHT, MAP_WIDTH, MILLI_TILES_PER_TILE } from '../../shared/content/map';
import { WAVE_COUNT, type RunOutcome } from '../../shared/types';
import { playSfx } from '../audio/sfx';
import { PALETTE } from '../ui/palette';
import type { DangerLevel, FeedbackSignal, FeedbackStats } from './feedback';

export const SUMMARY_AUTO_CONTINUE_MS = 2500;
export const SUMMARY_COUNT_UP_MS = 900;
const BANNER_DURATION_MS = 2200;
const MULTI_KILL_DURATION_MS = 1100;
const MULTI_KILL_POOL_SIZE = 6;

export type SiegeSummary = Readonly<{
  outcome: RunOutcome;
  score: number;
  stats: FeedbackStats;
}>;

export type SiegeJuice = Readonly<{
  applySignals: (signals: readonly FeedbackSignal[]) => void;
  syncLayout: (offsetBelowTutorial: boolean, offsetBelowWarlord: boolean) => void;
  showSummary: (summary: SiegeSummary, onDone: () => void) => void;
  destroy: () => void;
}>;

export function normalizeStreak(streak: number | undefined): number | undefined {
  if (typeof streak !== 'number' || !Number.isFinite(streak)) return undefined;
  const whole = Math.floor(streak);
  return whole >= 2 ? whole : undefined;
}

export function formatScoreValue(score: number): string {
  const rounded = Math.trunc(score);
  const negative = rounded < 0;
  const digits = String(Math.abs(rounded));
  let out = '';
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) {
      out += ',';
    }
    out += digits[i] ?? '';
  }
  return negative ? `-${out}` : out;
}

export function computeCountUpScore(
  targetScore: number,
  elapsedMs: number,
  durationMs: number,
  reducedMotion: boolean,
): number {
  if (reducedMotion || durationMs <= 0 || elapsedMs >= durationMs) return targetScore;
  if (elapsedMs <= 0) return 0;
  const t = elapsedMs / durationMs;
  const eased = 1 - (1 - t) ** 3;
  return Math.round(targetScore * eased);
}

export function milliTilesToBoardPercent(
  xMilliTiles: number,
  yMilliTiles: number,
): Readonly<{ leftPct: number; topPct: number }> {
  const maxX = MAP_WIDTH * MILLI_TILES_PER_TILE;
  const maxY = MAP_HEIGHT * MILLI_TILES_PER_TILE;
  const leftPct = Math.min(100, Math.max(0, (xMilliTiles / maxX) * 100));
  const topPct = Math.min(100, Math.max(0, (yMilliTiles / maxY) * 100));
  return { leftPct, topPct };
}

export function formatMultiKillLabel(count: number): string {
  return `x${count} MULTI-KILL`;
}

export function describeWaveClear(
  waveIndex: number,
  perfect: boolean,
): Readonly<{ title: string; subtitle: string }> {
  if (perfect) {
    return {
      title: 'PERFECT WAVE',
      subtitle: `Wave ${waveIndex} cleared · No leaks`,
    };
  }
  return {
    title: `Wave ${waveIndex} cleared`,
    subtitle: '',
  };
}

export function describeClutch(
  waveIndex: number,
  castleHp: number,
): Readonly<{ title: string; subtitle: string }> {
  return {
    title: 'CLUTCH!',
    subtitle: `Wave ${waveIndex} survived · ${castleHp} HP left`,
  };
}

export function createFlameIconSvg(size = 12): string {
  const rows = [
    '.....KK.....',
    '....KYYK....',
    '....KOYK....',
    '...KOGGYK...',
    '..KOGGGGYK..',
    '..KOGYYGYK..',
    '.KDOYYYYODK.',
    '.KDOYWWYODK.',
    '.KDOYYYYODK.',
    '..KDOGGODK..',
    '...KDDDDK...',
    '....KKKK....',
  ] as const;
  const colors: Readonly<Record<string, string>> = {
    K: PALETTE.void,
    D: PALETTE.torchDark,
    O: PALETTE.torchOrange,
    G: PALETTE.torchGold,
    Y: PALETTE.torchBright,
    W: PALETTE.parchmentLight,
  };
  const rects: string[] = [];
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    if (!row) continue;
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (!ch || ch === '.') {
        x++;
        continue;
      }
      const fill = colors[ch];
      if (!fill) {
        x++;
        continue;
      }
      let run = 1;
      while (x + run < row.length && row[x + run] === ch) run++;
      rects.push(`<rect x="${x}" y="${y}" width="${run}" height="1" fill="${fill}"/>`);
      x += run;
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" ` +
    `viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true">${rects.join('')}</svg>`
  );
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function restartAnimation(node: HTMLElement, activeClass: string, reducedMotion: boolean): void {
  node.classList.remove(activeClass);
  if (reducedMotion) return;
  void node.offsetWidth;
  node.classList.add(activeClass);
}

export function createSiegeJuice(params: {
  shell: HTMLElement;
  board: HTMLElement;
  hpStatCell: HTMLElement;
  isReducedMotion: () => boolean;
}): SiegeJuice {
  const { shell, board, hpStatCell, isReducedMotion } = params;

  const dangerOverlay = el('div', 'siege-danger-vignette');
  dangerOverlay.setAttribute('aria-hidden', 'true');
  dangerOverlay.dataset.danger = 'none';

  const bannerStack = el('div', 'siege-banner-stack');

  const waveBanner = el('div', 'siege-wave-banner');
  waveBanner.hidden = true;
  waveBanner.setAttribute('role', 'status');
  waveBanner.setAttribute('aria-live', 'polite');
  const waveTitle = el('div', 'siege-wave-banner__title');
  const waveSub = el('div', 'siege-wave-banner__sub');
  waveBanner.append(waveTitle, waveSub);

  const clutchBanner = el('div', 'siege-clutch-banner');
  clutchBanner.hidden = true;
  clutchBanner.setAttribute('role', 'status');
  clutchBanner.setAttribute('aria-live', 'polite');
  const clutchTitle = el('div', 'siege-clutch-banner__title');
  const clutchSub = el('div', 'siege-clutch-banner__sub');
  clutchBanner.append(clutchTitle, clutchSub);

  bannerStack.append(waveBanner, clutchBanner);

  const popupLayer = el('div', 'siege-popups');
  popupLayer.setAttribute('aria-hidden', 'true');
  const popupPool = Array.from({ length: MULTI_KILL_POOL_SIZE }, () => {
    const node = el('div', 'siege-multikill');
    node.hidden = true;
    popupLayer.append(node);
    return node;
  });
  const popupTimers: (number | undefined)[] = Array.from({ length: MULTI_KILL_POOL_SIZE }, () => undefined);
  let popupCursor = 0;

  // End-of-siege summary overlay (pooled once, hidden until siege ends).
  const summaryOverlay = el('div', 'siege-summary');
  summaryOverlay.hidden = true;
  summaryOverlay.setAttribute('role', 'dialog');
  summaryOverlay.setAttribute('aria-modal', 'true');
  summaryOverlay.setAttribute('aria-label', 'Siege summary');

  const summaryCard = el('div', 'siege-summary__card');
  const summaryHeadline = el('h2', 'siege-summary__headline');
  const summaryScoreLabel = el('div', 'siege-summary__score-label', 'Final score');
  const summaryScoreValue = el('div', 'siege-summary__score', '0');

  const summaryStatsGrid = el('dl', 'siege-summary__stats');
  const killsValue = el('dd', '');
  const perfectWavesValue = el('dd', '');
  const bestMultiKillValue = el('dd', '');
  const clutchesValue = el('dd', '');
  for (const [label, valueEl] of [
    ['Kills', killsValue],
    ['Perfect waves', perfectWavesValue],
    ['Best multi-kill', bestMultiKillValue],
    ['Clutches', clutchesValue],
  ] as const) {
    const item = el('div', 'siege-summary__stat');
    item.append(el('dt', '', label), valueEl);
    summaryStatsGrid.append(item);
  }

  const summarySkip = el('button', 'siege-summary__skip', 'Tap anywhere to continue');
  summarySkip.type = 'button';

  summaryCard.append(summaryHeadline, summaryScoreLabel, summaryScoreValue, summaryStatsGrid, summarySkip);
  summaryOverlay.append(summaryCard);

  board.append(dangerOverlay, popupLayer, bannerStack);
  shell.append(summaryOverlay);

  let waveTimer: number | undefined;
  let clutchTimer: number | undefined;
  let summaryTimer: number | undefined;
  let summaryRafId: number | undefined;
  let summaryActive = false;
  let destroyed = false;
  let summaryFinishCallback: (() => void) | undefined;

  function setDanger(level: DangerLevel): void {
    board.dataset.danger = level;
    hpStatCell.dataset.danger = level;
    dangerOverlay.dataset.danger = level;
  }

  function showWaveClear(waveIndex: number, perfect: boolean): void {
    const copy = describeWaveClear(waveIndex, perfect);
    waveTitle.textContent = copy.title;
    waveSub.textContent = copy.subtitle;
    waveSub.hidden = copy.subtitle === '';
    waveBanner.classList.toggle('siege-wave-banner--perfect', perfect);
    waveBanner.hidden = false;
    restartAnimation(waveBanner, 'siege-banner--animate', isReducedMotion());

    window.clearTimeout(waveTimer);
    waveTimer = window.setTimeout(() => {
      waveBanner.hidden = true;
      waveTimer = undefined;
    }, BANNER_DURATION_MS);
  }

  function showClutch(waveIndex: number, castleHp: number): void {
    const copy = describeClutch(waveIndex, castleHp);
    clutchTitle.textContent = copy.title;
    clutchSub.textContent = copy.subtitle;
    clutchBanner.hidden = false;
    restartAnimation(clutchBanner, 'siege-banner--animate', isReducedMotion());

    window.clearTimeout(clutchTimer);
    clutchTimer = window.setTimeout(() => {
      clutchBanner.hidden = true;
      clutchTimer = undefined;
    }, BANNER_DURATION_MS);
  }

  function showMultiKill(count: number, xMilliTiles: number, yMilliTiles: number): void {
    const index = popupCursor;
    popupCursor = (popupCursor + 1) % MULTI_KILL_POOL_SIZE;
    const node = popupPool[index];
    if (!node) return;

    window.clearTimeout(popupTimers[index]);
    const { leftPct, topPct } = milliTilesToBoardPercent(xMilliTiles, yMilliTiles);
    node.textContent = formatMultiKillLabel(count);
    node.classList.toggle('siege-multikill--mega', count >= 5);
    node.style.left = `clamp(62px, ${leftPct.toFixed(2)}%, calc(100% - 62px))`;
    node.style.top = `clamp(18px, ${topPct.toFixed(2)}%, calc(100% - 18px))`;
    node.hidden = false;
    restartAnimation(node, 'siege-multikill--animate', isReducedMotion());

    popupTimers[index] = window.setTimeout(() => {
      node.hidden = true;
      node.classList.remove('siege-multikill--animate');
      popupTimers[index] = undefined;
    }, MULTI_KILL_DURATION_MS);
  }

  function finishSummary(): void {
    if (!summaryActive || destroyed) return;
    summaryActive = false;
    window.clearTimeout(summaryTimer);
    summaryTimer = undefined;
    if (summaryRafId !== undefined) {
      window.cancelAnimationFrame(summaryRafId);
      summaryRafId = undefined;
    }
    summaryOverlay.removeEventListener('click', handleSummaryTap);
    document.removeEventListener('keydown', handleSummaryKeydown);
    summaryOverlay.hidden = true;
    const cb = summaryFinishCallback;
    summaryFinishCallback = undefined;
    cb?.();
  }

  function handleSummaryTap(): void {
    finishSummary();
  }

  function handleSummaryKeydown(event: KeyboardEvent): void {
    if (!summaryActive) return;
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'Escape') {
      event.preventDefault();
      finishSummary();
    }
  }

  return {
    applySignals(signals) {
      if (destroyed) return;
      const hasClutch = signals.some((signal) => signal.type === 'clutch');

      for (const signal of signals) {
        switch (signal.type) {
          case 'danger':
            setDanger(signal.level);
            break;
          case 'waveClear':
            showWaveClear(signal.waveIndex, signal.perfect);
            if (signal.waveIndex < WAVE_COUNT && !hasClutch) {
              playSfx('sell');
            }
            break;
          case 'clutch':
            showClutch(signal.waveIndex, signal.castleHp);
            playSfx('promote');
            break;
          case 'multiKill':
            showMultiKill(signal.count, signal.x, signal.y);
            break;
        }
      }
    },

    syncLayout(offsetBelowTutorial, offsetBelowWarlord) {
      bannerStack.classList.toggle('siege-banner-stack--offset-tutorial', offsetBelowTutorial);
      bannerStack.classList.toggle('siege-banner-stack--offset-warlord', offsetBelowWarlord);
    },

    showSummary(summary, onDone) {
      if (destroyed || summaryActive) return;
      summaryActive = true;
      summaryFinishCallback = onDone;

      const victory = summary.outcome === 'victory';
      summaryOverlay.dataset.outcome = summary.outcome;
      summaryHeadline.textContent = victory ? 'VICTORY!' : 'DEFEAT';
      killsValue.textContent = formatScoreValue(summary.stats.kills);
      perfectWavesValue.textContent = formatScoreValue(summary.stats.perfectWaves);
      bestMultiKillValue.textContent =
        summary.stats.bestMultiKill >= 2
          ? `x${summary.stats.bestMultiKill}`
          : formatScoreValue(summary.stats.bestMultiKill);
      clutchesValue.textContent = formatScoreValue(summary.stats.clutches);

      const finalScoreText = formatScoreValue(summary.score);
      if (isReducedMotion() || summary.score <= 0) {
        summaryScoreValue.textContent = finalScoreText;
      } else {
        summaryScoreValue.textContent = '0';
        const startedAt = performance.now();
        const stepCountUp = (now: number): void => {
          if (!summaryActive || destroyed) return;
          const reduced = isReducedMotion();
          const elapsed = now - startedAt;
          const next = computeCountUpScore(summary.score, elapsed, SUMMARY_COUNT_UP_MS, reduced);
          summaryScoreValue.textContent = formatScoreValue(next);
          if (!reduced && elapsed < SUMMARY_COUNT_UP_MS) {
            summaryRafId = window.requestAnimationFrame(stepCountUp);
          } else {
            summaryScoreValue.textContent = finalScoreText;
            summaryRafId = undefined;
          }
        };
        summaryRafId = window.requestAnimationFrame(stepCountUp);
      }

      summaryOverlay.hidden = false;
      summaryOverlay.addEventListener('click', handleSummaryTap);
      document.addEventListener('keydown', handleSummaryKeydown);
      summarySkip.focus({ preventScroll: true });

      summaryTimer = window.setTimeout(() => {
        finishSummary();
      }, SUMMARY_AUTO_CONTINUE_MS);
    },

    destroy() {
      destroyed = true;
      summaryActive = false;
      summaryFinishCallback = undefined;
      window.clearTimeout(waveTimer);
      window.clearTimeout(clutchTimer);
      window.clearTimeout(summaryTimer);
      for (const timer of popupTimers) {
        window.clearTimeout(timer);
      }
      if (summaryRafId !== undefined) {
        window.cancelAnimationFrame(summaryRafId);
        summaryRafId = undefined;
      }
      summaryOverlay.removeEventListener('click', handleSummaryTap);
      document.removeEventListener('keydown', handleSummaryKeydown);
    },
  };
}
