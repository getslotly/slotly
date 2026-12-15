// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (c) 2026 AZR Tech-Solutions, LLC

import { execFileSync } from "node:child_process";

const FORCE_BUILD_ENV = "FORCE_VERCEL_BUILD";

if (process.env[FORCE_BUILD_ENV] === "1") {
  console.log(`${FORCE_BUILD_ENV}=1 set. Continuing Vercel build.`);
  process.exit(1);
}

const changedFiles = getChangedFiles();

if (changedFiles.length === 0) {
  console.log("No changed files detected. Continuing Vercel build.");
  process.exit(1);
}

const buildImpactingFiles = changedFiles.filter(isBuildImpactingFile);

if (buildImpactingFiles.length === 0) {
  console.log("Skipping Vercel build. Changed files do not affect production:");
  for (const file of changedFiles) {
    console.log(`- ${file}`);
  }
  process.exit(0);
}

console.log("Continuing Vercel build. Production-impacting files changed:");
for (const file of buildImpactingFiles) {
  console.log(`- ${file}`);
}
process.exit(1);

function getChangedFiles() {
  const currentSha = process.env.VERCEL_GIT_COMMIT_SHA || "HEAD";
  const previousSha =
    process.env.VERCEL_GIT_PREVIOUS_SHA ||
    process.env.VERCEL_GIT_COMMIT_REF_SHA ||
    "HEAD^";

  for (const args of [
    ["diff", "--name-only", previousSha, currentSha],
    ["diff", "--name-only", "HEAD^", "HEAD"],
  ]) {
    try {
      const output = execFileSync("git", args, {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      });
      return output
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
    } catch {
      continue;
    }
  }

  return [];
}

function isBuildImpactingFile(file) {
  return (
    file.startsWith("src/") ||
    file.startsWith("public/") ||
    file.startsWith("prisma/") ||
    file === "package.json" ||
    file === "package-lock.json" ||
    file === "next.config.ts" ||
    file === "next.config.js" ||
    file === "postcss.config.mjs" ||
    file === "tailwind.config.ts" ||
    file === "tailwind.config.js" ||
    file === "tsconfig.json" ||
    file === "vercel.json"
  );
}
