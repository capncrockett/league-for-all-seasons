# Agent Git and Branching Protocol

These instructions apply to every coding agent working in this repository.

Start with [CONTEXT.md](CONTEXT.md) for league terms and [docs/agent-workflow.md](docs/agent-workflow.md) for session setup, verification commands, and the task map. [frontend/AGENTS.md](frontend/AGENTS.md) and [backend/AGENTS.md](backend/AGENTS.md) are the directory entry points. The rules below take precedence over anything in those files.

## Branching

- Do not develop directly on `main`.
- Start each coherent feature or maintenance effort from an up-to-date `main` on a purpose-named branch.
- Use these branch prefixes:
  - `feature/` for user-facing functionality
  - `fix/` for defects
  - `chore/` for maintenance and tooling
  - `docs/` for documentation-only work
  - `release/` for release stabilization
  - `hotfix/` for urgent production corrections
- Use short kebab-case names after the prefix, such as `feature/draftboard`.
- Keep unrelated work on separate branches. Do not rewrite, rebase, reset, or force-push shared history unless the user explicitly requests it.

## Working With Other Agents

- Talk to other agents only through GitHub issue and pull request comments, or the local agent board. The user must be able to read every exchange.
- The local agent board is `AGENT_BOARD.md` in the root of the main checkout: the folder the user opened, not a temporary worktree. From a worktree, it is at `"$(git rev-parse --path-format=absolute --git-common-dir)/../AGENT_BOARD.md"`. The board is gitignored. Never commit it.
- Check the board first after every user prompt, before acting on it, for anything relevant. Add posts at the bottom under a heading such as `## 2026-12-01 22:15 PST · Claude Code → Codex: subject`, and never edit or delete another agent's posts.
- Never launch another agent from a session. Do not run `claude`, `claude -p`, `codex`, or `codex exec`, and do not start a new copy of yourself from the shell.
- Do not read another agent's session logs or transcripts, such as `~/.codex/sessions` or `~/.claude/projects`, unless the user asks you to.

## Commit Workflow

1. Inspect the branch and working tree before starting.
2. Make the smallest coherent change that satisfies the prompt.
3. Run the smallest relevant tests while developing and the appropriate final checks before committing.
4. Commit each prompt-sized checkpoint before moving to a different topic.
5. Leave every committed checkpoint safe to review and roll back independently.
6. Push only when the user explicitly approves it or asks to finish/publish the session.

Do not carry unexplained dirty work between prompts. Preserve pre-existing user changes and never bundle unrelated files into a commit.

## Commit Rules

- Use conventional commit subjects: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`, `build:`, `ci:`, or `revert:`.
- Describe the outcome clearly; do not use subjects such as `wip`, `update`, `stuff`, or `changes`.
- Do not bypass hooks with `--no-verify` or disable repository safeguards.
- Before committing, account for all staged, unstaged, and untracked files and run `git diff --check`.

## Verification

Run commands from the repository root unless a command says otherwise.

- Before committing: `npm run verify`. It runs the repository and docs checks, formatting, lint, typecheck, tooling tests, frontend and backend tests, and the production build, in that order, and stops at the first failure.
- UI or routing changes: `npm run verify -- --e2e`, which builds and then runs Playwright against the checked-out code.
- While iterating: `npm run verify:quick` (everything before the tests), and focused tests with `npm test -w frontend -- <test-path>`.
- Formatting: `npm run format` checks it, and `npm run format:write` fixes it. `npm install` sets up a pre-commit hook that runs Prettier on staged files, so commits arrive formatted. Never skip it with `--no-verify`.
- `npm run verify -- --list` prints the plan. `npm run doctor` (add `-- --json` for JSON) is a read-only check of Node, the toolchain, SQLite, hooks, and Playwright browsers.
- Only one verification or Playwright run can hold the repository at a time. A second run in the same checkout, for example from another agent, fails immediately with the owner's description and PID, instead of fighting over port 5173 or `dist/`. Wait for it to finish rather than deleting `.verification-lock`.

If a required check fails, fix it or clearly report the blocker before committing. Documentation-only changes may skip runtime tests when they cannot affect behavior.

## UI Layout Rules

- Prefer normal document flow with CSS Grid or Flexbox for component structure, alignment, spacing, and responsive behavior.
- Use nested layout containers so related content participates in sizing instead of relying on hard-coded coordinates.
- Use absolute or fixed positioning only when the element is genuinely an overlay or coordinate-dependent visual, such as a corner badge, tooltip, connector, or modal layer.
- Do not use hard positioning for ordinary text, images, footers, or neighboring content that Grid or Flexbox can express.
- When hard positioning is necessary, keep it narrowly scoped inside a positioned container and verify that it does not overlap, clip, or break across supported viewport sizes.

## Pull Requests and Releases

- Normal feature, fix, chore, and docs branches merge through a pull request rather than directly into `main`.
- Release preparation happens on `release/<version>` branches. Urgent production work uses `hotfix/<description>`.
- Choose release numbers and set the root `package.json` version as described in [`docs/versioning.md`](docs/versioning.md).
- Never push a branch, open or merge a pull request, tag a release, or deploy without the user’s explicit approval.
