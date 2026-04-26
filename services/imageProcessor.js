import sharp from "sharp";
import path from "path";
import { generateOutputFilenames } from "../utils/namingStrategy.js";

const VARIANTS = [
  { name: "small", maxWidth: 320, maxHeight: 320 },
  { name: "medium", maxWidth: 768, maxHeight: 768 },
  { name: "large", maxWidth: 1920, maxHeight: 1080 },
];

/**
 * Generate 6 output files (jpg + webp at 3 sizes) from the given input image.
 * All conversions run in parallel via Promise.all.
 * Existing files with the same name are silently overwritten.
 *
 * @param {string} inputPath      - Absolute path to the source image.
 * @param {string} outputDir      - Directory to write output files into.
 * @param {string} originalName   - Original filename (used to derive output names).
 * @returns {Promise<Array>}      - Array of { variant, file, width, height } objects.
 */
export async function processImage(inputPath, outputDir, originalName) {
  const filenames = generateOutputFilenames(originalName);

  const tasks = VARIANTS.flatMap(({ name, maxWidth, maxHeight }) =>
    ["jpg", "webp"].map((format) => {
      const outputFile = filenames[name][format];
      const outputPath = path.join(outputDir, outputFile);

      const pipeline = sharp(inputPath).resize(maxWidth, maxHeight, { fit: "inside" });

      const formatted = format === "jpg" ? pipeline.jpeg({ quality: 85 }) : pipeline.webp({ quality: 85 });

      return formatted.toFile(outputPath).then((info) => ({
        variant: name,
        file: outputFile,
        width: info.width,
        height: info.height,
        size: info.size,
      }));
    }),
  );

  return Promise.all(tasks);
}
