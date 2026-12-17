import { AchievementWatcher } from './components/AchievementWatcher';
import { CoursesPage } from './pages/Courses';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRoute } from './lib/router';
import { Icon, Toasts } from './components/ui';
import { HomePage } from './pages/Home';
import { LibraryPage } from './pages/Library';
import { OpeningPage } from './pages/Opening';
import { LessonPage } from './pages/Lesson';
import { AnalysisPage } from './pages/Analysis';
import { RepertoirePage } from './pages/Repertoire';
import { TrainPage } from './pages/Train';
import { TrainHub } from './pages/TrainHub';
import { TimerPill, TimerWatcher } from './components/TimerPill';
import { addTime, type Area } from './lib/trainLog';
import { AboutPage } from './pages/About';
import { StudiesPage, StudyPage } from './pages/Studies';
import { MastersPage, MyGamesPage } from './pages/Games';
import { ScoutPage } from './pages/Scout';
import { SearchDialog } from './components/SearchDialog';
import { MistakesPage } from './pages/Mistakes';
import { DiscoverPage } from './pages/Discover';
import { QuizPage } from './pages/Quiz';
import { TrapsPage } from './pages/Traps';
import { ClassicsPage } from './pages/Classics';
import { EndgamesPage } from './pages/Endgames';
import { PuzzlesPage } from './pages/Puzzles';
import { SettingsPage } from './pages/Settings';
import { PlayPage } from './pages/Play';
import { readyCount, useStore } from './lib/store';
import { connectLichess, useLichessAuth } from './lib/lichessAuth';

// The top bar on computers: five main sections, words only. Everything else is under More.
const NAV = [
  { path: 'library', label: 'Learn', icon: 'book', text: 'All openings, each with a guided lesson' },
  { path: 'repertoire', label: 'Repertoire', icon: 'tree', text: 'Your own openings, saved in folders' },
  { path: 'train', label: 'Train', icon: 'target', text: 'Train every part of your game: openings, tactics, endgames…' },
  { path: 'puzzles', label: 'Puzzles', icon: 'puzzle', text: 'Tactics from easy to master level, plus the Woodpecker method' },
  { path: 'endgames', label: 'Endgames', icon: 'flag', text: 'Essential endgames, step by step' },
];
const MORE = [
  { path: 'play', label: 'Play a bot', icon: 'play', text: 'Practise openings against bots, with a coach' },
  { path: 'traps', label: 'Opening traps', icon: 'alert', text: 'Famous traps to use and to avoid' },
  { path: 'discover', label: 'Openings by style', icon: 'star', text: 'Find openings that suit how you play' },
  { path: 'masters', label: 'How masters play', icon: 'crown', text: 'Openings played by famous players' },
  { path: 'classics', label: 'Classic games', icon: 'king', text: 'Famous games with notes' },
  { path: 'scout', label: 'Opponent scout', icon: 'eye', text: 'Prepare for your next opponent' },
  { path: 'games', label: 'My games', icon: 'chart', text: 'Find your weak openings' },
  { path: 'analysis', label: 'Analysis board', icon: 'compass', text: 'Engine, explorer, side lines' },
  { path: 'studies', label: 'Studies', icon: 'layers', text: 'Import PGN & Lichess studies' },
  { path: 'courses', label: 'Free courses', icon: 'file', text: 'Free studies by titled players' },
  { path: 'quiz', label: 'Opening quiz', icon: 'spark', text: 'Which openings suit you?' },
];
// Kept apart at the bottom of the More menu.
const MORE_FOOT = [
  { path: 'settings', label: 'Settings', icon: 'sliders', text: 'Board, pieces, eval bar, Lichess sign-in' },
  { path: 'about', label: 'Help & backup', icon: 'info', text: 'How it works, save your data' },
];
const SEARCH_PAGES = [...NAV, ...MORE, ...MORE_FOOT];
// Five tabs keep the phone bar roomy; everything else (Repertoire and Endgames included) is under More.
const MOBILE_TABS = [
  { path: '', label: 'Home', icon: 'home' },
  { path: 'library', label: 'Learn', icon: 'learn' },
  { path: 'puzzles', label: 'Puzzles', icon: 'puzzle' },
  { path: 'train', label: 'Train', icon: 'train' },
];
// The More sheet on phones: the most-used sections first, as a compact grid.
const SHEET = ['repertoire', 'endgames', 'play', 'scout', 'games', 'traps', 'classics', 'masters', 'discover', 'analysis', 'studies', 'courses', 'quiz'];
const SHEET_LABEL: Record<string, string> = {
  play: 'Play a bot',
  scout: 'Scout',
  games: 'My games',
  analysis: 'Analysis',
  classics: 'Classics',
  courses: 'Courses',
  quiz: 'Quiz',
  traps: 'Traps',
  discover: 'Styles',
  masters: 'Masters',
};

/** Two-tone icons for the phone tab bar: a soft fill under a crisp outline. */
const TAB_ICONS: Record<string, { fill: string; line: string }> = {
  home: {
    fill: 'M4 10.2 12 3.8l8 6.4V19a1.5 1.5 0 0 1-1.5 1.5H15v-6h-6v6H5.5A1.5 1.5 0 0 1 4 19z',
    line: 'M4 10.2 12 3.8l8 6.4V19a1.5 1.5 0 0 1-1.5 1.5H15v-6h-6v6H5.5A1.5 1.5 0 0 1 4 19z',
  },
  learn: {
    fill: 'M2.5 5.2c2.9-1.5 6-1.4 9 .8v13.6c-3-2.1-6.1-2.2-9-.7zM21.5 5.2c-2.9-1.5-6-1.4-9 .8v13.6c3-2.1 6.1-2.2 9-.7z',
    line: 'M2.5 5.2c2.9-1.5 6-1.4 9 .8v13.6c-3-2.1-6.1-2.2-9-.7zM21.5 5.2c-2.9-1.5-6-1.4-9 .8v13.6c3-2.1 6.1-2.2 9-.7z',
  },
  puzzle: {
    fill: 'M10 4a2 2 0 1 1 4 0v1h4a1 1 0 0 1 1 1v4h-1a2 2 0 1 0 0 4h1v4a1 1 0 0 1-1 1h-4v-1a2 2 0 1 0-4 0v1H6a1 1 0 0 1-1-1v-4h1a2 2 0 1 0 0-4H5V6a1 1 0 0 1 1-1h4z',
    line: 'M10 4a2 2 0 1 1 4 0v1h4a1 1 0 0 1 1 1v4h-1a2 2 0 1 0 0 4h1v4a1 1 0 0 1-1 1h-4v-1a2 2 0 1 0-4 0v1H6a1 1 0 0 1-1-1v-4h1a2 2 0 1 0 0-4H5V6a1 1 0 0 1 1-1h4z',
  },
  train: {
    fill: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
    line: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 12.6a.6.6 0 1 0 0-1.2.6.6 0 0 0 0 1.2z',
  },
  repertoire: {
    fill: 'M6 7.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM6 21.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    line: 'M6 7.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM6 21.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM6 7.5v9M6 10.5c0 1.5 1.2 1.5 3 1.5h6.5',
  },
  more: {
    fill: 'M4 5.5A1.5 1.5 0 0 1 5.5 4h3A1.5 1.5 0 0 1 10 5.5v3A1.5 1.5 0 0 1 8.5 10h-3A1.5 1.5 0 0 1 4 8.5zM14 5.5A1.5 1.5 0 0 1 15.5 4h3A1.5 1.5 0 0 1 20 5.5v3a1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 14 8.5zM4 15.5A1.5 1.5 0 0 1 5.5 14h3a1.5 1.5 0 0 1 1.5 1.5v3A1.5 1.5 0 0 1 8.5 20h-3A1.5 1.5 0 0 1 4 18.5z',
    line: 'M4 5.5A1.5 1.5 0 0 1 5.5 4h3A1.5 1.5 0 0 1 10 5.5v3A1.5 1.5 0 0 1 8.5 10h-3A1.5 1.5 0 0 1 4 8.5zM14 5.5A1.5 1.5 0 0 1 15.5 4h3A1.5 1.5 0 0 1 20 5.5v3a1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 14 8.5zM4 15.5A1.5 1.5 0 0 1 5.5 14h3a1.5 1.5 0 0 1 1.5 1.5v3A1.5 1.5 0 0 1 8.5 20h-3A1.5 1.5 0 0 1 4 18.5zM17 14v6M14 17h6',
  },
};
function TabIcon({ name }: { name: string }) {
  const i = TAB_ICONS[name];
  return (
    <svg className="tab-icon" width={24} height={24} viewBox="0 0 24 24" aria-hidden>
      <path className="ti-fill" d={i.fill} />
      <path className="ti-line" d={i.line} />
    </svg>
  );
}

/** Which part of the game a section belongs to – it sets the section's colour and piece. */
function sectionArea(parts: string[]): Area | undefined {
  const [a, b] = parts;
  if (a === 'puzzles') return b === 'blind' ? 'calculation' : 'tactics';
  if (['library', 'opening', 'lesson', 'repertoire', 'play', 'traps', 'discover', 'courses', 'explorer'].includes(a)) return 'openings';
  if (a === 'train' && b === 'lines') return 'openings';
  if (a === 'endgames') return 'endgames';
  if (a === 'classics' || a === 'masters') return 'middlegame';
  if (a === 'games' || a === 'analysis' || a === 'scout') return 'review';
  return undefined;
}

/** Which part of the game a page trains, for the training-time log. */
function areaFor(parts: string[], q: URLSearchParams): Area | null {
  const [a, b] = parts;
  if (a === 'lesson' || a === 'play' || (a === 'train' && (b === 'lines' || q.has('rep') || q.has('line')))) return 'openings';
  if (a === 'puzzles') {
    if (b === 'blind' || (b === 'play' && q.get('mode') === 'calc')) return 'calculation';
    if (b === 'play' || (b === 'woodpecker' && parts[2])) return 'tactics';
  }
  if (a === 'endgames' && b) return 'endgames';
  if (a === 'classics' && b) return 'middlegame';
  if (a === 'games') return 'review';
  return null;
}

/** Counts time while you're actively training: the tab is visible and you touched it in the last two minutes. */
function useTrainingClock(area: Area | null) {
  useEffect(() => {
    if (!area) return;
    let lastInput = Date.now();
    let tick = Date.now();
    const bump = () => (lastInput = Date.now());
    const evs = ['pointerdown', 'keydown', 'touchstart', 'wheel'] as const;
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const t = setInterval(() => {
      const now = Date.now();
      const dt = (now - tick) / 1000;
      tick = now;
      if (document.visibilityState === 'visible' && now - lastInput < 120000) addTime(area, Math.min(dt, 10));
    }, 5000);
    return () => {
      clearInterval(t);
      evs.forEach((e) => window.removeEventListener(e, bump));
    };
  }, [area]);
}

function useDueCount() {
  return useStore((s) => readyCount(s.repertoires, s.training));
}

function MoreMenu({ active }: { active: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc);
    window.addEventListener('hashchange', () => setOpen(false), { once: true });
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div className="more" ref={ref}>
      <button className={`more-btn ${active ? 'active' : ''}`} onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu">
        <span>More</span>
        <Icon name="down" size={14} />
      </button>
      {open && (
        <div className="more-menu" role="menu">
          <div className="more-grid">
            {MORE.map((m) => (
              <a key={m.path} role="menuitem" href={`#/${m.path}`} className={active === m.path ? 'active' : ''} onClick={() => setOpen(false)}>
                <Icon name={m.icon} size={18} />
                <span>
                  <strong>{m.label}</strong>
                  <span className="muted xsmall">{m.text}</span>
                </span>
              </a>
            ))}
          </div>
          <div className="more-foot">
            {MORE_FOOT.map((m) => (
              <a key={m.path} role="menuitem" href={`#/${m.path}`} className={active === m.path ? 'active' : ''} onClick={() => setOpen(false)}>
                <Icon name={m.icon} size={15} />
                <span>{m.label}</span>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function MobileMore({ active }: { active: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const close = () => setOpen(false);
    window.addEventListener('hashchange', close);
    return () => window.removeEventListener('hashchange', close);
  }, []);
  const all = [...NAV, ...MORE];
  const items = SHEET.map((p) => all.find((m) => m.path === p)!).filter(Boolean);
  const lichess = useLichessAuth().auth;
  return (
    <>
      <button className={active ? 'active' : ''} onClick={() => setOpen(true)} aria-haspopup="dialog">
        <span className="tab-pill">
          <TabIcon name="more" />
        </span>
        <span className="tab-label">More</span>
      </button>
      {open && (
        <div className="sheet-backdrop" onClick={() => setOpen(false)}>
          <div className="sheet" role="dialog" aria-label="More sections" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-grip" />
            <div className="sheet-grid">
              {items.map((m) => (
                <a key={m.path} href={`#/${m.path}`} className="sheet-item">
                  <Icon name={m.icon} size={20} />
                  <span>{SHEET_LABEL[m.path] ?? m.label}</span>
                </a>
              ))}
            </div>
            <div className="sheet-foot">
              {lichess ? (
                <a href="#/settings" className="sheet-link">
                  <span className="sheet-dot ok" /> Lichess: {lichess.username}
                </a>
              ) : (
                <button className="sheet-link strong" onClick={() => connectLichess()}>
                  <Icon name="king" size={15} /> Sign in with Lichess
                </button>
              )}
              <a href="#/settings" className="sheet-link">
                <Icon name="sliders" size={15} /> Settings
              </a>
              <a href="#/about" className="sheet-link">
                <Icon name="info" size={15} /> Help
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function App() {
  const route = useRoute();
  const top = route.parts[0] ?? '';
  const due = useDueCount();
  const [searching, setSearching] = useState(false);
  const closeSearch = useCallback(() => setSearching(false), []);
  // "/" or Ctrl/⌘+K opens search from anywhere, unless you're typing in a box.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName);
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey)) {
        e.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useTrainingClock(areaFor(route.parts, route.query));

  useEffect(() => {
    const titles: Record<string, string> = {
      '': 'Home',
      library: 'Opening library',
      opening: 'Opening',
      lesson: 'Lesson',
      explorer: 'Opening explorer',
      analysis: 'Analysis board',
      repertoire: 'Repertoire',
      train: 'Train',
      about: 'About',
      settings: 'Settings',
      studies: 'Studies',
      courses: 'Free courses',
      study: 'Study',
      games: 'My games',
      masters: 'Masters',
      discover: 'Opening styles',
      quiz: 'Opening quiz',
      traps: 'Opening traps',
      classics: 'Classic games',
      endgames: 'Endgames',
      puzzles: 'Puzzles',
      play: 'Play a bot',
      scout: 'Opponent scout',
    };
    document.title = `${titles[top] ?? 'Opening Trainer'} · Opening Trainer`;
  }, [top]);

  const activeNav = top === 'opening' || top === 'lesson' ? 'library' : top === 'study' ? 'studies' : top;
  const inMore = [...MORE, ...MORE_FOOT].some((m) => m.path === activeNav);

  let page;
  switch (top) {
    case '':
      page = <HomePage />;
      break;
    case 'library':
      page = <LibraryPage />;
      break;
    case 'opening':
      page = <OpeningPage id={route.parts[1]} />;
      break;
    case 'lesson':
      page = <LessonPage id={route.parts[1]} />;
      break;
    case 'explorer':
      page = <AnalysisPage key="explorer" explorerFirst />;
      break;
    case 'analysis':
      page = <AnalysisPage key="analysis" />;
      break;
    case 'repertoire':
      page = <RepertoirePage id={route.parts[1]} />;
      break;
    case 'train':
      page = route.parts[1] === 'lines' || route.query.has('rep') || route.query.has('line') ? <TrainPage /> : <TrainHub />;
      break;
    case 'about':
      page = <AboutPage />;
      break;
    case 'settings':
      page = <SettingsPage />;
      break;
    case 'studies':
      page = <StudiesPage />;
      break;
    case 'courses':
      page = <CoursesPage />;
      break;
    case 'study':
      page = <StudyPage id={route.parts[1]} />;
      break;
    case 'games':
      page = route.parts[1] === 'mistakes' ? <MistakesPage /> : <MyGamesPage />;
      break;
    case 'scout':
      page = <ScoutPage site={route.parts[1]} user={route.parts[2]} />;
      break;
    case 'masters':
      page = <MastersPage handle={route.parts[1]} />;
      break;
    case 'discover':
      page = <DiscoverPage />;
      break;
    case 'endgames':
      page = <EndgamesPage id={route.parts[1]} sub={route.parts[2]} />;
      break;
    case 'traps':
      page = <TrapsPage id={route.parts[1]} />;
      break;
    case 'classics':
      page = <ClassicsPage id={route.parts[1]} sub={route.parts[2]} game={route.parts[3]} />;
      break;
    case 'play':
      page = <PlayPage />;
      break;
    case 'quiz':
      page = <QuizPage />;
      break;
    case 'puzzles':
      page = <PuzzlesPage sub={route.parts[1]} id={route.parts[2]} />;
      break;
    default:
      page = (
        <div className="page narrow">
          <h1>Page not found</h1>
          <p>
            That address doesn’t exist. <a href="#/">Go to the home page</a>.
          </p>
        </div>
      );
  }

  return (
    <div className="app">
      <header className="topbar">
        <a href="#/" className="brand" aria-label="Opening Trainer home">
          <span className="brand-mark">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
              <rect x="2" y="2" width="9" height="9" rx="2" fill="currentColor" />
              <rect x="13" y="13" width="9" height="9" rx="2" fill="currentColor" />
              <rect x="13" y="2" width="9" height="9" rx="2" fill="currentColor" opacity=".35" />
              <rect x="2" y="13" width="9" height="9" rx="2" fill="currentColor" opacity=".35" />
            </svg>
          </span>
          <span className="brand-name">Opening Trainer</span>
        </a>
        <nav className="nav" aria-label="Main">
          {NAV.map((n) => (
            <a key={n.path} href={`#/${n.path}`} className={activeNav === n.path ? 'active' : ''} title={n.text}>
              <span>{n.label}</span>
              {n.path === 'train' && due > 0 && <span className="badge">{due}</span>}
            </a>
          ))}
          <MoreMenu active={inMore ? activeNav : ''} />
        </nav>
        <button className="icon-btn top-search" onClick={() => setSearching(true)} aria-label="Search" title="Search (/)">
          <Icon name="search" size={19} />
          <span className="top-search-label">Search</span>
        </button>
        <TimerPill />
      </header>
      <TimerWatcher />
      <AchievementWatcher />
      <main key={top + (route.parts[1] ?? '')} data-area={sectionArea(route.parts)}>{page}</main>
      <nav className="tabbar" aria-label="Main (mobile)">
        {MOBILE_TABS.map((n) => (
          <a key={n.path} href={`#/${n.path}`} className={activeNav === n.path ? 'active' : ''}>
            <span className="tab-pill">
              <TabIcon name={n.icon} />
              {n.path === 'train' && due > 0 && <span className="badge">{due}</span>}
            </span>
            <span className="tab-label">{n.label}</span>
          </a>
        ))}
        <MobileMore active={!MOBILE_TABS.some((t) => t.path === activeNav)} />
      </nav>
      {searching && <SearchDialog pages={SEARCH_PAGES} onClose={closeSearch} />}
      <Toasts />
    </div>
  );
}
