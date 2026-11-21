// Validates and normalises uploaded images with sharp.
//   * The real file content decides the type (JPEG, PNG or WebP) — not the file name or the browser's claim.
//   * Huge pixel counts are refused before decoding (protects the Pi's memory).
//   * Rotated upright from EXIF, resized, re-encoded as WebP; all metadata (EXIF, GPS location) is dropped.
import sharp from 'sharp';
import { HttpError } from '../http/errors.js';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);
const MAX_INPUT_PIXELS = 40_000_000; // ~ 8000 × 5000

export type ImageKind = 'avatar' | 'cover';
const SIZES: Record<ImageKind, { width: number; height: number }> = {
  avatar: { width: 256, height: 256 },
  cover: { width: 500, height: 750 }, // 2:3 like a poster
};

const unsupported = () => new HttpError(415, 'Please upload a JPEG, PNG or WebP image', 'UNSUPPORTED_IMAGE');

export async function processImage(input: Buffer, kind: ImageKind): Promise<Buffer> {
  let format: string | undefined;
  try {
    format = (await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).metadata()).format;
  } catch {
    throw unsupported(); // not an image at all, or too many pixels
  }
  if (!format || !ALLOWED_FORMATS.has(format)) throw unsupported();

  const { width, height } = SIZES[kind];
  try {
    return await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, animated: false })
      .rotate() // apply EXIF orientation before the metadata is dropped
      .resize(width, height, { fit: 'cover', position: 'attention' })
      .webp({ quality: 82 })
      .toBuffer(); // sharp writes no metadata unless asked to
  } catch {
    throw unsupported(); // e.g. a truncated / corrupt file
  }
}
