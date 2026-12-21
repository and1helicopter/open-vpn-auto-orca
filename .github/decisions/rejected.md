# Rejected

- Running `openvpn.exe` with own `.ovpn`/TOTP handling (as in Quanghau123/orca-openvpn-auto): the user
  already uses OpenVPN Connect with saved credentials; duplicating it is far more code and risk.
- Detecting state via `Get-NetAdapter` (TAP/DCO adapter Up): slow PowerShell call every tick and cannot
  tell a manual disconnect from a drop; the Connect log can.
- Awaiting `OpenVPNConnect.exe --connect-shortcut` with `execFile`: if Connect was not running, the
  process is the app itself and a timeout would kill it.
- A separate "keep alive" switch: any manual connect already means "keep it up".
- A panel: status bar + commands + settings cover the job.
