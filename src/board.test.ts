// The pure readers of the lane-kit files. Run with a timezone that is not UTC, the case the review of
// 22/11 (RC-02) found wrong: the registry writes UTC, the board writes local time, neither with an offset.
process.env.TZ = 'America/Sao_Paulo'
import { assert, test } from 'orca/testing'
import { localMs, parseBoard, parseRegistry, utcMs } from './board'

test('the registry heartbeat is UTC and the board time is local', () => {
  const { lanes } = parseRegistry(JSON.stringify({ lanes: { a: { heartbeat_at: '2026-11-22T12:00:00' } } }))
  assert.equal(lanes[0].heartbeatMs, Date.UTC(2026, 10, 22, 12, 0, 0))
  const { items } = parseBoard(JSON.stringify({ ts: '2026-11-22T12:00:00', item_id: 'S1', state: 'CLAIMED' }))
  assert.equal(items[0].atMs, new Date(2026, 10, 22, 12, 0, 0).getTime())
  assert.equal(utcMs('2026-11-22T12:00:00'), Date.UTC(2026, 10, 22, 12, 0, 0))
  assert.equal(localMs('2026-11-22T12:00:00'), new Date(2026, 10, 22, 12, 0, 0).getTime())
})

test('CONTROL a timestamp in any other form is null, never a guess', () => {
  for (const value of ['', '2026-11-22', '2026-11-22T12:00:00Z', '2026-11-22 12:00:00', 7, null]) {
    assert.equal(utcMs(value), null)
    assert.equal(localMs(value), null)
  }
})

test('a board line that is valid JSON but not an event is skipped, and the rest is read', () => {
  const event = JSON.stringify({ ts: '2026-11-22T12:00:00', item_id: 'S1', state: 'CLAIMED', lane_id: 'a' })
  const { items, problems } = parseBoard(['null', '[]', '7', event].join('\n'))
  assert.deepEqual(items.map((item) => item.id), ['S1'])
  assert.deepEqual(problems, ['3 board line(s) are not events'])
})
