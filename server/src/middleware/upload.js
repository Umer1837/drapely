import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { ValidationError } from '../errors/index.js';

export const PHOTO_RULE = 'Please upload a JPG or PNG image up to 10 MB.';
const PHOTO_TYPES = { 'image/jpeg': '.jpg', 'image/png': '.png' };

/** Checks the file's first bytes, so a renamed file cannot pass as an image. */
async function hasImageSignature(filePath) {
  const handle = await fs.open(filePath, 'r');
  try {
    const { buffer } = await handle.read(Buffer.alloc(8), 0, 8, 0);
    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isPng = buffer.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    return isJpeg || isPng;
  } finally {
    await handle.close();
  }
}

/**
 * FR-33: accepts one JPG or PNG photo of at most 10 MB in the "photo" field,
 * stored privately under a random name (never the user's file name).
 * Sets req.photo = { fileName, mimeType, size }.
 */
export function uploadPhoto({ photoDir, maxBytes }) {
  const upload = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, photoDir),
      filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${PHOTO_TYPES[file.mimetype] ?? '.bin'}`),
    }),
    limits: { fileSize: maxBytes, files: 1, fields: 5 },
    fileFilter: (_req, file, cb) => {
      if (PHOTO_TYPES[file.mimetype]) cb(null, true);
      else cb(new ValidationError(PHOTO_RULE, ['photo']));
    },
  }).single('photo');

  return (req, res, next) => {
    req.uploadSizeMessage = PHOTO_RULE;
    upload(req, res, async (error) => {
      if (error) return next(error);
      if (!req.file) return next(new ValidationError(PHOTO_RULE, ['photo']));
      try {
        if (!(await hasImageSignature(req.file.path))) {
          await fs.rm(req.file.path, { force: true });
          return next(new ValidationError(PHOTO_RULE, ['photo']));
        }
      } catch (checkError) {
        return next(checkError);
      }
      req.photo = { fileName: path.basename(req.file.path), mimeType: req.file.mimetype, size: req.file.size };
      return next();
    });
  };
}

/** SI-03: one JSON or CSV feed file (max 5 MB) in the "file" field, kept in memory. */
export function uploadFeed() {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 5 },
  }).single('file');

  return (req, res, next) => {
    req.uploadSizeMessage = 'Feed files can be at most 5 MB.';
    upload(req, res, (error) => {
      if (error) return next(error);
      if (!req.file) return next(new ValidationError('Please choose a JSON or CSV feed file.', ['file']));
      return next();
    });
  };
}
