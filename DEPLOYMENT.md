# Putting CineBook online

The package runs on any Linux server with Docker: the site, its MySQL database,
and a web server that gets and renews HTTPS certificates by itself.

**Payments are simulated.** Customers get valid tickets without paying, so use
this for demos until a real payment provider is connected (see
`backend/cinebook/payments.py`).

## First time

1. Get a server with at least 2 GB of memory, and install
   [Docker](https://docs.docker.com/engine/install/).
2. Point your domain at the server's address, and open ports 80 and 443.
3. Copy the project there and create its settings:

   ```bash
   git clone https://github.com/Kenta145/CineBook.git && cd CineBook
   cp .env.example .env
   ```

   Fill in `.env`. Use `openssl rand -hex 32` for each secret. Choose the
   database password now: changing it here later does not change it in MySQL.
4. Start it:

   ```bash
   docker compose up -d --build --wait
   ```

The site is now at `https://your-domain`. The database starts with the ten
cities and nothing else. Create an agency account to add theaters, movies and shows.
Anyone can create an agency account, so make yourself an admin, who can block them:

```bash
docker compose exec app python create_admin.py you@example.com
```

It asks for a password. Then log in at `https://your-domain/admin`.

To try it on your own computer, keep `DOMAIN=localhost`. The browser warns about
the certificate, because it was made on your computer.

## Updating

Back up first (below). Then:

```bash
git pull
docker compose up -d --build --wait
```

Database upgrades run by themselves when the app starts.

## Backups

Save a copy, and keep it somewhere other than the server:

```bash
docker compose exec -T db sh -c 'mysqldump --no-tablespaces --single-transaction -ucinebook -p"$MYSQL_PASSWORD" cinebook' | gzip > cinebook-$(date +%F).sql.gz
```

Bring one back. This replaces the current data:

```bash
gunzip -c cinebook-2027-01-31.sql.gz | docker compose exec -T db sh -c 'mysql -ucinebook -p"$MYSQL_PASSWORD" cinebook'
```

`docker compose down` keeps the data. `docker compose down -v` deletes it.

## Watching it

- **Is it up?** `https://your-domain/api/healthz` answers `{"status": "ok"}` only
  when the site and its database both work. Point a free uptime monitor at it.
  Docker checks the same address and shows the result in `docker compose ps`.
- **What happened?** `docker compose logs -f app` shows one line per request with
  its result and time taken, never passwords or search terms.
- **A customer reports a problem?** Unexpected errors show a code like
  `Problem 6d53deed1b5f`. Find the cause with
  `docker compose logs app | grep -A30 6d53deed1b5f`.

## Other hosts

Any host that runs a Docker image and offers MySQL works. Build from the
`Dockerfile`, send traffic to port 8000, and set `CINEBOOK_ENV=production`,
`SECRET_KEY`, `PAYMENTS`, the `MYSQL_*` settings, and `TRUSTED_PROXIES` (the
number of proxies in front, usually `1`). Run a single copy: the login limit is
counted in memory.
