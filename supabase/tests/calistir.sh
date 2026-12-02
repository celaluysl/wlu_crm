#!/bin/sh
# Bütün migration'ları geçici bir Postgres kabına kurar ve test dosyalarını çalıştırır.
# Kullanım: supabase/tests/calistir.sh   (Docker gerekir)
set -eu
cd "$(dirname "$0")/.."
NAME=wlu_crm_test
docker rm -f "$NAME" >/dev/null 2>&1 || true
docker run -d --name "$NAME" -e POSTGRES_PASSWORD=test -v "$PWD:/s:ro" postgres:18-alpine >/dev/null
trap 'docker rm -f "$NAME" >/dev/null 2>&1' EXIT
until docker exec "$NAME" psql -U postgres -c 'select 1' >/dev/null 2>&1; do sleep 1; done
sleep 2
run() { docker exec "$NAME" psql -U postgres -v ON_ERROR_STOP=1 -q -f "/s/$1" 2>&1 | grep -E 'TAMAM|BAŞARISIZ|ERROR|BÜTÜN' | sed 's/^psql:[^ ]* //'; }
run tests/00_supabase_taklidi.sql
for f in migrations/*.sql; do echo "== $f"; run "$f"; done
for f in tests/*_test.sql; do echo "== $f"; run "$f"; done
