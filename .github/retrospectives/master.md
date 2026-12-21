# Retrospective — master (OpenVPN keeper 0.1.0)

## 2026-12-21 — first version

**What was done.** Built the plugin from scratch: work-hours / manual-intent state machine, OpenVPN
Connect log parser, CLI-driven connect/disconnect, status bar, 4 commands, 5 settings, 10 tests.
Loaded into Orca as a dev plugin; the user approved it. Later: settings text states the times are
this computer's time zone.

**How it was solved.** Found the installed client (OpenVPN Connect 3, not OpenVPN GUI), its hidden
shortcut flags in `app.asar`, and real log sequences for manual vs dropped disconnects; encoded those
sequences as test fixtures. Reused the sibling `wplan-orca` plugin layout (manifest, tsconfig,
`node.d.ts`, `useX()` test seam).

**Solved status.** Working and tested with stubs; real `--connect-shortcut` / `--disconnect-shortcut`
not exercised on the machine (would drop the live VPN). Disconnect confirmation dialog and saved
password requirement are documented, not verified.

**What could be better.** Ask about the VPN client first instead of discovering it; verify the
shortcut flags once with the user present. Time zone of settings should have been stated up front.

**Durable lessons.** Promoted to `decisions/lessons.md` (hidden CLI flags, log as state source,
NEED_CREDS ordering, dev-load approval flow, state the clock in settings).
