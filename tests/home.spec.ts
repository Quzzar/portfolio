import { test, expect } from "@playwright/test";
import type { Page } from "@playwright/test";

const screen = (page: Page) => page.locator(".xterm-rows");
const currentLine = (page: Page) =>
  page
    .locator("#root .xterm-rows > div")
    .filter({ has: page.locator(".xterm-cursor") });
async function terminal(page: Page) {
  await page.goto("/");
  await expect(page.locator('[data-ready="true"]')).toBeAttached();
  const input = page.getByRole("textbox", { name: "Terminal input" });
  await input.focus();
  await expect(screen(page)).toContainText("visitor@aaron ~ %");
  return input;
}
async function command(page: Page, value: string) {
  const input = page.getByRole("textbox", { name: "Terminal input" });
  await input.pressSequentially(value);
  await input.press("Enter");
}

test("the cursor is visible before touch and the prompt takes input immediately", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Terminal input" });
  await expect(page.locator(".xterm-cursor-block")).toBeVisible();
  if (isMobile) {
    await expect(input).not.toBeFocused();
    await page.locator(".xterm-screen").tap({ position: { x: 60, y: 10 } });
  }
  await expect(input).toBeFocused();
  await page.keyboard.type("help");
  await page.keyboard.press("Enter");
  await expect(screen(page)).toContainText("resume");
});

test("idle block blinks without moving the prompt and stays solid for reduced motion", async ({
  page,
}) => {
  await page.goto("/");
  const cursor = page.locator(".xterm-cursor-block");
  await expect(cursor).toBeVisible();
  const position = await cursor.boundingBox();
  const fills = await cursor.evaluate(async (node) => {
    const colors = new Set<string>();
    const start = performance.now();
    while (performance.now() - start < 1400 && colors.size < 2) {
      await new Promise(requestAnimationFrame);
      colors.add(getComputedStyle(node).backgroundColor);
    }
    return Array.from(colors);
  });
  expect(fills).toHaveLength(2);
  expect(fills).toContain("rgba(0, 0, 0, 0)");
  expect(await cursor.boundingBox()).toEqual(position);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(cursor).toHaveCSS("animation-name", "none");
  await expect(cursor).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
});

test("homepage ships a terminal emulator, assets, and no form navigation", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await terminal(page);
  await expect(page).toHaveTitle("Aaron Cassar");
  await expect(
    page.getByRole("heading", { name: "Aaron Cassar" }),
  ).toBeVisible();
  await expect(page.locator("input, form")).toHaveCount(0);
  await expect(page.locator("#terminal-hint")).toHaveCount(0);
  await expect(
    page.getByText("Esc leaves the terminal", { exact: false }),
  ).toHaveCount(0);
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expect(page.locator(".xterm-cursor-block")).toBeAttached();
  await expect(page.locator("footer, header p, main a")).toHaveCount(0);
  await expect(page.getByRole("button")).toHaveCount(1);
  await expect(page.locator("[data-identity-column]")).toHaveCount(3);
  const resume = await page.request.get("/resume/Resume.pdf");
  expect(resume.status()).toBe(200);
  expect(resume.headers()["content-type"]).toContain("pdf");
  expect(errors).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `.impeccable/review/emulator-${test.info().project.name}.png`,
    fullPage: true,
  });
});

test("terminal Tab completes and prints ambiguous matches inside the terminal", async ({
  page,
}) => {
  const input = await terminal(page);
  await input.pressSequentially("ab");
  await input.press("Tab");
  await expect(currentLine(page)).toContainText("% about ");
  await input.press("Enter");
  await expect(screen(page)).toContainText("System design. Product design.");
  await input.pressSequentially("cat ");
  await input.press("Tab");
  await expect(screen(page)).toContainText("about.txt");
  await expect(screen(page)).toContainText("work.txt");
  await expect(screen(page)).toContainText("contact.txt");
  await expect(currentLine(page)).toHaveText(/% cat\s*$/);
  await input.press("Tab");
  await expect(currentLine(page)).toContainText("% cat about.txt");
  await input.press("Tab");
  await expect(currentLine(page)).toContainText("% cat contact.txt");
  await input.press("Shift+Tab");
  await expect(currentLine(page)).toContainText("% cat about.txt");
  await input.press("Enter");
  await expect(screen(page)).toContainText("System design. Product design.");
  await input.press("ArrowUp");
  await expect(currentLine(page)).toContainText("% cat about.txt");
  await page.screenshot({
    path: `.impeccable/review/terminal-tab-${test.info().project.name}.png`,
    fullPage: true,
  });
  await input.press("Control+c");
  await expect(screen(page)).toContainText("^C");
  await command(page, "clear");
  await expect(screen(page)).not.toContainText(
    "System design. Product design.",
  );
  await input.pressSequentially("ct about.txt");
  await input.press("Home");
  await input.press("ArrowRight");
  await input.pressSequentially("a");
  await input.press("End");
  await input.press("Enter");
  await expect(screen(page)).toContainText("System design. Product design.");
});

test("terminal commands, history, resize, interruption, and contact links work", async ({
  page,
}) => {
  const input = await terminal(page);
  await command(page, "work");
  await expect(screen(page)).toContainText("More on GitHub");
  await command(page, "nonsense");
  await expect(screen(page)).toContainText("nonsense: command not found");
  await input.press("ArrowUp");
  await input.press("Control+c");
  await command(page, "ls -a");
  await expect(screen(page)).toContainText("contact.txt");
  await expect(screen(page)).not.toContainText("./play");
  await command(page, "cat contact.txt");
  await expect(screen(page)).toContainText("https://github.com/Quzzar");
  await expect(screen(page)).toContainText(
    "https://www.linkedin.com/in/quzzar/",
  );
  await input.press("Control+l");
  await expect(screen(page)).not.toContainText("nonsense: command not found");
  await command(page, "about");
  await expect(screen(page)).toContainText("System design. Product design.");
  await page.setViewportSize({ width: 320, height: 740 });
  await expect
    .poll(async () => {
      const width = await page
        .locator(".xterm-screen")
        .evaluate((node) => node.getBoundingClientRect().width);
      const host = await page
        .locator('[data-ready="true"]')
        .evaluate((node) => node.getBoundingClientRect().width);
      return width <= host;
    })
    .toBe(true);
  await input.press("Escape");
  await expect(input).not.toBeFocused();
});

test("identity columns change independently without shifting and reduced motion stays still", async ({
  page,
}) => {
  const start = new Date("2026-10-21T12:00:00Z");
  await page.clock.install({ time: start });
  await page.addInitScript(() => {
    let seed = 42;
    Math.random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  });
  if (test.info().project.name === "mobile")
    await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/");
  const header = page.locator("header");
  const columns = page.locator("[data-identity-column]");
  await page.evaluate(() => document.fonts.ready);
  const initial = await header.boundingBox();
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 10000)),
  );
  let previous = await columns.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("data-word")),
  );
  const changes: number[][] = [[], [], []];
  for (let elapsed = 500; elapsed <= 24000; elapsed += 500) {
    await page.clock.runFor(500);
    const words = await columns.evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-word")),
    );
    expect(new Set(words).size).toBe(3);
    words.forEach((word, column) => {
      if (word !== previous[column]) changes[column]?.push(elapsed);
    });
    previous = words;
  }
  changes.forEach((times) => {
    expect(times.length).toBeGreaterThanOrEqual(4);
    for (let index = 1; index < times.length; index++) {
      const interval = (times[index] ?? 0) - (times[index - 1] ?? 0);
      expect(interval).toBeGreaterThanOrEqual(3000);
      expect(interval).toBeLessThanOrEqual(6000);
    }
  });
  expect(changes[0]).not.toEqual(changes[1]);
  expect(changes[1]).not.toEqual(changes[2]);
  await page.clock.resume();
  const after = await header.boundingBox();
  expect(after?.height).toBe(initial?.height);
  await expect(
    page.getByRole("button", { name: /changing words/ }),
  ).toHaveCount(0);
  const centered = await page
    .locator('header [aria-hidden="true"]')
    .evaluateAll((columns) =>
      columns.every((column) => {
        const word = column.querySelector("span");
        if (!word) return false;
        const range = document.createRange();
        range.selectNodeContents(word);
        const textBox = range.getBoundingClientRect();
        const columnBox = column.getBoundingClientRect();
        return (
          Math.abs(
            (textBox.left + textBox.right) / 2 -
              (columnBox.left + columnBox.right) / 2,
          ) < 1
        );
      }),
    );
  expect(centered).toBe(true);
  const fits = await columns.evaluateAll((nodes) =>
    nodes.every((node) => {
      const box = node.getBoundingClientRect();
      return [...node.querySelectorAll("span")].every((span) => {
        const range = document.createRange();
        range.selectNodeContents(span);
        return range.getBoundingClientRect().width <= box.width;
      });
    }),
  );
  expect(fits).toBe(true);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(header).toContainText("founder.");
  await expect(header).toContainText("engineer.");
  await expect(header).toContainText("designer.");
  await expect(
    page.getByRole("button", { name: "Pause changing words" }),
  ).toHaveCount(0);
});

test("Tab lists choices then cycles forward and backward", async ({ page }) => {
  const input = await terminal(page);
  const host = page.locator('[data-ready="true"]');
  const box = await host.boundingBox();
  const heading = await page
    .getByRole("heading", { name: "Aaron Cassar" })
    .boundingBox();
  await input.pressSequentially("hel");
  await input.press("Tab");
  await expect(screen(page)).toContainText("hello");
  await expect(screen(page)).toContainText("help");
  await expect(currentLine(page)).toHaveText(/% hel\s*$/);
  await input.press("Tab");
  await expect(currentLine(page)).toContainText("% hello");
  await input.press("Tab");
  await expect(currentLine(page)).toContainText("% help");
  await input.press("Shift+Tab");
  await expect(currentLine(page)).toContainText("% hello");
  await input.press("Shift+Tab");
  await expect(currentLine(page)).toContainText("% help");
  await input.press("Tab");
  await expect(currentLine(page)).toContainText("% hello");
  expect(await host.boundingBox()).toEqual(box);
  expect(
    await page.getByRole("heading", { name: "Aaron Cassar" }).boundingBox(),
  ).toEqual(heading);
  await page.screenshot({
    path: `.impeccable/review/mac-completion-${test.info().project.name}.png`,
  });
  await input.pressSequentially("x");
  await expect(currentLine(page)).toContainText("% hellox");
  await input.press("Backspace");
  await input.press("Enter");
  await expect(screen(page)).toContainText("resume");
  await expect(screen(page)).not.toContainText("Hello, stranger");
  await input.pressSequentially("draft");
  await input.press("ArrowUp");
  await expect(currentLine(page)).toContainText("% hello");
  await input.press("ArrowDown");
  await expect(currentLine(page)).toContainText("% draft");
  await input.press("Control+u");
  await input.pressSequentially("cat ab --flag");
  await input.press("Home");
  for (let step = 0; step < 6; step++) await input.press("ArrowRight");
  await input.press("Tab");
  await expect(screen(page)).toContainText("% cat about.txt --flag");
  await input.press("Control+u");
  await input.pressSequentially("zz");
  await input.press("Tab");
  await input.pressSequentially("z");
  await expect(currentLine(page)).toContainText("% zzz");
  await input.press("Control+u");
  await input.pressSequentially("hello world");
  await input.press("Alt+Backspace");
  await expect(currentLine(page)).toContainText("% hello ");
  await input.press("Meta+ArrowLeft");
  await input.pressSequentially("x");
  await expect(currentLine(page)).toContainText("% xhello ");
  await input.press("Meta+ArrowRight");
  await input.press("Control+w");
  await input.pressSequentially("about");
  await expect(currentLine(page)).toContainText("% about");
});

test("typing never clears the prompt or changes the terminal geometry", async ({
  page,
}) => {
  const input = await terminal(page);
  const host = page.locator('[data-ready="true"]');
  const before = await host.boundingBox();
  const samples = page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const frames: string[] = [];
        const sample = () => {
          frames.push(document.querySelector(".xterm-rows")?.textContent ?? "");
          if (frames.length === 45) resolve(frames);
          else requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      }),
  );
  await input.pressSequentially("about", { delay: 35 });
  await input.press("ArrowLeft");
  await input.press("Backspace");
  await input.pressSequentially("u");
  await input.press("End");
  await expect(currentLine(page)).toContainText("% about");
  const frames = await samples;
  expect(frames.every((frame) => frame.includes("visitor@aaron ~ %"))).toBe(
    true,
  );
  expect(await host.boundingBox()).toEqual(before);
});

test("terminal has room to read output without moving the prompt layout", async ({
  page,
}) => {
  await terminal(page);
  const host = page.locator('[data-ready="true"]');
  const box = await host.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(352);
  if (test.info().project.name === "desktop")
    expect(box?.width).toBeGreaterThanOrEqual(850);
  await command(page, "help");
  await expect(screen(page)).not.toContainText(
    /Tab completes|Curious|A little|conversation|Things I’ve/,
  );
  if (test.info().project.name === "desktop") {
    await expect(screen(page)).toContainText("work");
    await expect(screen(page)).toContainText("resume");
  }
  expect(await host.boundingBox()).toEqual(box);
  await page.screenshot({
    path: `.impeccable/review/roomier-terminal-${test.info().project.name}.png`,
    fullPage: true,
  });
});

test("ambiguous Tab lists matches before selecting or cycling", async ({
  page,
}) => {
  const input = await terminal(page);
  const press = async (key: string) => {
    await input.press(key);
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  };
  await input.pressSequentially("c");
  await press("Tab");
  await expect(screen(page)).toContainText("contact");
  await expect(currentLine(page)).toHaveText(/% c\s*$/);
  for (const choice of [
    "cat",
    "cd",
    "chmod",
    "clear",
    "column",
    "comm",
    "command",
    "contact",
    "cp",
    "cut",
    "cat",
  ]) {
    await press("Tab");
    await expect(currentLine(page)).toHaveText(new RegExp(`% ${choice}\\s*$`));
  }
  await press("Shift+Tab");
  await expect(currentLine(page)).toHaveText(/% cut\s*$/);
});

test("page fits short viewports with a compact top inset", async ({ page }) => {
  await terminal(page);
  for (const [width, height] of [
    [1180, 700],
    [760, 600],
    [390, 700],
    [320, 568],
    [844, 390],
  ]) {
    await page.setViewportSize({ width: width!, height: height! });
    await expect
      .poll(() =>
        page.evaluate(() => ({
          fits:
            document.documentElement.scrollHeight <= innerHeight + 1 &&
            document.documentElement.scrollWidth <= innerWidth,
          corner: (() => {
            const button = document
              .querySelector("button")!
              .getBoundingClientRect();
            const icon = document
              .querySelector("button svg")!
              .getBoundingClientRect();
            return (
              button.width >= 44 &&
              button.height >= 44 &&
              Math.abs(innerWidth - button.right - 16) < 1 &&
              Math.abs(innerHeight - button.bottom - 16) < 1 &&
              Math.abs(button.x + button.width / 2 - icon.x - icon.width / 2) <
                1 &&
              Math.abs(
                button.y + button.height / 2 - icon.y - icon.height / 2,
              ) < 1 &&
              Math.abs(
                innerWidth -
                  icon.x -
                  icon.width / 2 -
                  (innerHeight - icon.y - icon.height / 2),
              ) < 1 &&
              document.querySelector(".xterm-screen")!.getBoundingClientRect()
                .bottom <= button.top
            );
          })(),
          top:
            document.querySelector("header")!.getBoundingClientRect().top <= 55,
        })),
      )
      .toEqual({ fits: true, corner: true, top: true });
  }
});

test("identity keeps changing after terminal output", async ({ page }) => {
  await page.clock.install();
  await terminal(page);
  await command(page, "contact");
  await expect(screen(page)).toContainText("contact@aaroncassar.com");
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 1000)),
  );
  const columns = page.locator("[data-identity-column]");
  const before = await columns.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("data-word")),
  );
  const changed = [false, false, false];
  for (let elapsed = 0; elapsed < 6500; elapsed += 500) {
    await page.clock.runFor(500);
    const words = await columns.evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-word")),
    );
    words.forEach((word, index) => {
      if (word !== before[index]) changed[index] = true;
    });
    expect(new Set(words).size).toBe(3);
  }
  expect(changed).toEqual([true, true, true]);
});

test("clear removes the submitted command and all earlier output", async ({
  page,
}) => {
  const input = await terminal(page);
  await command(page, "about");
  await expect(screen(page)).toContainText("System design. Product design.");
  await command(page, "clear");
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await expect(screen(page)).toHaveText(/^\s*visitor@aaron ~ %\s*$/);
  await input.pressSequentially("contact");
  await input.press("Enter");
  await expect(screen(page)).toContainText("contact@aaroncassar.com");
  await command(page, "work");
  await expect(screen(page)).toContainText("More on GitHub");
  await command(page, "work");
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await command(page, "clear");
  await expect(screen(page)).toHaveText(/^\s*visitor@aaron ~ %\s*$/);
  await expect(page.locator(".xterm-rows > div").first()).toHaveText(
    /^visitor@aaron ~ %\s*$/,
  );
  await page.locator('[data-ready="true"]').hover();
  await page.mouse.wheel(0, -1000);
  await expect(screen(page)).toHaveText(/^\s*visitor@aaron ~ %\s*$/);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await page.screenshot({
    path: `.impeccable/review/cleared-terminal-${test.info().project.name}.png`,
    fullPage: true,
  });
});

test("shell preserves files, cwd, variables and pipelines across submissions", async ({
  page,
}) => {
  const input = await terminal(page);
  await command(page, "pwd");
  await expect(screen(page)).toContainText("/home/visitor");
  await command(page, "mkdir lab && cd lab");
  await expect(currentLine(page)).toContainText("~/lab %");
  await command(page, "name=venus; echo $name > note.txt");
  await expect(currentLine(page)).toHaveText(/lab %\s*$/);
  await command(page, "echo mars >> note.txt");
  await expect(currentLine(page)).toHaveText(/lab %\s*$/);
  await command(page, "sort note.txt | head -1 | tr a-z A-Z");
  await expect(screen(page)).toContainText("MARS");
  await input.pressSequentially("cat no");
  await input.press("Tab");
  await expect(currentLine(page)).toContainText("cat note.txt");
  await input.press("Enter");
  await expect(screen(page)).toContainText(/venus\s*mars/);
  await command(page, "echo $name | tr a-z A-Z");
  await expect(screen(page)).toContainText("VENUS");
  await command(page, "cd ..");
  await expect(currentLine(page)).toContainText("~ %");
  await input.pressSequentially("cd pro");
  await input.press("Tab");
  await expect(currentLine(page)).toContainText("cd projects/");
  await input.press("Enter");
  await expect(currentLine(page)).toContainText("~/projects %");
  await command(page, "grep -i chat *.txt");
  await expect(screen(page)).toContainText("Proximity chat");
});
test("interrupting a running command preserves files and the next prompt", async ({
  page,
}) => {
  const input = await terminal(page);
  await command(page, "echo alive > /tmp/status");
  await expect(currentLine(page)).toHaveText(/~ %\s*$/);
  await command(page, "sleep 5");
  await page.waitForTimeout(250);
  await input.press("Control+c");
  await expect(screen(page)).toContainText("^C", { timeout: 2000 });
  await command(page, "cat /tmp/status | tr a-z A-Z");
  await expect(screen(page)).toContainText("ALIVE");
  await expect(screen(page)).not.toContainText("reset");
});
test("a keyboard-height viewport keeps a wrapped draft and the cursor in view", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const input = await terminal(page);
  await input.pressSequentially("echo welcome to a very small terminal");
  await page.setViewportSize({ width: 375, height: 335 });
  await expect(page.locator(".xterm-cursor")).toBeInViewport();
  await input.press("Enter");
  await expect(screen(page)).toContainText("welcome to a very small terminal");
  await expect(currentLine(page)).toHaveText(/~ %\s*$/);
  await expect(page.locator("button")).toBeInViewport();
  await page.setViewportSize({ width: 375, height: 800 });
  await expect(screen(page)).toContainText("welcome to a very small terminal");
});

test("interactive aliases, scripts, exit status and reverse search", async ({
  page,
}) => {
  const input = await terminal(page);
  await command(page, "alias greet='echo HELLO'");
  await expect(currentLine(page)).toHaveText(/~ %\s*$/);
  await command(page, "greet visitor");
  await expect(screen(page)).toContainText("HELLO visitor");
  await command(page, "false");
  await expect(currentLine(page)).toHaveText(/~ %\s*$/);
  await command(page, "echo status=$?");
  await expect(screen(page)).toContainText("status=1");
  await command(page, "echo 'echo scripted' > run.sh");
  await expect(currentLine(page)).toHaveText(/~ %\s*$/);
  await command(page, "bash run.sh | tr a-z A-Z");
  await expect(screen(page)).toContainText("SCRIPTED");
  await input.pressSequentially("greet");
  await input.press("Control+r");
  await expect(currentLine(page)).toContainText("% greet visitor");
  await input.press("Enter");
  await expect(currentLine(page)).toHaveText(/~ %\s*$/);
  await command(page, "history");
  await expect(screen(page)).toContainText("greet visitor");
});

test("unknown input hints at um without loading the model", async ({
  page,
}) => {
  const workers: string[] = [];
  page.on("worker", (worker) => workers.push(worker.url()));
  await terminal(page);
  await command(page, "help -a");
  await expect(screen(page)).toContainText("whoami");
  await expect(screen(page)).not.toContainText(/\bum\b/);
  for (const name of ["test", "aaron", "unlock-mind"]) {
    await command(page, name);
    await expect(screen(page)).toContainText(name + ": command not found");
    const rows = screen(page).locator(":scope > div");
    await expect
      .poll(async () =>
        (await rows.allTextContents()).map((line) => line.trimEnd()).join("\n"),
      )
      .toContain(
        "bash: " +
          name +
          ': command not found\nmind: locked\ntype "um" to release\nvisitor@aaron ~ %',
      );
  }
  expect(workers.every((url) => !url.includes("aaron.worker"))).toBe(true);
});

test("um streams plain text, keeps chat out of history and returns to the same shell", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "gpu", { value: {} }),
  );
  // Stub only the GPU worker so CI doesn't download hundreds of MB.
  await page.route("**/aaron.worker*.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: [
        "self.onmessage=({data})=>{",
        'if(data.kind==="load")postMessage({kind:"ready"});',
        'if(data.kind==="ask"){',
        'postMessage({kind:"text",value:"Your input was "});',
        'postMessage({kind:"text",value:data.question});',
        'postMessage({kind:"done"});',
        "}}",
      ].join("\n"),
    }),
  );
  const input = await terminal(page);
  await command(page, "cd projects");
  await expect(currentLine(page)).toContainText("~/projects %");
  await command(page, "um");
  await expect(currentLine(page)).toContainText("visitor >");
  await expect(screen(page)).not.toContainText(
    /releasing|█|Qwen3|Ask about Aaron|Type exit/,
  );
  await input.press("ArrowUp");
  await input.press("Control+r");
  const frames = await screen(page).evaluateHandle((rows) => {
    const seen = new Set<string>();
    const observer = new MutationObserver(() => {
      const reply = rows.textContent?.split("mind < ")[1]?.trim();
      if (reply) seen.add(reply);
    });
    observer.observe(rows, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    return { seen, observer };
  });
  await command(page, "cd ..");
  await expect(screen(page)).toContainText("mind < Your input was cd ..");
  const partial = await frames.evaluate(({ seen, observer }) => {
    observer.disconnect();
    return Array.from(seen).filter(
      (text) =>
        "Your input was cd ..".startsWith(text) &&
        text.length < "Your input was cd ..".length,
    );
  });
  expect(partial.length).toBeGreaterThan(1);
  await frames.dispose();
  await expect(currentLine(page)).toContainText("visitor >");
  await command(page, "exit");
  await expect(currentLine(page)).toContainText("~/projects %");
  expect(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("history") ?? "[]"),
    ),
  ).toEqual(["um", "cd projects"]);
  await command(page, "pwd");
  await expect(screen(page)).toContainText("/home/visitor/projects");
});

test("a cancelled um download releases the prompt", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "gpu", { value: {} }),
  );
  await page.route("**/aaron.worker*.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: 'self.onmessage=()=>postMessage({kind:"progress",percent:42})',
    }),
  );
  const input = await terminal(page);
  await command(page, "um");
  await expect(screen(page)).toContainText(
    "[" + " ".repeat(8) + "re" + " ".repeat(15) + "]",
  );
  await expect(screen(page)).not.toContainText(
    /checking GPU|loading|42%|q cancel/,
  );
  await expect(page.locator(".xterm-cursor")).toHaveCount(0);
  await input.press("q");
  await expect(screen(page)).toContainText("cancelled");
  await expect(currentLine(page)).toContainText("visitor@aaron ~ %");
});

test("um on a device without WebGPU leaves the terminal usable", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "gpu", { value: undefined }),
  );
  await terminal(page);
  await command(page, "um");
  await expect(screen(page)).toContainText("WebGPU unavailable");
  await command(page, "pwd");
  await expect(screen(page)).toContainText("/home/visitor");
});

test("mind starts a battle at the reply only after the last word lands", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "gpu", { value: {} }),
  );
  await page.route("**/aaron.worker*.js", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: [
        "self.onmessage = ({data})=>{",
        'if(data.kind==="load")postMessage({kind:"ready"});',
        'if(data.kind==="ask")postMessage({kind:"text",value:"the light "});',
        "}",
      ].join("\n"),
    }),
  );
  await terminal(page);
  await command(page, "um");
  await expect(currentLine(page)).toContainText("visitor >");
  await command(page, "switch the theme");
  const button = page.locator("#root button[data-battling]");
  await expect(screen(page)).toContainText("mind < the light");
  await expect(button).toHaveAttribute("data-battling", "false");
  const worker = page.workers().find((w) => w.url().includes("aaron.worker"));
  if (!worker) throw new Error("Missing model worker");
  await worker.evaluate(() => {
    self.postMessage({ kind: "text", value: "blinks." });
    self.postMessage({ kind: "done", theme: true });
  });
  await expect(button).toHaveAttribute("data-battling", "true");
  const reply = page
    .locator("#root .xterm-rows > div")
    .filter({ hasText: "mind < the light blinks." });
  await expect(reply).toBeVisible();
  const bounds = await reply.evaluate((row) => {
    const prefix = "mind < ".length;
    const length = prefix + "the light blinks.".length;
    const range = document.createRange();
    const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
    let offset = 0;
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const end = offset + (node.textContent?.length ?? 0);
      if (offset <= prefix && end > prefix)
        range.setStart(node, prefix - offset);
      if (end >= length) {
        range.setEnd(node, length - offset);
        break;
      }
      offset = end;
    }
    return range.getBoundingClientRect().toJSON();
  });
  expect(Number(await button.getAttribute("data-origin-x"))).toBeCloseTo(
    bounds.x + bounds.width / 2,
    0,
  );
  expect(Number(await button.getAttribute("data-origin-y"))).toBeCloseTo(
    bounds.y + bounds.height / 2,
    0,
  );
  await expect(currentLine(page)).toContainText("visitor >");
});
