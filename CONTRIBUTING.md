# Contributing to Capture Context

## Prerequisites

- Node.js 20+
- pnpm 9+
- Chrome / Chromium (for extension testing)

## Setup

```bash
git clone https://github.com/OudenX/capture-context.git
cd capture-context
pnpm install
```

## Branch naming

```text
feat/oud-XX-short-description
fix/oud-XX-short-description
```

## Commit format

We use [Conventional Commits](https://www.conventionalcommits.org/):

```text
feat: [OUD-XX] description
fix: [OUD-XX] description
docs: update readme
chore: bump deps
test: add extraction unit tests
refactor: simplify token estimator
```

## Development workflow

```bash
pnpm build        # build all packages
pnpm test         # run all tests
pnpm lint         # lint
pnpm typecheck    # TypeScript strict check
pnpm format       # format with Prettier
```

## Pull requests

- One ticket per PR where possible
- All CI checks must pass (lint → typecheck → test → build)
- Unit test coverage ≥ 90% on extraction logic
- No `any` types unless unavoidable (add a comment explaining why)

## Versioning

We use [Changesets](https://github.com/changesets/changesets). Before opening a PR with user-visible changes:

```bash
pnpm changeset   # describe your change
```

Commit the generated `.changeset/*.md` file alongside your code changes.

## Code style

- TypeScript strict mode everywhere
- Prettier (single quotes, trailing commas, 100 char width)
- ESLint with `typescript-eslint`
- No comments unless the **why** is non-obvious
- All exported functions have JSDoc with `@param` and `@returns`
