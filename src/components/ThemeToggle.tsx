import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { useAtom } from "jotai";
import { motion } from "motion/react";
import { tokens } from "../styles/theme.css";
import { themeAtom } from "../atoms/theme";
import { createTerritorySurface } from "../lib/territory-surface";
import { createTerritoryBattle } from "../lib/territory-renderer";
import type { Point } from "../lib/territory";
import * as styles from "../styles/home.css";

// Matching cubic segments let the sun's rim fold into a crescent without swapping SVGs.
const sun =
  "M12 6.8 C9.13 6.8 6.8 9.13 6.8 12 C6.8 14.87 9.13 17.2 12 17.2 C14.87 17.2 17.2 14.87 17.2 12 C17.2 9.13 14.87 6.8 12 6.8 Z";
const moon =
  "M12.8 2.7 C7.2 2.18 2.7 6.9 2.7 12 C2.7 17.14 6.86 21.3 12 21.3 C17.1 21.3 21.82 16.8 21.3 11.2 C14.7 14.3 9.7 9.3 12.8 2.7 Z";
function ThemeIcon({ night }: { night: boolean }) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <svg
      aria-hidden="true"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={styles.themeIcon}
      data-night={night}
    >
      <motion.path
        initial={false}
        animate={{ d: night ? moon : sun }}
        transition={{
          duration: still ? 0 : tokens.motion.icon,
          ease: [0.45, 0, 0.15, 1],
        }}
      />
      <g>
        {Array.from({ length: 8 }, (_, i) => (
          <path
            key={i}
            d="M12 1.5v2.25"
            transform={`rotate(${45 * i} 12 12)`}
          />
        ))}
      </g>
    </svg>
  );
}

export type ThemeToggleHandle = { toggle: (origin?: Point) => void };

/** The button and terminal share one territory simulation and one theme update. */
export const ThemeToggle = forwardRef<ThemeToggleHandle>(
  function ThemeToggle(_, ref) {
    const [theme, setTheme] = useAtom(themeAtom);
    const [isChanging, setIsChanging] = useState(false);
    const [hasBattleError, setHasBattleError] = useState(false);
    const battleRef = useRef<ReturnType<typeof createTerritoryBattle> | null>(
      null,
    );

    const buttonRef = useRef<HTMLButtonElement>(null);
    const isRunning = useRef(false);
    const surfaceRef = useRef<ReturnType<typeof createTerritorySurface> | null>(
      null,
    );

    useEffect(
      () => () => {
        battleRef.current?.dispose();
        surfaceRef.current?.dispose();
      },
      [],
    );

    async function toggle(origin?: Point): Promise<void> {
      if (isRunning.current) return;
      const next = theme === "light" ? "dark" : "light";
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setTheme(next);
        return;
      }
      isRunning.current = true;
      setIsChanging(true);

      setHasBattleError(false);
      try {
        const button = buttonRef.current;
        if (!button) throw new Error("Battle surface unavailable");
        const bounds = button.getBoundingClientRect();
        const seed = origin ?? {
          x: bounds.x + bounds.width / 2,
          y: bounds.y + bounds.height / 2,
        };
        button.dataset["originX"] = String(seed.x);
        button.dataset["originY"] = String(seed.y);
        const source = button.closest<HTMLElement>("[data-theme]");
        if (!source) throw new Error("Theme page unavailable");
        const battle = createTerritoryBattle(source, seed);
        battleRef.current = battle;
        const surface = createTerritorySurface(source, next);
        surfaceRef.current = surface;
        const winner = await battle.play(surface.draw);
        if (winner === 1)
          flushSync(() => {
            setTheme(next);
            setIsChanging(false);
          });
      } catch (error) {
        console.error("Theme battle failed.", error);
        setHasBattleError(true);
      } finally {
        battleRef.current?.dispose();
        battleRef.current = null;
        surfaceRef.current?.dispose();
        surfaceRef.current = null;
        isRunning.current = false;
        setIsChanging(false);
      }
    }

    useImperativeHandle(ref, () => ({ toggle }));

    return (
      <>
        {hasBattleError && (
          <span role="alert">Battle could not start. Try again.</span>
        )}
        <button
          ref={buttonRef}
          className={styles.themeButton}
          aria-disabled={isChanging}
          data-battling={isChanging}
          aria-label={theme === "light" ? "Use dark theme" : "Use light theme"}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => void toggle()}
        >
          <ThemeIcon night={(theme === "dark") !== isChanging} />
        </button>
      </>
    );
  },
);
