---
name: Aaron Cassar
description: A quiet personal page with a working browser terminal.
colors:
  ink: "#12283c"
  secondary: "#536475"
  subtle: "#60707e"
  paper: "#fefdfb"
  focus: "#285ec0"
  selection: "#dce6f0"
  dark-ink: "#e4eaf0"
  dark-secondary: "#b1bdc8"
  dark-subtle: "#95a3b0"
  dark-paper: "#141b22"
  dark-focus: "#8ab4ff"
  dark-selection: "#334b61"
typography:
  name:
    fontFamily: '"Fira Code", monospace'
    fontSize: "2rem"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "-0.02em"
  body:
    fontFamily: '"Fira Code", monospace'
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.6
  command:
    fontFamily: '"Fira Code", monospace'
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.6
  utility:
    fontFamily: '"Fira Code", monospace'
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  field: "0px"
  focus: "2px"
spacing:
  tiny: "0.25rem"
  small: "0.75rem"
  medium: "1.5rem"
  large: "2.5rem"
components:
  terminal-input:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.command}"
    rounded: "{rounded.field}"
    padding: "0"
    width: "100%"
  identity-columns:
    textColor: "{colors.secondary}"
    typography: "{typography.body}"
  theme-control:
    backgroundColor: "transparent"
    textColor: "{colors.secondary}"
    padding: "0"
---

# Design System: Aaron Cassar

## Overview

**Creative North Star: "A quiet page with a live terminal"**

A compact personal introduction above a wide terminal, typeset like a live text program on a light sheet. Self-hosted monospace, blue-black ink, steel text, and generous whitespace establish the approved quiet, coder-like character.

The visible prompt is an xterm.js terminal. A single unframed sun or moon sits in the lower right. There are no cards, directory labels, navigation links or footer.

## Layout and type

The main column is centered, left aligned and capped at 56rem. Keep at least 1.5rem of side clearance and a top inset of `clamp(1.5rem, 4dvh, 3rem)`. The terminal occupies the remaining height above the switch. Output scrolls internally.

Use self-hosted Fira Code Regular throughout. Set the name in ink at 2rem, the supporting words in secondary at 1.125rem and the terminal in ink at 18px with a 1.3 line height. At 520px and below the words scale from 12px to 15px and the terminal uses 15px. Use focus blue for the keyboard outline and selection wash for selected text.

## Components

### Terminal emulator

The user explicitly requested an actual terminal emulator. Use xterm.js with the incremental xterm-readline controller, fit addon, and web-links addon. The visible shell prompt is `visitor@aaron ~ % `. The emulator owns cursor rendering, selection, wrapped lines, transcript, scrollback, and its accessibility tree. Its hidden textarea captures keyboard/IME input; there is no visible HTML text field or form.

Tab completes unique command and filename tokens immediately. For ambiguous tokens it first lists choices without changing the typed token; the next Tab selects the first match. Repeated Tab cycles forward through the original matches; Shift-Tab reverses. Further typing and caret movement end that cycle. Completion preserves following arguments. No external suggestion buttons or ghost text appear. Arrow keys support history and editing, Home/End and Ctrl-A/E move the cursor, Ctrl-C cancels, Ctrl-L clears, and Escape exits terminal focus. Shift-Tab leaves the emulator when completion is inactive. Option-arrow navigation, Option-Backspace, Command-arrow line navigation, Ctrl-W deletion, and Ctrl-B/F/P/N movement/history follow familiar Mac editing conventions. The worker runs Bash syntax and an allowlist of browser-only tools on a temporary filesystem. Output uses terminal text with activatable URLs. A block cursor blinks in both themes and stays solid with reduced motion.

The emulator loads separately from the homepage and fits its columns to the container, including mobile. Its height flexes with the available viewport space, with 1000 lines of scrollback and a 50-command history. Normal typing appends characters without clearing or reprinting the prompt. Cursor edits redraw the input atomically. A fit operation only runs when rows, columns, or font size change; navigation keys prevent native page scrolling. Themes update the existing instance without resetting its session.

### Identity columns

Three separately clipped columns start as founder, engineer, designer. Equal-width tracks within (min(100%, 36.5ch)) and a clipped height (1.8em) keep changing words from reflowing the composition. Whole words rise and fade using quintic easing. See [motion timings](docs/design-direction.md). Each column independently chooses a new random delay between (3000ms) and (6000ms) after every change. All three draw randomly from the same pool, excluding currently displayed and still-exiting words.

The stable accessible identity is “Founder, engineer, designer.” Changing visual words are hidden from assistive technology. Each word is centered within its column. There is no manual pause control, as explicitly requested by the user. Motion stops for reduced motion, offscreen content, and the hidden page. Terminal output never pauses identity motion.

### Theme control

The transparent 44px square centers a Sun or Moon icon with equal right and bottom margins. The outline morphs between sun and crescent as the rays withdraw or return. Activating it or submitting `theme` seeds a territory simulation at the trigger. A curved fluid boundary exposes the complete alternate palette, with waves that advance and retreat. The underlying grid, factories, and reinforcements are not visible. A live inert visual mirror keeps text and terminal output synchronized across both palettes. Attacks consume reserves, factories replenish them, and both sides can win. Finite supplies and concentrated offensives determine the duration. All captures advance from an existing border; no remote landings spawn territory. Underdogs receive more effective attacks and finite emergency reinforcements after substantial retreats. Victory requires full conquest: exhausted armies lose ground at normal occupation speed, without a surrender-fill shortcut. There is no battle deadline or normalized playback. The contour is traced as crisp geometry at display resolution. The incoming side is strongly favored but a defending victory retains the original theme. Page interactions continue normally throughout the battle. Additional theme requests are ignored until it ends. Reduced motion switches immediately. There are no battle instructions, banners, scores, or added permanent UI.

See [design direction](docs/design-direction.md) for the rendering details.
