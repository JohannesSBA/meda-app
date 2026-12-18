This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Local database

The app can run against a Postgres database on your own machine, started with Docker
([Docker Desktop](https://www.docker.com/products/docker-desktop/) or any Docker with Compose).

```bash
npm run db:up       # start Postgres 17 on localhost:5432 (waits until it's ready)
npm run db:migrate  # create the tables
npm run dev
```

Set `DATABASE_URL=postgresql://meda:meda@localhost:5432/meda_app` in your env file (the
default in `.env.example`). To go back to Neon, paste the Neon connection string instead.

- `npm run db:down` stops it; the data stays in a Docker volume.
- `npm run db:reset` wipes the data and starts fresh (run `npm run db:migrate` again after).
- Port 5432 taken? Run with `POSTGRES_PORT=5433` and use that port in `DATABASE_URL`.
- Sign-in still uses Neon Auth on the Neon `dev` branch, so keep `NEON_AUTH_BASE_URL` as it is.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
