import { assert, test } from 'orca/testing'
import { parseLog, step, workWindow, type Memory, type Status } from './logic'

const s = { startTime: '09:00', endTime: '18:00', workDays: '12345' }
const at = (iso: string) => new Date(iso)

// Fragments of a real ovpn.log.
const CONNECTED = '⏎[Dec 18, 2026, 18:11:11] Connected via TUN_WIN\n⏎[Dec 18, 2026, 18:11:11] EVENT: CONNECTED zaika@host:61194 via /UDP⏎'
const BY_HAND = `${CONNECTED}[Dec 18, 2026, 18:14:56] SetupClient: signaling tun destroy event\n⏎[Dec 18, 2026, 18:14:56] EVENT: DISCONNECTED ⏎`
const EXPIRED = `${CONNECTED}[Dec 18, 2026, 22:02:17] Creds: UsernameSessionId/PasswordEmpty\n⏎[Dec 18, 2026, 22:02:17] EVENT: NEED_CREDS ⏎[Dec 18, 2026, 22:02:17] EVENT: DISCONNECTED ⏎[Dec 18, 2026, 22:02:17] SetupClient: signaling tun destroy event\n`
const TIMEOUT = `${CONNECTED}[Dec 19, 2026, 13:50:37] Session invalidated: KEEPALIVE_TIMEOUT\n⏎[Dec 19, 2026, 13:50:39] EVENT: RECONNECTING ⏎[Dec 19, 2026, 13:50:39] EVENT: RESOLVE ⏎`
const GAVE_UP = `${TIMEOUT}[Dec 19, 2026, 13:50:50] EVENT: DISCONNECTED ⏎[Dec 19, 2026, 13:50:50] EVENT: NEED_CREDS ⏎`
const STARTING = `${BY_HAND}[Dec 21, 2026, 07:27:00] OpenVPN core 3.11.3 win x86_64\n`

test('work window: inside, edges, weekend, bad settings', () => {
  assert.equal(workWindow(at('2026-12-21T09:00'), s), '2026-12-21')
  assert.equal(workWindow(at('2026-12-21T17:59'), s), '2026-12-21')
  assert.equal(workWindow(at('2026-12-21T08:59'), s), null)
  assert.equal(workWindow(at('2026-12-21T18:00'), s), null)
  assert.equal(workWindow(at('2026-12-20T12:00'), s), null) // Sunday
  assert.equal(workWindow(at('2026-12-20T12:00'), { ...s, workDays: '7' }), '2026-12-20')
  assert.equal(workWindow(at('2026-12-21T12:00'), { ...s, endTime: '08:00' }), null)
})

test('log: connected, connecting, manual and dropped disconnects', () => {
  assert.deepEqual(parseLog(''), { state: 'disconnected', manual: false })
  assert.deepEqual(parseLog(CONNECTED), { state: 'connected', manual: false })
  assert.deepEqual(parseLog(BY_HAND), { state: 'disconnected', manual: true })
  assert.deepEqual(parseLog(EXPIRED), { state: 'disconnected', manual: false })
  assert.deepEqual(parseLog(TIMEOUT), { state: 'connecting', manual: false })
  assert.deepEqual(parseLog(GAVE_UP), { state: 'disconnected', manual: false })
  assert.deepEqual(parseLog(STARTING), { state: 'connecting', manual: false })
})

const off: Status = { state: 'disconnected', manual: false }
const byHand: Status = { state: 'disconnected', manual: true }
const on: Status = { state: 'connected', manual: false }

test('step: work hours start and end flip keep', () => {
  const night: Memory = { keep: false, window: null }
  assert.deepEqual(step(night, '2026-12-21', off, undefined).mem, { keep: true, window: '2026-12-21' })
  assert.deepEqual(step({ keep: true, window: '2026-12-21' }, null, on, 'connected').mem, { keep: false, window: null })
})

test('step: off hours, connecting by hand keeps it, disconnecting by hand stops it', () => {
  const kept = step({ keep: false, window: null }, null, on, 'disconnected').mem
  assert.equal(kept.keep, true)
  assert.equal(step(kept, null, off, 'connected').mem.keep, true) // a drop
  assert.equal(step(kept, null, byHand, 'connected').mem.keep, false)
})

test('step: manual disconnect in work hours holds until the next work day, not the next tick', () => {
  const day: Memory = { keep: true, window: '2026-12-21' }
  const stopped = step(day, '2026-12-21', byHand, 'connected').mem
  assert.equal(stopped.keep, false)
  assert.equal(step(stopped, '2026-12-21', byHand, 'disconnected').mem.keep, false)
  assert.equal(step(stopped, '2026-12-22', byHand, 'disconnected').mem.keep, true)
})

test('step: first tick after start infers nothing from the current state', () => {
  assert.equal(step({ keep: false, window: null }, null, on, undefined).mem.keep, false)
})
