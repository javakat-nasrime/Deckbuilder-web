/** Card text rendering and the keyword glossary. */
import type { ReactNode } from 'react';
import type { CardDef } from '../engine/types.js';
import { HourGlyph } from './components/Icons.js';
import { colorHex } from './game.js';

export const KEYWORDS: Record<string, string> = {
  Wisp: 'A small light that fights beside you. At the end of your turn it deals its power to the front enemy. Its HP equals its power. Max 3; a 4th summon grows the weakest.',
  Grow: 'At the start of your turn, this Wisp gains that much power.',
  Streak: 'Bonus if this is at least the Nth card you played this turn, counting itself.',
  Exposed: 'Takes 50% more damage from attacks, Wisps and Riposte. Lasts N enemy turns.',
  Toll: 'Lose N HP when you play this. Cannot be played at N HP or less.',
  Fade: 'After it resolves, this card is gone for the rest of the fight.',
  Wither: 'At the end of its turn the enemy loses N HP, ignoring Block. Then N drops by 1.',
  Foresee: 'Look at the top N cards of your draw pile. Discard any, put the rest back in any order.',
  Hold: 'Stays in your hand at the end of your turn.',
  Stall: 'The enemy skips its next action. Elites and bosses are Steadfast: their next action deals half damage instead.',
  Ward: 'Your Block is not removed at the start of your next turn.',
  Riposte: 'Until your next turn, each time an enemy hits you, deal N damage to it.',
  Chorus: 'Bonus if you played cards of N different colors this turn. Colorless cards do not count.',
  Block: 'Prevents damage until the start of your next turn.',
  Power: 'Stays in effect for the rest of the fight.',
};

const KW_RE = /\b(Wisps?|Grow|Streak|Exposed|Toll|Fade|Wither|Foresee|Hold|Stall|Ward|Riposte|Chorus|Block)\b/g;
const RIDER_RE = /(Dawn|Noon|Gloam|Midnight|Vigil) (\d+):/;

function highlight(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const m of text.matchAll(KW_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) out.push(text.slice(last, idx));
    out.push(
      <b key={`${keyPrefix}${i++}`} className="kw">
        {m[0]}
      </b>,
    );
    last = idx + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Splits a card's text into the main text and its Charge rider. */
export function splitText(c: CardDef): { main: string; rider: string | null } {
  const m = RIDER_RE.exec(c.text);
  if (!m || m.index === undefined) return { main: c.text, rider: null };
  return { main: c.text.slice(0, m.index).trim(), rider: c.text.slice(m.index + m[0].length).trim() };
}

export function CardText({ c, riderReady }: { c: CardDef; riderReady?: boolean }) {
  const { main, rider } = splitText(c);
  return (
    <>
      <span>{highlight(main, 'm')}</span>
      {rider && c.charge && (
        <span className={`rider ${riderReady ? 'ready' : ''}`} style={{ ['--rc' as string]: colorHex(c.charge.color) }}>
          <span className="rider-cost">
            <HourGlyph hour={c.charge.color} size={10} color="#fff" />
            {c.charge.cost}
          </span>
          {highlight(rider, 'r')}
        </span>
      )}
    </>
  );
}

/** Keywords a card uses, for the glossary strip. */
export function cardKeywords(c: CardDef): string[] {
  const found = new Set<string>();
  for (const m of c.text.matchAll(KW_RE)) found.add(m[0] === 'Wisps' ? 'Wisp' : m[0]);
  if (c.type === 'power') found.add('Power');
  found.delete('Block');
  return [...found];
}
