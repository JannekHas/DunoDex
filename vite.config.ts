import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import basicSsl from "@vitejs/plugin-basic-ssl";
import { type Plugin, defineConfig } from "vite";
import { createApi } from "./server/api.ts";
import { openDatabase } from "./server/db.ts";
import { Friends } from "./server/friends.ts";
import { Game } from "./server/game.ts";
import { Operator } from "./server/operator.ts";
import { varietyList } from "./server/varieties.ts";

/**
 * Hängt den Server-Teil an den Entwicklungsserver, damit sich alles ohne den Root-Server ausprobieren lässt.
 * Hier gibt es keine Google-Anmeldung, alles gehört einem festen Konto. Nur für das eigene WLAN gedacht.
 */
function localServer(): Plugin {
  return {
    name: "dunodex-server",
    apply: "serve",
    configureServer(vite) {
      if (process.env.VITEST) return;
      mkdirSync("data", { recursive: true });
      const db = openDatabase(process.env.DUNODEX_DB ?? resolve("data/dunodex.db"));
      const game = new Game(db, varietyList(resolve("server/sorten.json")));
      game.ensureUser("local", "Jannek");
      const api = createApi(game, new Friends(db), new Operator(db), () => "local");
      vite.middlewares.use("/api", (req, res) => void api(req, res));
    },
  };
}

/** Schreibt dist/worker.js mit der Liste aller App-Dateien. Ändert sich eine davon, ist es eine neue Fassung. */
function offlineWorker(): Plugin {
  return {
    name: "dunodex-worker",
    apply: "build",
    closeBundle() {
      const files = readdirSync("dist", { recursive: true, withFileTypes: true })
        .filter((file) => file.isFile() && !/\.woff$|^icon-|^vorschau|^worker\.js$/.test(file.name))
        .map((file) => resolve(file.parentPath, file.name).slice(resolve("dist").length + 1).replaceAll("\\", "/"))
        .sort();
      if (!files.includes("index.html")) throw new Error("dist/index.html fehlt.");
      const source = readFileSync("src/worker.js", "utf8");
      const version = createHash("sha256").update(source);
      for (const file of files) version.update(file).update(readFileSync(`dist/${file}`));
      // Die Seite wird samt Sicherheitsregeln gespeichert. Ändern sich die, muss sie neu geladen werden.
      version.update(readFileSync("server/deploy/Caddyfile"));
      const list = files.map((file) => (file === "index.html" ? "./" : `./${file}`));
      const code = source.replace("__VERSION__", version.digest("hex").slice(0, 12)).replace("__FILES__", JSON.stringify(list));
      writeFileSync("dist/worker.js", code);
    },
  };
}

/** Name und Adresse für die Datenschutzseite. Sie stehen absichtlich nicht im öffentlichen Code. */
function operator(): string[] {
  const file = "privat/betreiber.json";
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : ["Name", "Straße und Hausnummer", "PLZ und Ort"];
}

// "npm run handy" startet mit HTTPS (selbst signiert), weil Handys die Kamera
// sonst nicht freigeben. base "./" erlaubt das Hosten in jedem Unterordner.
export default defineConfig(({ mode }) => ({
  base: "./",
  define: { __OPERATOR__: JSON.stringify(operator()) },
  plugins: [localServer(), offlineWorker(), ...(mode === "handy" ? [basicSsl()] : [])],
  server: {
    watch: { ignored: ["**/data/**"] },
    // Die Datenbank darf niemand über den Browser herunterladen.
    fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/data/**"] },
  },
}));
