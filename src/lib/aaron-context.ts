import resume from "virtual:resume";
import { ABOUT, CONTACT, PROJECTS, WORDS } from "./commands";

// Search only the published material. Ordinary dialogue shouldn't pull in a
// résumé bullet simply because the visitor used a word like "release".
const projects = PROJECTS.map((p) => [p.name, p.detail, p.url].join(" "));
const profile = [
  ABOUT,
  "Aaron describes himself as " + WORDS.join(", "),
  CONTACT,
  "Résumé: https://aaroncassar.com/resume/Resume.pdf",
  ...projects,
  ...resume.replace(/\n(?=[a-z])/g, " ").split("\n"),
];
const topics: [RegExp, string][] = [
  [
    /\b(stud(y|ied|ies)|degree|college|major|school|university|graduated?)\b/i,
    "education",
  ],
  [/\b(fun|sports|free time|hobby)\b/i, "hobbies"],
  [/\b(portfolio|projects?|built|created|made)\b/i, "pathfinder"],
  [/\b(contact|email|reach|get in touch)\b/i, "contact"],
];
const common = new Set(
  "what when where does that your this about have tell with from know there aaron cassar built made work works build".split(
    " ",
  ),
);
export function ground(question: string) {
  const query = question.toLowerCase();
  const project = PROJECTS.findIndex(
    (p) =>
      query.includes(p.name.toLowerCase().split("’")[0]!) ||
      (query.includes("pathfinder") && p.detail.includes("Pathfinder")),
  );
  if (project >= 0) return projects[project]!;
  const subject =
    /\b(aaron|cassar|he|his|him|portfolio|projects?|career|resume|résumé|contact|sellscale|vendora|angelai|flexsweep|walkashland|quzzar|education|hobbies)\b/i.test(
      question,
    );
  if (!subject) return "";
  const terms = new Set(
    query.match(/[a-z0-9]{4,}/g)?.filter((t) => !common.has(t)),
  );
  for (const [pattern, term] of topics)
    if (pattern.test(question)) terms.add(term);
  const matches = profile
    .map((fact) => ({
      fact,
      score: [...terms].filter((term) => fact.toLowerCase().includes(term))
        .length,
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);
  return matches.length
    ? matches
        .map((item) => item.fact)
        .join("\n")
        .slice(0, 380)
    : ABOUT;
}

export type ChatRequest = { kind: "load" } | { kind: "ask"; question: string };
export type ChatEvent =
  | { kind: "unavailable" | "ready" | "error" }
  | { kind: "done"; theme?: boolean }
  | { kind: "progress"; percent: number }
  | { kind: "text"; value: string };
