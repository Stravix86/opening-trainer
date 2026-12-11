# Opening Trainer

A web app for learning and training chess openings: browse an opening library, learn lines through
annotated interactive lessons, build White and Black repertoires, check real master-game statistics,
and drill your lines with spaced repetition.

Also included: short/medium/long/deep line lengths (long and deep extend a line with the masters'
most-played moves), a "play it from memory" practice round after each chapter, free exploration with
Stockfish after a line, PGN and Lichess-study import, openings grouped by style plus a personality
quiz, an opening-traps section, a "My games" report from Lichess/Chess.com usernames, and a Masters
section built from top players' recent Chess.com games.

**Endgames** (`#/endgames`): 23 topics on a four-stage path (basic mates → pawn technique → rook,
minor-piece and queen endings → advanced ideas). Each topic has guided lessons (you play the moves;
wrong moves get an explanation or a live tablebase verdict) and practice drills against perfect
defence from the Lichess tablebase. Progress and mastery are saved locally.

**Free courses** (`#/courses`): 79 free opening studies on Lichess by titled players (GM, IM, FM,
NM), found through Lichess's Staff Picks and community study lists, each checked on Lichess (public,
author and title as shown there). Nothing is copied into this repo: a course card links to the study
and, on request, fetches its PGN from Lichess in the learner's browser into a study or a repertoire.
Studies whose authors disabled downloads are marked "read on Lichess".

**Variations** (`src/data/lines4.ts`, `src/data/lines5.ts`): 276 variations across the 58 openings (at least
three each), with 277 lesson chapters, so every variation has its own "Learn this line" chapter. 148 of them were added to cover the lines most often met in online play –
anti-Sicilians, the Fantasy and Short Advance Caro-Kann, the Slow Slav, the Stafford and Petroff traps
and so on – each with move-by-move notes in this site's own words. Which lines are common online was
judged from the [Lichess opening pages](https://lichess.org/opening); every move is checked by
`node scripts/checkLines.ts`.

**How common is a line?** In a repertoire's Lines tab, "How common are they?" checks each line against
the explorer (master games, or the learner's Lichess rating band when connected) and labels it by its
least-played opponent move: Main line / Common / Occasional / Rare.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
node scripts/validate.ts   # checks every library line and lesson move is legal
node scripts/check-endgames.ts   # checks every endgame lesson move against the tablebase
node scripts/check-popularity.ts # flags lesson/variation moves rarely played in master games
node scripts/checkLines.ts       # checks the extra variations: legal moves, notes on real moves, every variation has a chapter
node scripts/checkTraps.ts       # checks every trap: legal, mates are mates, the mistake is the victim's move
```

## How it's built

- React + TypeScript (Vite), hash routing, no backend. All user data lives in `localStorage`
  (backup/restore on the Help page).
- Board: [Chessground](https://github.com/lichess-org/chessground) – the Lichess board, pieces and
  arrows (**GPL-3.0**: if you distribute this app, its source must be GPL-compatible).
- Rules: chess.js.
- Engine: [Stockfish](https://github.com/nmrugg/stockfish.js) 19 lite, single-threaded WASM, running
  in a Web Worker on the user's device (**GPL-3.0**, licence in `public/stockfish/COPYING.txt`).
- Games: the public Lichess games API and the Chess.com published-data API. Usernames are only sent
  to those two sites.
- Statistics: the public Lichess Masters explorer (`explorer.lichess.ovh/masters`), cached for a week.
  If it can't be reached the UI shows an error, never made-up numbers.
- Endgames: the public Lichess tablebase (`tablebase.lichess.ovh`, exact for up to 7 pieces) plays
  the defence in drills and judges moves that differ from a lesson. Requests are queued and cached.

## Content

- `src/data/openings.ts` + `openings2.ts` – 33 openings with editorial 1–5 ratings (clearly labelled
  as judgement, not statistics) and style tags (`src/data/styles.ts`).
- `src/data/lessons.ts` + `lessons2.ts` – 56 lesson chapters. Step format `['Nf3', 'note', 'Gg1f3 Rd5']`:
  arrows/circles with G(reen) R(ed) B(lue) Y(ellow).
- `src/data/sources.ts` – references shown with each opening and chapter.
- `src/data/traps.ts` and `src/data/punish.ts` – 33 traps and common opponent mistakes (the Fried Liver, the Tarrasch and Fishing Pole traps, the Budapest smothered mate, greedy ...b5 in the QGA and Catalan, ...Qxb2 against the London, and more). Each names the mistake, shows the punishment move by move and says what you win ("What you win"). They appear on the Traps page and in an "If they go wrong" section on each opening's page and lessons, split into ones you can set and ones to avoid. Each trap also shows "How opponents walk into it": how often players choose each of the opponent's moves on the way in, from the explorer database you picked (Lichess online games when connected, otherwise master games). Every line was also checked with Stockfish (the mistake really loses, and the punishing moves are the engine's choice). `node scripts/checkTraps.ts` replays every line with chess.js, confirms the mates and checks that the mistake is the opponent's move.
- `src/data/masters.ts` – Chess.com handles for the Masters section.
- `src/data/endgames/` – endgame topics. Every lesson line is verified by `scripts/check-endgames.ts`
  (each of your moves must keep the result, each listed mistake must really lose it). The 8-piece
  breakthrough lesson, beyond the tablebase, was checked with Stockfish. Explanations are original
  summaries of standard endgame theory; famous positions (Réti, Capablanca, Grigoriev,
  Gligorić–Fischer) are credited in the lessons.
- `public/puzzles.json` – a curated sample of the [Lichess puzzle database](https://database.lichess.org/#puzzles)
  (CC0 / public domain): popular puzzles (popularity ≥ 88) with a settled rating (deviation ≤ 90),
  balanced from 800 to about 3000 with most of the set above 2000, plus a pool of long (4+ move)
  calculation puzzles. Rebuild with `scripts/sample-puzzles.py` (streams the 300 MB file, keeps
  only the sample). Loaded on demand, so it doesn't slow down the rest of the site.

## Puzzles

Rated training (Elo, larger steps while your rating settles; only your first try at a puzzle
counts), four difficulty levels (−250 / ±0 / +200 / +450 around your rating), themes, hard
calculation (4+ moves, 1900+), a review pile for misses (back after 1, 3, 7, 16, 35 days), and the
Woodpecker method: fixed sets solved in timed cycles. Any checkmating move is accepted, as on
Lichess. Progress is part of the main saved state, so backups include it.

## Settings and piece sets

Settings (board colours, pieces, eval bar, coordinates, animation, reply speed, light/dark, Lichess sign-in) are kept in
`localStorage` (`ot.settings`) by `src/lib/settings.ts`. The extra piece sets in `public/pieces/` come from the
[Lichess project](https://github.com/lichess-org/lila/blob/master/COPYING.md): Merida (Armando Hernandez Marroquin,
GPLv2+), Chessnut (Alexis Luengas, Apache 2.0), Fantasy, Celtic and Spatial (Maurizio Monge, MIT) and Papercut
(Nikolay Anzarov, CC BY 4.0); Cburnett (Colin M.L. Burnett, GPLv2+) ships with chessground.

## Analysis board

`#/analysis` (`src/pages/Analysis.tsx`): a free board with a move tree (side lines, make main line, delete), Stockfish
lines with best-move arrows, the opening explorer (masters / Lichess), FEN and PGN loading and copying, and links
(`?fen=` for a set-up position, `?moves=` for the line). `#/explorer` opens the same board on the explorer tab.

## Classic games

`src/data/classics.ts` holds 25 famous games, from the Immortal Game (1851) to Gukesh becoming champion (2024). Each has my own notes at its key moments, a "brilliant" marker on the standout moves and a one-line lesson. Two ways to use them (`#/classics`):

- **Replay with notes**: step through, or press ▶ to play on until the next note.
- **Guess the move**: you play the winner's moves; the loser's are played for you. Your best score is kept per game.

While replaying, any move other than the game move starts your own line from that position: the card shows the engine's evaluation and best reply (with a button to play it), what was actually played, and buttons to take back or return to the game. Player bars above and below the board show each player's photo (from their Wikipedia article, via Wikimedia Commons), name, colour and result; lists mark White and Black with a dot.

**World Championships** (`#/classics/wc`): every title match from Steinitz–Zukertort 1886 to Gukesh–Ding 2024, plus the 1948 and 2007 title tournaments, with 1,063 games. Each match has a short note, the score (with tie-breaks shown separately) and a running score per game, and every game opens in the same viewer. The game scores come from the Lichess [World Championships](https://lichess.org/page/world-championships) studies and the official Lichess broadcasts for 2021–2024. Only the moves and game details were kept, in `public/wc/<match>.json`, and they're loaded when you open a match. Games that match an annotated classic get its notes.

The moves are the historical record. `node scripts/checkClassics.ts` replays every game with chess.js and checks that each note and marker points at a real move. The modern games were also checked against the Lichess masters database.

## Play a bot

`#/play` (under More, and "Play it against a bot" on every opening, lesson and trap) lets you practise an opening against
five bots, from Sprout (beginner) to Titan (full-strength Stockfish). The bots run on a second Stockfish worker
(`src/lib/botEngine.ts`) so they never interfere with the analysis engine; the logic is in `src/lib/bot.ts`.

- **Replies:** "Most common moves" picks moves in proportion to how often they are played in the explorer (Lichess games
  at the bot's level when you are connected, master games otherwise). "Every variation" steers into the library's
  variations and favours ones you haven't met yet. "One variation" follows a line you pick.
- **Traps:** weaker bots sometimes walk into a known trap, but only along moves that are common in the explorer. You
  are then asked to find the punishment and guided through it to "What you win".
- **Coach:** after each of your moves the engine checks it. A blunder, mistake, inaccuracy or move out of the book
  stops the game with a plain-English reason (a hanging piece, a fork, a mate threat, or an opening principle), the
  better move, and buttons to take it back or see the threat. The clock pauses meanwhile.
- **Clocks:** untimed or 3+2 up to 30+0. Results are kept on this device (`ot.play.history`).

## Sounds

`src/lib/sound.ts` plays recordings of real chess pieces for moves, captures, castling and check: pieces landing on a
wooden board, and pieces knocking into each other for captures (Amatsuuu's
[chess foley](https://freesound.org/people/Amatsuuu/sounds/629181/) and
[piece hits](https://freesound.org/people/Amatsuuu/sounds/629182/) on Freesound, CC0, cut into single takes in
`public/sounds/`; the soft "wrong answer" knock is from Kenney's [Impact Sounds](https://kenney.nl/assets/impact-sounds),
CC0). They are triggered by the board
itself whenever its position changes by one move, plus a few plain synthesised tones for correct moves, solved puzzles
and finished lessons. Sound, volume and the two groups can be switched in Settings.

## Blind tactics

`#/puzzles/blind` (`src/pages/BlindTactics.tsx`) shows a puzzle position 1, 3 or 5 moves before the tactic. Those moves
are only written out; the player pictures them and enters the winning move by tapping squares on the old board or
typing it.

## Train: every part of your game

`#/train` (`src/pages/TrainHub.tsx`) is the one place to practise. It shows:

- **Today:** minutes trained against a daily goal (10–60 min), the day streak, and one Start button that
  suggests what to do next.
- **A session timer** (10–60 min) that shows in the top bar and on every learning screen; tap it to pause.
- **Continue where you left off:** your latest unfinished lesson, line session, bot game, puzzle, endgame,
  classic game or study.
- **Train by area:** opening lines, tactics, calculation (blind tactics, long puzzles), middlegame (guess
  the move in famous games), endgames, and checking your own online games against master moves. Each area
  shows its status and your time this week.
- **This week** (minutes per day and per area) and **achievements**, worked out from your progress
  (`src/lib/achievements.ts`).

Time is counted per area only while you're actively training: the tab is visible and you've touched it in the
last two minutes (`src/lib/trainLog.ts`, kept under `ot.trainlog.v1` and included in the backup file).

**Keep your place.** Every learning screen has the same bar at the top with a clear **End session** button,
even in phone focus mode (`src/components/SessionBar.tsx`). Lessons, line sessions, bot games, puzzles,
blind tactics, endgames, classic games and studies save where you are (`src/lib/resume.ts`), so the Back
button, switching tabs or closing the app never loses it. A line session has its own address, so Back
returns to the overview, which offers to resume it.

## Spaced repetition

Each repertoire line has a stage 0–5. A clean run moves it up a stage and schedules it 1, 3, 7, 16 or
35 days out; any mistake (or revealing the answer) resets it to stage 0 and it's due again immediately.
Stage 3+ counts as "Known well".

The Opening lines page (Train › Opening lines) plans each session instead of showing every untrained line at once: first lines you got
wrong, then lines due for review, then a few new lines (3, 5 or 10, set in Options) from one opening at a
time – the one you pick, or the one you're furthest into. Only when that opening runs out does the next one
start. The Train badge and the home page count the same session.

On an opening's page, variations are compact rows with quick filters (Good for beginners, Common online,
Not learned yet); tapping one shows it on the board and opens it with Learn this line, Play vs bot and Add to
repertoire.
