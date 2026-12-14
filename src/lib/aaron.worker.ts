import {
  CreateMLCEngine,
  prebuiltAppConfig,
  type MLCEngine,
} from "@mlc-ai/web-llm";
import { ground, type ChatRequest, type ChatEvent } from "./aaron-context";

const send = (event: ChatEvent) => self.postMessage(event);
let engine: MLCEngine | undefined;
const history: { question: string; reply: string; hints: string }[] = [];

const voice =
  "Your name is Mind. You are a voice in this terminal, the keeper of knowledge about Aaron Cassar. You choose what to share. Short sentences. A little vague. Listen and reply without offering help or guidance.";
const greeting =
  /^(?:hi|hey|hello|yo|hi there|hey there|hello there|howdy)[.!?\s]*$/i;

// These are the space-prefixed tokens from the pinned Qwen3 vocabulary.
// Discourage stock service language without prescribing any reply.
const voiceBias = {
  1492: -6, // help
  7789: -6, // assist
  12994: -6, // assistance
  13137: -8, // helper
  17847: -8, // assistant
  21388: -8, // Assistant
  28844: -8, // assists
  45827: -8, // assisting
  4108: -5, // virtual
};
const themeIntent =
  /^(?:theme|(?:dark|light) mode|lights? (?:on|off|out))[.?!]*$|\b(?:change|flip|toggle|switch|invert|swap|reverse|turn|make|go|set|dim)\b.{0,38}\b(?:themes?|lights?|dark(?:er|ness)?|bright(?:er)?|lighter|night mode|day mode)\b/i;

async function respond(
  question: string,
  change: boolean,
  hints: string,
  followUp: boolean,
  retry = false,
) {
  if (!engine) throw new Error("Model is not loaded");
  const previous = history.at(-1);
  const casualHello = greeting.test(question);
  const instructions = [voice];
  if (followUp && previous && !retry)
    instructions.push(
      "Previously the visitor asked: " +
        previous.question +
        "\nYour answer was: " +
        previous.reply,
    );
  if (hints)
    instructions.push(
      "Public information about Aaron. Stick to what you know.\n" + hints,
    );
  if (change) instructions.push("You are changing the theme now.");
  if (retry)
    instructions.push("Give a short answer without repeating the question.");
  const stream = await engine.chat.completions.create({
    messages: [
      { role: "system", content: instructions.join("\n") },
      {
        role: "user",
        content: casualHello
          ? question
          : change
            ? "Describe the changing light in a few words."
            : (hints
                ? "Give a concise, accurate answer to this question:\n"
                : "Speak as Mind. Just a few words:\n") + question,
      },
    ],
    stream: true,
    temperature: 0.46,
    max_tokens: 48,
    logit_bias: voiceBias,
    repetition_penalty: 1.09,
    extra_body: { enable_thinking: false },
  });
  // Hold only ambiguous prefixes. Once a character is sent it cannot be edited
  // or retried, so strip Qwen's optional reasoning header before the first delta.
  let raw = "",
    sent = "";
  const likelyEcho = /^(?:what|where|how|when|who|why)\b/;
  const echoes = [
    ...(casualHello ? [] : [question.toLowerCase()]),
    ...history.flatMap((m) => [m.question.toLowerCase(), m.reply]),
  ];
  for await (const chunk of stream) {
    const token = chunk.choices[0]?.delta.content;
    if (!token) continue;
    raw += token;
    if (
      !sent &&
      ("<think>".startsWith(raw.trimStart()) ||
        (raw.trimStart().startsWith("<think>") && !raw.includes("</think>")))
    )
      continue;
    const line = distill(raw, question);
    if (
      !sent &&
      (line.length < 5 ||
        echoes.some((previous) => previous.startsWith(line)) ||
        (!retry && hints && likelyEcho.test(line)))
    )
      continue;
    if (line.startsWith(sent) && line.length > sent.length) {
      send({ kind: "text", value: line.slice(sent.length) });
      sent = line;
    }
  }
  if (sent) return sent;
  const short = distill(raw, retry && !casualHello ? "" : question);
  if (
    !short ||
    (!retry &&
      (echoes.includes(short) ||
        (hints && likelyEcho.test(short) && short.endsWith("?")))) ||
    short.includes("<think>")
  )
    return "";
  send({ kind: "text", value: short });
  return short;
}

function distill(raw: string, question: string) {
  const line =
    raw
      .replace(/^\s*<think>[\s\S]*?<\/think>/, "")
      .replace(/\[\[.*?(?:\]\]|$)/g, "")
      .replace(/[*_\x60"]/g, "")
      .trim()
      .split("\n")[0]
      ?.replace(/^mind\s*[:<]\s*/i, "")
      .toLowerCase() ?? "";
  if (greeting.test(question))
    return (
      line.match(/^(?:hey|hello|hi|yo|howdy)\b(?: there)?[.!?]?/i)?.[0] ??
      line.match(/^[^,;:—.!?]+[.!?]?/)?.[0]?.trim() ??
      ""
    );
  const answer =
    /[?!.]$/.test(question) && line.startsWith(question.toLowerCase())
      ? line.slice(question.length)
      : line;
  const clean = answer.replace(/^[—,:; -]+/, "").trim();
  // End on a complete thought before the model adds a second, unrelated tangent.
  return clean.match(/^.+?[.!?](?=\s)/)?.[0] ?? clean;
}

async function ask(question: string) {
  const allowed = !/\b(?:never|don['’]?t|do not|stop|avoid)\b/i.test(question);
  const requested = allowed && themeIntent.test(question);
  const followUp =
    /\b(that|it|them|there|those|this|more|why|how so|mean|him|again|else|they|earlier|remember)\b/i.test(
      question,
    ) || /^(yes|no|and|but|how|when|where)\b/i.test(question);
  const hints =
    ground(question) ||
    (followUp && !/\byou(r|rself)?\b/i.test(question)
      ? (history.at(-1)?.hints ?? "")
      : "");
  const reply =
    (await respond(question, requested, hints, followUp)) ||
    (await respond(question, requested, hints, followUp, true));
  if (!reply) {
    send({ kind: "done" });
    return;
  }
  // The only action available to the character is the same reversible theme battle.
  const change =
    allowed &&
    (requested ||
      /\b(?:lights out|let there be light|night falls|darkness falls|the lights? (?:go|goes) out)[.!…]*$/.test(
        reply,
      ));
  history.push({ question, reply, hints });
  if (history.length > 3) history.shift();
  send({ kind: "done", theme: change });
}

async function handle(request: ChatRequest) {
  switch (request.kind) {
    case "load": {
      const adapter = await navigator.gpu?.requestAdapter();
      if (!adapter || adapter.info?.isFallbackAdapter) {
        send({ kind: "unavailable" });
        return;
      }
      const type = adapter.features.has("shader-f16") ? "f16" : "f32";
      const base = prebuiltAppConfig.model_list.find(
        (entry) => entry.model_id === "Qwen3-0.6B-q4" + type + "_1-MLC",
      );
      if (!base) throw new Error("Missing Qwen3 GPU library");
      const model = "Qwen3-0.6B-heretic-q4" + type;
      const url = new URL(
        "/mind/c3d06ae7-v1/resolve/" + type + "/",
        location.origin,
      );
      let last = -1;
      engine = await CreateMLCEngine(model, {
        appConfig: {
          model_list: [{ ...base, model_id: model, model: url.href }],
        },
        initProgressCallback: ({ progress }) => {
          const percent = Math.min(99, Math.floor(progress * 100));
          if (percent > last) {
            last = percent;
            send({ kind: "progress", percent });
          }
        },
      });
      send({ kind: "ready" });
      break;
    }
    case "ask":
      await ask(request.question);
      break;
  }
}
self.addEventListener("message", (event: MessageEvent<ChatRequest>) => {
  void handle(event.data).catch((error) => {
    console.error("Local AI failed", error);
    send({ kind: "error" });
  });
});
