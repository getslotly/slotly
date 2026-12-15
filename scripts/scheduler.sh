#!/bin/sh
# SPDX-License-Identifier: AGPL-3.0-only
# Copyright (c) 2026 AZR Tech-Solutions, LLC
# Minimal scheduler for self-hosted Slotly (used by docker-compose.yml).
# Calls the background-job endpoints with CRON_SECRET:
#   every 5 minutes:  webhook retries
#   every 10 minutes: booking reminders
#   hourly:           subscription trial reminders (only does anything with Stripe billing set up)
#   daily:            data retention + reminders about open account-deletion requests
# Outside Docker, the equivalent crontab is in the README.
set -eu
: "${CRON_SECRET:?CRON_SECRET must be set (openssl rand -base64 48)}"
if [ "${#CRON_SECRET}" -lt 32 ]; then
  echo "CRON_SECRET must be at least 32 characters (openssl rand -base64 48)." >&2
  exit 1
fi
BASE="${SLOTLY_INTERNAL_URL:-http://localhost:3000}"

call() {
  curl -fsS -m 120 -X POST -H "Authorization: Bearer ${CRON_SECRET}" "${BASE}$1" >/dev/null \
    && echo "$(date -u +%FT%TZ) ok   $1" \
    || echo "$(date -u +%FT%TZ) FAIL $1"
}

# Wait for the app to come up before the first run.
until curl -fsS -m 5 "${BASE}/api/status" >/dev/null 2>&1; do
  echo "$(date -u +%FT%TZ) waiting for ${BASE}…"
  sleep 5
done

i=0
while true; do
  call /api/workflows/webhook-retries
  # Every 10 minutes, as on Vercel. Each run looks 15 minutes ahead, so runs overlap.
  if [ $((i % 2)) -eq 0 ]; then call /api/workflows/reminders; fi
  # 12 × 5 minutes = 1 hour; 288 × 5 minutes = 24 hours
  if [ $((i % 12)) -eq 0 ]; then call /api/workflows/billing-reminders; fi
  if [ $((i % 288)) -eq 0 ]; then
    call /api/workflows/data-retention
    call /api/workflows/deletion-requests
  fi
  i=$((i + 1))
  sleep 300
done
