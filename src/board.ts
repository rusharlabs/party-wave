// What the panel shows, read from the lane-kit files of one workspace. Pure functions: no file
// access here (src/worker.ts reads, with size limits), so the tests feed them text.

export type Lane = {
  id: string
  role: string
  model: string
  /** The registry's heartbeat as epoch milliseconds; null when absent or unreadable. */
  heartbeatMs: number | null
}

export type Item = {
  id: string
  state: string
  lane: string
  atMs: number | null
}

export type Snapshot = {
  /** The workspace name Orca shows; "" when no workspace is focused. */
  workspace: string
  /** The workspace folder; "" when Orca did not name one. */
  path: string
  /** True when the folder has lane-kit state (.claude/lanes/registry.json or board.jsonl). */
  found: boolean
  lanes: Lane[]
  items: Item[]
  /** Everything read that could not be shown: an oversized or corrupt file, a cut list. */
  problems: string[]
}

export const LIMITS = { registryBytes: 1 << 20, boardBytes: 4 << 20, lanes: 100, items: 200 } as const

// lane-kit writes both files without an offset, in two clocks: the registry (`_lane_io`) in UTC, the
// board's `ts` (`time.strftime`) in local time. Reading the registry as local time put every heartbeat
// hours off outside UTC (review of 22/11, RC-02). Anything not in that exact form is null, never a guess.
const NAIVE = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/

/** A registry time ("2026-11-21T17:50:09", UTC). */
export function utcMs(value: unknown): number | null {
  if (typeof value !== 'string' || !NAIVE.test(value)) return null
  const ms = Date.parse(`${value}Z`)
  return Number.isFinite(ms) ? ms : null
}

/** A board time ("2026-11-21T14:50:09", local); JavaScript reads that form as local time too. */
export function localMs(value: unknown): number | null {
  if (typeof value !== 'string' || !NAIVE.test(value)) return null
  const ms = new Date(value).getTime()
  return Number.isFinite(ms) ? ms : null
}

function text(value: unknown, fallback: string): string {
  return typeof value === 'string' && value ? value : fallback
}

export function parseRegistry(raw: string): { lanes: Lane[]; problems: string[] } {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return { lanes: [], problems: ['registry.json is not valid JSON'] }
  }
  const entries = data && typeof data === 'object' ? (data as { lanes?: unknown }).lanes : undefined
  if (!entries || typeof entries !== 'object' || Array.isArray(entries)) {
    return { lanes: [], problems: ['registry.json has no "lanes" object'] }
  }
  const lanes = Object.entries(entries as Record<string, unknown>)
    .filter(([, entry]) => entry && typeof entry === 'object')
    .map(([id, entry]) => {
      const lane = entry as Record<string, unknown>
      return { id, role: text(lane.role, 'adhoc'), model: text(lane.model, 'unknown'),
               heartbeatMs: utcMs(lane.heartbeat_at) }
    })
    .sort((a, b) => a.id.localeCompare(b.id))
  const problems = lanes.length > LIMITS.lanes ? [`showing ${LIMITS.lanes} of ${lanes.length} lanes`] : []
  return { lanes: lanes.slice(0, LIMITS.lanes), problems }
}

/** The latest state of each item. `truncated`: the text is the end of a larger board, so its first
 *  line may be cut and is skipped. */
export function parseBoard(raw: string, truncated = false): { items: Item[]; problems: string[] } {
  const lines = raw.split(/\r?\n/)
  if (truncated) lines.shift()
  const latest = new Map<string, Item>()
  let unreadable = 0
  let notEvents = 0
  for (const line of lines) {
    if (!line.trim()) continue
    let parsed: unknown
    try {
      parsed = JSON.parse(line)
    } catch {
      unreadable += 1
      continue
    }
    // `null`, a number or an array is valid JSON but no event (RC-05): skip it, keep reading the rest.
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      notEvents += 1
      continue
    }
    const event = parsed as Record<string, unknown>
    if (typeof event.item_id !== 'string' || typeof event.state !== 'string') continue
    latest.set(event.item_id, { id: event.item_id, state: event.state, lane: text(event.lane_id, '?'),
                                atMs: localMs(event.ts) })
  }
  const items = [...latest.values()].sort((a, b) => a.id.localeCompare(b.id))
  const problems: string[] = []
  if (truncated) problems.push(`board.jsonl is over ${LIMITS.boardBytes / (1 << 20)} MiB: read its end only`)
  if (unreadable) problems.push(`${unreadable} board line(s) are not valid JSON`)
  if (notEvents) problems.push(`${notEvents} board line(s) are not events`)
  if (items.length > LIMITS.items) problems.push(`showing ${LIMITS.items} of ${items.length} items`)
  return { items: items.slice(0, LIMITS.items), problems }
}
