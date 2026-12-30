import crypto from 'node:crypto';
import { Family } from '../../models/family.model.js';
import { FamilyMember } from '../../models/familyMember.model.js';
import { FamilyInvitation } from '../../models/familyInvitation.model.js';
import { User } from '../../models/user.model.js';
import { Wallet } from '../../models/wallet.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { recordAudit } from '../../utils/audit.js';
import {
  FAMILY_MEMBER_ROLE,
  FAMILY_MEMBER_STATUS,
  FAMILY_INVITATION_STATUS,
  FAMILY_INVITATION_TTL_HOURS,
} from '../../constants/finance.js';
import { DEFAULT_LIMITS, PRIMARY_CURRENCY } from '../../config/countryConfig.js';
import * as walletService from '../wallet/wallet.service.js';

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function serializeFamily(family) {
  return {
    id: family.id,
    masterUserId: String(family.masterUserId),
    name: family.name,
    status: family.status,
    maxAttachedAccounts: family.maxAttachedAccounts,
    sharedWalletId: family.sharedWalletId ? String(family.sharedWalletId) : null,
  };
}

function serializeMember(member) {
  return {
    userId: String(member.userId),
    role: member.role,
    status: member.status,
    sharedWalletPermissions: member.sharedWalletPermissions,
    limits: member.limits,
    restrictedTransactionTypes: member.restrictedTransactionTypes,
    joinedAt: member.joinedAt,
  };
}

export async function createFamily({ name }, ctx) {
  const existing = await FamilyMember.findOne({ userId: ctx.actor.sub, role: FAMILY_MEMBER_ROLE.MASTER, status: FAMILY_MEMBER_STATUS.ACTIVE });
  if (existing) throw ApiError.conflict('You are already a master account holder of a family', { familyId: existing.familyId });

  const family = await Family.create({ masterUserId: ctx.actor.sub, name: name || null, status: 'active' });
  await FamilyMember.create({
    familyId: family.id,
    userId: ctx.actor.sub,
    role: FAMILY_MEMBER_ROLE.MASTER,
    status: FAMILY_MEMBER_STATUS.ACTIVE,
    sharedWalletPermissions: ['view', 'initiate_transaction', 'approve_transaction'],
  });

  const sharedWallet = await walletService.createSharedWallet({ familyId: family.id, currency: PRIMARY_CURRENCY }, ctx);
  family.sharedWalletId = sharedWallet.id;
  await family.save();

  await recordAudit({
    actor: ctx.actor,
    action: 'family.created',
    entityType: 'Family',
    entityId: family.id,
    correlationId: ctx.correlationId,
    after: serializeFamily(family),
  });

  return serializeFamily(family);
}

export async function getMyFamily(userId) {
  const member = await FamilyMember.findOne({ userId, status: { $ne: FAMILY_MEMBER_STATUS.REMOVED } });
  if (!member) return null;
  const family = await Family.findById(member.familyId);
  if (!family) return null;
  return { family: serializeFamily(family), myMembership: serializeMember(member) };
}

export async function listMembers(familyId, actorUserId) {
  const requester = await FamilyMember.findOne({ familyId, userId: actorUserId, status: { $ne: FAMILY_MEMBER_STATUS.REMOVED } });
  if (!requester) throw ApiError.forbidden('You are not a member of this family');
  const members = await FamilyMember.find({ familyId, status: { $ne: FAMILY_MEMBER_STATUS.REMOVED } });
  // A family knows each other, so everyone in it sees the names.
  const people = await User.find({ _id: { $in: members.map((m) => m.userId) } });
  const names = new Map(people.map((p) => [String(p.id), p.legalName]));
  return members.map((m) => ({ ...serializeMember(m), name: names.get(String(m.userId)) ?? null }));
}

async function assertIsMaster(familyId, userId) {
  const family = await Family.findById(familyId);
  if (!family) throw ApiError.notFound('Family not found');
  if (String(family.masterUserId) !== String(userId)) {
    throw ApiError.forbidden('Only the master account holder can perform this action');
  }
  return family;
}

export async function createInvitation({ familyId, phone }, ctx) {
  const family = await assertIsMaster(familyId, ctx.actor.sub);

  const activeMemberCount = await FamilyMember.countDocuments({ familyId, status: FAMILY_MEMBER_STATUS.ACTIVE });
  if (activeMemberCount - 1 >= family.maxAttachedAccounts) {
    throw ApiError.conflict(`This family has reached its limit of ${family.maxAttachedAccounts} attached accounts`);
  }

  const invitedUser = await User.findOne({ phone });
  if (invitedUser) {
    const alreadyMember = await FamilyMember.findOne({ familyId, userId: invitedUser.id, status: { $ne: FAMILY_MEMBER_STATUS.REMOVED } });
    if (alreadyMember) throw ApiError.conflict('That phone number is already a member of this family');
  }

  const rawToken = crypto.randomBytes(24).toString('hex');
  const invitation = await FamilyInvitation.create({
    familyId,
    invitedByUserId: ctx.actor.sub,
    phone,
    role: FAMILY_MEMBER_ROLE.ATTACHED,
    tokenHash: hashToken(rawToken),
    status: FAMILY_INVITATION_STATUS.PENDING,
    expiresAt: new Date(Date.now() + FAMILY_INVITATION_TTL_HOURS * 60 * 60 * 1000),
  });

  await recordAudit({
    actor: ctx.actor,
    action: 'family.invitation.created',
    entityType: 'FamilyInvitation',
    entityId: invitation.id,
    correlationId: ctx.correlationId,
    after: { familyId, phone },
  });

  return {
    invitationId: invitation.id,
    phone,
    expiresAt: invitation.expiresAt,
    // Sandbox/dev convenience, mirroring the OTP dev-code pattern used
    // elsewhere in this MVP: in production this token is delivered to the
    // invitee by SMS, never returned in the API response.
    devToken: rawToken,
  };
}

export async function acceptInvitation({ token }, ctx) {
  const tokenHash = hashToken(token);
  const invitation = await FamilyInvitation.findOne({ tokenHash, status: FAMILY_INVITATION_STATUS.PENDING }).select('+tokenHash');
  if (!invitation) throw ApiError.badRequest('Invalid or already-used invitation token');
  if (invitation.expiresAt < new Date()) {
    invitation.status = FAMILY_INVITATION_STATUS.EXPIRED;
    await invitation.save();
    throw ApiError.badRequest('This invitation has expired');
  }

  const actingUser = await User.findById(ctx.actor.sub);
  if (!actingUser || actingUser.phone !== invitation.phone) {
    throw ApiError.forbidden('This invitation was not issued to your account');
  }

  const family = await Family.findById(invitation.familyId);
  if (!family || family.status !== 'active') throw ApiError.conflict('This family is no longer active');

  let member = await FamilyMember.findOne({ familyId: family.id, userId: actingUser.id });
  if (member && member.status === FAMILY_MEMBER_STATUS.ACTIVE) {
    throw ApiError.conflict('You are already a member of this family');
  }
  if (!member) {
    member = await FamilyMember.create({
      familyId: family.id,
      userId: actingUser.id,
      role: FAMILY_MEMBER_ROLE.ATTACHED,
      status: FAMILY_MEMBER_STATUS.ACTIVE,
      sharedWalletPermissions: ['view'],
      limits: [
        {
          currency: PRIMARY_CURRENCY,
          dailyLimitMinor: DEFAULT_LIMITS.defaultDailyLimitMinor[PRIMARY_CURRENCY]?.toString() ?? null,
          monthlyLimitMinor: DEFAULT_LIMITS.defaultMonthlyLimitMinor[PRIMARY_CURRENCY]?.toString() ?? null,
        },
      ],
    });
  } else {
    member.status = FAMILY_MEMBER_STATUS.ACTIVE;
    await member.save();
  }

  invitation.status = FAMILY_INVITATION_STATUS.ACCEPTED;
  invitation.acceptedByUserId = actingUser.id;
  invitation.respondedAt = new Date();
  await invitation.save();

  // The attached member also gets their own PRIVATE wallet in the family's
  // primary currency — this is the wallet the master never automatically
  // sees transactions for (see familyAuthorization.js's doc comment).
  let privateWallet = await Wallet.findOne({ ownerUserId: actingUser.id, currency: PRIMARY_CURRENCY, ownerType: 'user' });
  if (!privateWallet) {
    await walletService.createPersonalWallet({ userId: actingUser.id, currency: PRIMARY_CURRENCY }, ctx);
    privateWallet = await Wallet.findOne({ ownerUserId: actingUser.id, currency: PRIMARY_CURRENCY, ownerType: 'user' });
  }
  if (privateWallet && !privateWallet.familyId) {
    privateWallet.familyId = family.id;
    await privateWallet.save();
  }

  await recordAudit({
    actor: ctx.actor,
    action: 'family.invitation.accepted',
    entityType: 'FamilyMember',
    entityId: member.id,
    correlationId: ctx.correlationId,
    after: serializeMember(member),
  });

  return { family: serializeFamily(family), membership: serializeMember(member) };
}

export async function updateMember(familyId, targetUserId, patch, ctx) {
  await assertIsMaster(familyId, ctx.actor.sub);
  const member = await FamilyMember.findOne({ familyId, userId: targetUserId, status: { $ne: FAMILY_MEMBER_STATUS.REMOVED } });
  if (!member) throw ApiError.notFound('Family member not found');
  if (member.role === FAMILY_MEMBER_ROLE.MASTER) {
    throw ApiError.badRequest('Cannot modify the master account holder\u2019s own membership');
  }

  const before = serializeMember(member);
  if (patch.sharedWalletPermissions) member.sharedWalletPermissions = patch.sharedWalletPermissions;
  if (patch.limits) member.limits = patch.limits;
  if (patch.restrictedTransactionTypes) member.restrictedTransactionTypes = patch.restrictedTransactionTypes;
  if (patch.status) member.status = patch.status;
  await member.save();

  await recordAudit({
    actor: ctx.actor,
    action: 'family.member.updated',
    entityType: 'FamilyMember',
    entityId: member.id,
    correlationId: ctx.correlationId,
    before,
    after: serializeMember(member),
  });

  return serializeMember(member);
}

export async function removeMember(familyId, targetUserId, ctx) {
  await assertIsMaster(familyId, ctx.actor.sub);
  const member = await FamilyMember.findOne({ familyId, userId: targetUserId });
  if (!member) throw ApiError.notFound('Family member not found');
  if (member.role === FAMILY_MEMBER_ROLE.MASTER) throw ApiError.badRequest('Cannot remove the master account holder');

  const before = serializeMember(member);
  member.status = FAMILY_MEMBER_STATUS.REMOVED;
  member.removedAt = new Date();
  member.sharedWalletPermissions = [];
  await member.save();

  await recordAudit({
    actor: ctx.actor,
    action: 'family.member.removed',
    entityType: 'FamilyMember',
    entityId: member.id,
    correlationId: ctx.correlationId,
    before,
    after: serializeMember(member),
  });

  return serializeMember(member);
}

export default {
  createFamily,
  getMyFamily,
  listMembers,
  createInvitation,
  acceptInvitation,
  updateMember,
  removeMember,
};
