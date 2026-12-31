#!/bin/sh
set -eu

# Build a valid PostgreSQL URL at runtime, including passwords with reserved
# URL characters. Do not persist the generated URL in the image.
export DATABASE_URL="$(node -e '
const url = new URL("postgresql://localhost:5432/");
url.username = process.env.POSTGRES_USER || "student_feedback";
url.password = process.env.POSTGRES_PASSWORD || "";
url.hostname = "postgres";
url.pathname = "/" + (process.env.POSTGRES_DB || "student_feedback");
url.searchParams.set("schema", "public");
process.stdout.write(url.toString());
')"

npx prisma migrate deploy

STATE_DIR=/app/.bootstrap-state
mkdir -p "$STATE_DIR"

import_source_data() {
  echo "Importing sample teaching assignments..."
  node /app/scripts/import-feedback-form.mjs /app/samples/teaching_assignments.xlsx
  # Student files hold passwords, so they are not bundled with the app.
  echo "Student accounts are not bundled. Import them in Admin > Survey setup."
  touch "$STATE_DIR/complete"
  rm -f "$STATE_DIR/started"
}

if [ "${LOAD_SAMPLE_DATA:-0}" != "1" ]; then
  echo "Sample data is off. Set LOAD_SAMPLE_DATA=1 to load it into an empty database."
elif [ -f "$STATE_DIR/complete" ]; then
  echo "Initial data import already completed; skipping."
elif [ -f "$STATE_DIR/started" ]; then
  # Importers use upserts, so rerunning after an interrupted first import is safe.
  import_source_data
else
  DATABASE_STATE="$(node /app/scripts/database-bootstrap-state.mjs)"
  case "$DATABASE_STATE" in
    EMPTY)
      touch "$STATE_DIR/started"
      import_source_data
      ;;
    EXISTING)
      echo "Database already contains data; skipping sample data."
      touch "$STATE_DIR/complete"
      ;;
    *)
      echo "Could not determine database state: $DATABASE_STATE" >&2
      exit 1
      ;;
  esac
fi

exec npm run start
