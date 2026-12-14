import { lazy, Suspense, useLayoutEffect, useRef } from "react";
import { useAtomValue } from "jotai";
import { themeAtom } from "../atoms/theme";
import { IdentityWords } from "../components/IdentityWords";
import type { TerminalHandle } from "../components/Terminal";
import { ThemeToggle } from "../components/ThemeToggle";
import type { ThemeToggleHandle } from "../components/ThemeToggle";
import * as styles from "../styles/home.css";
import { dark, light, LIGHT_PALETTE, DARK_PALETTE } from "../styles/theme.css";

const Terminal = lazy(() =>
  import("../components/Terminal").then((module) => ({
    default: module.Terminal,
  })),
);

export function Home() {
  const theme = useAtomValue(themeAtom);
  const terminal = useRef<TerminalHandle>(null);
  const themeToggle = useRef<ThemeToggleHandle>(null);
  useLayoutEffect(() => {
    document.documentElement.style.backgroundColor =
      theme === "light" ? LIGHT_PALETTE.paper : DARK_PALETTE.paper;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute(
        "content",
        theme === "light" ? LIGHT_PALETTE.paper : DARK_PALETTE.paper,
      );
  }, [theme]);

  useLayoutEffect(() => {
    // Mobile keyboards shrink the visual viewport without changing 100dvh.
    const viewport = window.visualViewport;
    const fitViewport = () => {
      if (viewport?.scale === 1)
        document.documentElement.style.setProperty(
          "--page-height",
          viewport.height + "px",
        );
    };
    viewport?.addEventListener("resize", fitViewport);
    fitViewport();
    const handleKey = (event: KeyboardEvent): void => {
      if (
        event.key === "`" &&
        !(event.target instanceof HTMLInputElement) &&
        !(event.target instanceof HTMLTextAreaElement)
      ) {
        event.preventDefault();
        terminal.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
      viewport?.removeEventListener("resize", fitViewport);
      document.documentElement.style.removeProperty("--page-height");
    };
  }, []);

  return (
    <div
      className={`${styles.page} ${theme === "light" ? light : dark}`}
      data-theme={theme}
    >
      <main className={styles.main}>
        <header>
          <h1 className={styles.name}>Aaron Cassar</h1>
          <IdentityWords />
        </header>
        <Suspense fallback={null}>
          <Terminal
            ref={terminal}
            onTheme={(origin) => themeToggle.current?.toggle(origin)}
          />
        </Suspense>
      </main>
      <ThemeToggle ref={themeToggle} />
    </div>
  );
}
