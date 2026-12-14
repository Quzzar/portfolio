import { dark, light } from "../styles/theme.css";
import { territorySurface } from "../styles/home.css";
import type { Theme } from "../atoms/theme";

/** A visual-only live mirror. The real page continues to own every interaction. */
export function createTerritorySurface(source: HTMLElement, theme: Theme) {
  const copies = new WeakMap<Node, Node>();
  function copy(node: Node): Node {
    if (node instanceof HTMLStyleElement || node instanceof HTMLScriptElement)
      return document.createComment("visual-only");
    const clone = node.cloneNode(false);
    copies.set(node, clone);
    if (clone instanceof Element) clone.removeAttribute("id");

    for (const child of node.childNodes) clone.appendChild(copy(child));
    return clone;
  }
  const page = copy(source);
  if (!(page instanceof HTMLElement))
    throw new Error("Theme surface unavailable");
  const overlay = document.createElement("div");
  overlay.className = territorySurface;
  overlay.dataset["territoryCopy"] = "";
  overlay.setAttribute("aria-hidden", "true");
  overlay.inert = true;
  overlay.appendChild(page);
  page.classList.remove(light, dark);
  page.classList.add(theme === "dark" ? dark : light);
  page.dataset["theme"] = theme;
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      const target = copies.get(record.target);
      if (!target) continue;
      if (record.type === "characterData")
        target.nodeValue = record.target.nodeValue;
      else if (
        record.type === "attributes" &&
        record.target instanceof Element &&
        target instanceof Element &&
        record.attributeName &&
        record.attributeName !== "id"
      ) {
        const value = record.target.getAttribute(record.attributeName);
        if (value === null) target.removeAttribute(record.attributeName);
        else target.setAttribute(record.attributeName, value);
      } else if (record.type === "childList") {
        for (const removed of record.removedNodes) {
          const old = copies.get(removed);
          if (old?.parentNode === target) target.removeChild(old);
        }
        for (const added of record.addedNodes) {
          const next = record.nextSibling
            ? copies.get(record.nextSibling)
            : null;
          target.insertBefore(
            copy(added),
            next?.parentNode === target ? next : null,
          );
        }
      }
    }
  });
  observer.observe(source, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
  });
  const scroll = (event: Event) => {
    if (!(event.target instanceof HTMLElement)) return;
    const clone = copies.get(event.target);
    if (clone instanceof HTMLElement) {
      clone.scrollTop = event.target.scrollTop;
      clone.scrollLeft = event.target.scrollLeft;
    }
  };
  source.addEventListener("scroll", scroll, true);
  document.body.appendChild(overlay);
  for (const original of [source, ...source.querySelectorAll("*")]) {
    const clone = copies.get(original);
    if (clone instanceof Element) {
      clone.scrollTop = original.scrollTop;
      clone.scrollLeft = original.scrollLeft;
    }
  }
  // The cursor may already be halfway through a blink when the liquid edge starts.
  const cursor = source.querySelector(".xterm-cursor");
  const cursorCopy = cursor && copies.get(cursor);
  const blink = cursor?.getAnimations()[0];
  const mirrorBlink =
    cursorCopy instanceof Element && cursorCopy.getAnimations()[0];
  if (blink && mirrorBlink && blink.startTime !== null)
    mirrorBlink.startTime = blink.startTime;
  const button = source.querySelector("button");
  const buttonCopy = button && copies.get(button);
  return {
    draw(clip: string): void {
      overlay.style.clipPath = clip;
      if (button && buttonCopy instanceof HTMLElement)
        buttonCopy.toggleAttribute(
          "data-territory-focus",
          button.matches(":focus-visible"),
        );
    },
    dispose(): void {
      observer.disconnect();
      source.removeEventListener("scroll", scroll, true);
      overlay.remove();
    },
  };
}
