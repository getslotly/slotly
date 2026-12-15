// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

export type ScimGroupTeam = {
  id: string;
  name: string;
  members: Array<{
    active: boolean;
    user: { id: string; email: string; name: string | null; username: string };
  }>;
};

export function serializeScimGroup(team: ScimGroupTeam) {
  return {
    schemas: ["urn:ietf:params:scim:schemas:core:2.0:Group"],
    id: team.id,
    displayName: team.name,
    members: team.members
      .filter((member) => member.active)
      .map((member) => ({
        value: member.user.id,
        display: member.user.name ?? member.user.username,
        "$ref": `/api/scim/v2/Users/${member.user.id}`,
      })),
  };
}
