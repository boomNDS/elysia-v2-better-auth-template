# Agent skills for this template

Use the project rules in [AGENTS.md](../AGENTS.md) with a small set of complementary skills. The default workflow is **understand the requirement → write a failing test → implement → verify**.

## Recommended set

| Skill                                      | Job in this repository                                                | Source                                                                                                   |
| ------------------------------------------ | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Ponytail                                   | Keep the implementation small and complete                            | [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail/blob/main/skills/ponytail/SKILL.md) |
| Elysia (`elysiajs`)                        | Elysia 2 route signatures, lifecycle, schemas, and typed composition  | [Official Elysia skill](https://github.com/elysiajs/skills/blob/main/elysia/SKILL.md)                    |
| Superpowers                                | Clarify substantial new requirements, plan, test first, debug, verify | [obra/superpowers](https://github.com/obra/superpowers)                                                  |
| Matt Pocock's questioning skills, optional | Stress-test ambiguous requirements and terminology when requested     | [mattpocock/skills](https://github.com/mattpocock/skills)                                                |

The inspected Elysia skill explicitly targets v2 RC releases. Still check the project's manifest and installed types; a skill update must not silently upgrade the framework. Ponytail sets implementation style, while the selected planning workflow handles requirements. Neither replaces framework knowledge or tests.

Superpowers is the default requirements workflow for this project. Matt's `grilling` is an optional interview tool; `grill-with-docs` adds domain documentation. Choose one interview process for a requirement. These are questioning workflows, so invoke them when questions are useful rather than for every tiny edit.

## Install for this project

Ponytail and Superpowers were already available in the authoring session. This does not mean they are installed for every contributor or agent. No additional skills were installed by this documentation change.

From the project root, inspect available skills before installing:

```bash
bunx skills add elysiajs/skills --list
bunx skills add DietrichGebert/ponytail --list
```

Select only the needed skills for Codex:

```bash
bunx skills add elysiajs/skills --skill elysiajs -a codex
bunx skills add DietrichGebert/ponytail --skill ponytail -a codex
```

Use the installed Superpowers plugin if your agent already provides it. For a fresh Codex setup, use the official installation guidance linked from the [Superpowers repository](https://github.com/obra/superpowers); avoid installing a second copy with conflicting versions.

Optional Matt Pocock interview tool:

```bash
bunx skills add mattpocock/skills --list
bunx skills add mattpocock/skills --skill grilling -a codex
```

These are project-scoped commands; no `-g` flag is used. Review the installed files and any generated skills lockfile before committing. The commands are documented from the [Skills CLI guidance](https://github.com/vercel-labs/skills), but were not executed in this change. Confirm prerequisites with the current CLI documentation if `bunx` cannot launch it.

## How to ask for work

For a new requirement:

> Use Superpowers brainstorming to clarify this requirement. Read the current implementation first. Once the behavior is agreed, write a failing unit or integration test before implementation. Use Ponytail and the Elysia 2 skill while building.

For a clear bug:

> Reproduce this bug with a failing test, trace the cause, and make the smallest complete fix. Run the full suite and type checks.

For deeper requirement questioning:

> Use Matt Pocock's grilling skill to challenge this requirement and uncover missing decisions. Reuse answers already in the code or conversation.

For a simple documentation edit, update the document directly and check formatting and links. Test-first applies to behavior, not artificial tests of prose.
