/** Card text rendering and the keyword glossary. */
import type { ReactNode } from 'react';
import type { CardDef } from '../engine/types.js';
import { HourGlyph } from './components/Icons.js';
import { colorHex } from './game.js';

export const KEYWORDS: Record<string, string> = {
  Wisp: 'Ally. Hits the front enemy for its power at end of turn. HP equals power. Max 3; extra summons grow the weakest.',
  Grow: 'Gains N power at the start of your turn.',
  Streak: 'Bonus if this is your Nth card or later this turn.',
  Exposed: 'Takes 50% more damage from attacks, Wisps and Riposte. Lasts N turns.',
  Toll: 'Costs N HP to play. Unplayable at N HP or less.',
  Fade: 'Removed until the fight ends.',
  Wither: 'Loses N HP at end of turn, ignoring Block. N then drops by 1.',
  Foresee: 'Look at the top N cards. Discard any and reorder the rest.',
  Hold: 'Not discarded at end of turn.',
  Stall: 'Enemy skips its next action. Steadfast enemies (elites, bosses) deal half damage instead.',
  Ward: 'Keep your Block next turn.',
  Riposte: 'Until your next turn, deal N to each enemy that hits you.',
  Chorus: "Bonus if you played N colors this turn. Colorless cards don't count.",
  Block: 'Prevents damage until the start of your next turn.',
  Power: 'Lasts the rest of the fight.',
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
