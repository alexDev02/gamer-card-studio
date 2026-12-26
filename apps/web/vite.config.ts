import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const page = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

/** Cloudflare Pages ajoute le « / » final ; ceci reproduit le comportement en dev. */
const cleanUrls: Plugin = {
  name: "clean-urls",
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      req.url = req.url?.replace(/^\/(decks\/studio-a|score|merci)(?=\?|$)/, "/$1/");
      next();
    });
  },
};

export default defineConfig({
  appType: "mpa",
  plugins: [cleanUrls],
  resolve: { dedupe: ["zod"] },
  server: { fs: { allow: ["../.."] }, proxy: { "/api": "http://127.0.0.1:8787" } },
  build: { rollupOptions: { input: {
    home: page("index.html"), studio: page("decks/studio-a/index.html"),
    score: page("score/index.html"), merci: page("merci/index.html"),
  } } },
});
