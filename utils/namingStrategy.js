/**
 * Sanitise the base name of a filename:
 *   lowercase → spaces to hyphens → strip anything not alphanumeric/hyphen
 */
export function sanitizeBasename(originalName) {
  const lastDot = originalName.lastIndexOf(".");
  const nameWithoutExt = lastDot !== -1 ? originalName.slice(0, lastDot) : originalName;
  return nameWithoutExt
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}

/**
 * Returns the full sanitised filename, preserving the original extension.
 * e.g. "My Photo.JPG" → "my-photo.jpg"
 */
export function sanitizedOriginalName(originalName) {
  const lastDot = originalName.lastIndexOf(".");
  const ext = lastDot !== -1 ? originalName.slice(lastDot).toLowerCase() : "";
  return sanitizeBasename(originalName) + ext;
}

/**
 * Returns an object mapping variant names to their jpg/webp output filenames.
 * e.g. { small: { jpg: 'my-photo_sm.jpg', webp: 'my-photo_sm.webp' }, … }
 */
export function generateOutputFilenames(originalName) {
  const base = sanitizeBasename(originalName);
  return {
    small: { jpg: base + "_sm.jpg", webp: base + "_sm.webp" },
    medium: { jpg: base + "_md.jpg", webp: base + "_md.webp" },
    large: { jpg: base + "_lg.jpg", webp: base + "_lg.webp" },
  };
}
