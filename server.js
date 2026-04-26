import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import uploadRouter from "./routes/upload.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ── Ensure required directories exist on startup ────────────────────────────
fs.mkdirSync(path.join(__dirname, "uploads"), { recursive: true });
fs.mkdirSync(path.join(__dirname, "output"), { recursive: true });

// ── App ─────────────────────────────────────────────────────────────────────
const app = new Hono();

app.get("/health", (c) => c.json({ status: "ok" }));

app.route("/upload", uploadRouter);

// Serve processed output images so the browser can preview them.
app.use("/output/*", serveStatic({ root: "./" }));

// Serve the browser UI from public/
app.use("/*", serveStatic({ root: "./public" }));

// ── Start server ─────────────────────────────────────────────────────────────
const PORT = Number(process.env.PORT) || 3000;

serve({ fetch: app.fetch, port: PORT }, (info) => {
  console.log(`Image Resizer running  →  http://localhost:${info.port}`);
  console.log("Press Ctrl+C to stop.");
});
