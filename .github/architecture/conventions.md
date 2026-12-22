# Conventions — OpenVPN keeper

## Behavior model

`memory = { keep: boolean, window: string | null }` persisted in `storage:own` under `memory`.
`window` is the local date (`YYYY-MM-DD`) of the work window the worker last saw itself inside,
`null` outside work hours. `step()` applies, in order:

1. `workWindow(now) !== memory.window`: entering a window sets `keep = true`, leaving sets `keep = false`.
   Because `window` is a date, a manual disconnect at 11:00 is not undone at 11:00:15, nor by an Orca
   restart the same day, but is undone by the next work day's start.
2. Otherwise, a state change between two observed ticks:
   - into `connected` while `keep = false` → `keep = true` (connected by hand, here or in Connect);
   - `connected` → `disconnected` with `manual` while `keep = true` → `keep = false`.
3. First tick after worker start (`prev` undefined): nothing inferred from the current state.

Leaving work hours stops reconnecting but never disconnects.

Action: `keep && state === 'disconnected'` → connect, at most every 90 s, 5 attempts, then one
notification and silence until state or `keep` changes (`attempts` reset). `connecting` is left alone.

## Reading OpenVPN Connect state

`parseLog(tail)` over the last 64 KiB of `%APPDATA%\OpenVPN Connect\log\ovpn.log`:

- latest of `EVENT: CONNECTED`, `EVENT: DISCONNECTED`, `OpenVPN core ` (session start),
  `EVENT: RECONNECTING` decides `connected` / `disconnected` / `connecting`; empty log = disconnected;
- `manual` = text between the last `CONNECTED` and the last `DISCONNECTED` contains
  `signaling tun destroy event` and none of the drop markers (`DROP` regex).

Real log orders seen: manual — `CONNECTED, tun destroy, DISCONNECTED`; session expiry —
`NEED_CREDS, DISCONNECTED, tun destroy`; keepalive loss — `KEEPALIVE_TIMEOUT, RECONNECTING..., DISCONNECTED, NEED_CREDS`.

## Driving OpenVPN Connect

- `--list-profiles` → JSON array `{id, name, ...}` after a blank line (`execFile`, 20 s timeout).
- `--connect-shortcut=<id>` and `--disconnect-shortcut`: `spawn` detached + `unref`, not awaited.
- `--quit` closes the running app (and its in-app popups); run before a reconnect, then wait 3 s.
- Profile setting matches `id` or `name`; empty → first profile.

## Patterns

- `System` interface (`readLog`, `run`, `launch`, `sleep`, `now`) with `useSystem()` for tests; production is `nodeSystem`.
- Worker tests drive time by mutating the stub clock and calling `openvpn.status`, which runs a tick.
- Node APIs are typed by hand in `src/node.d.ts` (plugin ships no `node_modules`).
- Status bar item `vpn` is updated with `statusBar.update` (text, tone, tooltip) after every tick and command.
- Known limits are marked `shortcut:` in code (no windows across midnight; no stuck-connecting timeout).
