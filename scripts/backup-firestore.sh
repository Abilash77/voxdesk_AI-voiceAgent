#!/usr/bin/env bash
set -euo pipefail

# VoxDesk Firestore Managed Export & Recovery Procedure
# Prerequisites: gcloud CLI authenticated with roles/datastore.importExportAdmin
# Usage:
#   PROJECT_ID=predictive-torus-h4flp BUCKET=gs://your-voxdesk-backups DATABASE_ID=ai-studio-cb4b36e7-0531-4764-a2d7-868f2931ea8f ./scripts/backup-firestore.sh

PROJECT_ID="${PROJECT_ID:-predictive-torus-h4flp}"
DATABASE_ID="${DATABASE_ID:-ai-studio-cb4b36e7-0531-4764-a2d7-868f2931ea8f}"
BUCKET="${BUCKET:-gs://${PROJECT_ID}-firestore-backups}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DEST="${BUCKET}/voxdesk-${TIMESTAMP}"

echo "Exporting Firestore database '${DATABASE_ID}' in project '${PROJECT_ID}' to ${DEST}..."
gcloud firestore export "${DEST}" \
  --project="${PROJECT_ID}" \
  --database="${DATABASE_ID}" \
  --async

echo "Backup export initiated. To restore into a target database:"
echo "  gcloud firestore import ${DEST} --project=${PROJECT_ID} --database=${DATABASE_ID}"
