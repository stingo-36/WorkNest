// Copies Excalidraw's fonts into public/excalidraw/fonts (2026-12-18), so the Whiteboard
// draws with WorkNest's own files instead of a CDN. Runs on every install (postinstall),
// so the copy always matches the installed version; the folder is git-ignored.
// Xiaolai (Chinese/Japanese/Korean, 12 MB) is left out: Excalidraw fetches it from its
// CDN only when such text is drawn.
import { cpSync, existsSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const app = join(dirname(fileURLToPath(import.meta.url)), "..");
const from = join(app, "node_modules/@excalidraw/excalidraw/dist/prod/fonts");
const to = join(app, "public/excalidraw/fonts");

if (!existsSync(from)) {
  console.warn("copy-excalidraw-assets: @excalidraw/excalidraw is not installed; skipped");
} else {
  rmSync(to, { recursive: true, force: true });
  for (const family of readdirSync(from)) {
    if (family === "Xiaolai") continue;
    cpSync(join(from, family), join(to, family), { recursive: true });
  }
  console.log("copy-excalidraw-assets: fonts copied to public/excalidraw/fonts");
}
