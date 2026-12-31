# Contributing

Bug reports, fixes and documentation are welcome. For a larger change, open an issue
first so we can agree on the approach.

Set up the project using the [README](README.md#run-without-docker), then run the
checks that CI runs:

```bash
npm test             # needs Node 22.18 or newer; does not use a database
npx tsc --noEmit
npm run build
```

- Keep one topic per pull request and add a regression test for each bug fix.
- If you change `prisma/schema.prisma`, include the migration.
- To change the questions, add a new version in `src/lib/questions.ts`. Do not edit a
  version that may already have responses.
- Never commit `.env` files, student rosters, database dumps or real people's names.
  Use `example.edu` addresses and obviously fictional people.

By contributing you agree that your work is licensed under [Apache 2.0](LICENSE).
