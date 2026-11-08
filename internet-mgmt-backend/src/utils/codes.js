import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

// No 0/O/1/I/L to avoid mix-ups when customers type codes on a phone
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function randomCode(length = 8, prefix = '') {
  let out = '';
  for (let i = 0; i < length; i++) out += ALPHABET[randomInt(ALPHABET.length)];
  return prefix + out;
}

export const randomRef = () => randomBytes(16).toString('hex');

export function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}
