import { useCallback, useEffect, useState } from 'react';
import { ACT_LENGTH, type RunAction, type RunState } from '../engine/run.js';
import type { CombatAction, CombatState } from '../engine/types.js';
import { isMuted, setMuted, sfx } from './audio.js';
import { getSpeed, setSpeed, SPEED_LABEL, SPEEDS } from './speed.js';
import { CoinIcon, DeckIcon, HeartIcon, MenuIcon, SoundIcon } from './components/Icons.js';
import { Sheet } from './components/Sheet.js';
import { ACT_NAMES, applyRun, ctx, loadRun, manaMode, newRun, NODE_LABEL, saveRun, setManaMode } from './game.js';
import { Combat } from './screens/Combat.js';
import { ActMapScreen } from './screens/ActMap.js';
import { DeckSheet, EndScreen, KeepsakePick, PairSelect, PathSheet, Rest, Reward, Shop, Title, Wayside } from './screens/Screens.js';
import { KeepGem, KeepsakeSheet, KeepTile, keepView, runKeepViews } from './components/Keepsakes.js';

type Screen = 'title' | 'pair' | 'run';

/** Shared SVG filter for the cut-paper drop shadow. */
function PaperDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <filter id="paper-shadow" x="-10%" y="-10%" width="120%" height="130%">
          <feDropShadow dx="0" dy="1.2" stdDeviation="1.1" floodColor="#000" floodOpacity="0.55" />
        </filter>
      </defs>
    </svg>
  );
}

export function App() {
  const [saved] = useState(() => loadRun());
  const [run, setRun] = useState<RunState | null>(saved);
  const [screen, setScreen] = useState<Screen>('title');
  const [ended, setEnded] = useState<CombatState | null>(null);
  const [goldGain, setGoldGain] = useState(0);
  const [sheet, setSheet] = useState<'deck' | 'menu' | 'path' | 'keeps' | null>(null);
  const [seenFound, setSeenFound] = useState<string | undefined>(saved?.found);
  const [muted, setMutedState] = useState(isMuted());
  const [speed, setSpeedState] = useState(getSpeed());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => saveRun(run), [run]);

  const dispatch = useCallback(
    (action: RunAction) => {
      if (!run) return;
      try {
        const before = run.gold;
        const { run: next, endedCombat } = applyRun(run, action);
        if (endedCombat) {
          setEnded(endedCombat);
          setGoldGain(next.gold - before);
          if (endedCombat.phase === 'won') setTimeout(() => sfx.win(), 250);
          else setTimeout(() => sfx.lose(), 250);
        }
        setRun(next);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    },
    [run],
  );

  const onCombat = useCallback((a: CombatAction) => dispatch({ type: 'combat', action: a }), [dispatch]);

  const start = (starterId: string, major?: string) => {
    setRun(newRun(starterId, major));
    setEnded(null);
    setScreen('run');
  };

  if (screen === 'title' || !run) {
    if (screen === 'pair')
      return (
        <Shell>
          <PairSelect onStart={start} onBack={() => setScreen('title')} />
        </Shell>
      );
    return (
      <Shell>
        <Title hasSave={!!run && run.phase !== 'won' && run.phase !== 'lost'} onContinue={() => setScreen('run')} onNew={() => setScreen('pair')} />
      </Shell>
    );
  }

  const finished = run.phase === 'won' || run.phase === 'lost';
  let body;
  if (ended) {
    body = (
      <>
        <Combat s={ended} act={run.act} colors={run.colors} onAction={() => {}} frozen />
        <div className={`result-overlay ${ended.phase}`}>
          <div className="result-card">
            <h2>{ended.phase === 'won' ? 'Victory' : 'Defeat'}</h2>
            <button className="btn play wide" onClick={() => setEnded(null)}>
              Continue
            </button>
          </div>
        </div>
      </>
    );
  } else if (finished) {
    body = (
      <EndScreen
        run={run}
        onNew={() => {
          setRun(null);
          setScreen('pair');
        }}
      />
    );
  } else if (run.phase === 'combat' && run.combat) {
    body = <Combat key={run.combatCount} s={run.combat} act={run.act} colors={run.colors} onAction={onCombat} />;
  } else if (run.phase === 'reward') {
    body = (
      <Reward
        run={run}
        gold={goldGain}
        onPick={(id) => {
          if (id) sfx.card();
          setGoldGain(0);
          dispatch({ type: 'pickCard', cardId: id });
        }}
      />
    );
  } else if (run.phase === 'keepsake') {
    body = <KeepsakePick run={run} onPick={(id) => dispatch({ type: 'pickKeepsake', id })} />;
  } else if (run.phase === 'shop') {
    body = (
      <Shop
        run={run}
        onBuy={(i) => dispatch({ type: 'buy', index: i })}
        onBuyKeep={() => dispatch({ type: 'buyKeepsake' })}
        onRemove={(i) => dispatch({ type: 'remove', deckIndex: i })}
        onAttune={(color) => dispatch({ type: 'attune', color })}
        onLeave={() => dispatch({ type: 'leaveShop' })}
      />
    );
  } else if (run.phase === 'path') {
    body = <ActMapScreen run={run} onMove={(id) => dispatch({ type: 'move', node: id })} />;
  } else if (run.phase === 'rest') {
    body = <Rest run={run} onRest={() => dispatch({ type: 'rest' })} onKindle={(i) => dispatch({ type: 'kindle', deckIndex: i })} />;
  } else if (run.phase === 'event') {
    body = <Wayside run={run} onGold={() => dispatch({ type: 'event', choice: 'gold' })} onRemove={(i) => dispatch({ type: 'event', choice: 'remove', deckIndex: i })} />;
  }

  const hp = run.phase === 'combat' && run.combat && !ended ? run.combat.player.hp : ended ? ended.player.hp : run.hp;
  return (
    <Shell>
      {!finished && (
        <header className="topbar">
          <div className="tb-hp">
            <HeartIcon size={16} color="#ff7b7b" />
            {Math.max(0, hp)}/{run.maxHp}
          </div>
          <div className="tb-gold">
            <CoinIcon size={16} />
            {run.gold}
          </div>
          <button className="tb-path" onClick={() => setSheet('path')}>
            <span className="tb-act">Act {run.act}</span>
            <span className="tb-node">
              {run.phase === 'path' ? 'Map' : NODE_LABEL[run.nodes[run.nodeIndex] ?? 'fight']} {Math.max(1, run.nodeIndex + 1)}/{ACT_LENGTH}
            </span>
          </button>
          {ctx.rules.progression?.keepsakes && (
            <button className="tb-btn tb-keeps" onClick={() => setSheet('keeps')} aria-label="Keepsakes">
              {(() => {
                const vs = runKeepViews(run);
                const last = vs[vs.length - 1];
                return last ? <KeepGem v={last} size={18} /> : <span className="kp-dot" />;
              })()}
              <span>{runKeepViews(run).length}</span>
            </button>
          )}
          <button className="tb-btn" onClick={() => setSheet('deck')} aria-label="Deck">
            <DeckIcon size={18} />
            <span>{run.deck.length}</span>
          </button>
          <button className="tb-btn" onClick={() => setSheet('menu')} aria-label="Menu">
            <MenuIcon size={18} />
          </button>
        </header>
      )}
      <main className="stage">{body}</main>
      {sheet === 'deck' && <DeckSheet run={run} onClose={() => setSheet(null)} />}
      {sheet === 'path' && <PathSheet run={run} onClose={() => setSheet(null)} />}
      {sheet === 'keeps' && <KeepsakeSheet run={run} onClose={() => setSheet(null)} />}
      {run.found && run.found !== seenFound && run.phase === 'path' && !ended && (
        <Sheet title="Cache" subtitle="You found a keepsake." onClose={() => setSeenFound(run.found)}>
          <KeepTile v={keepView(run.found)} />
          <button className="btn play wide" onClick={() => setSeenFound(run.found)}>
            Take it
          </button>
        </Sheet>
      )}
      {sheet === 'menu' && (
        <Sheet title="Lamplighter" subtitle={`Act ${run.act}: ${ACT_NAMES[run.act - 1]}`} onClose={() => setSheet(null)}>
          <div className="menu">
            <button
              className="btn wide"
              onClick={() => {
                setMuted(!muted);
                setMutedState(!muted);
              }}
            >
              <SoundIcon size={16} on={!muted} /> Sound {muted ? 'off' : 'on'}
            </button>
            <div className="menu-row" role="radiogroup" aria-label="Animation speed">
              <span className="menu-label">Animation speed</span>
              <div className="seg">
                {SPEEDS.map((sp) => (
                  <button
                    key={sp}
                    role="radio"
                    aria-checked={speed === sp}
                    className={`seg-btn ${speed === sp ? 'on' : ''}`}
                    onClick={() => {
                      setSpeed(sp);
                      setSpeedState(sp);
                      sfx.tap();
                    }}
                  >
                    {SPEED_LABEL[sp]}
                  </button>
                ))}
              </div>
            </div>
            <div className="menu-row" role="radiogroup" aria-label="Mana (prototype)">
              <span className="menu-label">Mana (prototype)</span>
              <div className="seg">
                {(['gate', 'wheel'] as const).map((m) => (
                  <button key={m} role="radio" aria-checked={manaMode === m} className={`seg-btn ${manaMode === m ? 'on' : ''}`} onClick={() => manaMode !== m && setManaMode(m)}>
                    {m === 'gate' ? 'Attunement' : 'Crystals'}
                  </button>
                ))}
              </div>
            </div>
            <button className="btn wide" onClick={() => (setSheet(null), setScreen('title'))}>
              Save & quit
            </button>
            <button
              className="btn wide danger"
              onClick={() => {
                if (confirmAbandon()) {
                  setRun(null);
                  setSheet(null);
                  setScreen('title');
                }
              }}
            >
              Abandon climb
            </button>
            <p className="fineprint">
              Prototype. Numbers are placeholders. Original art, sound and code. Fonts: Fraunces, Inter (SIL OFL).
            </p>
          </div>
        </Sheet>
      )}
      {error && (
        <Sheet title="Something went wrong" onClose={() => setError(null)}>
          <p className="info-p">{error}</p>
        </Sheet>
      )}
    </Shell>
  );
}

let abandonArmed = 0;
/** Two taps within 3 seconds abandon the run (avoids a blocking confirm dialog). */
function confirmAbandon(): boolean {
  const now = Date.now();
  if (now - abandonArmed < 3000) return true;
  abandonArmed = now;
  const el = document.querySelector('.btn.danger');
  if (el) el.textContent = 'Tap again to confirm';
  return false;
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="app">
      <PaperDefs />
      {children}
    </div>
  );
}
