import type { Content, StarterDeck } from '../engine/content.js';
import type { CardDef, EnemyDef } from '../engine/types.js';
import { CARDS } from './cards.js';
import { COLORS } from './colors.js';
import { buildKindled } from './kindle.js';
import { ENCOUNTERS, ENEMIES } from './enemies.js';

const BASIC_ATTACK: Record<string, string> = {
  dawn: 'dawn_glimmer',
  noon: 'noon_sunstrike',
  gloam: 'gloam_embercut',
  midnight: 'midnight_moonblade',
  vigil: 'vigil_lanternswing',
};
const BASIC_BLOCK: Record<string, string> = {
  dawn: 'dawn_hearthglow',
  noon: 'noon_parry',
  gloam: 'gloam_duskveil',
  midnight: 'midnight_nightcloak',
  vigil: 'vigil_steady',
};

/**
 * One starting deck per pair: 5 attacks and 4 Blocks split across the pair,
 * plus the pair's signature card (spec: costing anchors).
 */
function buildStarters(): StarterDeck[] {
  const ids = COLORS.map((c) => c.id);
  const out: StarterDeck[] = [];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i] as string;
      const b = ids[j] as string;
      const name = `${COLORS[i]?.name} + ${COLORS[j]?.name}`;
      const atkA = BASIC_ATTACK[a] as string;
      const atkB = BASIC_ATTACK[b] as string;
      const blkA = BASIC_BLOCK[a] as string;
      const blkB = BASIC_BLOCK[b] as string;
      out.push({
        id: `${a}_${b}`,
        name,
        colors: [a, b],
        cards: [atkA, atkA, atkA, atkB, atkB, blkA, blkA, blkB, blkB, `sig_${a}_${b}`],
      });
    }
  }
  return out;
}

function byId<T extends { id: string }>(xs: T[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const x of xs) {
    if (out[x.id]) throw new Error(`duplicate id ${x.id}`);
    out[x.id] = x;
  }
  return out;
}

const cards = byId<CardDef>(CARDS);

export const CONTENT: Content = {
  colors: COLORS,
  cards,
  kindled: buildKindled(cards),
  enemies: byId<EnemyDef>(ENEMIES),
  encounters: ENCOUNTERS,
  starters: buildStarters(),
};
