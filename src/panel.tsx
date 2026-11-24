// No build step: Orca strips the types and compiles the JSX when the panel loads.
import {
  atom,
  Badge,
  Button,
  Callout,
  Code,
  EmptyState,
  Heading,
  List,
  ListItem,
  plugin,
  read,
  RelativeTime,
  Row,
  set,
  Stack,
  Text,
  type PanelContext,
  type Tone
} from 'orca'
import type { Snapshot } from './board'

const snapshot = atom<Snapshot | null>(null)
const failure = atom('')

/** Where an item is on the board, as a badge tone: review is pending, the work is back, or done. */
export function toneOf(state: string): Tone {
  if (state === 'VERIFIED' || state === 'MERGED' || state === 'APPROVED') return 'success'
  if (state === 'NEEDS-FIX' || state === 'DEFERRED') return 'warning'
  if (state === 'CHECKPOINT-READY' || state === 'UNDER-REVIEW') return 'accent'
  return 'neutral'
}

async function refresh(): Promise<void> {
  try {
    set(snapshot, await plugin.request('lanes.snapshot'))
    set(failure, '')
  } catch (error) {
    set(failure, String((error as { message?: string }).message ?? error))
  }
}

export function setup(_ctx: PanelContext): void {
  void refresh()
}

export default function Panel() {
  const current = read(snapshot)
  const problem = read(failure)
  return (
    <Stack gap="md">
      <Row justify="between">
        <Heading>HPP lanes</Heading>
        <Button variant="ghost" onPress={refresh}>Refresh</Button>
      </Row>
      {problem ? <Callout tone="danger" title="Could not read the lanes">{problem}</Callout> : null}
      {current && !current.found ? (
        <EmptyState title="No HPP lanes here"
                    description={current.problems[0] ?? 'This workspace has no .claude/lanes/ yet.'} />
      ) : null}
      {current && current.found ? (
        <Stack gap="md">
          <List label={`Lanes (${current.lanes.length})`}>
            {current.lanes.map((lane) => (
              <ListItem key={lane.id} title={lane.id} description={`${lane.role} · ${lane.model}`}>
                {lane.heartbeatMs === null ? <Text muted size="xs">no heartbeat</Text>
                  : <RelativeTime at={lane.heartbeatMs} muted />}
              </ListItem>
            ))}
          </List>
          <List label={`Board (${current.items.length})`}>
            {current.items.map((item) => (
              <ListItem key={item.id} title={item.id} description={item.lane}>
                <Badge tone={toneOf(item.state)}>{item.state}</Badge>
              </ListItem>
            ))}
          </List>
          {current.problems.map((note) => <Text key={note} tone="warning" size="xs">{note}</Text>)}
          <Text muted size="xs">
            The same view in a terminal: <Code>python lane-kit/scripts/lane_dashboard.py snapshot --project-dir {current.path}</Code>
          </Text>
        </Stack>
      ) : null}
    </Stack>
  )
}
