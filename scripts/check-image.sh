#!/usr/bin/env bash
# Checks a built image (default: meda-app) against the local Postgres: it must start on an empty
# database, survive two copies starting at once, refuse to start on a broken migration or unusable settings, run without
# root and hold no .env file. Uses throwaway databases and containers, and removes them.
set -euo pipefail

IMAGE="${1:-meda-app}"
NETWORK_DB="postgresql://meda:meda@localhost:${POSTGRES_PORT:-5432}"
DATABASE="meda_image_check"
SECRET=image-check-placeholder-0123456789
WORK="$(mktemp -d)"
CONTAINERS=(meda-check-1 meda-check-2 meda-check-3)

sql() {
  # From inside the image, so the machine needs no psql.
  docker run --rm --network host "$IMAGE" node -e '
    const { Client } = require("pg");
    const client = new Client({ connectionString: process.argv[1] });
    client.connect().then(() => client.query(process.argv[2])).then((result) => { console.log(result.rows[0]?.value ?? ""); return client.end(); });
  ' "$NETWORK_DB/$1" "$2"
}

cleanup() {
  docker rm --force "${CONTAINERS[@]}" >/dev/null 2>&1 || true
  sql postgres "drop database if exists $DATABASE" >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

fail() {
  echo "FAILED: $1" >&2
  for container in "${CONTAINERS[@]}"; do docker logs "$container" 2>&1 | tail -20 >&2 || true; done
  exit 1
}

start() {
  docker run --detach --name "$1" --network host --env PORT="$2" --env DATABASE_URL="$NETWORK_DB/$DATABASE" --env APP_ENV=test \
    --env MEDA_CONTACT_EMAIL=image-check@example.com \
    --env BETTER_AUTH_SECRET="$SECRET" "$IMAGE" >/dev/null
}

wait_for() {
  for _ in $(seq 1 30); do
    if curl --fail --silent --output "$WORK/page" "http://localhost:$1$2"; then return; fi
    sleep 1
  done
  fail "$2 didn't answer on port $1 within 30 seconds"
}

[ "$(docker run --rm "$IMAGE" id -un)" = "node" ] || fail "the image runs as root"
[ -z "$(docker run --rm "$IMAGE" find . -name '.env*' -not -path './node_modules/*')" ] || fail "the image holds an .env file"

sql postgres "drop database if exists $DATABASE" >/dev/null
sql postgres "create database $DATABASE" >/dev/null
start meda-check-1 3391
start meda-check-2 3392
wait_for 3391 /events
wait_for 3392 /events
echo "ok: two copies started at once on an empty database"

wait_for 3391 /contact
grep --quiet image-check@example.com "$WORK/page" || fail "the contact page doesn't show a setting given at start"
echo "ok: settings are read when the app starts"

expected="$(find drizzle -maxdepth 1 -name '*.sql' | wc -l | tr -d ' ')"
applied="$(sql "$DATABASE" 'select count(*)::int as value from drizzle.__drizzle_migrations')"
[ "$applied" = "$expected" ] || fail "expected $expected migrations, found $applied"
echo "ok: each of the $expected migrations was applied once"

# Without APP_ENV the image counts as production, so it needs its public address.
refuses() {
  local status=0
  timeout --kill-after=5 30 docker run --rm --name meda-check-3 --network host --env PORT=3394 --env DATABASE_URL="$NETWORK_DB/$DATABASE" "${@:2}" "$IMAGE" >"$WORK/log" 2>&1 || status=$?
  # 124 is `timeout` giving up on a server that kept running.
  [ "$status" != 0 ] && [ "$status" != 124 ] || fail "the server kept running although it should have refused: $1"
  grep --quiet "$1" "$WORK/log" || fail "the server didn't say '$1': $(tail -5 "$WORK/log")"
}
refuses "APP_URL must be set" --env BETTER_AUTH_SECRET="$SECRET"
refuses "APP_ENV must be" --env APP_ENV=staging
refuses "BETTER_AUTH_SECRET is not set" --env APP_ENV=test
echo "ok: the server refuses to start without its address or its sign-in secret, or on an unknown APP_ENV"

# A database from before the one starting migration (MED-29): complete, it is left alone; unfinished, it is refused.
OLD_DATABASE="${DATABASE}_old"
sql postgres "drop database if exists $OLD_DATABASE" >/dev/null
sql postgres "create database $OLD_DATABASE" >/dev/null
# It has the tables of the starting migration and none of the later ones.
mkdir "$WORK/start" "$WORK/start/meta"
cp drizzle/0000_start.sql "$WORK/start"
start_date="$(node -e '
  const fs = require("fs"), journal = JSON.parse(fs.readFileSync("drizzle/meta/_journal.json", "utf8"));
  journal.entries.length = 1;
  fs.writeFileSync(process.argv[1], JSON.stringify(journal));
  console.log(journal.entries[0].when);
' "$WORK/start/meta/_journal.json")"
chmod -R a+rX "$WORK"
docker run --rm --network host --volume "$WORK/start:/app/drizzle:ro" --env DATABASE_URL="$NETWORK_DB/$OLD_DATABASE" "$IMAGE" node scripts/migrate.mjs >/dev/null
sql "$OLD_DATABASE" "update drizzle.__drizzle_migrations set created_at = $start_date - 1" >/dev/null
migrate_old() { docker run --rm --network host --env DATABASE_URL="$NETWORK_DB/$OLD_DATABASE" "$IMAGE" node scripts/migrate.mjs >"$WORK/log" 2>&1; }
if migrate_old; then fail "a database that stopped at an older migration was migrated"; fi
grep --quiet "stopped at an older migration" "$WORK/log" || fail "the reason isn't clear: $(tail -5 "$WORK/log")"
sql "$OLD_DATABASE" "update drizzle.__drizzle_migrations set created_at = $start_date" >/dev/null
migrate_old || fail "a database with every old migration was refused: $(tail -5 "$WORK/log")"
[ "$(sql "$OLD_DATABASE" "select count(*)::int as value from drizzle.__drizzle_migrations")" = "$expected" ] || fail "a database with every old migration didn't get exactly the later ones"
sql postgres "drop database $OLD_DATABASE" >/dev/null
echo "ok: the starting migration skips a database that has every old one, and refuses an unfinished one"

# A copy of drizzle/ with one more migration, which can't work.
cp -R drizzle "$WORK/drizzle"
echo "select * from a_table_that_does_not_exist;" > "$WORK/drizzle/9999_broken.sql"
node -e '
  const fs = require("fs"), file = process.argv[1], journal = JSON.parse(fs.readFileSync(file, "utf8"));
  const last = journal.entries.at(-1);
  journal.entries.push({ ...last, idx: last.idx + 1, when: last.when + 1, tag: "9999_broken" });
  fs.writeFileSync(file, JSON.stringify(journal));
' "$WORK/drizzle/meta/_journal.json"
chmod -R a+rX "$WORK"
if timeout 30 docker run --rm --network host --volume "$WORK/drizzle:/app/drizzle:ro" --env PORT=3393 --env DATABASE_URL="$NETWORK_DB/$DATABASE" "$IMAGE" >"$WORK/log" 2>&1; then
  fail "the server started although a migration failed"
fi
grep --quiet a_table_that_does_not_exist "$WORK/log" || fail "the broken migration wasn't the reason the image stopped: $(tail -5 "$WORK/log")"
if grep --quiet "Ready in" "$WORK/log"; then fail "the server started although a migration failed"; fi
curl --fail --silent --output /dev/null http://localhost:3391/events || fail "the running copy stopped serving"
echo "ok: a broken migration stops the new copy and leaves the running one alone"
