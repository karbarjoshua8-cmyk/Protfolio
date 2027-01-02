# Joshua Karbar Portfolio

Production-ready full-stack portfolio for Joshua Karbar. It uses React/Vite/Tailwind on the frontend, Express/Prisma on the backend, PostgreSQL, JWT cookies, and database-backed image/PDF storage.

## Local setup

Prerequisites: Node.js 20+ and PostgreSQL.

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

Open `/admin` and choose **Set up admin account** to create the first administrator and choose its password. This one-time setup is available only while no administrator exists. After signing in, use **Account Settings** in the admin dashboard to change the admin email or password; the current password is required. Alternatively, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env` and run `npm run setup:admin` from the backend. The password must contain at least 8 characters.

## Portfolio management

The admin dashboard manages the profile, projects and project galleries, skills, education, experience, services, social links, contact messages, resumes, media, and public website/SEO settings. Project drafts and visibility settings keep unpublished content off the public site. Uploads use PostgreSQL storage by default; configure `CLOUDINARY_URL` in the backend environment to store new uploads in Cloudinary instead.

## Render backend deployment

1. Push this repository to GitHub.
2. In Render, select **New > Blueprint** and choose the repository.
3. Render reads `render.yaml`.
4. Create a Render PostgreSQL database and set `DATABASE_URL` to its internal or external connection URL.
5. Set `JWT_SECRET`. The Blueprint sets `FRONTEND_URL` to `https://protfolio-phi-self.vercel.app`; update it in `render.yaml` if the frontend uses a different domain. Comma-separated origins are supported.
6. Deploy. Render runs `npm run build` and `npm run migrate`.
7. Open the deployed site's `/admin` page and use **Set up admin account** to choose the first admin password. If preferred, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` and run `npm run setup:admin` in the Render Shell instead.
8. Verify `https://YOUR-SERVICE.onrender.com/api/health`. If the health endpoint works but browser API requests fail, confirm Render's `FRONTEND_URL` matches the deployed site.

Render environment values:

- `DATABASE_URL`: Render PostgreSQL connection URL
- `JWT_SECRET`: long random value
- `FRONTEND_URL`: exact Vercel origin, for example `https://your-project.vercel.app`
- `CLOUDINARY_URL`: optional Cloudinary connection string for hosted media; without it, uploads continue to use PostgreSQL byte storage.
- `NODE_ENV=production`

## Vercel frontend deployment

1. Import the GitHub repository in Vercel.
2. Set **Root Directory** to `frontend`.
3. Framework preset: **Vite**.
4. Build command: `npm run build`.
5. Output directory: `dist`.
6. Deploy. Vercel proxies `/api/*` to Render so the admin session cookie stays first-party.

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
