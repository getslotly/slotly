// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import pkg from "../../package.json";

export type DeploymentStatus = {
  app: "slotly";
  status: "ok";
  version: string;
  environment: string;
  commit: string | null;
  shortCommit: string | null;
  branch: string | null;
  generatedAt: string;
};

export function getDeploymentStatus(): DeploymentStatus {
  const commit = process.env.VERCEL_GIT_COMMIT_SHA ?? null;

  return {
    app: "slotly",
    status: "ok",
    version: pkg.version,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "unknown",
    commit,
    shortCommit: commit ? commit.slice(0, 7) : null,
    branch: process.env.VERCEL_GIT_COMMIT_REF ?? null,
    generatedAt: new Date().toISOString(),
  };
}
