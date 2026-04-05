export const WORLDLY_WORKSPACE_GUIDE = `# Worldly Workspace Guide

This workspace is Worldly's canonical Markdown state.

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
- Preserve the current section structure already present in today.md unless preferences or the user explicitly imply a different one.
- Keep the plan realistic.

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
`;
