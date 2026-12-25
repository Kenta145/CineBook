#!/usr/bin/env bash
# One-command local setup. Keeps its own database in .dev/, away from any
# MySQL already on the machine.
#
#   scripts/dev.sh setup   install packages, build the interface, create the database, add demo data
#   scripts/dev.sh run     setup, then serve the site on http://127.0.0.1:5000
#   scripts/dev.sh test    run the backend tests on a separate test database
#   scripts/dev.sh reset   throw away the dev database and rebuild the demo data
#   scripts/dev.sh stop    stop the dev database
set -euo pipefail
cd "$(dirname "$0")/.."

DEV="$PWD/.dev"
SOCKET="$DEV/db.sock"
export MYSQL_HOST=127.0.0.1 MYSQL_PORT="${MYSQL_PORT:-3307}"
export MYSQL_USER=cinebook MYSQL_PASSWORD=cinebook MYSQL_DB=cinema1
export SECRET_KEY="${SECRET_KEY:-local-development-only}"
PY=.venv/bin/python

# MYSQL_HOST would make the client ignore the socket, so it is cleared here.
root_sql() { env -u MYSQL_HOST mariadb --no-defaults -uroot -S "$SOCKET" "$@"; }

packages() {
  [ -x "$PY" ] || python3 -m venv .venv
  "$PY" -m pip install -q --disable-pip-version-check -r backend/requirements-dev.txt
}

interface() {
  # Packages are only reinstalled when the lock file changes.
  cmp -s frontend/package-lock.json frontend/node_modules/.installed-lock || {
    (cd frontend && npm ci --no-audit --no-fund --loglevel=error)
    cp frontend/package-lock.json frontend/node_modules/.installed-lock
  }
  (cd frontend && npm run -s build -- --logLevel warn)
}

database() {
  command -v mariadbd >/dev/null || { echo "MariaDB is missing. On Ubuntu: sudo apt-get install -y mariadb-server" >&2; exit 1; }
  mkdir -p "$DEV"
  if [ ! -d "$DEV/db/mysql" ]; then
    mariadb-install-db --no-defaults --user="$(id -un)" --datadir="$DEV/db" --auth-root-authentication-method=normal >/dev/null
  fi
  if ! root_sql -e 'select 1' >/dev/null 2>&1; then
    nohup mariadbd --no-defaults --user="$(id -un)" --datadir="$DEV/db" --socket="$SOCKET" \
      --pid-file="$DEV/db.pid" --port="$MYSQL_PORT" --bind-address=127.0.0.1 >"$DEV/db.log" 2>&1 </dev/null &
    for _ in $(seq 75); do root_sql -e 'select 1' >/dev/null 2>&1 && break; sleep 0.2; done
    root_sql -e 'select 1' >/dev/null || { tail "$DEV/db.log" >&2; exit 1; }
  fi
  root_sql -e "CREATE USER IF NOT EXISTS cinebook@'127.0.0.1' IDENTIFIED BY 'cinebook';
    CREATE USER IF NOT EXISTS cinebook@localhost IDENTIFIED BY 'cinebook';
    GRANT ALL ON *.* TO cinebook@'127.0.0.1'; GRANT ALL ON *.* TO cinebook@localhost;"
}

stop_database() {
  if ! root_sql -e 'select 1' >/dev/null 2>&1; then echo "Database is not running."; return; fi
  kill "$(cat "$DEV/db.pid")"
  for _ in $(seq 75); do [ -f "$DEV/db.pid" ] || break; sleep 0.2; done
}

demo_data() {
  if [ -z "$(root_sql -N -e "SELECT 1 FROM information_schema.tables WHERE table_schema='cinema1' AND table_name='bookings'")" ]; then
    root_sql < backend/init_db.sql
  fi
  "$PY" backend/migrate.py
  "$PY" backend/seed_demo.py
}

case "${1:-run}" in
  setup) packages; interface; database; demo_data ;;
  run)   packages; interface; database; demo_data; FLASK_DEBUG="${FLASK_DEBUG:-1}" exec "$PY" backend/app.py ;;
  test)  packages; database; shift; exec "$PY" -m pytest backend/tests "$@" ;;
  reset) packages; database; root_sql -e 'DROP DATABASE IF EXISTS cinema1'; demo_data ;;
  stop)  stop_database ;;
  *)     sed -n '2,10p' "$0"; exit 1 ;;
esac
