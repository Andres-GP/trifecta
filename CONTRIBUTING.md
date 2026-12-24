# Contributing

## Setup

Node 22 (`nvm use`) and pnpm.

```bash
pnpm install
pnpm test
```

Hooks run automatically: Prettier on staged files, commit message linting, and tests before push.

## Branches (Git Flow)

| Branch                 | Purpose                                                          |
| ---------------------- | ---------------------------------------------------------------- |
| `main`                 | Production. Every merge deploys and is tagged `vX.Y.Z`.          |
| `develop`              | Integration branch. Open pull requests here.                     |
| `feature/<short-name>` | New work, from `develop`.                                        |
| `release/<version>`    | Release preparation, merged into `main` and back into `develop`. |
| `hotfix/<short-name>`  | Urgent fixes from `main`, merged into `main` and `develop`.      |

## Commits

[Conventional Commits](https://www.conventionalcommits.org/), enforced by commitlint:

```
feat(core): add interest coverage ratio
fix(web): keep the ratio table readable on small screens
```

## Data

Data comes from open regulator data: Supersociedades (Colombia), CMF (Chile) and SMV (Peru), plus central-bank exchange rates. Test fixtures are small, real or synthetic samples checked into `test/fixtures`. Never commit API keys; use `.env.local`.
