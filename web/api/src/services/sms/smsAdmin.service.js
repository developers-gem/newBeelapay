import { SmsConfig } from '../../models/smsConfig.model.js';
import { SmsMessage } from '../../models/smsMessage.model.js';
import { recordAudit } from '../../utils/audit.js';

const CONFIG_KEY = 'mock_sms_gateway';

/** Admin SMS gateway monitoring (Module M09) — same shape as M07's payment-provider monitoring dashboard (constants/sms.js's SMS_SIMULATION_MODE mirrors PROVIDER_SIMULATION_MODE). */
export async function getConfig() {
  let config = await SmsConfig.findOne({ gateway: CONFIG_KEY });
  if (!config) {
    config = await SmsConfig.create({ gateway: CONFIG_KEY, mode: 'success', delayMs: 150, updatedBy: null });
  }
  return { gateway: config.gateway, mode: config.mode, delayMs: config.delayMs, updatedAt: config.updatedAt };
}

export async function setConfig({ mode, delayMs }, ctx) {
  let config = await SmsConfig.findOne({ gateway: CONFIG_KEY });
  if (!config) {
    config = await SmsConfig.create({ gateway: CONFIG_KEY, mode, delayMs: delayMs ?? 150, updatedBy: ctx.actor.sub });
  } else {
    config.mode = mode;
    if (delayMs !== undefined) config.delayMs = delayMs;
    config.updatedBy = ctx.actor.sub;
    await config.save();
  }

  await recordAudit({
    actor: ctx.actor,
    action: 'sms.config_updated',
    entityType: 'SmsConfig',
    entityId: config.id,
    correlationId: ctx.correlationId,
    after: { mode: config.mode, delayMs: config.delayMs },
  });
  return { gateway: config.gateway, mode: config.mode, delayMs: config.delayMs, updatedAt: config.updatedAt };
}

export async function listMessages({ to, type, status, limit = 50 } = {}) {
  const filter = {};
  if (to) filter.to = to;
  if (type) filter.type = type;
  if (status) filter.status = status;
  const messages = await SmsMessage.find(filter);
  return messages
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, Number(limit) || 50)
    .map((m) => ({
      id: m.id,
      to: m.to,
      type: m.type,
      body: m.body,
      status: m.status,
      simulationMode: m.simulationMode,
      queuedAt: m.queuedAt,
      sentAt: m.sentAt,
      deliveredAt: m.deliveredAt,
      failedAt: m.failedAt,
      failureReason: m.failureReason,
      createdAt: m.createdAt,
    }));
}

export default { getConfig, setConfig, listMessages };
