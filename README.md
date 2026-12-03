# ProjectFlow — setup and deployment

ProjectFlow uses React/Vite for the frontend, an Express API for business rules, and PostgreSQL for data. Projects, tasks, user accounts, project memberships, and revocable login sessions are stored in PostgreSQL. The frontend does not use `localStorage` or `sessionStorage`; its short-lived access token stays in memory, so sign in again after reloading the page.

The app runs directly with Node.js and npm. Start the API and frontend with separate `npm run dev` commands in their respective folders. PostgreSQL must be installed and running on the machine, or provided by a database host.

## Requirements

- Node.js 20.19 or newer and npm.
- PostgreSQL 13 or newer, running locally or on a database host.
- PowerShell on Windows (commands below are written for PowerShell).

## Start the database, API, and frontend locally

### 1. Start PostgreSQL and create the project database

If PostgreSQL is installed as a Windows service, open PowerShell with **Run as administrator**. List the PostgreSQL services and start the exact service name shown on your computer. For example, if the service is `postgresql-x64-18`:

```powershell
Get-Service *postgres* | Format-Table Name, Status, DisplayName
Start-Service -Name 'postgresql-x64-18'
Get-Service -Name 'postgresql-x64-18'
```

If your service has a different name, replace `postgresql-x64-18` with the `Name` shown by `Get-Service`. Starting the service from a regular, non-administrator PowerShell window can fail with “Cannot open service.”

Create the database role and database once. Connect with the PostgreSQL administrator account:

```powershell
psql -h localhost -U postgres -d postgres
```

At the `psql` prompt, enter:

```sql
CREATE ROLE projectflow WITH LOGIN PASSWORD 'projectflow_dev_password';
CREATE DATABASE projectflow OWNER projectflow;
\q
```

Use the same database name, username, and password in the API configuration below. If you already have PostgreSQL and a database, skip role/database creation and use its connection details.

### 2. Configure the API, apply the schema, and create an administrator

Open a PowerShell window in the project root:

```powershell
Set-Location .\Backend
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm ci
```

Check that `DATABASE_URL` in `Backend\.env` matches the role and database from step 1. It should look like:

```text
postgresql://projectflow:projectflow_dev_password@localhost:5432/projectflow
```

Generate a random API session secret:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Copy the output into `JWT_SECRET` in `Backend\.env`, replacing `replace_with_...`. For local development, set `CLIENT_URL=http://localhost:5173`.

Create the tables, relationships, indexes, and constraints:

```powershell
npm run db:schema
```

Create the first administrator. PowerShell masks the password input; it must contain at least 12 characters:

```powershell
$env:BOOTSTRAP_ADMIN_EMAIL = "admin@your-organization.com"
$env:BOOTSTRAP_ADMIN_NAME = "Administrator"
$securePassword = Read-Host "Password (12 characters minimum)" -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
    $env:BOOTSTRAP_ADMIN_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    npm run create-admin
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    Remove-Item Env:BOOTSTRAP_ADMIN_EMAIL, Env:BOOTSTRAP_ADMIN_NAME, Env:BOOTSTRAP_ADMIN_PASSWORD -ErrorAction SilentlyContinue
}
```

Start the API in this window:

```powershell
npm run dev
```

The API listens on `http://localhost:4000`. `http://localhost:4000/health` checks that the API can reach PostgreSQL.

### 3. Configure and start the frontend

Open a second PowerShell window in the project root:

```powershell
Set-Location .\frontend\Frontend
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm ci
npm run dev
```

Open `http://localhost:5173`. Vite sends `/api` requests to `http://localhost:4000`. `VITE_API_URL` in `frontend/Frontend/.env.local` sets the API path; `VITE_DEV_API_TARGET` can change the Vite proxy target. The backend must allow the frontend origin with `CLIENT_URL=http://localhost:5173`.

Sign in with the administrator created in step 2. In **Équipe**, create employee and project-manager accounts. Create a project, add its employees under **Gérer l’équipe**, then create tasks and assign them to project members.

### Database relationships

- `users` stores accounts and password hashes; `auth_sessions` stores revocable sessions.
- `projects.manager_id` links each project to its project manager.
- `project_members` links employees to projects (many-to-many).
- `tasks.project_id` links each task to a project.
- `tasks.assigned_to` links a task to a member of that project. A composite foreign key prevents assigning a task to someone outside its project team.
- The API checks roles and permissions; PostgreSQL enforces relationships, dates, and business constraints.

Public sign-up is enabled for local development with `ALLOW_PUBLIC_REGISTRATION=true` in `Backend\.env`; it can create Employee accounts only. Set it to `false` in deployments that should be invitation-only. Restart the API after changing this setting. The frontend links to sign-up without a separate frontend flag.

### Existing browser-only records

Records left by the old frontend in browser storage are not imported automatically. The new frontend no longer reads or changes those values; it displays records from PostgreSQL only. Re-enter any existing records that you need to keep.

## Deploy the web app

1. Provision a private PostgreSQL database and a Node.js 20.19+ host for the API.
2. Set backend environment variables on the host: `DATABASE_URL`, a random `JWT_SECRET`, `PORT`, `CLIENT_URL`, `JWT_EXPIRES_IN`, `BCRYPT_ROUNDS`, and `ALLOW_PUBLIC_REGISTRATION=true` to allow public employee sign-up (or `false` for invitation-only access). Keep secrets out of source control.
3. In `Backend`, run `npm ci --omit=dev`, apply the schema with `npm run db:schema`, and start the API with `npm start`.
4. In `frontend/Frontend`, set `VITE_API_URL` to `/api` if the web host proxies that path to the API, or to the API's public `/api` URL if the frontend and API use different origins. Run `npm ci` and `npm run build`, then publish the generated `dist` directory on a static web host.
5. If frontend and API origins differ, set `CLIENT_URL` to the exact frontend origin. Use HTTPS for both.
6. Create the initial administrator once with `npm run create-admin` in `Backend`, using the bootstrap variables shown above.
7. Configure regular PostgreSQL backups and verify that a backup can be restored.

The web host must serve the frontend's static files and, when `VITE_API_URL=/api`, forward `/api` to the Node API. Configure the domain, HTTPS, and secrets on the selected hosting platform.

To back up a local database from PowerShell:

```powershell
pg_dump -h localhost -U projectflow projectflow > .\projectflow-backup.sql
```

## Useful commands

- API from `Backend`: `npm run dev`, `npm start`, `npm run db:schema`, `npm run create-admin`.
- Frontend from `frontend/Frontend`: `npm run dev`, `npm run build`, `npm run lint`, `npm run preview`.
