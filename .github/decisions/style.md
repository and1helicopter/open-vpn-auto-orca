# Style

- Smallest complete change; no options, panels or abstractions nobody asked for.
- Pure functions in `logic.ts`, I/O in `worker.ts`; every new rule gets a test.
- Code comments: avoid them; write one only where the code would be read wrong without it, 1-3 lines.
  A member that needs one gets a TS JSDoc `/** */`. Rationale and history go to `.github/`, never to source.
- Known limits: `// shortcut: <limit>, <when to upgrade>`.
- User-facing text (manifest, README, status bar, notifications) in English; chat with the user in Russian.
