# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

This is a single-context repo. When a skill says `GLOSSARY.md`, use **`docs/sdd/ Glossary.md`** (the file name starts with a space, so quote the path). Update terms there; don't create a `GLOSSARY.md` at the repo root.

## Before exploring, read these

- **`docs/sdd/ Glossary.md`**: the project's vocabulary.
- **`docs/rules/`**: the game rules (`san-juan-cards.md`, `san-juan-victory.md`). They win over the glossary when the two disagree on a rule.
- **`docs/adr/`**: ADRs that touch the area you're about to work in.

If `docs/adr/` doesn't exist, **proceed silently**. Don't flag its absence; don't suggest creating it upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates it lazily when a decision needs recording.

## File structure

```
/
├── docs/
│   ├── adr/              ← created when the first ADR is needed
│   ├── rules/
│   └── sdd/
│       └──  Glossary.md
├── app/
├── server/
└── types/
```

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `docs/sdd/ Glossary.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0007 (event-sourced orders), but worth reopening because…_
