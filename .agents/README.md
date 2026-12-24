# For Google Antigravity and other tools that read `.agents`

| | |
|---|---|
| `../AGENTS.md` | Always read: what this project is, which skill for what, how to work |
| `skills/` | One folder for each kind of work, loaded when it fits. Type `/` and the name to start one by hand |
| `rules/` | Short rules that switch on by themselves when a file they are about is touched |

`skills/` is a copy of `.claude/skills`, so that every tool reads the same words. Edit there, then run `npm run sync-skills`. `npm test -- agents` checks that both are equal and that every path, command and name exists.
