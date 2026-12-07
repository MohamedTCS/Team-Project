import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import multer from "multer";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROFILE_UPLOADS_DIR = path.resolve(
  __dirname,
  "../../uploads/profiles"
);

fs.mkdirSync(PROFILE_UPLOADS_DIR, { recursive: true });

const ALLOWED_MIME_TYPES = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/gif": ".gif",
  "image/webp": ".webp",
};

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

export function matchesImageSignature(buffer, bytesRead) {
  if (!Buffer.isBuffer(buffer) || bytesRead < 3) return false;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return true;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytesRead >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return true;
  }

  // GIF: GIF87a or GIF89a
  if (bytesRead >= 6) {
    const gifHeader = buffer.subarray(0, 6).toString("ascii");
    if (gifHeader === "GIF87a" || gifHeader === "GIF89a") {
      return true;
    }
  }

  // WEBP: RIFF....WEBP
  if (
    bytesRead >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return true;
  }

  return false;
}

export async function validateUploadedImageFile(filePath) {
  let handle;
  try {
    handle = await fs.promises.open(filePath, "r");
    const buffer = Buffer.alloc(12);
    const { bytesRead } = await handle.read(buffer, 0, 12, 0);
    return matchesImageSignature(buffer, bytesRead);
  } finally {
    if (handle) {
      await handle.close().catch(() => {});
    }
  }
}

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    fs.mkdirSync(PROFILE_UPLOADS_DIR, { recursive: true });
    cb(null, PROFILE_UPLOADS_DIR);
  },
  filename(req, file, cb) {
    const ext = ALLOWED_MIME_TYPES[file.mimetype] || ".png";
    const userId = req.user?._id ? String(req.user._id) : "user";
    cb(null, `${userId}-${Date.now()}-${crypto.randomUUID()}${ext}`);
  },
});

function fileFilter(_req, file, cb) {
  if (!ALLOWED_MIME_TYPES[file.mimetype]) {
    const err = new Error(
      "Invalid file type. Only JPG, PNG, GIF, and WEBP images are allowed."
    );
    err.statusCode = 400;
    return cb(err);
  }
  return cb(null, true);
}

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter,
});

export function uploadProfileImage(req, res, next) {
  const singleUpload = upload.single("image");
  singleUpload(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res.status(400).json({
            status: "error",
            message: "Image size must not exceed 5MB.",
          });
        }
        return res.status(400).json({
          status: "error",
          message: err.message || "File upload failed.",
        });
      }

      return res.status(err.statusCode || 400).json({
        status: "error",
        message: err.message || "Invalid image upload.",
      });
    }

    if (!req.file) {
      return next();
    }

    try {
      const isValid = await validateUploadedImageFile(req.file.path);
      if (!isValid) {
        await fs.promises.unlink(req.file.path).catch(() => {});
        return res.status(400).json({
          status: "error",
          message:
            "Invalid image file content. Only valid JPEG, PNG, GIF, and WEBP images are allowed.",
        });
      }
      return next();
    } catch {
      await fs.promises.unlink(req.file.path).catch(() => {});
      return res.status(400).json({
        status: "error",
        message: "Unable to verify uploaded image file.",
      });
    }
  });
}
