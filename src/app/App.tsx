import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router';
import { NigiDefs } from '../components/Nigi';
import { forcedByUrl, markOnboarded, markOnboardedIfDecks, readOnboarded, requestTodayHeadingFocus, shouldShowOnboarding } from '../lib/onboarding';
import { Onboarding } from '../screens/onboarding/Onboarding';
import { AddCard } from '../screens/AddCard';
import { CrashScreen } from '../screens/CrashScreen';
import { DeckPage } from '../screens/DeckPage';
import { EditDeck } from '../screens/EditDeck';
import { Decks } from '../screens/Decks';
import { HowItWorks } from '../screens/HowItWorks';
import { NewDeck } from '../screens/NewDeck';
import { PasteList } from '../screens/PasteList';
import { pasteWaitsElsewhere } from '../lib/pasteDraft';
import { isPracticeGroup } from '../lib/practice';
import { Practice } from '../screens/Practice';
import { Progress } from '../screens/Progress';
import { Review } from '../screens/Review';
import { Settings } from '../screens/Settings';
import { ReloadScreen } from '../screens/ReloadScreen';
import { StorageError } from '../screens/StorageError';
import { TestScreen } from '../screens/TestScreen';
import { Today } from '../screens/Today';
import { AppContext, type AppServices } from './context';
import { ErrorBoundary } from './ErrorBoundary';
import { Shell } from './Nav';
import { StartupError, startServices } from './startup';
import { StatsLoading } from '../stats/StatsFrame';
import { useUpdated } from './updated';

/** Dev only (B5): #/dev/badges, every rank badge for screenshots. Dropped from the build with its module. */
const BadgeGallery = import.meta.env.DEV ? lazy(() => import('../dev/BadgeGallery')) : null;

/**
 * R-D2 (§C1, D159(2)): a deck's Stats page and its card lists, one lazy chunk (recharts lives only there). While it
 * loads, the fallback is the Stats cover (StatsFrame.tsx, in the main chunk).
 */
const StatsRoute = lazy(() => import('../stats/StatsRoute'));

type Boot =
  | { status: 'opening' }
  | { status: 'ready'; services: AppServices; onboarding: boolean }
  | { status: 'storage-failed' }
  | { status: 'newer' }
  | { status: 'crashed' };

/**
 * D25's screen only for storage that won't open; a database from a newer version gets the reload screen
 * (R-C1); anything else is the crash screen (D61(2)).
 */
const failed = (e: unknown): Boot =>
  e instanceof StartupError && e.part === 'storage'
    ? { status: 'storage-failed' }
    : e instanceof StartupError && e.part === 'newer'
      ? { status: 'newer' }
      : { status: 'crashed' };

/** Each deck's Add card is its own form, so moving from one deck to another starts clean. */
function AddCardRoute() {
  const { deckId } = useParams();
  return <AddCard key={deckId ?? 'today'} deckId={deckId} />;
}

/**
 * R-B §5: Paste a list, its own form for each deck; /paste picks the deck with chips. D139(3): one paste
 * draft at a time. A deck's paste route with a list waiting for another deck (or for none) opens /paste,
 * where that list shows with its own deck picked and says so; `back=deck` keeps Close going to this deck.
 */
function PasteRoute() {
  const { deckId } = useParams();
  if (deckId !== undefined && pasteWaitsElsewhere(deckId)) return <Navigate to={`/paste?deck=${encodeURIComponent(deckId)}&back=deck`} replace />;
  return <PasteList key={deckId ?? 'today'} deckId={deckId} />;
}

/** `#/deck/:id/review?early=1` is D63's study-ahead session, from that deck's page only. */
function ReviewRoute() {
  const { deckId } = useParams();
  const [params] = useSearchParams();
  const early = deckId !== undefined && params.get('early') === '1';
  return <Review key={`${deckId ?? 'all'}${early ? ':early' : ''}`} deckId={deckId} early={early} />;
}

/** D77: the practice round; a fresh shuffle for each deck. */
function PracticeRoute() {
  const { deckId } = useParams();
  return <Practice key={deckId} deckId={deckId ?? ''} />;
}

/**
 * R-H §5.3 (D193): a Stats list's practice round, #/deck/:id/stats/young/practice (or mature), keeping ?days for the way
 * back. It sits outside the lazy Stats chunk, so a reload draws the round, never the Stats cover. Any other list has no
 * round: its address goes back to that list.
 */
function ListPracticeRoute() {
  const { deckId = '', group } = useParams();
  const [params] = useSearchParams();
  const raw = params.get('days');
  const days = raw === '7' || raw === '30' || raw === '90' ? raw : null;
  if (!isPracticeGroup(group)) return <Navigate to={`/deck/${deckId}/stats/${group ?? ''}${days ? `?days=${days}` : ''}`} replace />;
  return <Practice key={`${deckId}:${group}`} deckId={deckId} group={group} days={days} />;
}

/** v3 A1: Edit deck, its own form for each deck. */
function EditDeckRoute() {
  const { deckId } = useParams();
  return <EditDeck key={deckId} />;
}

function TestRoute() {
  const { deckId } = useParams();
  return <TestScreen key={deckId} deckId={deckId ?? ''} />;
}

/** D112: decided once at launch, before anything draws, so Today never flashes first. */
async function openApp(): Promise<{ services: AppServices; onboarding: boolean }> {
  const services = await startServices();
  let deckCount: number;
  let counted = false;
  try {
    deckCount = await services.db.decks.count();
    counted = true;
  } catch {
    deckCount = 1; // can't tell: show the app, never trap someone in onboarding
  }
  // v3 A5 (PLAN-17, LS-6): a device with decks is past onboarding, even if its decks predate it. The flag is set
  // now, so deleting every deck later never brings onboarding back (its Start learning would overwrite the goal).
  if (counted) markOnboardedIfDecks(deckCount);
  const onboarding = shouldShowOnboarding({ deckCount, onboarded: readOnboarded(), force: forcedByUrl(location.search) });
  return { services, onboarding };
}

/** The 250 ms fade into Today, after the finale (D109) and after a step's Skip (r-g-plan §1). */
const LEAVE_MS = 250;

/** Onboarding first (D112), then the app. Inside the router, so it can land on Today. */
function Gate({ onboarding, children }: { onboarding: boolean; children: ReactNode }) {
  const navigate = useNavigate();
  const [gate, setGate] = useState<'onboarding' | 'leaving' | 'app'>(onboarding ? 'onboarding' : 'app');
  useEffect(() => {
    if (gate !== 'leaving') return;
    const id = window.setTimeout(() => setGate('app'), LEAVE_MS);
    return () => window.clearTimeout(id);
  }, [gate]);
  function toToday() {
    requestTodayHeadingFocus();
    navigate('/', { replace: true });
    setGate('leaving');
  }
  return (
    <>
      {gate !== 'onboarding' && children}
      {gate !== 'app' && (
        <Onboarding
          leaving={gate === 'leaving'}
          onSkip={() => {
            // D177: a step's Skip saves nothing but the onboarded flag. Start learning sets the flag itself, after
            // its one write (onSaved). Both fade into Today.
            markOnboarded();
            toToday();
          }}
          onSaved={toToday}
        />
      )}
    </>
  );
}

export function App() {
  const [boot, setBoot] = useState<Boot>({ status: 'opening' });
  // R-C1: a newer version took over the database in another window (versionchange): only the reload screen.
  const updated = useUpdated();

  // Try again (D25): open storage again; if it opens, Today appears.
  const open = useCallback(async (): Promise<boolean> => {
    try {
      const { services, onboarding } = await openApp();
      setBoot({ status: 'ready', services, onboarding });
      return true;
    } catch (e) {
      setBoot(failed(e));
      return false;
    }
  }, []);

  useEffect(() => {
    let alive = true;
    openApp().then(
      ({ services, onboarding }) => {
        if (alive) setBoot({ status: 'ready', services, onboarding });
      },
      (e: unknown) => {
        if (alive) setBoot(failed(e));
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  if (updated || boot.status === 'newer') return <ReloadScreen />;
  // D25: if storage can't open, one screen says so, never an empty app (cards made there wouldn't save).
  if (boot.status === 'storage-failed') return <StorageError onRetry={open} />;
  if (boot.status === 'crashed') return <CrashScreen />;
  if (boot.status === 'opening') return <div className="booting" aria-busy="true" />;

  return (
    <AppContext.Provider value={boot.services}>
      <ErrorBoundary>
        <HashRouter>
          <NigiDefs />
          <Gate onboarding={boot.onboarding}>
          <Routes>
            {BadgeGallery && (
              <Route
                path="/dev/badges"
                element={
                  <Suspense fallback={null}>
                    <BadgeGallery />
                  </Suspense>
                }
              />
            )}
            <Route element={<Shell />}>
              <Route path="/" element={<Today />} />
              <Route path="/decks" element={<Decks />} />
              <Route path="/progress" element={<Progress />} />
              <Route path="/new-deck" element={<NewDeck />} />
              <Route path="/add" element={<AddCardRoute />} />
              <Route path="/deck/:deckId" element={<DeckPage />} />
              <Route path="/deck/:deckId/add" element={<AddCardRoute />} />
              <Route path="/paste" element={<PasteRoute />} />
              <Route path="/deck/:deckId/paste" element={<PasteRoute />} />
              <Route path="/deck/:deckId/edit" element={<EditDeckRoute />} />
              <Route path="/deck/:deckId/test" element={<TestRoute />} />
              <Route path="/deck/:deckId/practice" element={<PracticeRoute />} />
              <Route path="/deck/:deckId/stats/:group/practice" element={<ListPracticeRoute />} />
              <Route
                path="/deck/:deckId/stats/*"
                element={
                  <Suspense fallback={<StatsLoading />}>
                    <StatsRoute />
                  </Suspense>
                }
              />
              <Route path="/review" element={<ReviewRoute />} />
              <Route path="/deck/:deckId/review" element={<ReviewRoute />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/settings/how" element={<HowItWorks />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
          </Gate>
        </HashRouter>
      </ErrorBoundary>
    </AppContext.Provider>
  );
}
