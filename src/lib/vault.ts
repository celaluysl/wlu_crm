import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Şifre kasası: şifreler veritabanına AES-256-GCM ile şifrelenmiş gider. Anahtar yalnızca sunucudadır
// (CREDENTIALS_KEY); veritabanında durmaz. Şifreli metin müşteriye bağlanır: başka müşterinin kaydına
// taşınan metin açılmaz.
function key() {
  const raw = process.env.CREDENTIALS_KEY;
  if (!raw) return null;
  const buffer = Buffer.from(raw, "base64");
  return buffer.length === 32 ? buffer : null;
}

export function vaultEnabled() {
  return key() !== null;
}

export function encryptSecret(plain: string, clientId: string) {
  const k = key();
  if (!k) throw new Error("Kasa anahtarı tanımlı değil.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", k, iv);
  cipher.setAAD(Buffer.from(clientId));
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `v1:${iv.toString("base64")}:${cipher.getAuthTag().toString("base64")}:${body.toString("base64")}`;
}

// Açılamazsa (anahtar değişmiş ya da metin bozulmuş) null döner.
export function decryptSecret(value: string, clientId: string) {
  const k = key();
  const [version, iv, tag, body] = value.split(":");
  if (!k || version !== "v1" || !iv || !tag || body === undefined) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", k, Buffer.from(iv, "base64"));
    decipher.setAAD(Buffer.from(clientId));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(body, "base64")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
