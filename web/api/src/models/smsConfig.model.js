import mongoose from 'mongoose';
import { SMS_SIMULATION_MODE, SMS_DEFAULT_DELAY_MS } from '../constants/sms.js';

/**
 * Live-toggleable mock SMS gateway configuration — same pattern as
 * `ProviderConfig` for M07's mock payment providers. `gateway` is a fixed
 * singleton key (`'mock_sms_gateway'`) since this MVP wires up exactly one
 * SMS channel, not one config row per message type.
 */
const smsConfigSchema = new mongoose.Schema(
  {
    gateway: { type: String, required: true, unique: true, default: 'mock_sms_gateway' },
    mode: { type: String, enum: Object.values(SMS_SIMULATION_MODE), default: SMS_SIMULATION_MODE.SUCCESS },
    delayMs: { type: Number, default: SMS_DEFAULT_DELAY_MS },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);

export const SmsConfig = mongoose.models.SmsConfig || mongoose.model('SmsConfig', smsConfigSchema);
export default SmsConfig;
