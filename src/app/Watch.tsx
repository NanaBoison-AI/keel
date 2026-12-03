import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { useLiveQuery } from "dexie-react-hooks";
import type { Pack, Watch } from "../../schema/content";
import { SceneView } from "../components/watch/SceneView";
import { Check, Close, Pause, Play } from "../components/icons";
import { useAllPacks, useReducedMotion } from "../lib/hooks";
import { useKeepAwake } from "../lib/wakelock";
import { db } from "../lib/db";
import {
  initialPlayer,
  isPlaying,
  playableWatch,
  playerReducer,
  recapSnapshotBody,
  resumeIndex,
  sceneText,
} from "../lib/watch";

/** Hold this long to pause; a shorter press is a tap. */
const HOLD_MS = 260;
/** Movement (px) beyond which a press is a swipe, not a tap. */
const SLOP = 12;
/** A downward swipe this long closes the player. */
const SWIPE_CLOSE = 70;
/** A Watch lasts minutes without a touch, so the idle release is longer than for reading. */
const WATCH_IDLE_MS = 30 * 60 * 1000;

export interface PlayerProps {
  watch: Watch;
  title: string;
  startIndex?: number;
  /** Start partway into the first scene (the dev gallery uses this to show finished scenes). */
  startElapsedMs?: number;
  /** Start paused (the dev gallery). */
  startPaused?: boolean;
  onSceneChange?: (index: number) => void;
  onEnded?: () => void;
  onExit: () => void;
  onOpenCard?: (cardId: string) => void;
  onReadDeck?: () => void;
  onToggleRecap?: () => void;
  recapSaved?: boolean;
}

/** The full-screen, auto-advancing Watch player. */
export function WatchPlayer({
  watch,
  title,
  startIndex = 0,
  startElapsedMs = 0,
  startPaused = false,
  onSceneChange,
  onEnded,
  onExit,
  onOpenCard,
  onReadDeck,
  onToggleRecap,
  recapSaved,
}: PlayerProps) {
  const reduced = useReducedMotion();
  const durations = useMemo(() => watch.scenes.map((s) => s.duration), [watch]);
  const reducer = useMemo(() => playerReducer(durations), [durations]);
  const [state, dispatch] = useReducer(reducer, undefined, () => ({
    ...initialPlayer(Math.min(startIndex, watch.scenes.length - 1)),
    elapsed: startElapsedMs,
    paused: startPaused,
  }));
  const scene = watch.scenes[state.index];
  const playing = isPlaying(state);
  useKeepAwake(playing, WATCH_IDLE_MS);

  // The clock: ticks while playing; measured, so a slow frame doesn't slow the Watch down.
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      dispatch({ type: "tick", ms: now - last });
      last = now;
    }, 100);
    return () => clearInterval(id);
  }, [playing]);

  const lastIndex = useRef(-1);
  useEffect(() => {
    if (lastIndex.current === state.index) return;
    lastIndex.current = state.index;
    onSceneChange?.(state.index);
  }, [state.index, onSceneChange]);
  const endedOnce = useRef(false);
  useEffect(() => {
    if (state.ended && !endedOnce.current) onEnded?.();
    endedOnce.current = state.ended;
  }, [state.ended, onEnded]);

  // Keyboard: space play/pause, arrows previous/next, Esc close.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === " " || e.key === "Spacebar") {
        // Space on a focused button presses that button instead.
        if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement) return;
        e.preventDefault();
        dispatch({ type: "toggle" });
      } else if (e.key === "ArrowRight") dispatch({ type: "next" });
      else if (e.key === "ArrowLeft") dispatch({ type: "prev" });
      else if (e.key === "Escape") onExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onExit]);

  // Pointer: tap halves, press-and-hold to pause, swipe down to close.
  const press = useRef<{ x: number; y: number; held: boolean; moved: boolean } | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(holdTimer.current), []);
  const ignore = (e: React.PointerEvent) => !!(e.target as HTMLElement).closest("[data-nogesture]");
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (ignore(e) || state.paused || state.ended) return;
    press.current = { x: e.clientX, y: e.clientY, held: false, moved: false };
    clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => {
      if (!press.current || press.current.moved) return;
      press.current.held = true;
      dispatch({ type: "hold" });
    }, HOLD_MS);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p) return;
    if (Math.abs(e.clientX - p.x) > SLOP || Math.abs(e.clientY - p.y) > SLOP) {
      p.moved = true;
      clearTimeout(holdTimer.current);
    }
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = press.current;
    press.current = null;
    clearTimeout(holdTimer.current);
    if (!p) return;
    if (p.held) return dispatch({ type: "release" });
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (dy > SWIPE_CLOSE && dy > Math.abs(dx)) return onExit();
    if (Math.abs(dx) > SLOP || Math.abs(dy) > SLOP) return;
    const box = e.currentTarget.getBoundingClientRect();
    dispatch({ type: e.clientX < box.left + box.width / 2 ? "prev" : "next" });
  };
  const onPointerCancel = () => {
    if (press.current?.held) dispatch({ type: "release" });
    press.current = null;
    clearTimeout(holdTimer.current);
  };

  const resumeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (state.paused) resumeRef.current?.focus();
  }, [state.paused]);

  const t = state.ended ? Infinity : state.elapsed / 1000;
  const fraction = (i: number) =>
    i < state.index || state.ended
      ? 1
      : i > state.index
        ? 0
        : Math.min(1, state.elapsed / (durations[i] * 1000));
  const transition = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, y: 14 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -10 },
      };

  return (
    <div
      className="watch-player fixed inset-0 flex h-[100dvh] flex-col overflow-hidden bg-paper text-ink dark:bg-ink dark:text-paper"
      role="region"
      aria-label={`Watch: ${title}`}
    >
      {/* Top: one segment per scene, then the title and controls. */}
      <div className="watch-top shrink-0 px-3 pt-2">
        <div className="flex gap-1" aria-hidden>
          {durations.map((_, i) => (
            <div
              key={i}
              className="h-1 flex-1 overflow-hidden rounded-full bg-ink/15 dark:bg-paper/20"
            >
              <div
                className="h-full rounded-full bg-brass"
                style={{ width: `${fraction(i) * 100}%` }}
              />
            </div>
          ))}
        </div>
        <div className="mt-1 flex items-center gap-1" data-nogesture>
          <p className="min-w-0 flex-1 truncate pl-1 font-sans text-xs font-semibold text-ink/70 dark:text-paper/70">
            {title}
            <span className="sr-only">
              {" "}
              · Scene {state.index + 1} of {durations.length}
            </span>
          </p>
          <button
            className="ctl"
            onClick={() => dispatch({ type: "toggle" })}
            aria-label={state.ended ? "Replay" : state.paused ? "Play" : "Pause"}
          >
            {state.paused || state.ended ? (
              <Play width={22} height={22} />
            ) : (
              <Pause width={22} height={22} />
            )}
          </button>
          <button className="ctl" onClick={onExit} aria-label="Close the Watch">
            <Close width={24} height={24} />
          </button>
        </div>
      </div>

      {/* The stage: tap left/right, hold to pause, swipe down to close. */}
      <div
        className="relative min-h-0 flex-1 touch-none select-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onContextMenu={(e) => e.preventDefault()}
        data-testid="watch-stage"
      >
        <AnimatePresence initial={false}>
          <motion.div
            key={scene.id}
            className="absolute inset-0 overflow-y-auto"
            aria-hidden
            {...transition}
            transition={{ duration: reduced ? 0.35 : 0.45, ease: [0.22, 1, 0.36, 1] }}
            data-scene={scene.type}
          >
            <SceneView scene={scene} t={t} reduced={reduced} />
          </motion.div>
        </AnimatePresence>

        {/* Screen readers: each scene's text, announced as it appears. */}
        <div className="sr-only" aria-live="polite" aria-atomic="true" data-testid="watch-live">
          {sceneText(scene)}
        </div>
        <div className="sr-only" data-nogesture>
          <button onClick={() => dispatch({ type: "prev" })}>Previous scene</button>
          <button onClick={() => dispatch({ type: "next" })}>Next scene</button>
        </div>

        {state.paused && !state.ended && (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-paper/85 px-8 backdrop-blur-sm dark:bg-ink/85"
            data-nogesture
            role="dialog"
            aria-label="Paused"
          >
            <p className="mb-2 font-display text-2xl font-semibold">Paused</p>
            <button
              ref={resumeRef}
              className="btn btn-primary w-full max-w-xs gap-2"
              onClick={() => dispatch({ type: "resume" })}
            >
              <Play width={18} height={18} /> Resume
            </button>
            {scene.cardRef && onOpenCard && (
              <button
                className="btn btn-secondary w-full max-w-xs"
                onClick={() => onOpenCard(scene.cardRef!)}
              >
                Open card
              </button>
            )}
            {onReadDeck && (
              <button className="btn btn-secondary w-full max-w-xs" onClick={onReadDeck}>
                Read the deck
              </button>
            )}
            <button className="btn btn-secondary w-full max-w-xs" onClick={onExit}>
              Close
            </button>
          </div>
        )}
      </div>

      {state.ended && (
        <div className="watch-end shrink-0 px-5 pt-2" data-nogesture>
          <div className="mx-auto flex max-w-md flex-col gap-2">
            {onReadDeck && (
              <button className="btn btn-primary" onClick={onReadDeck}>
                Read the full deck
              </button>
            )}
            <div className="flex gap-2">
              {onToggleRecap && (
                <button
                  className="btn btn-secondary flex-1 gap-1.5 px-3"
                  onClick={onToggleRecap}
                  aria-pressed={!!recapSaved}
                >
                  {recapSaved ? (
                    <>
                      <Check width={18} height={18} /> Saved
                    </>
                  ) : (
                    "Save the recap"
                  )}
                </button>
              )}
              <button
                className="btn btn-secondary flex-1 px-3"
                onClick={() => dispatch({ type: "restart" })}
              >
                Watch again
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const recapId = (packId: string) => `${packId}-watch-recap`;

async function toggleRecapSave(pack: Pack, items: string[]) {
  const id = recapId(pack.id);
  if (await db.saves.get(id)) return db.saves.delete(id);
  await db.saves.put({
    cardId: id,
    packId: pack.id,
    savedAt: Date.now(),
    snapshot: {
      hook: `${pack.title}: the recap`,
      body: recapSnapshotBody(items),
      packTitle: pack.title,
      pillar: pack.pillar,
    },
  });
}

/** Route /watch/:packId — loads the pack, resumes where the viewer left off, saves progress. */
export function WatchScreen() {
  const { packId = "" } = useParams();
  const navigate = useNavigate();
  const packs = useAllPacks();
  const pack = packs?.find((p) => p.id === packId);
  const watch = playableWatch(pack);
  const [start, setStart] = useState<number | null>(null);
  const recapSaved = useLiveQuery(() => db.saves.get(recapId(packId)), [packId]);

  useEffect(() => {
    if (!watch || start !== null) return;
    void db.watchProgress.get(packId).then((row) => setStart(resumeIndex(row, watch)));
  }, [watch, packId, start]);

  const exit = useCallback(() => {
    // Back to where the viewer came from; a direct link goes to the deck.
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(`/deck/${packId}`, { replace: true });
  }, [navigate, packId]);

  const onSceneChange = useCallback(
    (i: number) => {
      if (watch) void db.watchProgress.put({ packId, sceneIndex: i, watchVersion: watch.version });
    },
    [packId, watch],
  );
  const onEnded = useCallback(() => {
    if (!watch) return;
    void db.watchProgress.put({
      packId,
      sceneIndex: watch.scenes.length - 1,
      watchVersion: watch.version,
      watchedAt: Date.now(),
    });
  }, [packId, watch]);

  if (packs === undefined || (watch && start === null))
    return <div className="h-full" aria-busy="true" />;
  if (!pack || !watch) {
    return (
      <div className="flex h-[100dvh] flex-col items-center justify-center px-8 text-center">
        <p className="font-reading text-lg">That Watch isn't available.</p>
        <Link to="/library" className="btn btn-secondary mt-6">
          Back to Library
        </Link>
      </div>
    );
  }
  const recap = watch.scenes[watch.scenes.length - 1];
  return (
    <WatchPlayer
      watch={watch}
      title={pack.title}
      startIndex={start ?? 0}
      onSceneChange={onSceneChange}
      onEnded={onEnded}
      onExit={exit}
      onOpenCard={(id) => navigate(`/deck/${pack.id}?card=${encodeURIComponent(id)}`)}
      onReadDeck={() => navigate(`/deck/${pack.id}`)}
      onToggleRecap={
        recap.type === "recap" ? () => void toggleRecapSave(pack, recap.items) : undefined
      }
      recapSaved={!!recapSaved}
    />
  );
}
