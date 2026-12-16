# Triage Labels

The skills speak in terms of five canonical triage roles. The Notion board has no labels, so this file maps
those roles to the board's **Status** property where there is a match.

| Role in mattpocock/skills | In our tracker | Meaning |
|---|---|---|
| `needs-triage` | Status: Not Started, with no Priority set | Maintainer needs to evaluate this task |
| `needs-info` | No equivalent: leave a comment on the page | Waiting on reporter for more information |
| `ready-for-agent` | No equivalent: Status: Not Started, with Priority set | Fully specified, ready for an AFK agent |
| `ready-for-human` | No equivalent: Status: Not Started, with Priority set | Requires human implementation |
| `wontfix` | Status: Archived | Will not be actioned |

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding value from this
table. Where there is no equivalent, say so to the user instead of inventing a new property or option.
