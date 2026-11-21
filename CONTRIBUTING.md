# Working on myntup together

Setup is in the [README](README.md). This page is about how we change the code
without stepping on each other.

## The flow, for every change

```sh
git switch main
git pull                              # start from the latest main
git switch -c feat/order-search       # one branch per piece of work
# ...make the change, in small commits...
npm run check                         # must pass before you push
git push -u origin feat/order-search
```

Then open a **pull request** into `main` on GitHub. The other person reviews it;
once approved, merge it with **"Create a merge commit"** (keeps the small
commits) and delete the branch.

- **Never push straight to `main`.** Everything goes through a pull request,
  even small fixes. It's how the other person finds out what changed.
- **Pull often.** If `main` moved while you worked: `git pull --rebase origin main`
  on your branch, fix any conflicts, run `npm run check` again.
- After pulling, run `npm install` if `package-lock.json` changed, and
  `npm run migrate` if anything in `backend/migrations` changed.

### Branch names

`feat/…` new behaviour · `fix/…` a bug · `docs/…` documentation only ·
`chore/…` tooling, dependencies.

## Commits

Small and focused: one commit does one thing and still builds. Look at
`git log --oneline` for the style. The message is a short title in the form
`type(area): what changed`, a blank line, then **why** in plain words:

```
fix(orders): keep list filters when going back from an order

The back link always went to /orders, so a packer working through
"To pack, page 3" lost their place after every order.
```

Types: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`.
Areas: `console`, `ui`, `api-types`, `backend`, `deploy`.

## Pull requests

- Keep them reviewable: one feature or fix, ideally under ~400 changed lines.
- In the description: what changed, why, and how you checked it
  (for UI changes, a screenshot; for API changes, the request and response).
- `npm run check` passes, with the database running so backend tests really run.

## Where things go

| You want to…                           | Do it here                                                                                                                                                 |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add a console page                     | `apps/console/src/features/<name>/`, add the route in `src/app/router.tsx` and the menu item in `src/app/nav.ts`                                           |
| Add or change a button, table, colour… | `packages/ui` (never one-off styles in a page)                                                                                                             |
| Change what the API sends or accepts   | `packages/api-types` **first**, then the fake API in `apps/console/src/mocks`, then the backend                                                            |
| Change the database                    | Add a **new** file in `backend/migrations` (`0000N_<module>_<what>.sql`). Never edit one that is already on `main`                                         |
| Add a table holding a brand's data     | It needs a `tenant_id`, plus `ENABLE` and `FORCE ROW LEVEL SECURITY` and a policy. Copy `00001_platform_tenant.sql`. The schema-rules test fails otherwise |
| Read or write brand data in Go         | Only through `db.InTenantTx(ctx, ...)`. Never take a brand ID from the URL or request body                                                                 |

## Things that must never be committed

- **Secrets**: real passwords, API keys, tokens, `.env` files. Only
  `.env.example` with empty or dev-only values is committed. The passwords in
  `deploy/` end in `-dev-only` and work only on your own laptop.
- **Real customer data**: no real names, phones or addresses, not even in tests.
  Use the sample store.
- Build output (`dist/`, `backend/bin/`) and `node_modules/`; `.gitignore` covers these.

If a secret does get pushed, tell the other person right away: it must be
changed (revoked), because deleting the commit doesn't remove it from people's copies.

## Code style

- Formatting is automatic: `npm run format` (TypeScript, CSS, Markdown) and
  `gofmt -w .` inside `backend`. Don't argue with the formatter.
- TypeScript is strict. No `any` and no `@ts-ignore` without a comment saying why.
- Comments explain **why**, not what. The code already says what.
- Text on screen is plain, calm English a shop owner understands, not developer
  words. Write "Waiting for courier pickup", not "Status: AWB_GENERATED".
