# CLAUDE.md — OpenVPN keeper

Orca plugin (`trusted-worker`, TypeScript, no build step, no npm deps) that keeps the OpenVPN Connect v3
tunnel up on Windows: always in work hours, off hours only after the user connected by hand.

## Identity and Style

- Single owner and decision-maker: the user. Talk to the user in Russian; code, manifest, docs in English.
- Optimize for: smallest complete change, never break the user's live work VPN.
- Details: `.github/decisions/identity.md`, `style.md`.

## Principles

- Control OpenVPN Connect through its own CLI and log; never run `openvpn.exe` or touch credentials.
- Pure rules live in `src/logic.ts` and are tested; `src/worker.ts` only does I/O and Orca calls.
- Anything that talks to OpenVPN Connect goes through the `System` interface so tests stub it.
- Comments only where code would be read wrong; 1-3 lines; rationale goes to `.github/`.

## What NOT to Do

- Do not run `--connect-shortcut` / `--disconnect-shortcut` on the user's machine without asking: it drops the live VPN.
- Do not approve the plugin (`orca plugin dev load --approve`) for the user: it grants code execution.
- Do not add a panel, npm packages, or `@types/node`; declare the Node APIs used in `src/node.d.ts`.
- See `.github/decisions/rejected.md`.

## Project Knowledge System

| Path | Purpose |
|---|---|
| `.github/copilot-instructions.md` | Navigation map, kept in sync with this file |
| `.github/architecture/conventions.md` | How the plugin works, patterns, Orca API notes |
| `.github/decisions/` | identity, rules, style, rejected, lessons |
| `.github/plans/` | Multi-phase plans `YYYY-MM-DD-feature.md` |
| `.github/retrospectives/<branch>.md` | One retrospective per task branch, appended |

## Build Commands

```sh
orca plugin types .            # writes .orca/types (gitignored); run once after clone
orca plugin test . --json      # node test runner over src/*.test.ts
orca plugin check . --json     # manifest validation
npx -p typescript tsc -p .     # type check
orca plugin dev load .         # load into Orca; first time needs --approve <fingerprint> from the user
orca plugin logs local.openvpn-keeper
```

## Architecture

```
orca-plugin.json   manifest: commands, status bar item "vpn", settings, capabilities
src/logic.ts       parseHm, scheduleError, workWindow, parseLog, step (pure)
src/worker.ts      activate(): 15 s tick, commands, status bar; System = Node I/O (swappable)
src/node.d.ts      minimal Node typings: child_process, fs/promises, process.env
src/*.test.ts      logic + worker tests (orca/testing mountWorker, mockHost)
```

Data flow per tick: read tail (64 KiB) of `%APPDATA%\OpenVPN Connect\log\ovpn.log` → `parseLog` →
`step(memory, workWindow(now), status, prevState)` → persist `memory` in `storage:own` →
if `keep` and disconnected: `OpenVPNConnect.exe --connect-shortcut=<profile id>` (detached, 90 s apart,
5 attempts, then one notification) → `statusBar.update`.

State: `memory = { keep, window }` in plugin storage; `prev`, `attempts`, `error` in worker memory.

Commands: `openvpn.toggle` (status bar click), `openvpn.connect`, `openvpn.disconnect`, `openvpn.status`.
Settings: `startTime`, `endTime` (local machine time), `workDays` (`12345`), `profile`, `connectPath`.

## Key Lessons Learned

Full list: `.github/decisions/lessons.md`. Critical:
- OpenVPN Connect 3 has hidden CLI flags `--connect-shortcut=<id>` / `--disconnect-shortcut` (not in `--help`).
- Manual vs dropped disconnect is read from the log: `signaling tun destroy event` right after `CONNECTED`
  with no `NEED_CREDS|AUTH_FAILED|RECONNECTING|KEEPALIVE|Session invalidated|NETWORK_UNREACHABLE`.
- Launch Connect detached: when no instance runs, the launched process becomes the app and never exits.
- Transitions are inferred only between two observed ticks; the first tick after start infers nothing.

## Git Workflow

- Single branch `master`, personal project. Commit only when the user asks.
- Never commit `.orca/` (generated types) or secrets.

## End-of-Feature Checklist

1. `orca plugin test . --json`, `orca plugin check . --json`, `tsc` all green.
2. New rule in `logic.ts` has a test; new I/O goes through `System`.
3. README and settings descriptions match behavior.
4. Durable lesson → `.github/decisions/lessons.md`; retrospective appended.
5. Run `update-project-docs`.

## Agents & Skills

| Skill (user-scoped, `~/.agents/skills/`) | Use |
|---|---|
| `orca-cli` | Orca CLI: plugins, worktrees, terminals |
| `ponytail`, `ponytail-review`, `ponytail-audit` | Minimal-change coding and review |
| `update-project-docs` | Keep this file and `.github/` in sync |
| `caveman*` | Compressed communication mode |
