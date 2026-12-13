import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';

// Where photo files are saved: /app/uploads in Docker (a volume, see compose.yaml).
export const UPLOAD_DIR = path.resolve('uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Photos for the demo listings in database/seed.sql. They're part of the code (see
// demo-photos/CREDITS.md), so they're served from here instead of the uploads volume.
export const DEMO_PHOTO_DIR = path.resolve('demo-photos');

export const MAX_PHOTOS_PER_LISTING = 5;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

// The only file types we accept, and the file extension we save each one with.
const EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    // We pick the file name ourselves: a random ID plus the right extension.
    // Never use the name the browser sends. It could be "../../src/app.ts",
    // which would try to save outside the uploads folder.
    filename: (req, file, callback) => {
      callback(null, randomUUID() + EXTENSIONS[file.mimetype]);
    },
  }),
  limits: { fileSize: MAX_PHOTO_BYTES, files: 1 },
  // Runs before saving. Calling back with an error rejects the file.
  fileFilter: (req, file, callback) => {
    if (EXTENSIONS[file.mimetype]) {
      callback(null, true);
    } else {
      callback(new Error('Photos must be JPEG, PNG, or WebP images'));
    }
  },
});

// Middleware: saves one file from the form field "photo" and puts its details in req.file.
// Multer reports problems through a callback, so we turn them into 400 replies here.
export function receivePhoto(req: Request, res: Response, next: NextFunction) {
  upload.single('photo')(req, res, (error) => {
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({ error: 'Photos must be 5 MB or smaller' });
      return;
    }
    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Choose a photo to upload' });
      return;
    }
    next();
  });
}

// Remove a photo file from disk. force: true means "no error if it's already gone".
export async function deletePhotoFile(filename: string) {
  // path.basename keeps only the file name, so this can never delete outside UPLOAD_DIR.
  await fs.promises.rm(path.join(UPLOAD_DIR, path.basename(filename)), { force: true });
}
