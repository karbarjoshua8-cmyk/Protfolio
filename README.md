# Joshua Karbar Portfolio

Production-ready full-stack portfolio for Joshua Karbar. It uses React/Vite/Tailwind on the frontend, Express/Prisma on the backend, PostgreSQL, JWT cookies, and Cloudinary.

## Local setup

Prerequisites: Node.js 20+, PostgreSQL, and a Cloudinary account.

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev

cd ..\backend
npm install
Copy-Item .env.example .env
# Set DATABASE_URL and all secrets in backend/.env
npx prisma generate
npx prisma migrate deploy
npm run setup:admin
npm run dev
```

Open `http://localhost:5173`. The API runs at `http://localhost:5000`; health: `GET /api/health`.

## Initial administrator

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env`, then run `npm run setup:admin` from the backend. The password must contain at least 8 characters. Login at `/admin`. There is no public registration page.

## Render backend deployment

1. Push this repository to GitHub.
2. In Render, select **New > Blueprint** and choose the repository.
3. Render reads `render.yaml`.
4. Create a Render PostgreSQL database and set `DATABASE_URL` to its internal or external connection URL.
5. Set `JWT_SECRET`, `FRONTEND_URL`, Cloudinary credentials, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`.
6. Deploy. Render runs `npm run build` and `npm run migrate`.
7. Open the Render Shell and run `npm run setup:admin` once.
8. Verify `https://YOUR-SERVICE.onrender.com/api/health`.

Render environment values:

- `DATABASE_URL`: Render PostgreSQL connection URL
- `JWT_SECRET`: long random value
- `FRONTEND_URL`: exact Vercel origin, for example `https://your-project.vercel.app`
- `CLOUDINARY_CLOUD_NAME`
- `CLOUDINARY_API_KEY`
- `CLOUDINARY_API_SECRET`
- `NODE_ENV=production`

## Vercel frontend deployment

1. Import the GitHub repository in Vercel.
2. Set **Root Directory** to `frontend`.
3. Framework preset: **Vite**.
4. Build command: `npm run build`.
5. Output directory: `dist`.
6. Add `VITE_API_URL=https://YOUR-SERVICE.onrender.com`.
7. Deploy.

`frontend/vercel.json` rewrites routes for the `/admin` React page.

## Automatic deployment

- Render: enable **Auto-Deploy** for the repository's `main` branch in the service settings.
- Vercel: automatic production deployments are enabled for the production branch (normally `main`). Preview deployments are created for pull requests.

Any project, profile, skill, or message change is saved immediately in PostgreSQL and read live by the public API; it does not require a new deployment.

## GitHub setup

```powershell
git add .
git commit -m "Build production portfolio"
git branch -M main
git remote add origin https://github.com/karbarjoshua8-cmyk/Protfolio.git
git push -u origin main
```

If the remote is already configured, replace `git remote add origin` with `git remote set-url origin ...`.
