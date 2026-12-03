import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

const ENC_PREFIX = "enc:v1:";

function getAesKey(): Buffer {
  const secret =
    process.env.BANK_ENCRYPTION_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "mekisan-os-sensitive-aes-256-key";
  return createHash("sha256").update(secret).digest();
}

/** Encrypt any sensitive value (bank account, IFSC, ledger JSON) using AES-256-GCM. */
export function encryptSensitiveValue(value: string | null | undefined): string | null {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed) return null;
  if (trimmed.startsWith(ENC_PREFIX)) return trimmed;

  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(trimmed, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

/** Decrypt AES-256-GCM encrypted value stored in DB or server metadata. */
export function decryptSensitiveValue(value: string | null | undefined): string {
  if (!value || typeof value !== "string") return "";
  if (!value.startsWith(ENC_PREFIX)) return value.trim();

  try {
    const payload = value.slice(ENC_PREFIX.length);
    const [ivHex, tagHex, dataHex] = payload.split(":");
    if (!ivHex || !tagHex || !dataHex) return "";
    const iv = Buffer.from(ivHex, "hex");
    const tag = Buffer.from(tagHex, "hex");
    const encrypted = Buffer.from(dataHex, "hex");
    const decipher = createDecipheriv("aes-256-gcm", getAesKey(), iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString("utf8").trim();
  } catch {
    return "";
  }
}

export function maskBankAccountNumber(value: string | null | undefined): string {
  const plain = decryptSensitiveValue(value).replace(/\s+/g, "");
  if (!plain) return "";
  if (plain.length <= 4) return "••••";
  return `•••• ${plain.slice(-4)}`;
}

export function maskBankIfsc(value: string | null | undefined): string {
  const plain = decryptSensitiveValue(value).trim().toUpperCase();
  if (!plain) return "";
  if (plain.length <= 4) return "••••";
  return `${plain.slice(0, 4)}•••${plain.slice(-2)}`;
}
