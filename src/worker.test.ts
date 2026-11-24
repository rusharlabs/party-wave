// Runs src/worker.ts's activate(orca) over a mock host, against real files in a temporary folder.
process.env.TZ = 'America/Sao_Paulo'
import { assert, mockHost, mountWorker, test } from 'orca/testing'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as main from './worker'

const ID = 'repo-1::/work/project'

function workspace(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'hpp-lanes-'))
  mkdirSync(join(root, '.claude', 'lanes'), { recursive: true })
  for (const [name, content] of Object.entries(files)) writeFileSync(join(root, '.claude', 'lanes', name), content)
  return root
}

function hostFor(path: string | null) {
  return mockHost({
    results: {
      'workspace.readContext': path === null ? null : { workspaceId: ID, branch: 'main', displayName: 'project', terminals: [] },
      'workspace.list': { workspaces: path === null ? [] : [{ id: ID, kind: 'worktree', name: 'project', path, branch: 'main', hostId: 'local' }], truncated: false }
    }
  })
}

const REGISTRY = JSON.stringify({ schema_version: '1.0', lanes: {
  'exec-1': { role: 'executor', model: 'claude-sonnet-5-5', heartbeat_at: '2026-11-21T17:50:09' },
  'rev-x': { role: 'reviewer', model: 'gpt-6.1-sol', heartbeat_at: 'not a time' } } })
const BOARD = [
  { ts: '2026-11-21T17:00:00', item_id: 'S1', state: 'CLAIMED', lane_id: 'exec-1' },
  { ts: '2026-11-21T17:10:00', item_id: 'S1', state: 'CHECKPOINT-READY', lane_id: 'exec-1' },
  { ts: '2026-11-21T17:20:00', item_id: 'S2', state: 'NEEDS-FIX', lane_id: 'rev-x' }
].map((event) => JSON.stringify(event)).join('\n') + '\n'

test('reads the lanes and the latest state of each item, and asks only for workspace:read', async () => {
  const worker = await mountWorker(main, { host: hostFor(workspace({ 'registry.json': REGISTRY, 'board.jsonl': BOARD })) })
  const answer = await worker.request('lanes.snapshot')
  assert.equal(answer.found, true)
  assert.deepEqual(answer.lanes.map((lane) => [lane.id, lane.role, lane.model]),
                   [['exec-1', 'executor', 'claude-sonnet-5-5'], ['rev-x', 'reviewer', 'gpt-6.1-sol']])
  // lane-kit writes the registry in UTC without an offset (review of 22/11, RC-02).
  assert.equal(answer.lanes[0].heartbeatMs, Date.UTC(2026, 10, 21, 17, 50, 9))
  assert.equal(answer.lanes[1].heartbeatMs, null)
  assert.deepEqual(answer.items.map((item) => [item.id, item.state, item.lane]),
                   [['S1', 'CHECKPOINT-READY', 'exec-1'], ['S2', 'NEEDS-FIX', 'rev-x']])
  assert.deepEqual(answer.problems, [])
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('a folder without lane-kit is not found, and says so', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hpp-lanes-empty-'))
  const worker = await mountWorker(main, { host: hostFor(root) })
  const answer = await worker.request('lanes.snapshot')
  assert.equal(answer.found, false)
  assert.deepEqual([answer.lanes, answer.items], [[], []])
  await worker.deactivate()
})

test('CONTROL no focused workspace reads nothing', async () => {
  const worker = await mountWorker(main, { host: hostFor(null) })
  const answer = await worker.request('lanes.snapshot')
  assert.equal(answer.found, false)
  assert.deepEqual(answer.problems, ['No workspace is focused.'])
  await worker.deactivate()
})

test('corrupt files become problems the panel shows, never an exception', async () => {
  const worker = await mountWorker(main, { host: hostFor(workspace({ 'registry.json': '{not json', 'board.jsonl': 'nope\n' + BOARD })) })
  const answer = await worker.request('lanes.snapshot')
  assert.equal(answer.found, true)
  assert.deepEqual(answer.lanes, [])
  assert.deepEqual(answer.problems, ['registry.json is not valid JSON', '1 board line(s) are not valid JSON'])
  assert.equal(answer.items.length, 2)
  await worker.deactivate()
})
