---
description: Commit the current changes with a suitable conventional commit message and push to GitHub
argument-hint: "[optional hint about the change, e.g. 'spec 04 food listing']"
allowed-tools: Bash(git status:*), Bash(git diff:*), Bash(git log:*), Bash(git add:*), Bash(git commit:*), Bash(git push:*), Bash(git checkout:*), Bash(git switch:*), Bash(git branch:*), Bash(git rev-parse:*), Bash(git remote:*)
---

Ship the current work: commit it with a well-written message and push it to GitHub.

Hint from the user (may be empty): $ARGUMENTS

## 1. Understand the change

Run `git status`, `git diff` (staged and unstaged), `git branch --show-current` and
`git log --oneline -10`. Read enough of the diff to explain *why* the change was made, not
just which files moved. If there is nothing to commit, say so and stop.

## 2. Pick the branch

If the current branch is `main` (the default branch), create and switch to a new branch
first, named `<type>/<short-kebab-description>` (e.g. `feat/food-listing`,
`fix/pool-idle-error`). Otherwise stay on the current branch.

## 3. Stage safely

Stage the changes that belong to this work. Never stage secrets or local-only files, such as
`.env`, `.env.*` (except `.env.example`), `*.pem`, credentials files or
`.claude/settings.local.json`. If any are modified, leave them out and warn the user.

If the diff holds clearly unrelated changes, split them into separate commits, one per
logical change; otherwise make a single commit.

## 4. Write the commit message

Commits are checked by commitlint with `@commitlint/config-conventional`, so follow it exactly:

- Header: `type(scope): subject`, at most 100 characters, no trailing period.
  - `type`: one of `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `chore`, `build`, `ci`,
    `style`, `revert`.
  - `scope`: the area touched, matching this repo's history (e.g. `api`, `web`, `auth`,
    `listings`, `db`, `e2e`, `specs`). Omit it only if the change spans everything.
  - `subject`: imperative mood, lower case, e.g. `add donor listing wizard`.
- Blank line, then a body wrapped at ~95 characters that explains what changed and why, in
  the style of recent commits (`git log -5`): short paragraphs and `-` bullet points for
  distinct behaviours, naming spec/requirement IDs (e.g. FR-17) where relevant.

**Do not add a `Co-Authored-By` trailer or any Claude/AI attribution** (no "Generated with
Claude Code", no co-author lines) to the commit message.

Pass the message with a heredoc so the formatting is preserved:

```bash
git commit -F - <<'EOF'
type(scope): subject

Body...
EOF
```

## 5. Let the hooks run

The pre-commit hook runs typecheck, build, lint and tests, and commit-msg runs commitlint.
Never use `--no-verify`. If a hook fails, show the relevant output, fix the cause if it is
clearly part of this change (then commit again as a new commit attempt, not with `--amend`
of an earlier pushed commit), or stop and report it to the user.

## 6. Push

Push with `git push -u origin <branch>` (plain `git push` if the upstream is already set).
Never force-push unless the user explicitly asks.

## 7. Report

Reply briefly with: the branch, the commit hash(es) and headers, the push result, and the
GitHub link to open a pull request (`https://github.com/<owner>/<repo>/pull/new/<branch>`,
derived from `git remote get-url origin`).
