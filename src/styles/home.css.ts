import { globalStyle, keyframes, style } from "@vanilla-extract/css";
import { color, tokens } from "./theme.css";

export const page = style({
  position: "relative",
  containerType: "size",
  height: "var(--page-height, 100dvh)",
  color: color.ink,
  background: color.paper,
  fontSize: tokens.size.body,
  lineHeight: 1.6,
  display: "flex",
  flexDirection: "column",
  colorScheme: "light",
  selectors: { '&[data-theme="dark"]': { colorScheme: "dark" } },
});
export const main = style({
  width: `min(${tokens.layout.width}, calc(100% - 3rem))`,
  marginInline: "auto",
  paddingTop: tokens.layout.top,
  "@container": { "(max-height: 460px)": { paddingTop: tokens.space.small } },
  paddingBottom: `calc(${tokens.layout.themeTarget} + ${tokens.layout.corner} + ${tokens.space.small})`,
  flex: 1,
  minHeight: 0,
  display: "flex",
  flexDirection: "column",
});
export const name = style({
  fontSize: tokens.size.name,
  "@container": { "(max-height: 460px)": { fontSize: "1.5rem" } },
  fontWeight: 400,
  lineHeight: 1.4,
  letterSpacing: "-0.02em",
  marginBottom: tokens.space.tiny,
});
export const identities = style({
  display: "grid",
  gridTemplateColumns: "repeat(3, 1fr)",
  gap: tokens.space.small,
  color: color.secondary,
  width: "100%",
  fontSize: tokens.size.body,
  marginTop: tokens.space.tiny,
  "@media": {
    "(max-width: 520px)": {
      fontSize: "clamp(0.75rem, 3.8vw, 0.9375rem)",
      gap: tokens.space.tiny,
    },
  },
});
export const wordColumn = style({
  position: "relative",
  height: "1.8em",
  overflow: "hidden",
  textAlign: "center",
  padding: 0,
  margin: 0,
  border: 0,
  background: "transparent",
});
export const word = style({
  display: "block",
  position: "absolute",
  inset: "0 0 auto 0",
  whiteSpace: "nowrap",
  transform: "translateY(var(--rise, 0%))",
  opacity: "var(--alpha, 1)",
});
export const identityWrap = style({
  position: "relative",
  width: "min(100%, 36.5ch)",
});
const interaction = `${tokens.motion.hover}s cubic-bezier(${tokens.motion.ease.join(",")})`;

export const terminal = style({
  marginTop: "clamp(1.5rem, 4dvh, 2.5rem)",
  "@container": { "(max-height: 460px)": { marginTop: tokens.space.small } },
  display: "flex",
  flexDirection: "column",
  flex: 1,
  minHeight: 0,
});
export const themeButton = style({
  display: "grid",
  placeItems: "center",
  position: "absolute",
  width: tokens.layout.themeTarget,
  height: tokens.layout.themeTarget,
  right: tokens.layout.corner,
  bottom: tokens.layout.corner,
  padding: 0,
  border: 0,
  background: "transparent",
  color: color.secondary,
  touchAction: "manipulation",
  transition: `transform ${interaction}, color ${interaction}`,
  selectors: {
    "&:active": { transform: "scale(0.9)" },
    '&[aria-disabled="true"]': { cursor: "progress" },
  },
  "@media": {
    "(hover: hover) and (pointer: fine)": {
      selectors: {
        '&:hover:not([aria-disabled="true"])': {
          color: color.ink,
          transform: "rotate(-12deg) scale(1.08)",
        },
      },
    },
    "(prefers-reduced-motion: reduce)": {
      transition: "none",
      transform: "none !important",
    },
  },
});
export const themeIcon = style({
  display: "block",
  "@media": {
    "(prefers-reduced-motion: no-preference)": {
      transition: `transform ${tokens.motion.icon}s cubic-bezier(0.45, 0, 0.15, 1)`,
      selectors: { '&[data-night="true"]': { transform: "rotate(10deg)" } },
    },
  },
});
globalStyle(`${themeIcon} g`, {
  transformOrigin: "center",
  "@media": {
    "(prefers-reduced-motion: no-preference)": {
      transition: `transform ${interaction} 0.18s, opacity 0.18s ease 0.2s`,
    },
  },
});
globalStyle(`${themeIcon}[data-night="true"] g`, {
  transform: "rotate(45deg) scale(0.55)",
  opacity: 0,
  transitionDelay: "0s",
});
export const screenReader = style({
  position: "absolute",
  width: "1px",
  height: "1px",
  padding: 0,
  margin: "-1px",
  overflow: "hidden",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
  border: 0,
});
export const terminalEmulator = style({
  width: "100%",
  flex: 1,
  minHeight: 0,
  outline: "none",
});
globalStyle(`${terminalEmulator} .xterm`, { padding: 0 });
// Keep xterm's full drag target while drawing only a slim scroll indicator.
globalStyle(`${terminalEmulator} .scrollbar.vertical .slider`, {
  clipPath: "inset(0 0 0 calc(100% - 3px) round 2px)",
});
globalStyle(`${terminalEmulator} .xterm-helper-textarea`, {
  fontSize: "max(16px, 1em) !important",
});

// xterm marks hovered URLs inline; animate that underline without changing its cells.
const terminalLink = `${terminalEmulator} .xterm-rows span[style*="text-decoration: underline"]`;
const drawLine = keyframes({
  from: { transform: "scaleX(0)" },
  to: { transform: "scaleX(1)" },
});
globalStyle(terminalLink, {
  position: "relative",
  textDecoration: "none !important",
});
globalStyle(`${terminalLink}::after`, {
  content: '""',
  position: "absolute",
  insetInline: 0,
  bottom: "0.15em",
  height: "1px",
  background: "currentColor",
  transformOrigin: "left",
  animation: `${drawLine} ${interaction} both`,
  "@media": { "(prefers-reduced-motion: reduce)": { animation: "none" } },
});

export const territorySurface = style({
  position: "fixed",
  pointerEvents: "none",
  zIndex: 10,
  overflow: "hidden",
  inset: 0,
});
globalStyle(
  `${terminalEmulator} .xterm-viewport, ${terminalEmulator} .xterm-screen`,
  { backgroundColor: `${color.paper} !important` },
);
globalStyle(`${terminalEmulator} .xterm .xterm-rows`, {
  color: `${color.ink} !important`,
});

globalStyle(`${terminalEmulator} .xterm-scrollable-element`, {
  backgroundColor: `${color.paper} !important`,
});
// xterm only blinks while focused. Keep the block alive before the first tap
// and use the local palette on the other side of the moving theme boundary.
const blink = keyframes({
  "0%, 100%": {
    vars: { "--cursor-fill": color.ink, "--cursor-text": color.paper },
  },
  "50%": {
    vars: { "--cursor-fill": "transparent", "--cursor-text": color.ink },
  },
});
const block = `${terminalEmulator} .xterm .xterm-rows .xterm-cursor.xterm-cursor-block`;
globalStyle(`${block}:not(.xterm-cursor-blink), ${territorySurface} ${block}`, {
  backgroundColor: `var(--cursor-fill, ${color.ink}) !important`,
  color: `var(--cursor-text, ${color.paper}) !important`,
  "@media": {
    "(prefers-reduced-motion: no-preference)": {
      animation: `${blink} 1s step-end infinite`,
    },
  },
});
globalStyle(block, {
  "@media": {
    "(prefers-reduced-motion: reduce)": { animation: "none !important" },
  },
});
