# Party Wave for Orca

> Party Wave is the Orca panel of **[House Party Protocol](https://github.com/rusharlabs/house-party-protocol)**,
> the local-first harness for multi-agent coding with Claude Code and Codex CLI. The docs, the releases and the
> lane-kit this panel reads live there. If Party Wave helps you, a star on the House Party Protocol repository is
> what helps the project.

In surfing, a party wave is one wave ridden by several surfers at once; here, several agents share one House Party Protocol wave.

A sidebar panel for [Orca](https://github.com/stablyai/orca) that shows the
[House Party Protocol](https://github.com/rusharlabs/house-party-protocol) lane board of the focused
workspace: its lanes with their role, model and last heartbeat, and the latest state of each board
item.

It is **read-only**. Its worker opens two files of the workspace for reading,
`.claude/lanes/registry.json` and `.claude/lanes/board.jsonl`, with size limits. It never writes,
never runs a command and never reaches the network. The only capability it asks for is
`workspace:read`, to learn the focused workspace's folder. Orca runs the worker as a trusted Node
process with your user's access, which its directory lists as Full access; the code only opens the two
files above for reading.

Every number in the panel is also a terminal command, as everything in HPP is:

```bash
python lane-kit/scripts/lane_dashboard.py snapshot --project-dir <workspace folder>
```

## Install

Requires Orca 1.4.247 or newer and a project that uses HPP's lane-kit.

[Open in Orca](https://orca.dev/plugins/rusharlabs.party-wave?catalog=community), or from a terminal:

```bash
orca plugin install rusharlabs.party-wave --catalog community --json
```

Orca shows what the plugin would be granted (a worker process and `workspace:read`) and asks for your
approval. Then open the **Party Wave** panel in the right sidebar.

## Develop

```bash
orca plugin validate . --json
orca plugin test . --json
orca plugin check . --json
```

## License

MIT
