import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { extractText } from "unpdf";
import type { Plugin } from "vite";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { vanillaExtractPlugin } from "@vanilla-extract/vite-plugin";

// Extract the same public PDF at build time so visitors never load a PDF parser.
function resumeText(): Plugin {
  return {
    name: "portfolio-resume",
    resolveId(id) {
      if (id === "virtual:resume") return "\0virtual:resume";
    },
    async load(id) {
      if (id !== "\0virtual:resume") return;
      const file = resolve("public/resume/Resume.pdf");
      this.addWatchFile(file);
      const { text } = await extractText(new Uint8Array(await readFile(file)));
      if (!text.length || text.some((page) => !page.trim()))
        this.error("Missing résumé text");
      return "export default " + JSON.stringify(text.join("\n"));
    },
  };
}
export default defineConfig({
  worker: { plugins: () => [resumeText()] },
  optimizeDeps: { include: ["just-bash/browser", "@mlc-ai/web-llm"] },
  plugins: [resumeText(), react(), vanillaExtractPlugin()],
});
