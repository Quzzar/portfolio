export type Project = { name: string; detail: string; url: string };

export const PROJECTS: readonly Project[] = [
  {
    name: "Wanderer’s Guide",
    detail: "A character builder for Pathfinder.",
    url: "https://wanderersguide.app/",
  },
  {
    name: "FantasyGen",
    detail: "AI-generated fantasy names.",
    url: "https://github.com/Quzzar/fantasy-gen",
  },
  {
    name: "TalesTerrain",
    detail: "Procedural terrain, one tile at a time.",
    url: "https://github.com/Quzzar/TalesTerrain",
  },
  {
    name: "Echolink",
    detail: "Proximity chat and radio-like communication for Minecraft.",
    url: "https://github.com/Quzzar/echolink",
  },
  {
    name: "FableBrain",
    detail: "An experiment in memory through AI-generated fables.",
    url: "https://github.com/Quzzar/fablebrain",
  },
  {
    name: "More on GitHub",
    detail: "",
    url: "https://github.com/Quzzar",
  },
];

export const ABOUT =
  "Aaron Cassar\nFounder, engineer, designer.\nSystem design. Product design.";
export const CONTACT =
  "contact@aaroncassar.com\nhttps://github.com/Quzzar\nhttps://www.linkedin.com/in/quzzar/";

export const WORDS = [
  "founder",
  "engineer",
  "designer",
  "builder",
  "creative",
  "maker",
  "adventurer",
  "artist",
  "explorer",
  "developer",
  "wright",
  "grembo",
  "apeiron",
  "nerd",
] as const;
