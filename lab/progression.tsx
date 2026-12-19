/**
 * Guided walkthrough: relics (keepsakes), a third rarity and card upgrades
 * (Kindle), and what Dreads and bosses give. Every card, keepsake and screen
 * comes from the real engine and from seeded simulator runs
 * (npm run sim:progression -- screens).
 */
import '../src/ui/styles.css';
import '../src/ui/noir.css';
import './lab.css';
import './tour.css';
import './progression.css';
import { useMemo, useState, type CSSProperties } from 'react';
import { CONTENT } from '../src/content/index.js';
import { getCard } from '../src/engine/content.js';
import { CROWNED_GIFTS, GIFTS } from '../src/engine/gifts.js';
import { KEEPSAKES, keepsakeDef } from '../src/engine/keepsakes.js';
import { DEFAULT_RULES, PROGRESSION, type Ctx } from '../src/engine/rules.js';
import { rollSlots, startRun } from '../src/engine/run.js';
import { CardView } from '../src/ui/components/Card.js';
import SCREENS from './data/progressionScreens.json';
import { mountDeck, Shows, Try, type Slide } from './slides.js';
import { Glyph, hex, hname } from './ui.js';

interface Screen {
  kind: 'dread' | 'hearth' | 'cache' | 'boss' | 'shop';
  act: number;
  floor: number;
  hp: number;
  maxHp: number;
  deck: string[];
  cards?: string[];
  keepsakes?: string[];
  picked?: string | null;
  kindled?: string;
  choice?: string;
}
interface RunRec {
  seed: number;
  starter: string;
  won: boolean;
  screens: Screen[];
}
const RUNS = SCREENS as RunRec[];
const card = (id: string) => getCard(CONTENT, id);
const pairName = (id: string) => id.split('_').map(hname).join(' + ');

/* ------------------------------------------------------------ bits */
function Keep({ id, on, dim, onClick }: { id: string; on?: boolean; dim?: boolean; onClick?: () => void }) {
  const k = keepsakeDef(id);
  const param = id.split(':')[1];
  const col = k.hour ? hex(k.hour) : param ? hex(param) : k.rarity === 'boss' ? '#ff4d5e' : '#efe6d6';
  return (
    <button className={`keep r-${k.rarity} ${on ? 'on' : ''} ${dim ? 'dim' : ''}`} style={{ ['--kc' as string]: col }} onClick={onClick} disabled={!onClick}>
      <span className="keep-top">
        <span className="keep-gem">{k.hour ? <Glyph h={k.hour} size={16} /> : param ? <Glyph h={param} size={16} /> : null}</span>
        <span className="keep-name">{k.name}{param ? `: ${hname(param)}` : ''}</span>
      </span>
      <span className="keep-text">{param ? `Add ${hname(param)} to your run.` : k.text}</span>
      <span className="keep-tier">{k.rarity === 'boss' ? 'Boss' : k.rarity[0]!.toUpperCase() + k.rarity.slice(1)}{k.hour ? ` · ${hname(k.hour)}` : ''}</span>
    </button>
  );
}

function Cards({ ids, picked, small }: { ids: string[]; picked?: string | null; small?: boolean }) {
  return (
    <div className={`offer-row ${small ? 'small' : ''}`}>
      {ids.map((id, i) => (
        <div key={i} className={`pslot ${picked === id ? 'picked' : ''}`}>
          <CardView c={card(id)} tier />
          {picked === id && <span className="why ok">Bot took</span>}
        </div>
      ))}
    </div>
  );
}

function Hp({ s }: { s: Screen }) {
  return (
    <span className="hpline">
      Act {s.act}, room {s.floor} · HP {s.hp}/{s.maxHp}
    </span>
  );
}

/* ------------------------------------------------------------ slides */
function S1() {
  return (
    <>
      <p className="lead">Today every run choice is a card pick or a card removal. I designed the three missing systems you named, built them into the engine behind a switch (the live game is unchanged), and ran them in the simulator.</p>
      <div className="answer">
        <h3>My recommendation: build all three, then retune enemies</h3>
        <ol>
          <li><b>Kindle</b> (card upgrades): every card has one upgraded version. Hearths offer Rest <i>or</i> Kindle.</li>
          <li><b>Keepsakes</b> (relics): 31 to start, built on this game’s own rules. Your Hour’s gift is the first one, under either mana system.</li>
          <li><b>Uncommon</b> becomes a real tier between common and rare.</li>
          <li><b>Dreads give</b> gold, a card with one already Kindled, and a pick of 2 keepsakes. <b>Bosses</b> give a pick of 3 rule-changing keepsakes.</li>
        </ol>
      </div>
      <p className="lead small">Ten slides. Each has one thing to tap. The last one is the decision I need from you.</p>
    </>
  );
}

const KINDLE_DEMO = ['noon_sunstrike', 'dawn_morning_chorus', 'gloam_ashen_bargain'];
function S2() {
  const [lit, setLit] = useState<Set<number>>(new Set());
  const [extra, setExtra] = useState(0);
  const pool = useMemo(() => Object.keys(CONTENT.cards).filter((id) => CONTENT.cards[id]!.rarity !== 'basic'), []);
  const ids = [...KINDLE_DEMO.slice(0, 3), pool[(extra * 37 + 11) % pool.length]!];
  const kinds = ['Numbers up', 'Costs 1 less', 'Drawback shrinks', 'Random card'];
  return (
    <>
      <p className="lead">Kindling a card upgrades it for the rest of the run. Every card, basics included, has exactly one Kindled version. One rule keeps them readable: <b>one kind of change, never a new mechanic.</b></p>
      <div className="table">
        <div className="kin-grid">
          {ids.map((id, i) => {
            const on = lit.has(i);
            return (
              <button key={`${i}-${id}`} className="kin" onClick={() => setLit((s) => new Set(s).add(i))}>
                <span className="kin-kind">{kinds[i]}</span>
                <CardView c={card(on ? `${id}+` : id)} tier />
                <span className="kin-before">{on ? (card(`${id}+`).cost !== card(id).cost ? `Was: costs ${card(id).cost}.` : `Was: ${card(id).text}`) : 'Tap to Kindle'}</span>
              </button>
            );
          })}
        </div>
        <div className="actions">
          <button className="btn" onClick={() => { setExtra(extra + 1); setLit((s) => { const n = new Set(s); n.delete(3); return n; }); }}>Another card</button>
        </div>
      </div>
      <Try done={lit.size >= 3}>tap three cards to Kindle them.</Try>
      <Shows show={lit.size >= 3}>
        A Kindled card gets an ember edge and a + on its name, and its text tells you the new numbers. Its Hour pips and requirement never change, so Kindling never moves your Attunement and never locks or unlocks a card. All 85 cards have one written (src/content/kindle.ts).
      </Shows>
    </>
  );
}

function S3() {
  const hearths = useMemo(() => RUNS.flatMap((r) => r.screens.filter((s) => s.kind === 'hearth').map((s) => ({ r, s }))).slice(0, 40), []);
  const [i, setI] = useState(0);
  const [mine, setMine] = useState<string | null>(null);
  const [seen, setSeen] = useState(0);
  const h = hearths[i % hearths.length]!;
  const heal = Math.min(h.s.maxHp - h.s.hp, Math.round(h.s.maxHp * 0.35));
  return (
    <>
      <p className="lead">A Hearth now asks a real question: <b>heal 35% of your HP, or Kindle one card.</b> Here is a real Hearth from a simulated run. What would you do?</p>
      <div className="table">
        <p className="hud-note">{pairName(h.r.starter)} · <Hp s={h.s} /></p>
        <div className="hearth-row">
          <button className={`btn big ${mine === 'rest' ? 'primary' : ''}`} onClick={() => { setMine('rest'); setSeen((x) => x + 1); }}>Rest: heal {heal} HP</button>
          <button className={`btn big ${mine === 'kindle' ? 'primary' : ''}`} onClick={() => { setMine('kindle'); setSeen((x) => x + 1); }}>Kindle a card</button>
        </div>
        {mine && (
          <p className="verdict">
            The bot chose <b>{h.s.choice === 'kindle' ? `Kindle ${card(h.s.kindled!).name}` : 'Rest'}</b>
            {h.s.choice === 'kindle' ? '' : ' (it rests below 55% HP)'}.
          </p>
        )}
        {mine && h.s.kindled && (
          <div className="offer-row small">
            <CardView c={card(h.s.kindled)} tier />
            <CardView c={card(`${h.s.kindled}+`)} tier />
          </div>
        )}
        <div className="actions">
          <button className="btn" onClick={() => { setI(i + 1); setMine(null); }}>Next Hearth</button>
        </div>
      </div>
      <Try done={seen >= 2}>choose at two Hearths.</Try>
      <Shows show={seen >= 2}>
        Other ways to Kindle: one card in every Dread reward arrives Kindled, rewards in act 2 (12%) and act 3 (25%) can arrive Kindled, and the keepsake Bundle of Wicks Kindles 2 cards. A simulated run ends with about 11 Kindled cards out of 33.
      </Shows>
    </>
  );
}

const UNC: Record<string, string[]> = {};
for (const c of Object.values(CONTENT.cards)) if (c.rarity === 'uncommon') (UNC[c.colors.length > 1 ? 'gold' : c.colors[0]!] ??= []).push(c.name);
const CTX_ON: Ctx = { content: CONTENT, rules: { ...DEFAULT_RULES, progression: PROGRESSION } };
function S4() {
  const [n, setN] = useState(0);
  const [kind, setKind] = useState<'fight' | 'elite'>('fight');
  const offer = useMemo(() => {
    const run = startRun(CTX_ON, { seed: 300 + n, starterId: 'noon_vigil' });
    return rollSlots(run, CTX_ON, kind);
  }, [n, kind]);
  return (
    <>
      <p className="lead">Today a reward card is common or rare. I added <b>Uncommon</b> in between: the cards that ask you to build around them. Uncommons print the same 1 pip as commons, so the Attunement math is unchanged and no card becomes locked.</p>
      <table className="odds">
        <thead>
          <tr><th>Each card slot</th><th>Common</th><th>Uncommon</th><th>Rare</th></tr>
        </thead>
        <tbody>
          <tr><td>Fight</td><td>61%</td><td>36%</td><td>3%+*</td></tr>
          <tr><td>Dread</td><td>35%</td><td>35%</td><td>30%+*</td></tr>
          <tr><td>Boss</td><td>0</td><td>0</td><td>100%</td></tr>
          <tr><td>Peddler</td><td>48%</td><td>32%</td><td>20%</td></tr>
        </tbody>
      </table>
      <p className="hint">* The rare chance keeps today’s pity rule: it rises each time you see commons and resets on a rare.</p>
      <div className="table">
        <div className="seg">
          <button className={`chip ${kind === 'fight' ? 'on' : ''}`} onClick={() => setKind('fight')}>Fight reward</button>
          <button className={`chip ${kind === 'elite' ? 'on' : ''}`} onClick={() => setKind('elite')}>Dread reward</button>
          <button className="btn primary" onClick={() => setN(n + 1)}>Roll again</button>
        </div>
        <Cards ids={offer} />
      </div>
      <Try done={n >= 3}>roll a few reward screens (Noon + Vigil, start of a run).</Try>
      <Shows show={n >= 3}>
        The type line now says Uncommon. Which cards moved: 3 per Hour plus all 10 gold cards, the ones with a requirement of 2–3 or a build-around effect (Dawn: {UNC.dawn?.join(', ')}; Noon: {UNC.noon?.join(', ')}). With 10 cards per Hour the tier is thin; the content target is 6 common, 4 uncommon and 3 rare per Hour.
      </Shows>
    </>
  );
}

const HOURS = CONTENT.colors.map((c) => c.id);
function S5() {
  const [pair, setPair] = useState<string[]>(['dawn', 'vigil']);
  const [opened, setOpened] = useState(0);
  const toggle = (h: string) => {
    setOpened((x) => x + 1);
    setPair((p) => (p.includes(h) ? p.filter((x) => x !== h) : p.length >= 2 ? [p[1]!, h] : [...p, h]));
  };
  const show = KEEPSAKES.filter((k) => k.rarity !== 'boss' && (!k.hour || pair.includes(k.hour)));
  return (
    <>
      <p className="lead">Keepsakes are the relics. Three rules make them this game’s own:</p>
      <ol className="rules">
        <li><b>Most hook a rule only this game has</b>: Charge, Wisps, Streak, Toll, Wither, Foresee, Stall, Ward, Riposte, Chorus, Kindle, Hearths. That keeps them original and pushes synergy over raw stats.</li>
        <li><b>An Hour keepsake is only offered to runs with that Hour</b>, so no offer is dead. Same idea as the Hour reward slots.</li>
        <li><b>Boss keepsakes change a rule and cost something.</b></li>
      </ol>
      <div className="table">
        <div className="seg">
          {HOURS.map((h) => (
            <button key={h} className={`chip ${pair.includes(h) ? 'on' : ''}`} onClick={() => toggle(h)}>
              <Glyph h={h} /> {hname(h)}
            </button>
          ))}
        </div>
        <div className="keep-grid">{show.map((k) => <Keep key={k.id} id={k.id} />)}</div>
      </div>
      <Try done={opened >= 2}>pick two Hours to see what that pair can be offered.</Try>
      <Shows show={opened >= 2}>
        Any pair sees 12 neutral keepsakes and 6 of its own (3 per Hour): {show.length} here. Neutral ones work in every deck; the Hour ones are where builds come from. A Dread offer is always 1 Hour keepsake + 1 neutral.
      </Shows>
    </>
  );
}

function S6() {
  const [h, setH] = useState('midnight');
  const [crowned, setCrowned] = useState(false);
  const [taps, setTaps] = useState(0);
  const g = (crowned ? CROWNED_GIFTS : GIFTS)[h]!;
  return (
    <>
      <p className="lead">The crystal prototype gives your major Hour a gift. I made the gift <b>your starting keepsake</b>, and it works under both mana systems:</p>
      <ul className="rules">
        <li><b>Crystal mana:</b> the gift comes from your major Hour, as now.</li>
        <li><b>Live Attunement:</b> on the pair screen you tap which of your two Hours leads. Its gift is your starting keepsake. Nothing about mana changes.</li>
      </ul>
      <div className="table">
        <div className="seg">
          {HOURS.map((x) => (
            <button key={x} className={`chip ${h === x ? 'on' : ''}`} onClick={() => { setH(x); setTaps((t) => t + 1); }}>
              <Glyph h={x} /> {hname(x)}
            </button>
          ))}
          <button className={`chip ${crowned ? 'on' : ''}`} onClick={() => { setCrowned(!crowned); setTaps((t) => t + 1); }}>Crowned</button>
        </div>
        <div className="gift" style={{ ['--kc' as string]: hex(h) }}>
          <span className="keep-gem"><Glyph h={h} size={22} /></span>
          <div>
            <div className="keep-name">{g.name}{crowned ? ' (Crowned)' : ''}</div>
            <div className="keep-text">{g.text}</div>
          </div>
        </div>
      </div>
      <Try done={taps >= 3}>tap a few Hours, then Crowned.</Try>
      <Shows show={taps >= 3}>
        Crowned Hour is a boss keepsake that upgrades your gift. In the simulator the gift alone lifts the bot’s win rate from 73% to 83% under live Attunement, so it carries real weight as a first keepsake. If crystals become the mana system, nothing here changes.
      </Shows>
    </>
  );
}

function S7() {
  const dreads = useMemo(() => RUNS.flatMap((r) => r.screens.filter((s) => s.kind === 'dread').map((s) => ({ r, s }))), []);
  const [i, setI] = useState(0);
  const [mine, setMine] = useState<string | null>(null);
  const [seen, setSeen] = useState(1);
  const d = dreads[i % dreads.length]!;
  return (
    <>
      <p className="lead">Today a Dread gives gold and a card with better rare odds. Proposed: <b>gold, a card reward where one card arrives Kindled, then a pick of 2 keepsakes</b> (one from your Hours, one neutral). These are real Dread rewards from seeded runs.</p>
      <div className="table">
        <p className="hud-note">{pairName(d.r.starter)} · <Hp s={d.s} /> · {dreads.length > 0 ? `${(i % dreads.length) + 1} of ${dreads.length}` : ''}</p>
        <Cards ids={d.s.cards!} picked={d.s.picked} small />
        <p className="sub">Then pick one:</p>
        <div className="keep-row">
          {d.s.keepsakes!.map((k) => (
            <Keep key={k} id={k} on={mine === k} onClick={() => setMine(k)} />
          ))}
        </div>
        {mine && <p className="verdict">The bot took <b>{d.s.choice && d.s.choice !== 'skip' ? keepsakeDef(d.s.choice).name : 'nothing'}</b>.</p>}
        <div className="actions">
          <button className="btn primary" onClick={() => { setI(i + 1); setMine(null); setSeen((x) => x + 1); }}>Next Dread</button>
        </div>
      </div>
      <Try done={seen >= 3}>pick a keepsake, then look at two more Dreads.</Try>
      <Shows show={seen >= 3}>
        In 30 seeded runs, 25 met a Dread in act 1. A Dread screen is now worth taking the risk for, and it has two decisions instead of one. Rares stay at about a third of Dread cards; uncommons are another third.
      </Shows>
    </>
  );
}

function S8() {
  const bosses = useMemo(() => RUNS.flatMap((r) => r.screens.filter((s) => s.kind === 'boss').map((s) => ({ r, s }))), []);
  const [i, setI] = useState(0);
  const [mine, setMine] = useState<string | null>(null);
  const [seen, setSeen] = useState(0);
  const b = bosses[i % bosses.length]!;
  return (
    <>
      <p className="lead">After the act 1 and act 2 bosses you pick 1 of 3 boss keepsakes. Each changes a rule and most cost something.</p>
      <div className="keep-grid">{KEEPSAKES.filter((k) => k.rarity === 'boss').map((k) => <Keep key={k.id} id={k.id} />)}</div>
      <div className="table">
        <p className="hud-note">Real offer · {pairName(b.r.starter)} · <Hp s={b.s} /></p>
        <div className="keep-row three">
          {b.s.keepsakes!.map((k) => (
            <Keep key={k} id={k} on={mine === k} onClick={() => { setMine(k); setSeen((x) => x + 1); }} />
          ))}
        </div>
        {mine && <p className="verdict">The bot took <b>{keepsakeDef(b.s.choice!).name}</b>.</p>}
        <div className="actions">
          <button className="btn" onClick={() => { setI(i + 1); setMine(null); }}>Next boss</button>
        </div>
      </div>
      <Try done={seen >= 2}>pick at two bosses.</Try>
      <Shows show={seen >= 2}>
        The bot almost always takes an Energy keepsake. That is a bot habit (fixed values), not proof the others are weak, but Banked Coals is the one I would rework first: it is the hardest to read.
      </Shows>
    </>
  );
}

const WIN = [
  ['Live today', 73, 48],
  ['+ Uncommon tier', 75, 38],
  ['+ Kindle', 81, 50],
  ['+ Gift only', 83, 53],
  ['+ Keepsakes (incl. gift)', 89, 73],
  ['All three', 91, 78],
  ['Crystal mana today', 71, 38],
  ['Crystal + all three', 84, 73],
] as const;
const AUDIT: [string, number][] = [
  ['briar_gauntlet', 13.5],
  ['robin_feather', 13.5],
  ['clockwork_lark', 11.2],
  ['tithe_bowl', 8.3],
  ['nightshade', 8.3],
  ['star_lens', -5.2],
  ['owl_quill', -3.1],
  ['zenith_mirror', -2.1],
];
function S9() {
  const [view, setView] = useState<'win' | 'keep'>('win');
  const [seen, setSeen] = useState(false);
  return (
    <>
      <p className="lead">The bot plays 400 runs per line (40 per pair, same seeds). It already wins 73% today, so read these as <b>how much power each system adds</b>, not as final difficulty.</p>
      <div className="seg">
        <button className={`chip ${view === 'win' ? 'on' : ''}`} onClick={() => setView('win')}>Win rate</button>
        <button className={`chip ${view === 'keep' ? 'on' : ''}`} onClick={() => { setView('keep'); setSeen(true); }}>Keepsake check</button>
      </div>
      {view === 'win' ? (
        <div className="table bars">
          {WIN.map(([name, w, worst]) => (
            <div key={name} className="wrow">
              <span className="wname">{name}</span>
              <span className="wtrack"><span className="wfill" style={{ width: `${w}%` }} /><span className="wworst" style={{ left: `${worst}%` }} title="worst pair" /></span>
              <span className="wnum">{w}%</span>
            </div>
          ))}
          <p className="hint">Bar: bot win rate. Tick: the weakest of the 10 pairs.</p>
        </div>
      ) : (
        <div className="table bars">
          <p className="hud-note">Each keepsake held from room 1 and nothing else new, enemies at +30% HP: change in win rate. ±5 points is noise.</p>
          {AUDIT.map(([id, d]) => (
            <div key={id} className="wrow">
              <span className="wname">{keepsakeDef(id).name}</span>
              <span className="wtrack mid"><span className={`dfill ${d < 0 ? 'neg' : ''}`} style={{ width: `${Math.abs(d) * 2.5}%`, [d < 0 ? 'right' : 'left']: '50%' } as CSSProperties} /></span>
              <span className="wnum">{d > 0 ? '+' : ''}{d.toFixed(0)}</span>
            </div>
          ))}
          <p className="hint">Already fixed from this check: Waxed Coat (+16 with Ward, now plain 5 Block), Heavy Lantern (−11, its Exposed cut from 3 to 2).</p>
        </div>
      )}
      <Try done={seen}>open the keepsake check.</Try>
      <Shows show={seen}>
        Three things to fix when we build it: (1) enemies need a retune, since all three systems lift the bot from 73% to 91%; (2) Briar Gauntlet, Robin Feather and Clockwork Lark are too strong for their slots; (3) Star Lens, Owl Quill and Zenith Mirror do almost nothing for the bot. The spread between pairs shrinks, which is good: the worst pair goes from 48% to 78%.
      </Shows>
    </>
  );
}

function S10() {
  return (
    <>
      <p className="lead">What I need from you is one choice. The card for it is in our thread.</p>
      <div className="answer">
        <h3>Options</h3>
        <ol>
          <li><b>Build all three as proposed</b> (my pick). I add the screens (keepsake bar, Hearth choice, Dread and boss picks, Kindled cards, lead Hour tap), fix the outliers from slide 9, retune enemies back to today’s difficulty, and ship it live.</li>
          <li><b>Build Kindle and Uncommon first</b>, and rework keepsakes with you before they ship.</li>
          <li><b>Change the design first.</b> Tell me what to change.</li>
        </ol>
      </div>
      <p className="lead small">Either way the mana question stays separate: everything here works with live Attunement and with crystals.</p>
    </>
  );
}

const SLIDES: Slide[] = [
  { title: 'Relics, rarity and upgrades', body: S1 },
  { title: 'Kindle: one upgrade per card', body: S2 },
  { title: 'Hearths: rest or Kindle', body: S3 },
  { title: 'A third rarity: Uncommon', body: S4 },
  { title: 'Keepsakes are the relics', body: S5 },
  { title: 'Your gift is your first keepsake', body: S6 },
  { title: 'Dreads: a card and a keepsake', body: S7 },
  { title: 'Bosses: pick a rule-changer', body: S8 },
  { title: 'What the simulator says', body: S9 },
  { title: 'Your call', body: S10 },
];
mountDeck(SLIDES, 'Relics, rarity, upgrades');
