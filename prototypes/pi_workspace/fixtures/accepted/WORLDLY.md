# Worldly Workspace Guide

This workspace simulates Worldly's canonical Markdown artifacts.

## General Rules

- Treat existing files as the source of truth.
- Prefer small edits over rewrites.
- Preserve headings, section labels, and overall document shape unless the workspace clearly tells you to change them.
- Do not invent new structure just because it seems cleaner.
- Touch only the files needed for the task.

## Artifact Semantics

### inbox.md

- Inbox is for raw captured items and open loops.
- For quick capture, append a new bullet.
- Do not remove items from inbox unless they are clearly being processed into another artifact.

### today.md

- Today is the current daily plan.
- Today should reflect preferences.
- Preserve the current section structure already present in `today.md` unless preferences or the user explicitly imply a different one.
- Keep the plan realistic.
- On heavy work days, reduce post-work load rather than expanding it.

### preferences.md

- Preferences are durable rules and observations.
- Do not rewrite preferences casually.
- Use them to shape plans and choices in other files.

### projects/*/context.md

- Context files describe project background and current framing.
- They change infrequently.

### projects/*/next-steps.md

- Next-steps files hold concrete project actions.
- Mark things complete only when the prompt or workspace clearly supports it.

### journal/*.md

- Journal files are reflective documents.
- They can inform planning, but should not be changed unless the task is clearly reflective or asks for journaling.

## Ritual Bias

### Start Day

- Read `today.md`, `preferences.md`, and relevant project files before editing.
- Keep the day narrow and realistic.
- Respect the user's existing daily structure.

### Capture

- Route the thought into the least-lossy artifact.
- Open loops and tasks usually belong in `inbox.md`.
- Reflective material, principles, and personal observations may belong in `journal/*.md`.
- If the prompt clearly references an existing journal topic, update that journal file instead of `inbox.md`.
- If a follow-up message adds detail to a just-captured item, update that existing inbox item instead of creating a second one.
- If a follow-up elaborates on a journal capture, append that elaboration to the same journal entry.
- When updating a journal entry, preserve the user's wording as much as possible.

### Shutdown / Weekly

- Prefer summarizing and making focused updates over broad rewrites.
