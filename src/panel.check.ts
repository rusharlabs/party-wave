// `orca plugin check` renders the panel once per scenario, each with the worker on a fresh host.
// With no focused workspace the worker answers "not found", the panel's empty state.
import { defineCheck } from 'orca/testing'

export default defineCheck({
  fresh: {}
})
