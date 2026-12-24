# pi-branches

A minimal alternative to `/tree` for the [pi](https://github.com/earendil-works/pi) coding agent.

![Branches on the left, the selected conversation on the right](assets/screenshot.png)

Forks on the left, the conversation on the right. No tool calls, and retrying a prompt doesn't nest any deeper.

## Install

```bash
pi install git:github.com/builtbyleo/pi-branches
```

Then run `/reload` and open it with `/branches`.

## Keys

| Key | Action |
|---|---|
| `↑` `↓` / `j` `k` | Move |
| `tab` | Switch side |
| `enter` | Continue from the selected branch or reply, or edit and retry your own message |
| `e` | Go to the end of the conversation |
| `/` | Search every branch |
| `r` | Name a branch |
| `esc` | Clear search, or close |

## Good to know

- It shows forks made inside the current session. `/fork` creates a separate session, so those are in `/resume`.
- Jumping doesn't summarize the branch you leave. Use `/tree` when you want that.
