import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppShell } from '../../components/AppShell.jsx';
import { Button } from '../../components/Button.jsx';
import { PageHeader } from '../../components/PageHeader.jsx';
import { Badge } from '../../components/Badge.jsx';
import { SkeletonCardGrid } from '../../components/Skeleton.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import {
  fetchMyFamily,
  createFamily,
  fetchFamilyMembers,
  createInvitation,
  acceptInvitation,
  updateMember,
  removeMember,
} from './family.api.js';

const PERMISSIONS = [
  { value: 'view', label: 'View shared wallet' },
  { value: 'initiate_transaction', label: 'Initiate transfers' },
  { value: 'approve_transaction', label: 'Approve transfers' },
];

function MemberPermissionsEditor({ familyId, member, onChanged }) {
  const [permissions, setPermissions] = useState(member.sharedWalletPermissions || []);
  const update = useMutation({
    mutationFn: (patch) => updateMember(familyId, member.userId, patch),
    onSuccess: onChanged,
  });
  const remove = useMutation({
    mutationFn: () => removeMember(familyId, member.userId),
    onSuccess: onChanged,
  });

  const togglePermission = (value) => {
    setPermissions((prev) => (prev.includes(value) ? prev.filter((p) => p !== value) : [...prev, value]));
  };

  return (
    <div className="flex flex-col gap-2 border-t border-ink-100 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-pill bg-brand-900 text-xs font-semibold text-mint" aria-hidden="true">
            {(member.name || member.userId || '?').slice(0, 2).toUpperCase()}
          </span>
          <span className="font-medium text-ink-900">{member.name || member.userId}</span>
          <Badge status={member.status} />
          <span className="badge-neutral badge capitalize">{member.role}</span>
        </div>
        {member.role !== 'master' && (
          <Button variant="danger" size="sm" onClick={() => remove.mutate()} loading={remove.isPending}>
            Remove
          </Button>
        )}
      </div>
      {member.role !== 'master' && (
        <div className="flex flex-wrap items-center gap-4">
          {PERMISSIONS.map((perm) => (
            <label key={perm.value} className="flex items-center gap-2 text-sm text-ink-700">
              <input
                type="checkbox"
                checked={permissions.includes(perm.value)}
                onChange={() => togglePermission(perm.value)}
              />
              {perm.label}
            </label>
          ))}
          <Button
            variant="secondary"
            onClick={() => update.mutate({ sharedWalletPermissions: permissions })}
            loading={update.isPending}
          >
            Save permissions
          </Button>
          <Button
            variant="secondary"
            onClick={() => update.mutate({ status: member.status === 'active' ? 'suspended' : 'active' })}
          >
            {member.status === 'active' ? 'Suspend' : 'Reactivate'}
          </Button>
        </div>
      )}
    </div>
  );
}

export function FamilyPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [familyName, setFamilyName] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [inviteToken, setInviteToken] = useState(null);
  const [acceptToken, setAcceptToken] = useState('');

  const { data: myFamily, isLoading } = useQuery({ queryKey: ['my-family'], queryFn: fetchMyFamily });

  const create = useMutation({
    mutationFn: () => createFamily(familyName || undefined),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-family'] }),
  });

  const { data: members } = useQuery({
    queryKey: ['family-members', myFamily?.family?.id],
    queryFn: () => fetchFamilyMembers(myFamily.family.id),
    enabled: Boolean(myFamily?.family?.id),
  });

  const invite = useMutation({
    mutationFn: () => createInvitation(myFamily.family.id, invitePhone),
    onSuccess: (result) => {
      setInviteToken(result.devToken);
      setInvitePhone('');
    },
  });

  const accept = useMutation({
    mutationFn: () => acceptInvitation(acceptToken),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-family'] });
      queryClient.invalidateQueries({ queryKey: ['wallets'] });
      setAcceptToken('');
    },
  });

  const isMaster = myFamily?.myMembership?.role === 'master';

  if (isLoading) {
    return (
      <AppShell>
        <PageHeader title="Family accounts" description="The family lead runs the shared wallet and sets the limits." />
        <div className="mt-6">
          <SkeletonCardGrid count={1} />
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <PageHeader
        title="Family accounts"
        description="The family lead runs the shared wallet and sets the limits. Everyone’s own wallet stays private."
      />

      {!myFamily && (
        <div className="section-card mt-6">
          <h2 className="text-lg font-semibold text-brand-900">Start a family</h2>
          <form
            className="mt-4 flex gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              create.mutate();
            }}
          >
            <input
              className="input-field"
              placeholder="Family name (optional)"
              value={familyName}
              onChange={(e) => setFamilyName(e.target.value)}
            />
            <Button type="submit" loading={create.isPending}>
              Create family (becomes master)
            </Button>
          </form>

          <div className="mt-8 border-t border-ink-100 pt-6">
            <h2 className="text-lg font-semibold text-brand-900">Accept an invitation</h2>
            <form
              className="mt-4 flex gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                accept.mutate();
              }}
            >
              <input
                className="input-field"
                placeholder="Invitation token"
                value={acceptToken}
                onChange={(e) => setAcceptToken(e.target.value)}
              />
              <Button type="submit" loading={accept.isPending}>
                Accept
              </Button>
            </form>
            {accept.isError && (
              <p className="mt-2 text-sm text-danger">
                {accept.error?.response?.data?.error?.message || 'Could not accept invitation'}
              </p>
            )}
          </div>
        </div>
      )}

      {myFamily && (
        <div className="section-card mt-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-brand-900">{myFamily.family.name || 'Your family'}</h2>
            <Link className="btn-secondary" to={`/wallet/${myFamily.family.sharedWalletId}`}>
              View shared wallet
            </Link>
          </div>
          <p className="mt-1 text-sm text-ink-500">
            Your role: <span className="badge-neutral badge capitalize">{myFamily.myMembership.role}</span>
          </p>

          {isMaster && (
            <div className="mt-6 border-t border-ink-100 pt-6">
              <h3 className="font-semibold text-ink-900">Invite an attached account</h3>
              <form
                className="mt-3 flex gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  invite.mutate();
                }}
              >
                <input
                  className="input-field"
                  placeholder="Phone number"
                  value={invitePhone}
                  onChange={(e) => setInvitePhone(e.target.value)}
                  required
                />
                <Button type="submit" loading={invite.isPending}>
                  Send invitation
                </Button>
              </form>
              {inviteToken && (
                <p className="mt-2 text-sm text-ink-700">
                  Sandbox invitation token (sent by SMS in production): <code className="figure">{inviteToken}</code>
                </p>
              )}
            </div>
          )}

          <div className="mt-6 border-t border-ink-100 pt-2">
            <h3 className="font-semibold text-ink-900">Members</h3>
            {members?.map((member) =>
              isMaster || member.userId === user?.id ? (
                <MemberPermissionsEditor
                  key={member.userId}
                  familyId={myFamily.family.id}
                  member={member}
                  onChanged={() => queryClient.invalidateQueries({ queryKey: ['family-members', myFamily.family.id] })}
                />
              ) : (
                <div key={member.userId} className="border-t border-ink-100 py-4 text-sm text-ink-700">
                  {member.role} — {member.status}
                </div>
              ),
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default FamilyPage;
