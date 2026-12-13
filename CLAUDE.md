# Agent instructions

> **Portable workflow contract.** Five-stage cycle: Plan → Task → Build →
> Verify → Reset.
>
> **This file is the contract.** `AGENTS.md` is a relative symlink to it; edit
> only here. Never write into the symlink and never replace it with a copy.
> A consumer may replace the placeholder values below with its own overlay,
> add product invariants, and keep this file's cycle intact.
>
> **Every turn is resumable.** The handoff is current before every reply;
> rewrite it when the turn changed state. One file per ticket, repo fallback
> before the ticket.

## Configuration

Set these once per consumer. The skills read them from this file and the
environment; no skill hard-codes a board id, a ticket prefix, or a command.

| Placeholder           | Value                      |
| --------------------- | -------------------------- |
| `TICKET_PREFIX`       | `TP`                       |
| `TRACKER_DATA_SOURCE` | `NOTION_TASKS_DATA_SOURCE` |
| `BASE_BRANCH`         | `master`                   |
| `STACKS`              | `rust, ts`                 |

## Gates

Each stack's commands live in its own gate file. `--with-docs` installs
`docs/agents/gates/<stack>.md` from the kit as `.claude/rules/<stack>.md`;
Claude Code loads a rule when a change touches a path in its `paths`
frontmatter, and a host without path-scoped rules reads the same file for the
touched stack. Run only the gate files for the paths a change touches, never
another stack's gate.

A gate is the complete check set for a change: narrow test, typecheck, lint,
format, non-mutating format check, and build. It must finish with zero errors
and zero warnings. A warning in any step — compiler, linter, or bundler, such
as a chunk larger than `chunkSizeWarningLimit` — fails the gate: fix the cause
(code-split, manual chunks, remove the lint) and never silence it by raising a
threshold or allowing the warning.

No Rust conventions skill is installed in this repo; skip the Rust skill load.

## Read first

- **A handoff wins.** When it exists — the ticket file when the branch names a
  ticket, otherwise the repo handoff — read it first and treat it as the whole
  context for this turn. Read the glossary, ticket, ADRs, or source only when
  the next command or next step needs them.
- Read the project glossary (`GLOSSARY.md`) before exploring source; if it does
  not exist, proceed without it.
- Never read build output, dependency trees, coverage, or lockfiles. They are
  generated state.
- Search the codebase only when the glossary and the diff leave a real gap.

## The 5-stage cycle

One request, five stages, in this order. Do not skip a stage; do not run two at
once.

**Todos are the shared cursor.** Initialize `Plan`, `Task`, `Build`, `Verify`,
`Reset` at session start, with one todo per interview round plus "docs + ADR
approved" inside `Plan`. Print the list at session start and after every status
change, with the active stage first. Do not reprint the full list every turn;
keep a one-line stage marker (`Plan → Task → **Build** → Verify → Reset`) in the
reply so both sides can see where the work is. A phase starts only after the
previous one is marked done.

### Optional pre-coding (before stage 1)

Neither step is a stage and neither replaces the Plan interview. Run one only
when the request benefits, then start the cycle:

- `/skill:product-brainstorming` — honest product feedback and ideation while
  the problem is still open.
- `/skill:llm-wiki` — save research and product decisions into `docs/wiki/`;
  read `docs/wiki/index.md` first so later stages cite one source of truth.

### 1. Plan — `skill://grill-with-docs`

Interview via `skill://grill-with-docs` (which runs `skill://grilling`) until
the goal, non-goals, files, contracts, proof, and rollback are unambiguous. No
code before approval; if the request already names them, say so and move on.

### 2. Task — one ticket, then a branch

No Build before the ticket; no branch before it. Search the board, ask
create-vs-reuse, create one ticket, set its planned state, write its body (see
**Tracker**), and cut `<type>/TP-<n>` from `origin/master`
on a clean tree. `docs/agents/tracker.md` is the interface; the adapter skill is
the only transport. If the adapter cannot run, stop: no `curl`, no fabricated
ticket, no branch; write the approved ADRs and glossary and close with the
Build handoff. When the conversation already settled the design,
`skill://to-spec` synthesizes the same one-ticket body without a new interview;
the approval gate, tracker record, and branch still apply.

### 3. Build — `skill://tdd` (fresh context)

Failing test first, then the smallest change that passes; refactor green. Run
the gate for the touched stack from **Gates** — narrow test,
typecheck, scoped lint, format check, and warning-free build; the full suite is
the user's. A warning in any step fails the gate: fix the cause, never suppress
it. Load the host's Rust conventions skill first when one is installed. Keep the ticket's
seams, do not mock the unit under test, and never broaden the ticket.

### 4. Verify — `skill://code-review-and-quality` (fresh context)

One `git diff` pass, loaded with only the ticket's spec and the linked ADR ids:
correctness, readability, architecture, security, performance. Load
the host's Rust conventions skill when the diff touches Rust. Load no other source unless a
finding needs it. Label findings Required/Recommended/Optional,
never rewrite silently. Keep them in the handoff while any finding is open; post a PR status
comment only once every finding is fixed, and only then as **Approve**. The
verdict is not merge authorization.

### 5. Reset — `skill://handoff` (fresh context)

Write the full handoff with the active todo, what shipped, what is open, and the
exact next command. Then stop.

## Maintenance lane

A mechanical, reversible change may land directly on `master` without a
ticket, branch, or pull request when all of these hold:

- it touches only documentation, checks, CI, version pins, ignore rules, or
  release housekeeping;
- no shipped skill, installer behavior, lock format, adapter interface, stage,
  or gate moves;
- the full check suite is green locally and in CI;
- the commit names the change and its proof.

Anything that changes `skills/`, `lib/`, `bin/`, `adapters/`, or the cycle's
stages and gates takes the full five-stage path. The lane is housekeeping, not a
feature shortcut; when in doubt, run the cycle.

The lane does not weaken the merge gate: a ticket pull request still needs the
review verdict, green checks, and the user's explicit merge approval. On GitHub
the base branch is protected; external changes arrive by pull request, and the
lane uses the repository-admin bypass of the ruleset.

## Context and handoffs

Plan and Task share one session. Build, Verify, and Reset each start in a fresh
session; the only link between them is one handoff per ticket. The handoff is
current before every reply, so any reply can be the last one in this session.
The tracker is not part of that chain: the adapter skill is the only transport,
and `docs/agents/tracker.md` is the interface.

1. **Boundaries.** [interview → approval → ticket/branch] is one session.
   Build, Verify, and Reset each start fresh. Every stage boundary writes the
   full 40-line handoff (`skill://handoff`), even when the next phase continues
   in the same context.
2. **File.** `$TMPDIR/<ticket>-handoff.md` (`/tmp` when `TMPDIR` is unset) once
   the branch names `TP-<n>`; before that,
   `$TMPDIR/<repo>-handoff.md`, `<repo>` the repository directory name. One file
   per ticket (one per repo before the ticket). Delete the repo file when the
   ticket file is first written.
3. **Every turn.** Rewrite the handoff at most 12 lines when the turn changed
   files, `HEAD`, the active todo, the next step, the failing test, or a risk; a
   pure question or read that changes none of these leaves the file as-is and
   still current. Record only non-derivable state: phase and active todo,
   `HEAD`, what landed, next step and seam, one next command, failing test or
   repro, new risks, invariants only if changed. Derive the ticket from the
   branch, files from `git status --short`, and suggested skills from the phase.
   Never append a history.
4. **Start.** The branch is the task marker. Read the branch and its handoff
   before anything else. Compare the handoff's `HEAD` with `git rev-parse HEAD`:
   equal means run **Next command**; different means read
   `git diff --stat <handoff-head>..HEAD` and open only the files it names that
   change the next command. Do not read the previous transcript, re-derive the
   plan, or re-run checks to reconstruct state.
5. **Subagents.** A delegated agent never overwrites the handoff: parallel
   slices would clobber it. Its final message ends with a `## Handoff` block on
   the compact fields in **Every turn**; the parent folds it in before its next
   reply.
6. **Never commit the handoff.** Generated docs stay out of the repository.
7. **Token discipline.** Read the handoff, then only what the next command
   names. Prefer `git diff --stat` before a full diff, one test file, scoped
   lint/format, and range reads before whole files. Never re-read content
   already in context, never re-run a check to confirm it, and never paste a
   plan, diff, or prior reply into the next session.
   - **Tool output.** Read failing lines and ranges, not full logs. Never dump
     a full suite, build output, or a long artefact into the transcript.
   - **Round trips.** Batch independent reads, searches, and checks into one
     turn.
   - **Output.** Do not restate the plan, diff, or previous reply. One verdict,
     one handoff, one final answer. The handoff is one short file, not a second
     reply; never paste it into the message.
   - **Soft budget.** If a stage grows past roughly 200k input tokens, stop at
     the next safe point, write the handoff, and continue in a fresh session.
8. **Same or fresh.** Before every reply, say the handoff is current at the
   ticket path when the branch names a ticket, otherwise the repo path, so the
   user can continue here or start a fresh session from it. At a boundary that
   waits on the user — plan approval, ticket choice, pull-request creation,
   merge — say the next phase starts in a fresh session from that file. If the
   host cannot start one, say so and continue here with the handoff already
   written.

## Tracker

- The ticket is the whole record: plan, decisions, ADR links. Later skills
  append comments and move status — planned at creation, in-progress when Build
  starts, review while the change is open, done when it merges.
- **Body.** `Description` is one or two sentences: the problem and the fix.
  The body is `## Problem` (optional), `## Acceptance criteria` (one bullet per
  observable condition; mandatory on feature and bug tickets), `## Plan` (one
  checklist item per step, naming its artifact and proof), `## Verify` (the
  exact command or click path), optional `## Decisions`, and `## Close` at
  merge. Keep it under about 20 blocks / 4 KB; never `Phase N —` sections,
  `Decision record —` chains, `Fix record`, `Execution log`, or `Planning log`.
  Titles are plain: the commit and PR carry the type.
- **`done` gate.** `done` requires every plan step ticked and `## Close`
  naming the merged PR. Tick a step in the session where its proof passes; an
  unchecked box on a done ticket is a defect.
- `master` is the integration branch and the base of every task change.
- Commit `type(TP-<n>): description`; one ticket, one commit.
- Run the whole tracker through the adapter skill — page reads, creation,
  comments, and status moves — never a hand-rolled API call. Interface
  `docs/agents/tracker.md`; worked adapter `adapters/notion/`.

## Pull requests

- Base `master`; title `type(TP-<n>): description`.
- The body carries `## Risk`, `## Standards`, and `## Spec`.
- **Create gate.** Never push the task branch or open a pull request on your
  own. Ask in one form — open it now or hold, recommendation open — plus the
  optional **Ask me anything** field, and push and run `gh pr create` only after
  an explicit yes. One pull request per ticket.
- The CI gate and the human risk lane are in `docs/agents/review.md`; a
  risk-lane change needs the review it names, not just green checks.
- **Merge gate.** Merge only when all three hold: `code-review-and-quality`
  returns **Approve** with no Required findings, every check is green, and the
  user explicitly approves the merge in this session. "Green" and "LGTM" are
  not approval; a plan approval is not a merge approval. The agent never
  self-merges and never runs the merge command without that explicit "merge".
- When the gate holds, run
  `gh pr merge <n> --squash --delete-branch`. Never `--merge` or `--rebase` for
  ticket pull requests unless the consumer's overlay explicitly allows it.
- If the user has not approved, post the review verdict and the exact merge
  command, then stop.

## Commands

- **Isolate to the active workspace.** Run the package or workspace script, not
  a root-wide task, when one workspace is in scope.
- **Tests run single-run.** Never watch mode.
- **Zero warnings.** A gate passes only with no error and no warning; fix the
  cause instead of raising a threshold or allowing the lint.
- **Typecheck:** the touched stack's typecheck command in its gate file, or the
  workspace's `typecheck` script. Report the exact command you ran.
- A dev server is the user's: hand off the command and the click-path, never
  start it.
- Never declare a change verified from a build artifact or a cached result.
- Run the narrowest check that covers the change: one test file, scoped lint and
  format. A root-wide check dumps context you then pay for on every turn.
- **Gate per stack.** Run only the gate file for the workspace the change
  touches (see **Gates**); never run another stack's gate.
- A change that touches only docs or config skips red/green: the touched
  stack's format check and scoped lint on those paths are its test.

## Browser relay forms

Filling an external form in a real user session is a one-way action: the page
submits to a third party. Keep attachment explicit and fill it like a person.

- Attach only with `app: "relay"` and an explicit `target`; never a throwaway
  browser or an unrequested tab.
- Fill fields with real typing and selection events. Never assign `.value` or
  dispatch synthetic input.
- Never press Submit, Send, Apply, Finish, or open a file-upload dialog; stop
  and leave the click to the user.
- Never touch legal-entity, equity, banking, or declaration controls.
- Report truncation, dropdown selections that did not verify, and every field
  the page revealed after a change; the visible form is not the whole form.

## Migrations

- **Drizzle migrations are never randomly named.** `drizzle-kit generate`
  writes a random suffix; rename the SQL file to the next zero-padded sequence
  plus a snake_case description of the change (`0042_add_notes_field.sql`) and
  update that file's `tag` in `meta/_journal.json` to match. Never leave the
  generated random name and never invent one for a hand-written migration.

## Decisions and ADRs

A decision becomes an ADR only when all three hold: hard to reverse, surprising
without context, and the result of a real trade-off. Write
`docs/adr/NNNN-kebab-title.md` (next number, never reused) with `Status`,
`Date`, `Context`, `Decision`, `Alternatives`, `Consequences`, and add a row to
`docs/adr/README.md`. A reversed decision is marked `Superseded by NNNN`, never
deleted.

Everything else decided stays in the plan and the ticket's `## Decisions`
bullets.
`GLOSSARY.md` is vocabulary only: no implementation decisions, no spec, no
notes. Product invariants belong in the consumer's overlay, not in this
portable contract.
