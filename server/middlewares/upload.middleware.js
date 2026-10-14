import multer from "multer";
import fs from "node:fs";
import path from "path";
import { hasValidImageSignature } from "../utils/imageSignature.js";
import ApiError from "../utils/ApiError.js";

const UPLOAD_BASE_DIR = process.env.UPLOAD_BASE_DIR || path.join(process.cwd(), "uploads");

// Memory storage (CSV/Excel imports)
export const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

// Disk storage (photos)
const uploadPath = path.join(UPLOAD_BASE_DIR, "visitor_photos");

if (!fs.existsSync(uploadPath)) {
  fs.mkdirSync(uploadPath, { recursive: true });
}

const diskStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const extension = {
      "image/jpeg": ".jpg",
      "image/png": ".png",
      "image/webp": ".webp",
    }[file.mimetype];
    cb(null, uniqueName + extension);
  },
});

export const diskUpload = multer({
  storage: diskStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = new Set(["image/jpeg", "image/png", "image/webp"]);
    if (!allowed.has(file.mimetype)) {
      const error = new Error("Visitor photos must be JPEG, PNG, or WebP images");
      error.statusCode = 400;
      cb(error);
      return;
    }
    cb(null, true);
  },
});

export const uploadVisitorPhoto = (req, res, next) => {
  diskUpload.single("visitor_photo")(req, res, (error) => {
    if (!error) return next();
    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === "LIMIT_FILE_SIZE";
      return next(new ApiError(tooLarge ? 413 : 400, tooLarge
        ? "Visitor photo must be 5 MB or smaller"
        : "Visitor photo upload is invalid"));
    }
    if (error.statusCode === 400) return next(new ApiError(400, error.message));
    return next(error);
  });
};

export const requireVisitorPhoto = (req, res, next) => {
  if (!req.file?.path) {
    return next(new ApiError(400, "A visitor photo is required to check in"));
  }
  return next();
};

export const validateVisitorPhotoSignature = async (req, res, next) => {
  if (!req.file?.path) return next();
  let handle;
  try {
    handle = await fs.promises.open(req.file.path, "r");
    const signature = Buffer.alloc(12);
    const { bytesRead } = await handle.read(signature, 0, signature.length, 0);
    if (!hasValidImageSignature(signature.subarray(0, bytesRead), req.file.mimetype)) {
      await fs.promises.unlink(req.file.path).catch(() => {});
      return next(new ApiError(400, "Uploaded visitor photo content is not a supported image"));
    }
    return next();
  } catch (error) {
    if (req.file?.path) await fs.promises.unlink(req.file.path).catch(() => {});
    return next(error);
  } finally {
    await handle?.close().catch(() => {});
  }
};
