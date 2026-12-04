// Share-as-comment template (PRD §2.8). Pure; used by the server (post) and the client (preview).
import { CASTLE_MAX_HP } from './types';

export type ShareTextInput = {
  dayIndex: number;
  /** Warlord username with or without a leading `u/`; undefined = the horde's raid. */
  warlord?: string;
  outcome: 'victory' | 'defeat';
  castleHp: number;
  score: number;
  /** Omitted for unranked runs. */
  rank?: number;
};

const HEART_COUNT = 4;
const HP_PER_HEART = CASTLE_MAX_HP / HEART_COUNT;

const formatThousands = (n: number): string => {
  const digits = String(Math.max(0, Math.trunc(n)));
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
};

export const formatHearts = (castleHp: number): string => {
  const hp = Math.min(CASTLE_MAX_HP, Math.max(0, Math.trunc(castleHp)));
  // Matches the PRD example (18/20 -> 3 hearts); a standing castle always shows at least one.
  const filled = hp === 0 ? 0 : Math.max(1, Math.floor(hp / HP_PER_HEART));
  return '❤️'.repeat(filled) + '🖤'.repeat(HEART_COUNT - filled);
};

export const formatShareText = (input: ShareTextInput): string => {
  const hp = Math.min(CASTLE_MAX_HP, Math.max(0, Math.trunc(input.castleHp)));
  const name = input.warlord?.replace(/^u\//, '');
  const raid = name !== undefined && name.length > 0 ? `u/${name}'s raid` : "the horde's raid";
  const verb = input.outcome === 'victory' ? 'Survived' : 'Fell to';
  const rank = input.rank !== undefined ? ` · Rank #${input.rank}` : '';
  return [
    `🏰 LAST CASTLE · Day ${input.dayIndex}`,
    `${verb} ${raid} · ${formatHearts(hp)} ${hp}/${CASTLE_MAX_HP} HP`,
    `Score ${formatThousands(input.score)}${rank}`,
  ].join('\n');
};
