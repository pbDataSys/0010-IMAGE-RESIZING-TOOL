import { Hono } from "hono";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import { processImage } from "../services/imageProcessor.js";
import { sanitizedOriginalName } from "../utils/namingStrategy.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const UPLOADS_DIR = path.join(__dirname, "..", "uploads");
const OUTPUT_DIR = path.join(__dirname, "..", "output");

// ── Multer configuration ────────────────────────────────────────────────────

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  // Save with the sanitised name so the master copy is clean from the start.
  filename: (_req, file, cb) => cb(null, sanitizedOriginalName(file.originalname)),
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      const err = new Error("Only image files are accepted.");
      err.status = 415;
      return cb(err);
    }
    cb(null, true);
  },
});

// ── Route ───────────────────────────────────────────────────────────────────

const router = new Hono();

router.post("/", async (c) => {
  // Access the raw Node.js request/response provided by @hono/node-server.
  const { incoming, outgoing } = c.env;

  // Run Multer as a promise so we stay in async/await land.
  let uploadErr = null;
  await new Promise((resolve) => {
    upload.single("image")(incoming, outgoing, (err) => {
      if (err) uploadErr = err;
      resolve();
    });
  });

  if (uploadErr) {
    // Multer file-size error → 413
    if (uploadErr.code === "LIMIT_FILE_SIZE") {
      return c.json({ success: false, error: "File exceeds the 10 MB limit." }, 413);
    }
    // Custom filter error (non-image) → 415; anything else → 400
    return c.json({ success: false, error: uploadErr.message }, uploadErr.status ?? 400);
  }

  const file = incoming.file;
  if (!file) {
    return c.json({ success: false, error: 'No "image" field found in the request.' }, 400);
  }

  try {
    const outputs = await processImage(file.path, OUTPUT_DIR, file.originalname);
    return c.json({ success: true, original: file.filename, outputs });
  } catch (err) {
    return c.json({ success: false, error: "Image processing failed: " + err.message }, 500);
  }
});

export default router;
