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

// Disk storage (photos & documents)
const uploadPath = path.join(UPLOAD_BASE_DIR, "visitor_photos");
const documentsUploadPath = path.join(UPLOAD_BASE_DIR, "visitor_documents");

if (!fs.existsSync(uploadPath)) {
  fs.mkdirSync(uploadPath, { recursive: true });
}
if (!fs.existsSync(documentsUploadPath)) {
  fs.mkdirSync(documentsUploadPath, { recursive: true });
}

const diskStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, (file.fieldname === "id_document_photo" || file.fieldname === "id_document_file") ? documentsUploadPath : uploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const extension = {
      "image/jpeg": ".jpg",
      "image/png": ".png",
      "image/webp": ".webp",
      "application/pdf": ".pdf",
    }[file.mimetype] || ".jpg";
    cb(null, uniqueName + extension);
  },
});

export const diskUpload = multer({
  storage: diskStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
    if (!allowed.has(file.mimetype)) {
      const error = new Error("Uploaded files must be JPEG, PNG, WebP images, or PDF documents");
      error.statusCode = 400;
      cb(error);
      return;
    }
    cb(null, true);
  },
});

export const uploadVisitorPhoto = (req, res, next) => {
  diskUpload.fields([
    { name: "visitor_photo", maxCount: 1 },
    { name: "id_document_photo", maxCount: 1 },
    { name: "id_document_file", maxCount: 1 },
  ])(req, res, (error) => {
    if (!error) {
      if (req.files?.visitor_photo?.[0]) {
        req.file = req.files.visitor_photo[0];
      }
      const doc = req.files?.id_document_photo?.[0] || req.files?.id_document_file?.[0];
      if (doc) {
        req.idDocumentFile = doc;
      }
      return next();
    }
    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === "LIMIT_FILE_SIZE";
      return next(new ApiError(tooLarge ? 413 : 400, tooLarge
        ? "Uploaded file must be 5 MB or smaller"
        : "File upload is invalid"));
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
