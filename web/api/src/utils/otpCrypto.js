import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const OTP_BCRYPT_ROUNDS = 10; // lighter than the password's 12 — OTPs are short-lived and rate-limited

export function generateNumericOtp(length = 6) {
  const max = 10 ** length;
  const n = crypto.randomInt(0, max);
  return n.toString().padStart(length, '0');
}

export async function hashOtp(code) {
  return bcrypt.hash(code, OTP_BCRYPT_ROUNDS);
}

export async function verifyOtpHash(code, hash) {
  return bcrypt.compare(code, hash);
}
