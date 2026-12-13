# Review and merge policy

`skill://code-review-and-quality` is the independent pass over a diff. CI is the
mandatory reviewer: a change merges only after the checks are green. The gate is
per stack (`CLAUDE.md` → **Gates**): each stack's rule at
`.claude/rules/<stack>.md` carries that stack's full check set, a change passes
the gate of every stack it touches at zero errors and zero warnings, and CI
runs each declared stack's full suite. A warning fails the gate; fix its cause
rather than raising a threshold or allowing the lint. A review that finds no issues
does not replace the checks, and a green check does not replace the review.

## Review scope

Start with `git diff --stat`; read only changed files, the ticket's spec, and
the linked ADR ids, plus the ranges those files need. Do not read the whole repository, re-read a file already in context, or
re-run a check to confirm a finding. One pass, one verdict. Keep findings in the
handoff while any is open; post a PR status comment only once every finding is
fixed, and only then as **Approve**.

## Risk lane

A human gives the second pair of eyes when a change is hard to reverse: database
migrations and schema, auth and permissions, payments and webhooks, deploy and
key handling, and public contracts (APIs, events, file formats). Everything else
may merge after the checks are green and the review findings are closed.

## Maintenance lane

A change confined to docs, checks, CI, version pins, ignore rules, or release
housekeeping may land directly on the base branch with no ticket or pull request.
It still needs the full checks green and a `git diff` self-review. Shipped
skills, the installer, adapters, the lock format, and the cycle's stages and
gates stay on the five-stage path. On GitHub the base branch is protected:
pull requests require the CI checks, and repository admins may bypass the
ruleset for this lane.

## Pull request gate

The agent never pushes the task branch or opens a pull request on its own. It
asks in one form — open it now or hold, plus the optional **Ask me anything**
field — and runs `git push` and `gh pr create` only after an explicit yes. One
pull request per ticket.

## Merge gate

A green suite and an approving review are necessary, not sufficient. Merge only
when `code-review-and-quality` returns **Approve** with no Required findings,
every check is green, and the user explicitly approves the merge in the session.
The agent proposes the command; the user decides. Never self-merge, and never
treat a plan approval or a green check as merge approval.

## Generated artefacts

Mark generated files in `.gitattributes` (`-diff linguist-generated`) and review
the count, not the file. Migration SQL stays in scope: a generated down-migration
can drop data. A snapshot nobody reads is not a review.

## After merge

Smoke the changed surface where one exists. If it fails, revert first and
diagnose after; a broken integration branch blocks every other change.
