// The panel <-> worker contract, declared once: src/panel.tsx and src/worker.ts both read it.
import type { Snapshot } from './board'

export {}

declare module 'orca' {
  interface PluginRequests {
    /** The lanes and the latest state of each board item of the focused workspace. Read-only. */
    'lanes.snapshot': { output: Snapshot }
  }
}
