// `orca plugin test .` runs this in Node with the same runtime and checks Orca uses.
import { assert, mockHost, mount, test } from 'orca/testing'
import type { Snapshot } from './board'
import * as panel from './panel'

const FOUND: Snapshot = {
  workspace: 'project', path: '/work/project', found: true, problems: ['showing 100 of 120 lanes'],
  lanes: [{ id: 'exec-1', role: 'executor', model: 'claude-sonnet-5-5', heartbeatMs: Date.now() - 60_000 }],
  items: [{ id: 'S1', state: 'UNDER-REVIEW', lane: 'exec-1', atMs: null }]
}

test('shows the lanes, the board and the terminal command that shows the same', async () => {
  let answer = FOUND
  const view = await mount(panel, { host: mockHost({ requests: { 'lanes.snapshot': () => answer } }) })
  assert.ok(view.find({ label: 'exec-1' }), 'the lane is listed')
  assert.ok(view.find({ label: 'S1' })?.text.includes('UNDER-REVIEW'), 'the item shows its state')
  assert.ok(view.find({ text: /lane_dashboard\.py snapshot --project-dir \/work\/project/ }), 'terminal parity line')
  assert.ok(view.find({ text: 'showing 100 of 120 lanes' }), 'problems are visible')

  answer = { ...FOUND, items: [{ id: 'S1', state: 'VERIFIED', lane: 'exec-1', atMs: null }] }
  await view.press({ text: 'Refresh' })
  assert.ok(view.find({ label: 'S1' })?.text.includes('VERIFIED'), 'refresh asks the worker again')
  assert.deepEqual(view.errors, [])
  assert.deepEqual(view.refusals, [])
  await view.unmount()
})

test('a workspace without lane-kit gets an empty state, not an empty list', async () => {
  const empty: Snapshot = { workspace: 'other', path: '/work/other', found: false, lanes: [], items: [], problems: [] }
  const view = await mount(panel, { host: mockHost({ requests: { 'lanes.snapshot': () => empty } }) })
  assert.ok(view.find({ label: 'No HPP lanes here' }))
  assert.equal(view.find({ label: /^Lanes/ }), null)
  await view.unmount()
})

test('a worker failure is shown, not swallowed', async () => {
  const view = await mount(panel, { host: mockHost({ requests: { 'lanes.snapshot': () => { throw new Error('disk on fire') } } }) })
  assert.ok(view.find({ text: /disk on fire/ }))
  await view.unmount()
})

test('tones follow where the item is', () => {
  assert.deepEqual(['CLAIMED', 'UNDER-REVIEW', 'NEEDS-FIX', 'VERIFIED'].map(panel.toneOf),
                   ['neutral', 'accent', 'warning', 'success'])
})
