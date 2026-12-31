# Deployment

1. Clone the repository on your server, copy `.env.example` to `.env` and replace
   every placeholder. Generate `SESSION_SECRET` with `openssl rand -hex 32`.
2. Set `STUDENT_EMAIL_DOMAINS` to your college's domain.
3. Start it with `docker compose up -d --build`. Database migrations run on each start.
4. Point an HTTPS reverse proxy, such as Caddy or Nginx, at `127.0.0.1:3000`.
5. Check `https://YOUR-DOMAIN/api/health`. It returns `{"status":"ok"}` when the app
   and database are working.
6. Sign in at `/adminfeedback`, then import teaching assignments and students.

The app and PostgreSQL (port `5433`) listen only on the server itself.

## Keep your data safe

- Back up PostgreSQL and the `faculty_uploads` volume regularly.
- Never run `docker compose down -v` on a real installation. It deletes the data.
- Student rosters contain passwords. Do not commit them, and delete copies from the
  server after importing.

## Troubleshooting

- **P1000 or authentication failed:** changing `POSTGRES_PASSWORD` does not change the
  password inside an existing database. Update the database role to match.
- **SESSION_SECRET error:** set it in `.env` and restart. Changing it signs everyone out.
