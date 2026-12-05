import "server-only";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// Müşteri portalı şifreleri. Şifre saklanmaz; scrypt özeti saklanır: scrypt$N(log2)$r$p$tuz$özet.
export const PORTAL_COOKIE = "wlu_portal";
export const PORTAL_SESSION_SECONDS = 7 * 24 * 60 * 60;
export const PORTAL_PASSWORD_MIN = 10;

const LOG_N = 15;
const R = 8;
const P = 1;
const KEY_LENGTH = 32;

function derive(password: string, salt: Buffer, logN: number, r: number, p: number, length: number) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, length, { N: 2 ** logN, r, p, maxmem: 256 * 2 ** logN * r }, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, LOG_N, R, P, KEY_LENGTH);
  return ["scrypt", LOG_N, R, P, salt.toString("base64"), key.toString("base64")].join("$");
}

// Özet yoksa da (bilinmeyen kullanıcı adı) aynı iş yapılır; yanıt süresi kullanıcı adının varlığını ele vermesin.
const DUMMY = ["scrypt", LOG_N, R, P, Buffer.alloc(16).toString("base64"), Buffer.alloc(KEY_LENGTH).toString("base64")].join("$");

export async function verifyPassword(password: string, stored: string | null) {
  const [scheme, logN, r, p, salt, hash] = (stored ?? DUMMY).split("$");
  const params = [Number(logN), Number(r), Number(p)];
  if (scheme !== "scrypt" || !salt || !hash || params.some((n) => !Number.isInteger(n) || n < 1) || params[0] > 18) return false;
  const expected = Buffer.from(hash, "base64");
  const actual = await derive(password, Buffer.from(salt, "base64"), params[0], params[1], params[2], expected.length || KEY_LENGTH);
  return stored !== null && expected.length === actual.length && timingSafeEqual(expected, actual);
}
