# Meda

An event platform for people in Ethiopia: create events, browse them as a list or on a map, book spots and buy
tickets. Built with [Next.js](https://nextjs.org/docs).

## Getting started

```bash
npm ci
cp .env.example .env   # then fill it in: docs/local-setup.md
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

- [docs/local-setup.md](docs/local-setup.md): every setting, step by step, and running the production image.
- [docs/deploy-checklist.md](docs/deploy-checklist.md): the first production deploy.
- [docs/releasing.md](docs/releasing.md): cutting a release, urgent fixes and undoing one.
- [AGENTS.md](AGENTS.md): commands and coding standards.

## Local database

The app can run against a Postgres database on your own machine, started with Docker
([Docker Desktop](https://www.docker.com/products/docker-desktop/) or any Docker with Compose).

```bash
npm run db:up       # start Postgres 17 on localhost:5432 (waits until it's ready)
npm run db:migrate  # create the tables
npm run dev
```

Set `DATABASE_URL=postgresql://meda:meda@localhost:5432/meda_app` in your env file (the
default in `.env.example`).

- `npm run db:down` stops it; the data stays in a Docker volume.
- `npm run db:reset` wipes the data and starts fresh (run `npm run db:migrate` again after).
- Port 5432 taken? Run with `POSTGRES_PORT=5433` and use that port in `DATABASE_URL`.
- `npm run db:seed` adds test data, with people you can sign in as: [docs/local-setup.md](docs/local-setup.md), step 3.
