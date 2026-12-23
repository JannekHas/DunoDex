#!/usr/bin/env bash
# Fragt die Zugangsdaten des Google-Projekts ab und legt sie nur auf dem Server ab.
set -euo pipefail
read -rp "Client-ID: " id
[[ "$id" =~ ^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$ ]] || { echo "Das ist keine Client-ID. Sie endet auf .apps.googleusercontent.com"; exit 1; }
read -rsp "Clientschlüssel (bleibt unsichtbar): " key; echo
[[ "$key" =~ ^[A-Za-z0-9_-]{20,}$ ]] || { echo "Der Clientschlüssel sieht unvollständig aus."; exit 1; }
install -d -m 700 /etc/dunodex
(umask 077; printf 'GOOGLE_CLIENT_ID=%s\nGOOGLE_CLIENT_SECRET=%s\n' "$id" "$key" > /etc/dunodex/google.env)
echo "Gespeichert."
