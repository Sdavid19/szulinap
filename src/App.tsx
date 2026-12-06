import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type CSSProperties,
} from "react";
import { motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  Image as ImageIcon,
  LockKeyhole,
  RotateCcw,
} from "lucide-react";
import "./App.css";

const letterImage = "/letter.png";

type DragState = {
  pointerId: number;
  startY: number;
  startValue: number;
  kind: "envelope" | "extract" | "fold";
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const unlockFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Budapest",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const getUnlockCountdown = () => {
  const now = new Date();
  const parts = Object.fromEntries(
    unlockFormatter.formatToParts(now).map(({ type, value }) => [type, value]),
  );

  if (parts.year !== "2026" || parts.month !== "12" || parts.day !== "06") {
    return 0;
  }

  const budapestNow = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
    now.getMilliseconds(),
  );
  const unlockAt = Date.UTC(2026, 11, 6, 15, 20, 0);
  return Math.max(0, unlockAt - budapestNow);
};

function App() {
  const sceneRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const resetFrameRef = useRef<number | null>(null);
  const resetTimerRef = useRef<number | null>(null);
  const valuesRef = useRef({ envelope: 0, extraction: 0, fold: 0 });
  const extractionTravelRef = useRef(260);
  const [initialUnlockDelay] = useState(getUnlockCountdown);
  const [countdownMs, setCountdownMs] = useState(initialUnlockDelay);
  const [unlocked, setUnlocked] = useState(initialUnlockDelay === 0);
  const [envelopeOpen, setEnvelopeOpen] = useState(false);
  const [letterExtracted, setLetterExtracted] = useState(false);
  const [letterOpen, setLetterOpen] = useState(false);
  const [paperMounted, setPaperMounted] = useState(initialUnlockDelay === 0);
  const [resetting, setResetting] = useState(false);
  const [foldProgress, setFoldProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [letterLoaded, setLetterLoaded] = useState(false);
  const [letterAspectRatio, setLetterAspectRatio] = useState(210 / 297);

  useEffect(() => {
    const image = new Image();
    image.onload = () => {
      setLetterAspectRatio(image.naturalWidth / image.naturalHeight);
      setLetterLoaded(true);
    };
    image.src = letterImage;
    return () => {
      image.onload = null;
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
      if (resetFrameRef.current !== null) {
        window.cancelAnimationFrame(resetFrameRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let timer = 0;
    const updateCountdown = () => {
      const remaining = getUnlockCountdown();
      setCountdownMs(remaining);
      if (remaining === 0) {
        setUnlocked(true);
        setPaperMounted(true);
        return;
      }
      timer = window.setTimeout(updateCountdown, Math.min(1000, remaining));
    };

    updateCountdown();
    return () => window.clearTimeout(timer);
  }, []);

  const measureExtractionTravel = () => {
    const scene = sceneRef.current;
    const envelope = scene?.querySelector<HTMLElement>(".envelope-wrap");
    const panel = scene?.querySelector<HTMLElement>(".letter-panel--one");
    if (!envelope || !panel) return 260;

    const envelopeBounds = envelope.getBoundingClientRect();
    const panelBounds = panel.getBoundingClientRect();
    return Math.max(130, panelBounds.bottom - envelopeBounds.top + 12);
  };

  const applyProgress = (
    envelope: number,
    extraction: number,
    fold: number,
  ) => {
    const scene = sceneRef.current;
    if (!scene) return;

    const firstPanel = clamp(fold, 0, 1);
    const secondPanel = clamp(fold - 1, 0, 1);
    scene.style.setProperty("--envelope-open", String(envelope));
    scene.style.setProperty("--letter-extract", String(extraction));
    scene.style.setProperty("--flap-angle", `${-180 * envelope}deg`);
    scene.style.setProperty(
      "--letter-rise",
      `${-extractionTravelRef.current * extraction * (1 - fold / 3)}px`,
    );
    scene.style.setProperty(
      "--letter-follow",
      `${68 * envelope * (1 - fold / 3)}px`,
    );
    scene.style.setProperty("--fold-progress", String(fold));
    scene.style.setProperty(
      "--panel-one-angle",
      `${180 * (1 - firstPanel)}deg`,
    );
    scene.style.setProperty(
      "--panel-two-angle",
      `${-180 * (1 - secondPanel)}deg`,
    );
    scene.style.setProperty(
      "--letter-depth",
      `${7 + envelope * 7 + extraction * 3 + (fold / 3) * 4}px`,
    );
    scene.style.setProperty("--panel-one-y", "0%");
    scene.style.setProperty("--panel-two-y", `${100 * (secondPanel - 1)}%`);
    const paperShiftUnit = Number.parseFloat(
      getComputedStyle(scene).getPropertyValue("--paper-shift-unit"),
    );
    scene.style.setProperty(
      "--paper-shift-y",
      `${(3 - fold) * paperShiftUnit}%`,
    );
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.target instanceof HTMLElement && event.target.closest("button"))
      return;
    if (!unlocked || letterOpen) return;

    const kind = !envelopeOpen
      ? "envelope"
      : !letterExtracted
        ? "extract"
        : "fold";
    if (kind === "extract") {
      extractionTravelRef.current = measureExtractionTravel();
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startValue:
        kind === "envelope"
          ? valuesRef.current.envelope
          : kind === "extract"
            ? valuesRef.current.extraction
            : valuesRef.current.fold,
      kind,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const distance =
      drag.kind === "fold"
        ? event.clientY - drag.startY
        : drag.startY - event.clientY;
    const next =
      drag.kind === "fold"
        ? clamp(drag.startValue + distance / 130, 0, 3)
        : clamp(drag.startValue + distance / 190, 0, 1);

    if (drag.kind === "envelope") valuesRef.current.envelope = next;
    else if (drag.kind === "extract") valuesRef.current.extraction = next;
    else valuesRef.current.fold = next;
    applyProgress(
      valuesRef.current.envelope,
      valuesRef.current.extraction,
      valuesRef.current.fold,
    );
  };

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    dragRef.current = null;
    setDragging(false);
    setEnvelopeOpen(valuesRef.current.envelope >= 0.995);
    setLetterExtracted(valuesRef.current.extraction >= 0.995);
    setLetterOpen(valuesRef.current.fold >= 2.995);
    setFoldProgress(valuesRef.current.fold);
  };

  const reset = () => {
    if (!unlocked) return;
    setPaperMounted(false);
    setResetting(true);
    valuesRef.current = { envelope: 0, extraction: 0, fold: 0 };
    applyProgress(0, 0, 0);
    setEnvelopeOpen(false);
    setLetterExtracted(false);
    setLetterOpen(false);
    setFoldProgress(0);

    if (resetFrameRef.current !== null) {
      cancelAnimationFrame(resetFrameRef.current);
      resetFrameRef.current = null;
    }
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = window.setTimeout(() => {
      resetTimerRef.current = null;
      setPaperMounted(true);
      resetFrameRef.current = window.requestAnimationFrame(() => {
        resetFrameRef.current = null;
        setResetting(false);
      });
    }, 450);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== " " && event.key !== "Enter") return;
    event.preventDefault();
    if (!unlocked) return;

    if (!envelopeOpen) {
      valuesRef.current.envelope = clamp(
        valuesRef.current.envelope + 0.34,
        0,
        1,
      );
      setEnvelopeOpen(valuesRef.current.envelope >= 0.995);
    } else if (!letterExtracted) {
      if (valuesRef.current.extraction === 0) {
        extractionTravelRef.current = measureExtractionTravel();
      }
      valuesRef.current.extraction = clamp(
        valuesRef.current.extraction + 0.34,
        0,
        1,
      );
      setLetterExtracted(valuesRef.current.extraction >= 0.995);
    } else {
      valuesRef.current.fold = clamp(valuesRef.current.fold + 0.34, 0, 3);
      setLetterOpen(valuesRef.current.fold >= 2.995);
      setFoldProgress(valuesRef.current.fold);
    }
    applyProgress(
      valuesRef.current.envelope,
      valuesRef.current.extraction,
      valuesRef.current.fold,
    );
  };

  const totalSeconds = Math.ceil(countdownMs / 1000);
  const countdownText = [
    Math.floor(totalSeconds / 3600),
    Math.floor((totalSeconds % 3600) / 60),
    totalSeconds % 60,
  ]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
  const activeStage = !unlocked
    ? countdownText
    : letterOpen
      ? "Kinyílt a levél"
      : envelopeOpen
        ? "A levél kibontása"
        : "Most már kinyithatod!";
  const instruction = !unlocked
    ? "Lezárva"
    : letterOpen
      ? "A leveled most már teljes egészében látható."
      : envelopeOpen
        ? letterExtracted
          ? "Húzd lefelé a levelet a kihajtáshoz!"
          : "Húzd felfelé a levél kiemeléséhez!"
        : "Húzd felfelé a boríték kinyitásához!";

  return (
    <div className="app-shell relative min-h-svh w-full">
      <main
        ref={sceneRef}
        className={`scene${dragging ? " is-dragging" : ""}`}
        data-envelope-open={envelopeOpen}
        data-letter-extracted={letterExtracted}
        data-letter-loaded={letterLoaded}
        data-letter-open={letterOpen}
        data-resetting={resetting}
        data-unlocked={unlocked}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onKeyDown={onKeyDown}
        tabIndex={0}
        aria-label={
          unlocked
            ? "Interaktív születésnapi levél. Felfelé húzással nyisd ki a borítékot és hajtogasd ki a levelet."
            : `A boríték 2026. december 6-án, magyar idő szerint 20:00-kor nyílik. Hátralévő idő: ${countdownText}.`
        }
      >
        <motion.div
          className="scene-heading"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.16, duration: 0.7 }}
        >
          <p className="eyebrow">Szülinapi ajándék</p>
          <h1
            className={`scene-title${unlocked ? "" : " scene-title--countdown"}`}
          >
            {activeStage}
          </h1>
        </motion.div>

        <div className="envelope-wrap" aria-hidden="true">
          <div className="envelope-shadow" />
          <div className="envelope">
            <div className="envelope-interior" />
            <div className="envelope-back" />
            <div className="envelope-side" />
            <div className="envelope-side envelope-side--right" />
            <div className="envelope-bottom" />
            <div className="envelope-flap">
              <div className="envelope-flap-front" />
              <div className="envelope-flap-back" />
            </div>
          </div>
        </div>

        {paperMounted && (
          <div
            className="letter-stage"
            aria-hidden="true"
            style={
              {
                "--letter-image": letterLoaded
                  ? `url("${letterImage}")`
                  : "none",
                aspectRatio: String(letterAspectRatio),
              } as CSSProperties
            }
          >
            {[0, 1, 2].map((panel) => (
              <div
                className={`letter-panel letter-panel--${["one", "two", "three"][panel]}`}
                key={panel}
              >
                <div className="letter-face letter-face--front">
                  {!letterLoaded && (
                    <span className="image-placeholder">
                      <ImageIcon />
                    </span>
                  )}
                </div>
                <div className="letter-face letter-face--back" />
              </div>
            ))}
          </div>
        )}

        <motion.div
          className="scene-footer"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4, duration: 0.8 }}
        >
          {!letterOpen && (
            <span
              className={`gesture-indicator${unlocked ? "" : " is-locked"}`}
            >
              {!unlocked ? (
                <LockKeyhole />
              ) : envelopeOpen && letterExtracted ? (
                <ArrowDown />
              ) : (
                <ArrowUp />
              )}
            </span>
          )}
          <p className="gesture-copy">{instruction}</p>
          {letterExtracted && !letterOpen && (
            <div className="panel-progress" aria-label="A levél hajtásai">
              {[0, 1, 2].map((panel) => (
                <span
                  className={foldProgress > panel ? "is-active" : ""}
                  key={panel}
                />
              ))}
            </div>
          )}
        </motion.div>
      </main>

      <footer
        className="bottom-bar"
        style={{ visibility: unlocked ? "visible" : "hidden" }}
        aria-hidden={!unlocked}
      >
        <span className="progress-label">
          <span className="progress-dot" />
          {letterOpen
            ? "03 / 03 · KÉSZ"
            : letterExtracted
              ? "03 / 03 · KIBONTÁS"
              : envelopeOpen
                ? "02 / 03 · KIEMELÉS"
                : "01 / 03 · NYITÁS"}
        </span>
        <button
          className="reset-button"
          type="button"
          onClick={reset}
          disabled={!unlocked}
          aria-label="Kezdés elölről"
        >
          <RotateCcw /> Elölről
        </button>
      </footer>
    </div>
  );
}

export default App;
