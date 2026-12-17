import { celebrate } from '../lib/celebrate';
import { useState, type ReactNode } from 'react';
import { Board } from '../components/Board';
import { Button, Icon } from '../components/ui';
import { ClearDataDialog } from '../components/ClearDataDialog';
import { fenAfter, tryMove } from '../lib/chess';
import { setEvalBar, useEvalSetting } from '../lib/engine';
import { connectLichess, disconnectLichess, useLichessAuth } from '../lib/lichessAuth';
import { playSound } from '../lib/sound';
import { BOARD_THEMES, PIECE_SETS, THEMES, resetSettings, setSettings, useSettings, type Settings } from '../lib/settings';

const PREVIEW = 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6'.split(' ');

/** A small board to try the look and the sounds on; moves are played for both sides. */
function PreviewBoard() {
  const [pos, setPos] = useState({ fen: fenAfter(PREVIEW), last: ['g8', 'f6'] as [string, string], moves: 0 });
  return (
    <>
      <Board
        fen={pos.fen}
        orientation="w"
        movable="both"
        lastMove={pos.last}
        evalBar={false}
        onMove={(from, to) => {
          const r = tryMove(pos.fen, from, to);
          if (!r) return false;
          setPos({ fen: r.fen, last: [from, to], moves: pos.moves + 1 });
        }}
      />
      <p className="muted xsmall">
        Play a few moves here to see and hear the changes.
        {pos.moves > 0 && (
          <>
            {' '}
            <button className="linkish xsmall" onClick={() => setPos({ fen: fenAfter(PREVIEW), last: ['g8', 'f6'], moves: 0 })}>
              Reset
            </button>
          </>
        )}
      </p>
    </>
  );
}

function Row({ title, text, children }: { title: string; text?: ReactNode; children: ReactNode }) {
  return (
    <div className="set-row">
      <div className="set-row-text">
        <strong>{title}</strong>
        {text && <span className="muted small">{text}</span>}
      </div>
      <div className="set-row-ctl">{children}</div>
    </div>
  );
}

function Switch({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)} disabled={disabled}>
      <span />
    </button>
  );
}

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg seg-sm" role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v} role="radio" aria-checked={value === v} className={value === v ? 'active' : ''} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  );
}

/** The Lichess sign-in card – also used on the home page for first-time visitors. */
export function LichessAccount({ compact = false, onSkip }: { compact?: boolean; onSkip?: () => void }) {
  const auth = useLichessAuth();
  if (auth.auth)
    return (
      <div className="lichess-acct connected">
        <span className="la-icon">
          <Icon name="check" size={18} />
        </span>
        <div className="la-text">
          <strong>Signed in as {auth.auth.username}</strong>
          <span className="muted small">The Lichess online games database works everywhere in the app. You stay signed in on this browser.</span>
        </div>
        {!compact && (
          <Button size="sm" variant="ghost" onClick={disconnectLichess}>
            Sign out
          </Button>
        )}
      </div>
    );
  return (
    <div className="lichess-acct">
      <span className="la-icon">
        <Icon name="king" size={18} />
      </span>
      <div className="la-text">
        <strong>Sign in with Lichess</strong>
        <span className="muted small">
          {auth.status === 'connecting'
            ? 'Connecting…'
            : auth.error ||
              (compact
                ? 'Sign in once so the Lichess online games database works everywhere. You won’t be asked again on this browser.'
                : 'Lichess needs you to sign in before its online games database (millions of games, filterable by rating) can be used. Sign in once here and you won’t be asked again on this browser.')}
        </span>
        {!compact && (
          <span className="muted xsmall">You sign in on lichess.org itself. This site only receives a sign-in token with no permissions, and it stays in this browser.</span>
        )}
      </div>
      <div className="la-actions">
        <Button size="sm" variant="primary" onClick={() => connectLichess()} disabled={auth.status === 'connecting'}>
          Sign in
        </Button>
        {onSkip && (
          <button className="linkish small" onClick={onSkip}>
            Not now
          </button>
        )}
      </div>
    </div>
  );
}

export function SettingsPage() {
  const s = useSettings();
  const evalOn = useEvalSetting();
  const [clearing, setClearing] = useState(false);
  const set = (p: Partial<Settings>) => setSettings(p);

  return (
    <div className="page settings">
      <header className="page-head">
        <h1>Settings</h1>
        <p className="muted">Saved in this browser and used on every board.</p>
      </header>

      <section className="set-card">
        <h2>
          <Icon name="king" size={18} /> Lichess account
        </h2>
        <LichessAccount />
      </section>

      <section className="set-card set-board">
        <h2>
          <Icon name="sliders" size={18} /> Board
        </h2>
        <div className="set-board-grid">
          <div className="set-preview">
            <PreviewBoard />
          </div>
          <div>
            <div className="set-label">Board colours</div>
            <div className="swatches" role="radiogroup" aria-label="Board colours">
              {BOARD_THEMES.map((t) => (
                <button
                  key={t.id}
                  role="radio"
                  aria-checked={s.boardTheme === t.id}
                  className={`swatch ${s.boardTheme === t.id ? 'active' : ''}`}
                  onClick={() => set({ boardTheme: t.id })}
                  title={t.label}
                >
                  <span className="swatch-sq" style={{ background: `repeating-conic-gradient(${t.dark} 0 25%, ${t.light} 0 50%) 0 0 / 50% 50%` }} />
                  <span className="xsmall">{t.label}</span>
                </button>
              ))}
            </div>
            <div className="set-label">Pieces</div>
            <div className="swatches" role="radiogroup" aria-label="Piece set">
              {PIECE_SETS.map((p) => (
                <button
                  key={p.id}
                  role="radio"
                  aria-checked={s.pieceSet === p.id}
                  className={`swatch piece-swatch ${s.pieceSet === p.id ? 'active' : ''}`}
                  onClick={() => set({ pieceSet: p.id })}
                  title={`${p.label} – ${p.credit} (${p.license})`}
                >
                  <span className="piece-pair">
                    <span className="ps" style={{ backgroundImage: `url(/pieces/${p.id}/wN.svg)` }} />
                    <span className="ps" style={{ backgroundImage: `url(/pieces/${p.id}/bQ.svg)` }} />
                  </span>
                  <span className="xsmall">{p.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
        <Row title="Coordinates" text="Letters and numbers along the edges.">
          <Switch label="Coordinates" on={s.coordinates} onChange={(v) => set({ coordinates: v })} />
        </Row>
        <Row title="Move dots" text="Show where a piece can go when you pick it up.">
          <Switch label="Move dots" on={s.moveDots} onChange={(v) => set({ moveDots: v })} />
        </Row>
        <Row title="Highlight the last move">
          <Switch label="Highlight the last move" on={s.highlightLast} onChange={(v) => set({ highlightLast: v })} />
        </Row>
        <Row title="Piece animation">
          <Seg
            label="Piece animation"
            value={s.animation}
            onChange={(v) => set({ animation: v })}
            options={[
              ['off', 'Off'],
              ['fast', 'Fast'],
              ['normal', 'Normal'],
              ['slow', 'Slow'],
            ]}
          />
        </Row>
      </section>

      <section className="set-card">
        <h2>
          <Icon name="chart" size={18} /> Engine
        </h2>
        <Row title="Eval bar" text="Stockfish’s evaluation beside the board, running in your browser.">
          <Switch label="Eval bar" on={evalOn} onChange={setEvalBar} />
        </Row>
        <Row
          title="Eval bar on every board"
          text="Also on puzzles and endgame drills. It’s hidden there by default because it gives the answer away."
        >
          <Switch label="Eval bar on every board" on={evalOn && s.evalEverywhere} disabled={!evalOn} onChange={(v) => set({ evalEverywhere: v })} />
        </Row>
      </section>

      <section className="set-card">
        <h2>
          <Icon name="play" size={18} /> Sounds
        </h2>
        <Row title="Sounds">
          <Switch
            label="Sounds"
            on={s.sound}
            onChange={(v) => {
              set({ sound: v });
              if (v) playSound('correct');
            }}
          />
        </Row>
        <Row title="Volume">
          <input
            className="set-volume"
            type="range"
            min={0.05}
            max={1}
            step={0.05}
            value={s.volume}
            disabled={!s.sound}
            aria-label="Volume"
            onChange={(e) => set({ volume: Number(e.target.value) })}
            onPointerUp={() => playSound('move')}
            onKeyUp={() => playSound('move')}
          />
        </Row>
        <Row title="Board sounds" text="Recorded wood-on-wood: a light knock for moves, a fuller one for captures, a deeper one for check.">
          <div className="set-ctl-pair">
            <button className="linkish small" disabled={!s.sound} onClick={() => ['move', 'capture', 'check'].forEach((x, i) => setTimeout(() => playSound(x as 'move', { force: true }), i * 380))}>
              Play
            </button>
            <Switch label="Board sounds" on={s.boardSounds} disabled={!s.sound} onChange={(v) => set({ boardSounds: v })} />
          </div>
        </Row>
        <Row title="Right, wrong and finish sounds" text="A quiet tone for correct moves and finished puzzles or lessons; a muffled knock for a miss.">
          <div className="set-ctl-pair">
            <button className="linkish small" disabled={!s.sound} onClick={() => ['correct', 'wrong', 'solved'].forEach((x, i) => setTimeout(() => playSound(x as 'move', { force: true }), i * 520))}>
              Play
            </button>
            <Switch label="Right, wrong and finish sounds" on={s.feedbackSounds} disabled={!s.sound} onChange={(v) => set({ feedbackSounds: v })} />
          </div>
        </Row>
        <Row title="Celebrations" text="A burst of colour for clean solves, finished lessons and achievements.">
          <Switch
            label="Celebrations"
            on={s.celebrate}
            onChange={(v) => {
              set({ celebrate: v });
              if (v) setTimeout(() => celebrate('small'), 50);
            }}
          />
        </Row>
      </section>

      <section className="set-card">
        <h2>
          <Icon name="target" size={18} /> Lessons and training
        </h2>
        <Row title="Opponent’s reply speed" text="How fast the other side answers in lessons, traps, puzzles and training.">
          <Seg
            label="Opponent’s reply speed"
            value={s.replySpeed}
            onChange={(v) => set({ replySpeed: v })}
            options={[
              ['slow', 'Slow'],
              ['normal', 'Normal'],
              ['fast', 'Fast'],
            ]}
          />
        </Row>
      </section>

      <section className="set-card">
        <h2>
          <Icon name="eye" size={18} /> Appearance
        </h2>
        <div className="set-row stack">
          <div className="set-row-text">
            <strong>Colour theme</strong>
          </div>
          <div className="theme-swatches" role="radiogroup" aria-label="Colour theme">
            {THEMES.map((t) => (
              <button
                key={t.id}
                role="radio"
                aria-checked={s.theme === t.id}
                className={`theme-sw ${s.theme === t.id ? 'active' : ''}`}
                onClick={() => set({ theme: t.id })}
              >
                <span style={{ background: `linear-gradient(135deg, ${t.swatch[0]} 50%, ${t.swatch[1]} 50%)` }} />
                <span className="xsmall">{t.label}</span>
              </button>
            ))}
          </div>
        </div>
        <Row title="Light or dark">
          <Seg
            label="Light or dark"
            value={s.scheme}
            onChange={(v) => set({ scheme: v })}
            options={[
              ['system', 'Auto'],
              ['light', 'Light'],
              ['dark', 'Dark'],
            ]}
          />
        </Row>
      </section>

      <div className="set-foot">
        <Button
          variant="ghost"
          icon="retry"
          onClick={() => {
            resetSettings();
            setEvalBar(true);
          }}
        >
          Reset settings
        </Button>
        <Button variant="ghost" icon="trash" onClick={() => setClearing(true)}>
          Clear my data…
        </Button>
        <a className="small" href="#/about">
          Back up your progress →
        </a>
      </div>
      {clearing && <ClearDataDialog onClose={() => setClearing(false)} />}
      <p className="muted xsmall set-credits">
        Piece sets: {PIECE_SETS.map((p) => `${p.label} by ${p.credit} (${p.license})`).join(' · ')}. All from the Lichess project. Board sounds: Amatsuuu on Freesound (CC0); answer knock: Kenney (CC0).
      </p>
    </div>
  );
}
