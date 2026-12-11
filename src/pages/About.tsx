import { getTrainLog, importTrainLog } from '../lib/trainLog';
import { useRef, useState } from 'react';
import { SOURCES } from '../data/sources';
import { Button, Icon, Modal, toast } from '../components/ui';
import { StatsExplainer } from '../components/ExplorerPanel';
import { INTERVAL_DAYS, getState, importState, resetAll, storageOk } from '../lib/store';
import { SourceList } from './Sources';

export function AboutPage() {
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const backup = () => {
    const blob = new Blob([JSON.stringify({ ...getState(), trainLog: getTrainLog() }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `opening-trainer-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const restore = async (f: File) => {
    try {
      const data = JSON.parse(await f.text());
      if (data?.version !== 1 || !Array.isArray(data.repertoires)) throw new Error('bad');
      const { trainLog, ...rest } = data;
      importState(rest);
      if (trainLog) importTrainLog(trainLog);
      toast('Backup restored');
    } catch {
      toast('That file isn’t a valid Opening Trainer backup.', { tone: 'error' });
    }
  };

  return (
    <div className="page narrow prose">
      <h1>Help &amp; about</h1>
      <p className="lead">Opening Trainer helps you choose openings, understand them, and remember them.</p>

      {!storageOk && (
        <div className="notice notice-warn">
          <Icon name="alert" />
          <div>Your browser is blocking local storage, so progress won’t be saved after you close this tab.</div>
        </div>
      )}

      <h2>The workflow</h2>
      <ol>
        <li>
          <strong>Library</strong> – browse openings, compare their variations and preview lines on the board.
        </li>
        <li>
          <strong>Lesson</strong> – play through the important moves yourself. Arrows show where pieces are heading, which
          squares matter and which pawn breaks to prepare. Turn on <em>Quiz me</em> to hide your moves.
        </li>
        <li>
          <strong>Repertoire</strong> – save lines from lessons, or play moves on the board with master statistics beside
          you. Unsaved moves are dashed until you press <em>Save line</em>.
        </li>
        <li>
          <strong>Train</strong> – recall your moves. The opponent’s moves are played automatically.
        </li>
      </ol>

      <h2>Spaced repetition</h2>
      <p>
        Every line in a repertoire has a review stage. A clean run (no mistakes, answer not revealed) moves it up one stage
        and schedules the next review further away: {INTERVAL_DAYS.slice(1).join(', ')} days. A mistake drops it back to
        stage 0 so it comes up again right away, and failed lines reappear once more at the end of the same session. Lines
        at stage 3 or higher are shown as <em>Known well</em>.
      </p>

      <h2>Where the statistics come from</h2>
      <p>
        <StatsExplainer />
      </p>
      <p>
        Statistics are fetched live from the public Lichess explorer and cached in your browser for a week. If the service
        can’t be reached, the app says so and shows no numbers rather than guessing.
      </p>

      <h2>Editorial ratings</h2>
      <p>
        <em>Theory to learn, Difficulty, Easy to play</em> and <em>Surprise value</em> in the library are our judgement on a
        1–5 scale, meant to help you compare lines. They are not measured statistics.
      </p>

      <h2>Lesson content and sources</h2>
      <p>
        Lesson notes are original summaries written for this app. They describe mainstream, widely documented ideas, and
        every chapter lists the references it was checked against. Plans are phrased as “typical” or “often” where they are
        common practical choices rather than established conclusions. Lessons cover the key ideas of each line; real games
        will leave the lesson moves sooner or later, so use the explorer to look further.
      </p>
      <details className="card tight">
        <summary>All references</summary>
        <SourceList ids={Object.keys(SOURCES)} />
      </details>

      <h2>Keyboard shortcuts</h2>
      <ul className="kbd-list">
        <li>
          <span className="kbd">←</span> <span className="kbd">→</span> step through moves
        </li>
        <li>
          <span className="kbd">Home</span> <span className="kbd">End</span> jump to the start / end
        </li>
        <li>
          <span className="kbd">F</span> flip the board
        </li>
        <li>
          <span className="kbd">Enter</span> next line while training
        </li>
        <li>Right-click and drag on the board to draw your own arrows; right-click a square to circle it.</li>
      </ul>

      <h2>Your data</h2>
      <p>Everything is stored in this browser only. Make a backup to move your repertoires to another device.</p>
      <div className="btn-row">
        <Button icon="download" onClick={backup}>
          Download backup
        </Button>
        <Button icon="retry" onClick={() => fileRef.current?.click()}>
          Restore from backup
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) restore(f);
            e.target.value = '';
          }}
        />
        <Button variant="danger" icon="trash" onClick={() => setConfirmReset(true)}>
          Reset all data
        </Button>
      </div>

      <h2>Credits</h2>
      <p className="small muted">
        Board: <a href="https://github.com/lichess-org/chessground" target="_blank" rel="noreferrer">Chessground</a> by
        Lichess (GPL-3.0), with the cburnett piece set by Colin M.L. Burnett. Statistics: Lichess Masters explorer. Move
        rules: chess.js. This site is independent and not affiliated with Lichess.
      </p>

      {confirmReset && (
        <Modal
          title="Reset all data?"
          onClose={() => setConfirmReset(false)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setConfirmReset(false)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  resetAll();
                  setConfirmReset(false);
                  toast('All data cleared');
                }}
              >
                Delete everything
              </Button>
            </>
          }
        >
          <p>This deletes all repertoires, training history and lesson progress in this browser. It can’t be undone.</p>
        </Modal>
      )}
    </div>
  );
}
