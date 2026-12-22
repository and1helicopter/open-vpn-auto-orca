# fix/open-vpn-auto-start

- Problem: the "Connection failed" popup in OpenVPN Connect blocked every retry.
- Fix: `--quit` before a reconnect, only when the log shows an explicit DISCONNECTED; `tick` now shares the in-flight run.
- Not verified live: `--quit` against a running app with the popup (would touch the user's VPN). Read from `app.asar` only.
