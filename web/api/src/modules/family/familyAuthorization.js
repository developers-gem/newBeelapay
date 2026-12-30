import { Family } from '../../models/family.model.js';
import { FamilyMember } from '../../models/familyMember.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { FAMILY_MEMBER_ROLE, FAMILY_MEMBER_STATUS } from '../../constants/finance.js';

/**
 * The single place that decides whether a user may act on a family's
 * SHARED wallet, and at what permission level. This module is never
 * consulted for access to a private attached-account wallet — there is no
 * function here that grants that, by design, which is how
 * "the master account holder must be able to manage permitted shared-wallet
 * activities without automatically gaining access to private
 * attached-account transactions" is actually enforced: the capability to
 * reach a private wallet's ledger account simply does not exist on this
 * path (wallet.service.js's assertCanViewWallet only ever checks
 * `ownerUserId === actor` for a private USER-owned wallet).
 */
export async function assertFamilyMembership(familyId, userId, { requirePermission = null } = {}) {
  const member = await FamilyMember.findOne({ familyId, userId, status: FAMILY_MEMBER_STATUS.ACTIVE });
  if (!member) throw ApiError.forbidden('You are not an active member of this family');

  if (member.role === FAMILY_MEMBER_ROLE.MASTER) {
    // The master manages the shared wallet's permitted activities by
    // definition — full access to the SHARED wallet only, never to an
    // attached member's private wallet (that path doesn't exist here).
    return member;
  }

  if (requirePermission && !member.sharedWalletPermissions.includes(requirePermission)) {
    throw ApiError.forbidden(`You do not have "${requirePermission}" permission on the family's shared wallet`);
  }
  return member;
}

export async function listAccessibleSharedWalletIds(userId) {
  const memberships = await FamilyMember.find({ userId, status: FAMILY_MEMBER_STATUS.ACTIVE }).select('familyId');
  const familyIds = memberships.map((m) => m.familyId);
  if (!familyIds.length) return [];
  const families = await Family.find({ _id: { $in: familyIds }, sharedWalletId: { $ne: null } }).select('sharedWalletId');
  return families.map((f) => f.sharedWalletId).filter(Boolean);
}

export default { assertFamilyMembership, listAccessibleSharedWalletIds };
