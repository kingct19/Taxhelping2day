import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from "crypto";

type EncryptionKey = { id: string; key: Buffer };

const keyCache = new Map<string, EncryptionKey>();
const versionPrefix = "k1";

function deriveKey(secret: string): EncryptionKey {
  const cached = keyCache.get(secret);
  if (cached) return cached;
  const key = scryptSync(secret, "taxhelping2day", 32);
  const derived = { id: createHash("sha256").update(key).digest("hex").slice(0, 8), key };
  keyCache.set(secret, derived);
  return derived;
}

function currentKey(): EncryptionKey {
  const secret = process.env.APP_ENCRYPTION_KEY;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("APP_ENCRYPTION_KEY is required in production.");
  }
  return deriveKey(secret || "taxhelping2day-dev-key");
}

function knownKeys(): EncryptionKey[] {
  const previous = process.env.APP_ENCRYPTION_KEY_PREVIOUS;
  return previous ? [currentKey(), deriveKey(previous)] : [currentKey()];
}

export function encryptText(plain: string): string {
  const { id, key } = currentKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${versionPrefix}:${id}:${Buffer.concat([iv, tag, encrypted]).toString("base64")}`;
}

function decryptWith(key: Buffer, body: string): string {
  const buffer = Buffer.from(body, "base64");
  const iv = buffer.subarray(0, 12);
  const tag = buffer.subarray(12, 28);
  const encrypted = buffer.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

export function decryptText(payload: string): string {
  const [version, id, body] = payload.split(":");
  if (version === versionPrefix && id && body) {
    const match = knownKeys().find((candidate) => candidate.id === id);
    if (!match) throw new Error("This value was encrypted with a key that is no longer configured.");
    return decryptWith(match.key, body);
  }
  let failure: unknown = null;
  for (const candidate of knownKeys()) {
    try {
      return decryptWith(candidate.key, payload);
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}

export function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export function last4(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.slice(-4);
}
