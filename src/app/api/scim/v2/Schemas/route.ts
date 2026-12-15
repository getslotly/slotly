// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

const schemas = [
  {
    schemas: ["urn:ietf:params:scim:schemas:core:2.0:Schema"],
    id: "urn:ietf:params:scim:schemas:core:2.0:User",
    name: "User",
    description: "Slotly team member",
    attributes: [
      { name: "userName", type: "string", multiValued: false, required: true },
      { name: "displayName", type: "string", multiValued: false, required: false },
      { name: "active", type: "boolean", multiValued: false, required: false },
      { name: "externalId", type: "string", multiValued: false, required: false },
    ],
  },
  {
    schemas: ["urn:ietf:params:scim:schemas:core:2.0:Schema"],
    id: "urn:ietf:params:scim:schemas:core:2.0:Group",
    name: "Group",
    description: "Slotly provisioning team",
    attributes: [
      { name: "displayName", type: "string", multiValued: false, required: true },
      {
        name: "members",
        type: "complex",
        multiValued: true,
        required: false,
        subAttributes: [
          { name: "value", type: "string", multiValued: false, required: true },
          { name: "display", type: "string", multiValued: false, required: false },
          { name: "$ref", type: "reference", multiValued: false, required: false },
        ],
      },
    ],
  },
];

export function GET() {
  return Response.json({
    schemas: ["urn:ietf:params:scim:api:messages:2.0:ListResponse"],
    totalResults: schemas.length,
    startIndex: 1,
    itemsPerPage: schemas.length,
    Resources: schemas,
  });
}
