#!/usr/bin/env bash
# Both databases, encrypted for a GnuPG key, so that the server itself cannot read its old backups:
#   BACKUP_KEY=<fingerprint> bash deploy/backup.sh <folder>
set -euo pipefail
: "${BACKUP_KEY:?the fingerprint of a public key, see docs/DEPLOY.md}"
target=$(realpath "${1:?a folder}")
cd "$(dirname "$0")"
umask 077
now=$(date +%Y-%m-%d-%H%M%S)
for database in ticketing keycloak; do
  file="$target/$database-$now.dump.gpg"
  # Under another name until it is complete
  docker compose exec -T postgres pg_dump -U postgres -Fc "$database" |
    gpg --batch --trust-model always --encrypt --recipient "$BACKUP_KEY" --output "$file.part"
  mv "$file.part" "$file"
  echo "$file"
done
