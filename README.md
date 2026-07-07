# omp-clipboard

OMP plugin that adds a `clipboard` tool so agents can place exact text into your system clipboard when you ask for it.

## Install

```bash
omp plugin install github:tcstacks/omp-clipboard
```

For local development from this repository:

```bash
omp plugin link .
```

## Usage

Start a new OMP session after installing the plugin, then ask naturally:

```text
Generate a code-review prompt and put it in my clipboard.
```

or:

```text
Copy this exact text to my clipboard: ship it
```

The plugin exposes one tool:

```ts
clipboard({ content: string })
```

`content` is copied exactly as provided.

## Clipboard backends

The tool selects the first available platform command:

- macOS: `pbcopy`
- Windows: `clip`
- Linux: `wl-copy`, then `xclip -selection clipboard`, then `xsel --clipboard --input`

Linux users may need to install one of those clipboard utilities.

## Security note

Clipboard contents are visible to other local apps. The tool is marked as a write action, and agents should only use it when you explicitly ask to copy content.

## Development

```bash
bun test
```

## License

MIT
