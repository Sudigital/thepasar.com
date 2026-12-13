---
name: to-spec
description: Turn the current conversation into a spec and publish it as the tracker ticket. Use when the design is already settled and another interview would only repeat it.
disable-model-invocation: true
---
# To spec

Task-stage fast path: synthesize what the conversation and the codebase already
establish into one ticket, then hand it to Build. There is no interview. If a
decision is still open, run `skill://grilling` or `skill://grill-with-docs`
first and return once the design is settled.

Read `GLOSSARY.md` and the tracker interface `docs/agents/tracker.md`, and load
the adapter skill before the first board call - the adapter is the only
transport. Read the ADRs in the area you are touching.

## 1. Explore and settle the seams

Explore the repo if the conversation has not already done so. Use the
glossary's terms and respect the ADRs.

Name the seam at which the spec will be proven: the highest existing seam, and
one seam if one will do. Put the proposed seams and the drafted spec to the
user in one `ask` form, recommendation proceed, plus the optional **Ask me
anything** field. The form is a confirmation gate, not an interview. Nothing is
written before the answer.

## 2. Publish one ticket

The spec is the ticket. Through the adapter, search first, then create exactly
one ticket and set it to `planned`; never a second ticket for the same work.
Write `Description` as one or two sentences (the solution), then the body in the
order `docs/agents/tracker.md` defines:

- `## Problem` - the problem from the user's perspective, plus what is out of
  scope.
- `## Acceptance criteria` - one bullet per observable condition; mandatory.
- `## Plan` - one checklist item per step, each naming its artifact and its
  proof.
- `## Verify` - the exact command or click path.
- `## Decisions` - the implementation and testing decisions that did not earn
  an ADR.

Keep the body at most 80 lines and 20 blocks / 4 KB; `docs/agents/domain.md`
holds the caps. The spec carries no file paths or code snippets that will age
quickly, except a prototype snippet that states a decision more precisely than
prose.

## 3. Branch and hand off

Cut `<type>/<PREFIX>-<n>` from `origin/<BASE_BRANCH>` on a clean tree. Write the
Build handoff exactly as `skill://handoff` specifies: ticket and URL, branch,
`HEAD`, the first unticked step and its seam, the exact first command.
`skill://tdd` starts in a fresh context from that file.

If the tracker adapter cannot run, stop: no branch, no `curl` fallback, no
fabricated ticket.
