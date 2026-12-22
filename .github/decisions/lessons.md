# Lessons

- OpenVPN Connect 3 CLI hides `--connect-shortcut=<id>` and `--disconnect-shortcut` from `--help`;
  they are in `resources/app.asar` constants. `--list-profiles` prints JSON and exits.
- The "Connection failed" popup is an in-app modal that blocks `--connect-shortcut`; `--quit` first clears it.
- The Connect log (`%APPDATA%\OpenVPN Connect\log\ovpn.log`) is the most reliable state source and
  shows why a disconnect happened. Check real log fragments before changing `parseLog`; tests use them.
- `EVENT: NEED_CREDS` may come after `DISCONNECTED`, so "last event" alone is wrong; compare only the
  positions of CONNECTED / DISCONNECTED / session start / RECONNECTING.
- Orca dev plugins: `orca plugin dev load .` without `--approve` loads the folder but runs nothing and
  prints the fingerprint; code edits later reload without re-approval, new commands or access need a new one.
- Settings must say which clock the times use; users ask.
