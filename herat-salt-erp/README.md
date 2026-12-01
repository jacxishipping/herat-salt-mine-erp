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

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.


## Secure local deployment

1. Copy .env.example to .env and set unique, randomly generated strong alphanumeric values for `POSTGRES_PASSWORD` and `JWT_SECRET`.
2. Start the app with `docker compose up --build -d`. PostgreSQL is bound to localhost only.
3. Set `ERP_BOOTSTRAP_EMAIL` and `ERP_BOOTSTRAP_PASSWORD` in your shell, then run `docker compose exec -e ERP_BOOTSTRAP_EMAIL -e ERP_BOOTSTRAP_PASSWORD erp-web npm run bootstrap-admin`; the container provides `DATABASE_URL`. Use a unique password of at least 14 characters. The script only updates an active owner account that has not yet been initialized.
4. Set individual operator passwords in the owner-only Settings page. The seeded operator accounts start disabled until they receive unique passwords.

For an existing database, apply `db/align.sql` using `psql` before bootstrapping the owner. Do not reuse example or shared credentials.
