# Terminal behavior

xterm.js owns the visible terminal, selection, block cursor, scrollback, and accessibility tree. xterm-readline owns incremental input, editing, and history. A dedicated Web Worker runs the browser build of just-bash. It loads on the first command or completion request. No server, host files, network commands, Python or JavaScript execution are connected.

## Shell session

Visitors start in `/home/visitor` with about.txt, contact.txt, work.txt and a projects directory. The prompt follows directory changes. Each tab has its own writable, in-memory filesystem. Reloading the page resets files, variables and aliases. Readline keeps up to 50 recent commands in browser storage for arrow-key recall.

Try `ls projects`, `grep -i chat projects/*.txt` or `work | grep https | sort`. Shell commands support pipes, redirection, scripts, globbing, environment variables and substitutions. The worker carries the directory, environment, aliases and last exit status across requests. A new Bash invocation handles each submission. Shell functions and background processes do not persist between submissions.

The `history` command lists the last 50 commands from this session. Use `!!` or `!n` to repeat a command. Type part of a command and press Ctrl-R repeatedly to recall matching lines. Ctrl-C interrupts the active command. If the worker cannot acknowledge cancellation within 1.5 seconds, it restarts and reports the loss of temporary files. Commands have a 10 second execution budget, a 64 KiB output limit and an 8 MiB filesystem limit. The page stops an unresponsive worker after 15 seconds.

## Local chat

The hidden command `um` opens a dedicated WebGPU worker. Unknown commands and a bare `test` print a hint. Bash `test` expressions still work. The first visit to chat downloads roughly 360 MB of weights, tokenizer and runtime. WebLLM caches the files in browser storage. The bar reveals “releasing” as it fills. Press `q` to cancel loading, Ctrl-C to interrupt inference or `exit` to return to the same shell. A missing GPU, timeout or load error also returns control to the shell.

`visitor >` takes questions up to 320 characters long. Qwen3 0.6B Heretic generates every reply, including greetings. Mind is the keeper of knowledge about Aaron Cassar. It speaks in short, casual sentences and can leave details vague. A greeting gets just a greeting. The worker discourages customer-service phrasing using token weights from the pinned Qwen3 vocabulary. The worker keeps the last three turns to detect repetition and carries the previous exchange and relevant public details into follow-ups. The source material includes both résumé pages. Vite extracts that text from `public/resume/Resume.pdf` during the build. Use the shell's `work`, `contact` and `resume` commands for factual answers.

A request such as “change the theme” or a reply ending with a phrase such as “lights out” can start a theme battle. The worker signals this separately from the reply. Text streams from the model as it generates. The terminal wraps words and types the letters at a steady pace. Reduced motion skips the animation. The terminal waits for the completed reply to render, measures its text and uses that position as the battle origin. The normal win and loss rules apply. Chat cannot execute shell commands. The readline patch excludes conversations from saved history and recall. Chat stays in the browser, and the transcript remains in scrollback until cleared.

### Model preparation

`bun run mind` runs automatically before development and production builds. On first use it downloads the pinned [Heretic checkpoint](https://huggingface.co/p-e-w/Qwen3-0.6B-heretic/tree/c3d06ae7c45a3af564174fbde6aa64d039235419) and verifies its SHA-256 digest. The build script packs four-bit weights using the Qwen3 layout. The two WebGPU variants share integer tensors and use different scale formats. The script uses the tokenizer, configuration and tensor metadata from pinned MLC snapshots. The browser fetches the model from this site's static files and the compatible WebGPU runtime from GitHub. The model license and attribution ship with the generated files.

Keep `public/mind/` out of Git. A change to the checkpoint or packing format needs a fresh versioned path in the script and worker so cached weights cannot mix. To use an existing copy of the pinned file, run `bun scripts/prepare-mind.mjs path/to/model.safetensors` before starting the dev server.

Playwright replaces the GPU worker for routine tests. To verify real inference, use a WebGPU-capable browser on localhost or HTTPS. Run `cd projects`, enter an unknown command and run `um`. Ask about Aaron, request a theme change, then type `exit` and check `pwd` and `history`.

## Input and layout

`terminal-completion.ts` selects the command or filename token at the caret. Unique command and file matches add a trailing space. Directory matches end in a slash. Ambiguous completion lists the available matches without modifying the typed token. The next Tab selects the first match; further Tab/Shift-Tab cycles through the original match set and wraps at either end. Unique matches still complete immediately. New input or cursor movement discards that set. Unknown prefixes remain unchanged.

The block cursor blinks once per second in both themes, including before the first tap. Reduced motion keeps it solid. The terminal focuses on desktop. Touch devices show the block cursor immediately and open the keyboard on tap. The visual viewport controls the available height when the keyboard is open. The `contact` command prints email, GitHub and LinkedIn details. The `resume` command prints the PDF URL.

The idle terminal contains only the prompt, with no greeting or persistent keyboard instructions. The `help` command lists common commands. Use `help -a` for the longer list. The legacy `hello` and `hi` commands return help.

The centered content area is up to 56rem wide, giving the desktop terminal roughly 80 columns. The page occupies `100dvh` with a compact top inset. The terminal flexes into the available height between the introduction and the theme switch, with no fixed minimum height forcing page overflow. Output scrolls inside the terminal. Identity words keep animating after commands produce output. Typing never changes its size or the main column’s position. Fit runs only after a real size/font change. Navigation key defaults are cancelled so Home/End and arrows edit the terminal without moving the document.

`patches/xterm-readline@1.3.1.patch` adds a typed cursor getter, cursor-preserving line replacement, a completion-list method, a prompt-ready barrier, and draft restoration when returning from history. This small API patch keeps prompt reanchoring inside the readline implementation rather than reaching into its private state from React. Bun applies it during frozen installs. Reassess the patch when upgrading the pinned addon.

Regression coverage checks every sampled animation frame for the persistent prompt, unchanged geometry while typing/editing, forward/reverse cycling, completion before trailing arguments, Mac editing keys, interruption, clearing, mobile resize, and preservation across theme changes.

`clear` and `exit` queue an erase-display, erase-scrollback, and cursor-home sequence before the next prompt. Do not call synchronous `term.reset()` here: pending input redraws can repaint the submitted command after the reset. Command history remains available through the arrow keys.
