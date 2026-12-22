import { assert, mockHost, mountWorker, test } from 'orca/testing'
import * as main from './worker'

const PROFILES = '\n[{"id":"111","name":"office [intra]"},{"id":"222","name":"backup"}]'
const DOWN = '⏎[Dec 18, 2026, 22:02:17] EVENT: NEED_CREDS ⏎[Dec 18, 2026, 22:02:17] EVENT: DISCONNECTED ⏎'

function fake(now: string, log = DOWN) {
  const launched: string[][] = []
  const clock = { now: new Date(now) }
  const quits: string[][] = []
  main.useSystem({
    readLog: async () => log,
    run: async (_exe, args) => {
      if (args[0] === '--quit') quits.push(args)
      return PROFILES
    },
    sleep: async () => undefined,
    launch: (_exe, args) => void launched.push(args),
    now: () => clock.now
  })
  return { launched, quits, clock }
}

const settings = { startTime: '09:00', endTime: '18:00', workDays: '12345', profile: 'backup' }

test('work hours: a dropped VPN is reconnected with the chosen profile', async () => {
  const { launched } = fake('2026-12-21T10:00')
  const host = mockHost({ settings })
  const worker = await mountWorker(main, { host })
  await worker.command('openvpn.status')
  assert.deepEqual(launched, [['--connect-shortcut=222']])
  assert.deepEqual(host.data().storage.memory, { keep: true, window: '2026-12-21' })
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('restarts Connect before connecting, but not when the log does not show a disconnect', async () => {
  for (const [log, expected] of [[DOWN, 1], ['', 0]] as const) {
    const { launched, quits } = fake('2026-12-21T10:00', log)
    const worker = await mountWorker(main, { host: mockHost({ settings }) })
    await worker.command('openvpn.status')
    assert.equal(launched.length, 1)
    assert.equal(quits.length, expected)
    await worker.deactivate()
  }
})

test('off hours: nothing happens until you connect, then drops are reconnected', async () => {
  const { launched, clock } = fake('2026-12-21T20:00')
  const host = mockHost({ settings })
  const worker = await mountWorker(main, { host })
  await worker.command('openvpn.status')
  assert.deepEqual(launched, [])
  assert.match(String(await worker.command('openvpn.connect')), /keep it up/)
  assert.equal(launched.length, 1)
  clock.now = new Date('2026-12-21T20:05')
  await worker.command('openvpn.status')
  assert.equal(launched.length, 2)
  await worker.deactivate()
})

test('disconnect command stops reconnecting even in work hours', async () => {
  const { launched, clock } = fake('2026-12-21T10:00')
  const host = mockHost({ settings })
  const worker = await mountWorker(main, { host })
  await worker.command('openvpn.status')
  await worker.command('openvpn.disconnect')
  assert.deepEqual(launched.at(-1), ['--disconnect-shortcut'])
  clock.now = new Date('2026-12-21T11:00')
  await worker.command('openvpn.status')
  assert.deepEqual(launched.at(-1), ['--disconnect-shortcut'])
  assert.equal((host.data().storage.memory as { keep: boolean }).keep, false)
  await worker.deactivate()
})

test('gives up after five attempts and says so once', async () => {
  const { launched, clock } = fake('2026-12-21T10:00')
  const host = mockHost({ settings })
  const worker = await mountWorker(main, { host })
  for (let i = 0; i < 8; i++) {
    clock.now = new Date(clock.now.getTime() + 120_000)
    await worker.command('openvpn.status')
  }
  assert.equal(launched.length, 5)
  assert.equal(host.callsOf('notifications.show').length, 1)
  await worker.deactivate()
})
