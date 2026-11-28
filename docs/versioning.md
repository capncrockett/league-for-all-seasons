# Versioning and Release Policy

League For All Seasons uses semantic versioning for the app as a whole. The root version first shipped as **1.1.0** on `release/1.1.0` (#50), so the footer names the deployed release. This policy was written for release **1.2.0** on `release/1.2.0`. It is adapted from grundle-ball's policy.

The root `package.json` `version` is the canonical release version. It shows up as **Version** in the site footer. The `frontend` and `backend` workspace versions don't mean anything on their own. Release branches are named `release/MAJOR.MINOR.PATCH`.

## Governing rule

> Version the declared public behavior, not the private implementation.

Public behavior is what league members and the commissioner rely on:

- pages and their URLs (bookmarks)
- what the standings, seeds, odds, brackets, and draftboard mean
- the playoff and lottery rules the app displays
- anything an operator has to do to deploy it, such as Vercel settings or a matchup-history backfill

An internal change to components, data loading, or the backend store isn't a breaking change by itself. Its impact depends on what users or the operator have to change because of it.

## Choosing the bump

| Change type                                        | Bump      | Use when                                                                                                                      |
| -------------------------------------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Incompatible change to public behavior             | **Major** | Members or the operator have to adapt: a page or URL is removed, a displayed value changes meaning, a required step is added. |
| Backward-compatible feature or operator capability | **Minor** | A page, panel, column, or option is added and existing behavior still works.                                                  |
| Backward-compatible fix                            | **Patch** | Wrong behavior is corrected without changing the public behavior on purpose.                                                  |
| Internal change nobody outside the code notices    | **Patch** | Refactors, dependency upgrades, tooling, logging, or performance.                                                             |

Examples for this app:

- **Major:** drop the `/playoffs/if-today` route without a redirect, or change what a seed range or odds column means.
- **Minor:** add the Draftboard, the playoff odds columns, or the race panels.
- **Patch:** fix a wrong seed range, a clipped bracket card, or a missing commissioner-edited score.

When a release mixes kinds of change, use the highest bump any of them needs.

## Data and backend changes

| Case                                                                             | Bump                                             |
| -------------------------------------------------------------------------------- | ------------------------------------------------ |
| Matchup-history store schema change for a fix or cleanup                         | **Patch**                                        |
| Store schema change that enables a new backward-compatible feature               | **Minor**                                        |
| Change that needs a manual backfill, a new Vercel setting, or a sequenced deploy | **Minor**, or **Major** if members are disrupted |

Write any required backfill, setting, or deploy order in the release PR.

## Release workflow

1. Decide the public and operator impact, then choose the release number.
2. Cut `release/MAJOR.MINOR.PATCH` from `main`. If the previous release branch hasn't reached `main` yet, cut from that release branch instead.
3. Set the matching `version` in the root `package.json`, then run `npm install --package-lock-only` to refresh `package-lock.json`.
4. Point Vercel's staging deployment at the new release branch.
5. Feature, fix, chore, and docs PRs target the release branch.
6. Open a `release/x.y.z` to `main` PR. Its description lists the user-visible changes and any operator steps, and carries the closing keywords for the release's issues; closing keywords in PRs into release branches don't close issues. Run the checks in [`deployment.md`](deployment.md) before merging.
7. If Git tags or GitHub releases are added later, their version must match the root `package.json`.

If the impact is unclear, write down who has to adapt and what they have to do. That decides the bump better than the size of the change.
