# OpenVPN keeper

Orca plugin that keeps the OpenVPN Connect (v3, Windows) tunnel up when you need it.

- **Work hours** (settings: start, end, working days): when the VPN drops, it is connected again.
- **Off hours**: the VPN is reconnected only if you connected it yourself (here or in OpenVPN Connect).
- **Disconnect by hand** (status bar click, the `OpenVPN: Disconnect` command, or the Disconnect
  button in OpenVPN Connect): no reconnects until you connect again or the next work day starts.
- When work hours end, it stops reconnecting but does not disconnect you.
- Before reconnecting it closes OpenVPN Connect (`--quit`), so a "Connection failed" popup cannot block it.
- After 5 failed attempts (90 s apart) it stops and shows a notification; connecting by hand resets it.

Status bar `VPN: connected / connecting / off`: a click connects or disconnects; the tooltip shows the
mode. Commands: Connect / Disconnect, Connect and keep it up, Disconnect, Status.

How it works: every 15 s it reads the tail of `%APPDATA%\OpenVPN Connect\log\ovpn.log`. The last
`EVENT: CONNECTED / DISCONNECTED` gives the state; a disconnect is "by hand" when the tun is torn down
right after `CONNECTED` with no `NEED_CREDS`, `RECONNECTING`, `KEEPALIVE` etc. in between. It connects
with `OpenVPNConnect.exe --connect-shortcut=<profile id>` and disconnects with `--disconnect-shortcut`.
The profile password must be saved in OpenVPN Connect, otherwise it asks for it on every reconnect.

## Develop

```sh
orca plugin types .
orca plugin test . --json
orca plugin check . --json
npx -p typescript tsc -p .
orca plugin dev load .
```
