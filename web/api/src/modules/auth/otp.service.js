import { Otp } from '../../models/otp.model.js';
import { generateNumericOtp, hashOtp, verifyOtpHash } from '../../utils/otpCrypto.js';
import { otpAllowedInResponse } from '../../services/notifications/smsAdapter.js';
import { sendOtpSms } from '../../services/sms/smsNotificationService.js';
import { sendEmail } from '../../services/notifications/emailAdapter.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';

/**
 * OTP issuance + verification, shared by registration, login (optional
 * second factor / passwordless), password reset and PIN reset flows — see
 * brief items 3 and 8, and the security requirement "OTP expiry and
 * attempt limits".
 */
export async function requestOtp({ userId, channel, destination, purpose, newAccount = false }) {
  // Resend cooldown: checked in application code (rather than relying on a
  // query-level $gt filter) so this works identically whether Otp is backed
  // by a real MongoDB or the in-memory test fake.
  const latest = await Otp.findOne({ userId, purpose, consumed: false }).sort({ createdAt: -1 });
  if (latest && Date.now() - new Date(latest.createdAt).getTime() < env.OTP_RESEND_COOLDOWN_SECONDS * 1000) {
    throw ApiError.badRequest(
      `Please wait before requesting another code (cooldown: ${env.OTP_RESEND_COOLDOWN_SECONDS}s).`,
    );
  }

  const code = generateNumericOtp(6);
  const codeHash = await hashOtp(code);
  const expiresAt = new Date(Date.now() + env.OTP_TTL_SECONDS * 1000);

  await Otp.create({
    userId,
    channel,
    destination,
    purpose,
    codeHash,
    expiresAt,
    attempts: 0,
    maxAttempts: env.OTP_MAX_ATTEMPTS,
    consumed: false,
  });

  if (channel === 'phone') {
    await sendOtpSms({ userId, to: destination, code, ttlMinutes: Math.round(env.OTP_TTL_SECONDS / 60) });
  } else {
    await sendEmail({ to: destination, subject: 'Your BeelaPay verification code', body: code });
  }

  // Showing a code for an account already in use would let anyone sign in to it,
  // so a demo server only does it while a new customer is signing up.
  const demoSignup = env.SHOW_SIGNUP_CODES === 'true' && newAccount && purpose === 'registration';
  return { sent: true, devCode: otpAllowedInResponse() || demoSignup ? code : undefined };
}

export async function verifyOtp({ userId, purpose, code }) {
  const otp = await Otp.findOne({ userId, purpose, consumed: false })
    .select('+codeHash')
    .sort({ createdAt: -1 });

  if (!otp) {
    throw ApiError.badRequest('No pending verification code for this request. Request a new one.');
  }

  if (new Date(otp.expiresAt) < new Date()) {
    throw ApiError.badRequest('Verification code has expired. Request a new one.');
  }

  if (otp.attempts >= otp.maxAttempts) {
    throw ApiError.badRequest('Too many incorrect attempts. Request a new code.');
  }

  const valid = await verifyOtpHash(code, otp.codeHash);

  if (!valid) {
    otp.attempts += 1;
    await otp.save();
    throw ApiError.badRequest('Incorrect verification code.');
  }

  otp.consumed = true;
  await otp.save();
  return true;
}

export default { requestOtp, verifyOtp };
