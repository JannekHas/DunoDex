#!/usr/bin/env bash
# Baut DunoDex und bringt es auf den Server: npm run deploy
set -euo pipefail
cd "$(dirname "$0")/../.."
[ -f privat/betreiber.json ] || { echo "privat/betreiber.json fehlt, ohne Adresse geht nichts online."; exit 1; }
npm test
npm run build
remote() { ssh -i ~/.ssh/dunodex -o IdentitiesOnly=yes -o BatchMode=yes root@dunodex.de "$@"; }
tar -cz package.json server shared dist | remote '
  set -e
  rm -rf /opt/dunodex.neu && mkdir /opt/dunodex.neu
  tar -xz --no-same-owner -C /opt/dunodex.neu
  chmod -R u=rwX,go=rX /opt/dunodex.neu
  rm -rf /opt/dunodex.alt
  [ ! -d /opt/dunodex ] || mv /opt/dunodex /opt/dunodex.alt
  mv /opt/dunodex.neu /opt/dunodex
  systemctl restart dunodex
  sleep 2
  [ "$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/api/state)" = 401 ] || { journalctl -u dunodex -n 20 --no-pager; exit 1; }
  echo "DunoDex läuft in der neuen Fassung."'
