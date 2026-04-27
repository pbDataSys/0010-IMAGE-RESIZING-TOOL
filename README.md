# Image Resizing Tool

A local web-based image optimisation tool that converts any uploaded image into **6 production-ready output files** — JPG + WebP at three responsive sizes — and generates a ready-to-paste `<picture>` HTML snippet.

Built with [Hono](https://hono.dev/), [Sharp](https://sharp.pixelplumbing.com/), and vanilla JavaScript. No cloud, no accounts, no build step.

---

## Features

- **Drag-and-drop upload** — or click to browse
- **6 outputs per image** — small, medium, and large in both `.jpg` and `.webp`
- **Aspect ratio preserved** — images scale down to fit, never stretch or crop
- **Responsive `<picture>` snippet** — copy/paste-ready HTML for modern responsive image delivery
- **File size reporting** — see exact dimensions and byte size for every output
- **10 MB upload limit** — accepts PNG, JPG, WebP, GIF, AVIF
- **Dark UI** — clean Zinc-themed interface

---

## Output Files

For a source file named `my-photo.jpg`, the tool generates:

| Variant | Max dimensions | JPG output        | WebP output        |
| ------- | -------------- | ----------------- | ------------------ |
| Small   | 320 × 320 px   | `my-photo_sm.jpg` | `my-photo_sm.webp` |
| Medium  | 768 × 768 px   | `my-photo_md.jpg` | `my-photo_md.webp` |
| Large   | 1920 × 1080 px | `my-photo_lg.jpg` | `my-photo_lg.webp` |

All outputs use quality **85%**. Filenames are automatically lowercased and hyphenated (e.g. `My Great Photo.JPG` → `my-great-photo_sm.jpg`).

---

## Tech Stack

| Layer            | Library                                                                                   |
| ---------------- | ----------------------------------------------------------------------------------------- |
| Server framework | [Hono](https://hono.dev/) v4 + [@hono/node-server](https://github.com/honojs/node-server) |
| Image processing | [Sharp](https://sharp.pixelplumbing.com/) v0.33                                           |
| File upload      | [Multer](https://github.com/expressjs/multer) v2                                          |
| Frontend         | Vanilla JS, HTML5, CSS3 (no build step)                                                   |
| Runtime          | Node.js (ES modules, v18+)                                                                |

---

## Prerequisites

- **Node.js v18 or later** — [download here](https://nodejs.org/)
- npm (included with Node.js)

---

## Installation

```bash
# 1. Clone the repository
git clone https://github.com/pbDataSys/0010-IMAGE-RESIZING-TOOL.git
cd 0010-IMAGE-RESIZING-TOOL

# 2. Install dependencies
npm install

# 3. Start the server
npm start
```

Then open **http://localhost:3000** in your browser.

---

## Usage

1. Open `http://localhost:3000`
2. Drag an image onto the upload zone, or click to browse
3. The tool processes your image and displays all 6 output files with their dimensions and file sizes
4. Copy the generated `<picture>` HTML snippet for use in your project
5. Click **Upload another image** to reset

---

## Generated `<picture>` Snippet

The tool auto-generates a responsive HTML snippet like this:

```html
<picture>
  <source srcset="my-photo_sm.webp" type="image/webp" media="(max-width: 320px)" />
  <source srcset="my-photo_sm.jpg" type="image/jpeg" media="(max-width: 320px)" />
  <source srcset="my-photo_md.webp" type="image/webp" media="(max-width: 768px)" />
  <source srcset="my-photo_md.jpg" type="image/jpeg" media="(max-width: 768px)" />
  <source srcset="my-photo_lg.webp" type="image/webp" />
  <source srcset="my-photo_lg.jpg" type="image/jpeg" />
  <img src="my-photo_lg.jpg" alt="" loading="lazy" />
</picture>
```

Paste this directly into your HTML. Browsers will pick the most appropriate source automatically.

---

## Development

```bash
# Start with auto-reload on file changes
npm run dev
```

---

## Configuration

| Variable | Default | Description                |
| -------- | ------- | -------------------------- |
| `PORT`   | `3000`  | Port the server listens on |

```bash
# Example: run on port 8080
PORT=8080 npm start
```

---

## API Reference

### `POST /upload`

Upload an image for processing.

- **Content-Type**: `multipart/form-data`
- **Field name**: `image`
- **Max file size**: 10 MB
- **Accepted types**: `image/*` (PNG, JPG, WebP, GIF, AVIF)

**Success response (200)**

```json
{
  "success": true,
  "original": "my-photo.jpg",
  "outputs": [
    { "variant": "small", "file": "my-photo_sm.jpg", "width": 320, "height": 240, "size": 12345 },
    { "variant": "small", "file": "my-photo_sm.webp", "width": 320, "height": 240, "size": 9876 },
    { "variant": "medium", "file": "my-photo_md.jpg", "width": 768, "height": 576, "size": 54321 },
    { "variant": "medium", "file": "my-photo_md.webp", "width": 768, "height": 576, "size": 43210 },
    { "variant": "large", "file": "my-photo_lg.jpg", "width": 1920, "height": 1440, "size": 98765 },
    { "variant": "large", "file": "my-photo_lg.webp", "width": 1920, "height": 1440, "size": 76543 }
  ]
}
```

**Error responses**

| Status | Meaning                      |
| ------ | ---------------------------- |
| 400    | No file provided             |
| 413    | File exceeds 10 MB limit     |
| 415    | File is not an image         |
| 500    | Server-side processing error |

---

### `GET /health`

Returns server status.

```json
{ "status": "ok" }
```

---

## Project Structure

```
.
├── server.js                 # App entry point — Hono setup, static serving, directory init
├── routes/
│   └── upload.js             # POST /upload — Multer middleware + route handler
├── services/
│   └── imageProcessor.js     # Sharp resize logic — generates all 6 output variants
├── utils/
│   └── namingStrategy.js     # Filename sanitisation and output path generation
├── public/
│   ├── index.html            # Single-page UI
│   └── core.css              # Zinc dark theme styles
├── uploads/                  # Uploaded originals (git-ignored, created at runtime)
├── output/                   # Processed output images (git-ignored, created at runtime)
└── package.json
```

---

## Notes

- The `uploads/` and `output/` directories are created automatically on first run and are git-ignored
- Uploading a file with the same name as an existing output will silently overwrite it
- Images are not automatically cleaned up — clear the `output/` folder periodically if running long-term

---

## Licence

MIT
