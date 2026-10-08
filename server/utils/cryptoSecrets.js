import crypto from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const VERSION_PREFIX = "v2";

const getMasterKey = () => {
  const rawKey = process.env.APP_ENCRYPTION_KEY;
  if (!rawKey || Buffer.byteLength(rawKey, "utf8") < 32) {
    throw new Error("APP_ENCRYPTION_KEY must be configured with at least 32 bytes");
  }
  // Derive a deterministic 32-byte key using SHA-256
  return crypto.createHash("sha256").update(rawKey).digest();
};

/**
 * Encrypts a plaintext secret using AES-256-GCM with Authenticated Additional Data (AAD).
 * @param {string} plaintext - Sensitive text to encrypt.
 * @param {string} aadContext - Associated context (e.g. user_id or employee_id).
 * @returns {string} Versioned ciphertext string: v1:<iv_b64>:<ciphertext_b64>:<tag_b64>
 */
export const encryptSecret = (plaintext, aadContext = "") => {
  if (plaintext === null || plaintext === undefined || plaintext === "") {
    return plaintext;
  }
  const key = getMasterKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  if (aadContext) {
    cipher.setAAD(Buffer.from(String(aadContext), "utf8"));
  }

  const ciphertext = Buffer.concat([
    cipher.update(String(plaintext), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return `${VERSION_PREFIX}:${iv.toString("base64")}:${ciphertext.toString("base64")}:${tag.toString("base64")}`;
};

/**
 * Decrypts a versioned AES-256-GCM ciphertext string with AAD verification.
 * Supports transparent fallback for legacy plaintext during migration.
 * @param {string} encryptedString - Stored ciphertext or legacy plaintext.
 * @param {string} aadContext - Associated context (must match encryption AAD).
 * @returns {string} Plaintext string.
 */
export const decryptSecret = (encryptedString, aadContext = "") => {
  if (encryptedString === null || encryptedString === undefined || encryptedString === "") {
    return encryptedString;
  }

  const str = String(encryptedString);
  const version = str.split(":", 1)[0];
  if (version !== "v1" && version !== VERSION_PREFIX) {
    if (/^v\d+:/.test(str)) throw new Error("Unsupported encrypted secret version");
    // Unencrypted legacy fallback
    return str;
  }

  const parts = str.split(":");
  if (parts.length !== 4) {
    throw new Error("Invalid encrypted secret format");
  }

  const [storedVersion, ivB64, ciphertextB64, tagB64] = parts;
  const key = getMasterKey();
  const iv = Buffer.from(ivB64, "base64");
  const ciphertext = Buffer.from(ciphertextB64, "base64");
  const tag = Buffer.from(tagB64, "base64");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  if (aadContext) {
    decipher.setAAD(Buffer.from(String(aadContext), "utf8"));
  }
  decipher.setAuthTag(tag);

  try {
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch (error) {
    // v1 ciphertext was written both with and without AAD during transition.
    // Keep this compatibility path only for v1; every new v2 record is bound
    // to its row identity and fails closed on AAD mismatch.
    if (storedVersion !== "v1" || !aadContext) throw error;
    const legacyDecipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    legacyDecipher.setAuthTag(tag);
    return Buffer.concat([legacyDecipher.update(ciphertext), legacyDecipher.final()]).toString("utf8");
  }
};
