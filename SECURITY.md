# Security

## Reporting a vulnerability

Please report it privately through
[GitHub security advisories](https://github.com/BuildLab-Nepal/student_feedback_engine_only/security/advisories/new),
not in a public issue. Include the steps to reproduce it and what an attacker could
gain. Do not include real student data.

## Before you go live

- Use unique, strong values for every secret in `.env`, and serve the site over HTTPS.
- Give every student a different initial password.
- The app does not limit sign-in attempts. Add a rate limit in your reverse proxy.
