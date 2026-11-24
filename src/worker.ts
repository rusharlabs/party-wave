// The plugin's worker: finds the focused workspace's folder and reads its lane-kit files.
// Read-only by design: it opens two files for reading, never writes, never runs a command and
// never reaches the network. The only capability it asks for is workspace:read.
import type { OrcaWorkerApi } from 'orca/worker'
import { open } from 'node:fs/promises'
import { join } from 'node:path'
import { LIMITS, parseBoard, parseRegistry, type Snapshot } from './board'

type Read = { text: string; truncated: boolean; size: number }

/** At most `cap` bytes from the end of the file; null when it does not exist. */
async function readTail(path: string, cap: number): Promise<Read | null> {
  let handle
  try {
    handle = await open(path, 'r')
  } catch (error) {
    if ((error as { code?: string }).code === 'ENOENT') return null
    throw error
  }
  try {
    const { size } = await handle.stat()
    const start = Math.max(0, size - cap)
    const buffer = Buffer.alloc(size - start)
    await handle.read(buffer, 0, buffer.length, start)
    return { text: buffer.toString('utf8'), truncated: start > 0, size }
  } finally {
    await handle.close()
  }
}

export async function snapshot(orca: OrcaWorkerApi): Promise<Snapshot> {
  const empty: Snapshot = { workspace: '', path: '', found: false, lanes: [], items: [], problems: [] }
  const context = await orca.host.call('workspace.readContext')
  if (!context) return { ...empty, problems: ['No workspace is focused.'] }
  const listed = await orca.host.call('workspace.list')
  const row = listed.workspaces.find((workspace) => workspace.id === context.workspaceId)
  if (!row || !row.path) return { ...empty, workspace: context.displayName, problems: ['Orca did not name this workspace folder.'] }
  const result: Snapshot = { ...empty, workspace: context.displayName, path: row.path }
  const lanesDir = join(row.path, '.claude', 'lanes')
  try {
    const registry = await readTail(join(lanesDir, 'registry.json'), LIMITS.registryBytes)
    if (registry) {
      result.found = true
      if (registry.truncated) result.problems.push('registry.json is over 1 MiB: not read')
      else {
        const parsed = parseRegistry(registry.text)
        result.lanes = parsed.lanes
        result.problems.push(...parsed.problems)
      }
    }
    const board = await readTail(join(lanesDir, 'board.jsonl'), LIMITS.boardBytes)
    if (board) {
      result.found = true
      const parsed = parseBoard(board.text, board.truncated)
      result.items = parsed.items
      result.problems.push(...parsed.problems)
    }
  } catch (error) {
    result.problems.push(`could not read .claude/lanes: ${(error as { code?: string }).code ?? 'error'}`)
  }
  return result
}

export default function activate(orca: OrcaWorkerApi): void {
  orca.panels.handle('lanes.snapshot', async () => snapshot(orca))
}
