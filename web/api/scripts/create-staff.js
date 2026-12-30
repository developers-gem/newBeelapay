#!/usr/bin/env node
/**
 * For use on the server, when nobody can sign in to the administration area to do this:
 *
 *   node scripts/create-staff.js --phone +211900000001 --name "Your Name"   creates a super admin
 *   node scripts/create-staff.js --phone +211900000001 --reset-password     gives a staff member a new password
 *
 * --role gives a different role. For a phone number that already has an account, the role is added to it.
 * Passwords are random and printed once.
 */
import crypto from 'node:crypto';
import { parseArgs } from 'node:util';
import { staffCreateRequestSchema } from '@beelapay/api-contracts/schemas';
import { connectMongo, disconnectMongo } from '../src/config/db.js';
import { ADMIN_PORTAL_ROLES, ROLES } from '../src/constants/roles.js';
import { User } from '../src/models/user.model.js';
import { createStaff, resetStaffPassword, setStaffRoles } from '../src/modules/admin/staff.service.js';

const { values } = parseArgs({
  options: {
    phone: { type: 'string' },
    name: { type: 'string' },
    role: { type: 'string', default: ROLES.SUPER_ADMIN },
    'reset-password': { type: 'boolean', default: false },
  },
});

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!ADMIN_PORTAL_ROLES.includes(values.role)) fail(`--role must be one of: ${ADMIN_PORTAL_ROLES.join(', ')}`);

const details = staffCreateRequestSchema.safeParse({ phone: values.phone, legalName: values.name ?? 'BeelaPay staff', roles: [values.role] });
if (!details.success) fail(`Check --phone and --name: ${details.error.issues.map((i) => i.message).join('; ')}`);

await connectMongo();
await User.init(); // the unique phone index must exist before the first account does

const ctx = { correlationId: crypto.randomUUID() };
const { phone } = details.data;
const showPassword = (password) => `Password: ${password}\nIt is not shown again.`;
let message;
try {
  const existing = await User.findOne({ phone });
  if (values['reset-password']) {
    if (!existing) fail('Nobody has an account with that phone number.');
    message = `New password for ${phone}. ${showPassword((await resetStaffPassword(existing.id, ctx)).password)}`;
  } else if (existing) {
    const current = existing.roles.filter((r) => ADMIN_PORTAL_ROLES.includes(r));
    await setStaffRoles(existing.id, [...new Set([...current, values.role])], ctx);
    message = `Gave ${phone} the role ${values.role}. Their password has not changed.`;
  } else {
    message = `Created ${phone} with the role ${values.role}. ${showPassword((await createStaff(details.data, ctx)).password)}`;
  }
} catch (err) {
  fail(err.message);
}
await disconnectMongo();
console.log(`\n${message}\n`);
