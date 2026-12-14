import { useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useInView,
  useReducedMotion,
} from "motion/react";
import { tokens } from "../styles/theme.css";
import * as styles from "../styles/home.css";

import { WORDS } from "../lib/commands";
const INITIAL_WORDS = ["founder", "engineer", "designer"];

// Match the quintic acceleration and deceleration of Prebreak’s opening line.
function easeWord(t: number): number {
  return t < 0.5 ? (2 * t) ** 5 / 2 : 1 - (2 * (1 - t)) ** 5 / 2;
}
const timing = tokens.motion;
// Animate custom properties so the inert theme copy sees the same frame as the live text.
const wordMotion = {
  hidden: { "--rise": "105%", "--alpha": 0 },
  visible: {
    "--rise": "0%",
    "--alpha": 1,
    transition: { duration: timing.enter, ease: easeWord },
  },
  exit: {
    "--rise": "-105%",
    "--alpha": 0,
    transition: { duration: timing.exit, ease: easeWord },
  },
};

/** Fixed slots keep the name and prompt still as whole words roll through. */
export function IdentityWords() {
  const shouldReduceMotion = useReducedMotion();
  const [displayed, setDisplayed] = useState(INITIAL_WORDS);
  const displayedRef = useRef(INITIAL_WORDS);
  const departing = useRef(new Map<string, number>());
  const container = useRef<HTMLDivElement>(null);
  const isVisible = useInView(container, { amount: 0.8 });

  useEffect(() => {
    if (shouldReduceMotion || !isVisible) return;
    const timers: number[] = [];
    const schedule = (column: number): void => {
      timers[column] = window.setTimeout(
        () => {
          if (!document.hidden) {
            const previous = displayedRef.current;
            const now = performance.now();
            const available = WORDS.filter(
              (word) =>
                !previous.includes(word) &&
                (departing.current.get(word) ?? 0) <= now,
            );
            const next =
              available[Math.floor(Math.random() * available.length)];
            const current = previous[column];
            if (next && current) {
              // An outgoing word remains visible briefly; reserve it until its exit ends.
              departing.current.set(current, now + timing.exit * 1000);
              const words = previous.map((word, index) =>
                index === column ? next : word,
              );
              displayedRef.current = words;
              setDisplayed(words);
            }
          }
          schedule(column);
        },
        tokens.motion.wordMin +
          Math.random() * (tokens.motion.wordMax - tokens.motion.wordMin),
      );
    };
    INITIAL_WORDS.forEach((_, column) => schedule(column));
    return () => timers.forEach(window.clearTimeout);
  }, [shouldReduceMotion, isVisible]);

  return (
    <div className={styles.identityWrap}>
      <div className={styles.identities} ref={container}>
        <span className={styles.screenReader}>
          Founder, engineer, designer.
        </span>
        {(shouldReduceMotion ? INITIAL_WORDS : displayed).map(
          (word, column) => (
            <div
              className={styles.wordColumn}
              key={column}
              aria-hidden="true"
              data-identity-column={column}
              data-word={word}
            >
              {shouldReduceMotion ? (
                <span className={styles.word}>{word}.</span>
              ) : (
                <AnimatePresence initial={false}>
                  <motion.span
                    key={word}
                    className={styles.word}
                    variants={wordMotion}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                  >
                    {word}.
                  </motion.span>
                </AnimatePresence>
              )}
            </div>
          ),
        )}
      </div>
    </div>
  );
}
