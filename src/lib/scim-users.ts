// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

export type ScimMembershipUser = {
  id: string;
  active: boolean;
  user: { id: string; email: string; name: string | null; username: string };
};

export function serializeScimUser(member: ScimMembershipUser) {
  return {
    schemas: ["urn:ietf:params:scim:schemas:core:2.0:User"],
    id: member.user.id,
    externalId: member.id,
    userName: member.user.email,
    displayName: member.user.name ?? member.user.username,
    active: member.active,
  };
}

export type ScimPendingInvite = {
  id: string;
  email: string;
  expiresAt: Date;
};

export function serializeScimPendingInvite(invite: ScimPendingInvite) {
  return {
    schemas: ["urn:ietf:params:scim:schemas:core:2.0:User"],
    id: invite.id,
    externalId: invite.id,
    userName: invite.email,
    displayName: invite.email,
    active: invite.expiresAt > new Date(),
    pendingInvite: true,
  };
}
