#!/usr/bin/env bash
# Legt die neueste Sicherung verschlüsselt im privaten Repository ab. Läuft täglich nach dunodex-backup.
# Öffnen kann sie nur, wer den privaten Schlüssel hat. Der liegt nicht auf dem Server.
set -euo pipefail
umask 077
store=/var/backups/dunodex-github
latest=$(ls /var/backups/dunodex/dunodex-*.db | tail -n 1)
mkdir -p "$store"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# Ohne die beiden Schlüsseldateien ließe sich die Datenbank nicht vollständig wiederherstellen.
name=$(basename "$latest" .db)
tar -czf "$work/klar.tar.gz" -C "$(dirname "$latest")" "$(basename "$latest")" -C /etc/dunodex google.env drive.env
openssl cms -encrypt -aes-256-cbc -binary -outform DER -in "$work/klar.tar.gz" -out "$store/$name.tar.gz.cms" /etc/dunodex/backup.pem
ls "$store"/dunodex-*.cms | head -n -14 | xargs -r rm --

# Jedes Mal ein einzelner neuer Stand ohne Verlauf, damit alte Sicherungen auch dort verschwinden.
mkdir "$work/repo"
cp "$store"/dunodex-*.cms "$work/repo/"
cd "$work/repo"
git init -q -b backup
git add -A
git -c user.name=JannekHas -c user.email=76407330+JannekHas@users.noreply.github.com commit -q -m "Sicherung $name"
GIT_SSH_COMMAND="ssh -i /etc/dunodex/github -o IdentitiesOnly=yes -o BatchMode=yes -o UserKnownHostsFile=/etc/dunodex/github_hosts" \
  timeout 120 git push -q --force git@github.com:JannekHas/DunoDex-privat.git backup
echo "Bei GitHub gesichert: $name"
