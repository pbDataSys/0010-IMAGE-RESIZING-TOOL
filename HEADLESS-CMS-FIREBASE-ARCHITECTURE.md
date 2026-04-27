# Headless CMS — Firebase Cloud Function Image Pipeline

Architecture reference for integrating Firebase Storage, Cloud Functions (Sharp),
and Firestore as the image pipeline backend for an 11ty static site.

---

## Overview

When a content editor uploads an image through the CMS admin UI, a Firebase
Cloud Function automatically processes it into 6 production-ready variants plus
a base64 LQIP (Low Quality Image Placeholder) for blur-up effects. All metadata
is written to Firestore. 11ty fetches that data at build time — no build-time
image processing required.

```
CMS Upload UI
     │
     ▼
Firebase Storage (original image)
     │  object.finalize trigger
     ▼
Cloud Function (Node.js + Sharp)
     ├─► Storage: 6 image variants (sm/md/lg × jpg/webp)
     └─► Firestore: metadata document (URLs, dimensions, sizes, LQIP base64)
                          │
                          ▼
               11ty _data/images.js  (fetched at build)
                          │
                          ▼
                    Static HTML output
```

---

## Prerequisites

- Firebase project with Blaze (pay-as-you-go) plan — required for Cloud Functions
- Firebase CLI: `npm install -g firebase-tools`
- Node.js 18+

---

## 1. Firebase Project Setup

```bash
firebase login
firebase init

# Select:
#   Functions (Node.js)
#   Storage
#   Firestore
```

In `firebase.json`, ensure Storage CORS is configured to allow your CMS domain:

```json
// storage.cors.json
[
  {
    "origin": ["https://your-cms-domain.com", "http://localhost:3000"],
    "method": ["GET"],
    "maxAgeSeconds": 3600
  }
]
```

Apply CORS config:

```bash
gcloud storage buckets update gs://YOUR_BUCKET_NAME --cors-file=storage.cors.json
```

---

## 2. Cloud Function — Image Processor

### Install dependencies

```bash
cd functions
npm install sharp @google-cloud/storage firebase-admin
```

> **Important:** Sharp in Cloud Functions requires the linux-x64 binary.
> Add this to `functions/package.json`:
>
> ```json
> "optionalDependencies": {
>   "@img/sharp-linux-x64": "*"
> }
> ```

### Function code

```js
// functions/src/processImage.js

import { onObjectFinalized } from "firebase-functions/v2/storage";
import { getStorage } from "firebase-admin/storage";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { initializeApp } from "firebase-admin/app";
import sharp from "sharp";
import path from "path";

initializeApp();

const VARIANTS = [
  { name: "small", suffix: "sm", maxWidth: 320, maxHeight: 320 },
  { name: "medium", suffix: "md", maxWidth: 768, maxHeight: 768 },
  { name: "large", suffix: "lg", maxWidth: 1920, maxHeight: 1080 },
];

const QUALITY = 85;

// Only trigger on uploads to the 'originals/' prefix
export const processUploadedImage = onObjectFinalized(
  { cpu: 2, memory: "1GiB", timeoutSeconds: 120 },
  async (event) => {
    const filePath = event.data.name; // e.g. originals/my-photo.jpg
    const contentType = event.data.contentType;

    // Ignore non-images and already-processed variants
    if (!contentType?.startsWith("image/")) return;
    if (!filePath.startsWith("originals/")) return;

    const bucket = getStorage().bucket(event.data.bucket);
    const db = getFirestore();

    // Download original into memory
    const [originalBuffer] = await bucket.file(filePath).download();

    const originalFilename = path.basename(filePath);
    const base = sanitizeBasename(originalFilename);

    // Build all 6 variant tasks + 1 LQIP task in parallel
    const variantTasks = VARIANTS.flatMap(({ name, suffix, maxWidth, maxHeight }) =>
      ["jpg", "webp"].map(async (format) => {
        const outputFilename = `${base}_${suffix}.${format}`;
        const outputPath = `processed/${outputFilename}`;

        const pipeline = sharp(originalBuffer).resize(maxWidth, maxHeight, { fit: "inside" });
        const formatted = format === "jpg" ? pipeline.jpeg({ quality: QUALITY }) : pipeline.webp({ quality: QUALITY });

        const { data: buffer, info } = await formatted.toBuffer({ resolveWithObject: true });

        const file = bucket.file(outputPath);
        await file.save(buffer, { contentType: `image/${format === "jpg" ? "jpeg" : "webp"}` });
        await file.makePublic();

        const publicUrl = `https://storage.googleapis.com/${event.data.bucket}/${outputPath}`;

        return {
          variant: name,
          format,
          file: outputFilename,
          url: publicUrl,
          width: info.width,
          height: info.height,
          size: info.size,
        };
      }),
    );

    // LQIP — tiny blurred JPEG returned as a base64 data URI
    const lqipTask = sharp(originalBuffer)
      .resize(20)
      .blur(10)
      .jpeg({ quality: 40 })
      .toBuffer()
      .then((buf) => `data:image/jpeg;base64,${buf.toString("base64")}`);

    const [outputs, placeholder] = await Promise.all([Promise.all(variantTasks), lqipTask]);

    // Write metadata document to Firestore
    const docId = base;
    await db.collection("images").doc(docId).set({
      original: originalFilename,
      placeholder, // base64 LQIP data URI
      outputs, // array of variant objects with public URLs
      processedAt: Timestamp.now(),
    });

    console.log(`Processed ${originalFilename} → ${outputs.length} variants + LQIP`);
  },
);

function sanitizeBasename(filename) {
  const lastDot = filename.lastIndexOf(".");
  const name = lastDot !== -1 ? filename.slice(0, lastDot) : filename;
  return name
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}
```

---

## 3. Firestore Document Structure

Each processed image creates a document at `images/{sanitized-basename}`:

```json
{
  "original": "my-photo.jpg",
  "placeholder": "data:image/jpeg;base64,/9j/4AAQ...",
  "processedAt": "2026-04-27T10:00:00Z",
  "outputs": [
    {
      "variant": "small",
      "format": "jpg",
      "file": "my-photo_sm.jpg",
      "url": "https://storage.googleapis.com/YOUR_BUCKET/processed/my-photo_sm.jpg",
      "width": 320,
      "height": 240,
      "size": 12345
    },
    {
      "variant": "small",
      "format": "webp",
      "file": "my-photo_sm.webp",
      "url": "https://storage.googleapis.com/YOUR_BUCKET/processed/my-photo_sm.webp",
      "width": 320,
      "height": 240,
      "size": 9876
    }
    // ... 4 more variants (medium jpg/webp, large jpg/webp)
  ]
}
```

### Recommended Firestore security rules

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Images collection: public read, no client writes (Cloud Functions only)
    match /images/{docId} {
      allow read: if true;
      allow write: if false;
    }
  }
}
```

---

## 4. 11ty Data File — Fetch from Firestore

```js
// _data/images.js

import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

// Service account key stored as an environment variable — never commit this to the repo
const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);

if (!getApps().length) {
  initializeApp({ credential: cert(serviceAccount) });
}

export default async function () {
  const db = getFirestore();
  const snapshot = await db.collection("images").orderBy("processedAt", "desc").get();

  const images = {};
  snapshot.forEach((doc) => {
    images[doc.id] = doc.data();
  });

  return images; // available in all templates as `images`
}
```

Store `FIREBASE_SERVICE_ACCOUNT` as an environment variable in your CI/CD platform
(Netlify, Vercel, GitHub Actions, etc.) — never commit the service account JSON to the repo.

---

## 5. 11ty Template Usage

```njk
{# Access a specific image by its sanitized basename #}
{% set img = images['my-photo'] %}

<picture>
  {%- for output in img.outputs %}
    {%- if output.format === 'webp' %}
  <source
    srcset="{{ output.url }}"
    type="image/webp"
    {%- if output.variant !== 'large' %} media="(max-width: {{ output.width }}px)"{% endif %}
  />
    {%- endif %}
  {%- endfor %}
  <img
    src="{{ img.outputs | selectattr('variant', 'equalto', 'large') | selectattr('format', 'equalto', 'jpg') | first | attr('url') }}"
    width="{{ img.outputs[0].width }}"
    height="{{ img.outputs[0].height }}"
    alt=""
    loading="lazy"
    style="background-image: url('{{ img.placeholder }}'); background-size: cover;"
    onload="this.classList.add('loaded')"
  />
</picture>
```

---

## 6. Blur-Up CSS

```css
img {
  transition: filter 0.4s ease;
  filter: blur(0);
}

img:not(.loaded) {
  /* The inline background-image (LQIP) shows through while the real image loads */
  filter: blur(8px);
}

img.loaded {
  filter: blur(0);
}
```

---

## 7. Storage Upload Path Convention

Upload originals to the `originals/` prefix to trigger the function:

```
originals/my-photo.jpg       ← triggers the Cloud Function
processed/my-photo_sm.jpg    ← written by the function (does NOT re-trigger)
processed/my-photo_sm.webp
processed/my-photo_md.jpg
processed/my-photo_md.webp
processed/my-photo_lg.jpg
processed/my-photo_lg.webp
```

The `originals/` prefix guard in the function prevents infinite trigger loops
when the function writes processed variants back into the same bucket.

---

## 8. Deployment

```bash
# Deploy functions only
firebase deploy --only functions

# Deploy everything (functions + rules + indexes)
firebase deploy
```

---

## 9. Environment Variables

| Variable                   | Where set          | Description                                                   |
| -------------------------- | ------------------ | ------------------------------------------------------------- |
| `FIREBASE_SERVICE_ACCOUNT` | CI/CD build server | JSON service account key (stringified)                        |
| _(none)_                   | Cloud Function     | Uses Application Default Credentials (ADC) — no config needed |

---

## 10. Cost Considerations

- **Cloud Functions:** free tier covers ~2M invocations/month
- **Storage:** $0.026/GB stored, $0.12/GB downloaded (egress to internet)
- **Firestore:** 50K document reads/day on free tier
- For a typical small CMS, total monthly cost is usually under $1

---

## Notes

- Images are processed **once on upload** — 11ty builds have zero image processing overhead
- Re-uploading a file with the same name silently overwrites the Firestore document and Storage variants
- The `placeholder` base64 string (~300–600 bytes) is stored inline in Firestore — no extra Storage read at build time
- Sharp in Cloud Functions Gen 2 (Node 18+) works reliably out of the box; Gen 1 required platform workarounds
- The `processImage` logic in this project's `services/imageProcessor.js` is a direct precursor to the Cloud Function above — the Sharp pipeline is identical
