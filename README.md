# Student Feedback Engine

[![CI](https://github.com/BuildLab-Nepal/student_feedback_engine_only/actions/workflows/ci.yml/badge.svg)](https://github.com/BuildLab-Nepal/student_feedback_engine_only/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue)](LICENSE)

Self-hosted student feedback for colleges. Students review only the teachers
assigned to their own section, and administrators get scored reports. By
[BuildLab Nepal](https://github.com/BuildLab-Nepal).

## What it does

- **Student form:** 18 statements rated 1 to 5, one overall rating from 1 to 10, and
  two optional comments. Each response is scored out of 100.
- **Feedback rounds:** open, close or schedule rounds for each semester.
- **People and assignments:** manage students, faculty, modules and sections, or
  import them from CSV and Excel files.
- **Reports:** averages by teacher, assignment and question, with Excel export.

Built with Next.js 14, React 18, Prisma 6 and PostgreSQL 16.

## Quick start with Docker

```bash
git clone https://github.com/BuildLab-Nepal/student_feedback_engine_only.git
cd student_feedback_engine_only
cp .env.example .env
```

Replace the placeholders in `.env`. To try the app with fictional teachers and
modules, also set `LOAD_SAMPLE_DATA="1"` before the first start. Then:

```bash
docker compose up -d --build
```

Open <http://localhost:3000/adminfeedback> and sign in with your `ADMIN_EMAIL` and
`ADMIN_PASSWORD`. Students sign in at <http://localhost:3000>.

Production mode uses secure cookies. Except on `localhost`, sign-in needs HTTPS.

## Run without Docker

You need Node.js 20 or newer (22.18 or newer to run the tests) and PostgreSQL.
Create a database, copy `.env.example` to `.env` and set `DATABASE_URL`, then:

```bash
npm ci
npx prisma generate
npx prisma migrate deploy
npm run dev
```

To load the fictional sample data into a local test database:

```bash
npm run import:feedback-form -- samples/teaching_assignments.xlsx
npm run import:students -- samples/students.csv
```

The sample passwords are public, so never import `samples/students.csv` into a real
installation. New semesters start closed; open a round in the admin workspace before
students can respond.

## Settings

| Variable | Purpose |
| --- | --- |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Database created by Docker Compose |
| `DATABASE_URL` | Database connection when running without Docker |
| `SESSION_SECRET` | Signs login sessions. Required in production |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Administrator sign-in |
| `STUDENT_EMAIL_DOMAINS` | Allowed student email domains, separated by commas. Empty allows any |
| `LOAD_SAMPLE_DATA` | `1` loads sample teachers into an empty Docker database |
| `APP_PORT` | Local port used by Docker Compose. Default `3000` |

Your college name, logo initials and support contact are in
[src/lib/branding.ts](src/lib/branding.ts). Rebuild after changing them.

See [docs/deployment.md](docs/deployment.md) before putting it on a server.

## Responses are not anonymous

Each submission is stored with the student's identity, to prevent duplicates and
show who has responded. Administrators can see it. Tell students this before
collecting feedback.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md). Licensed under
[Apache 2.0](LICENSE).
