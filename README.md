# pi-branches

A minimal alternative to `/tree` for the [pi](https://github.com/earendil-works/pi) coding agent.

![Branches on the left, the selected conversation on the right](assets/screenshot.png)

Forks on the left, the conversation on the right. No tool calls, and retrying a prompt doesn't nest any deeper.

- `●` is the branch you're on.
- `↩` is where you last jumped from. Press `b` to go back.

## Install

```bash
pi install git:github.com/builtbyleo/pi-branches
```

Then run `/reload` and open it with `/branches`.

## Keys

| Key               | Action                                                                         |
| ----------------- | ------------------------------------------------------------------------------ |
| `↑` `↓` / `j` `k` | Move                                                                           |
| `tab`             | Switch side                                                                    |
| `enter`           | Continue from the selected branch or reply, or edit and retry your own message |
| `b`               | Jump back to where you last jumped from                                        |
| `e`               | Go to the end of the conversation                                              |
| `/`               | Search every branch                                                            |
| `r`               | Name a branch                                                                  |
| `esc`             | Clear search, or close                                                         |

## Good to know

- It shows forks made inside the current session. `/fork` creates a separate session, so those are in `/resume`.
- The branch with the latest message is at the top, with the others under it.
- Jumping asks whether to summarize the branch you leave: no summary, a summary, or one with your own prompt, like `/tree`. Set `branchSummary.skipPrompt` to `true` in pi's settings to skip the question.
- `↩` also follows jumps made with `/tree`. It's forgotten when you close or reload pi.

## Development

```bash
npm install
pi -e .         # try it without installing
npm run check   # format, lint and types
npm run fix     # format and autofix
```

## License

[MIT](LICENSE)
