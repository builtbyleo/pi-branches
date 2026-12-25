<h1 align="center">
  <img src="assets/logo.svg" width="64" height="64" alt="" />
  <br />
  pi-branches
</h1>

<p align="center">
  Browse and switch branches in your current <a href="https://github.com/earendil-works/pi">pi</a> session.
</p>

![The branch list on the left and a preview of the selected conversation on the right](assets/screenshot.png)

## Install

```sh
pi install git:github.com/builtbyleo/pi-branches
```

Run `/reload` in pi, then open `/branches`.

## Navigation

The branch with the latest message comes first. `●` marks your branch and `↩` where you jumped from.

| Key                     | Action                                     |
| ----------------------- | ------------------------------------------ |
| `↑` `↓` or `k` `j`      | Move up or down                            |
| `tab`                   | Switch panes                               |
| `enter`                 | Continue from the selected branch or reply |
| `enter` on your message | Put it back in the editor                  |
| `/`                     | Search all branches                        |
| `b`                     | Jump back to `↩`                           |
| `e`                     | Go to the end of the conversation          |
| `r`                     | Rename a branch                            |
| `esc`                   | Clear search or close `/branches`          |

<details>
<summary>Jumps and summaries</summary>

`b` also works after a jump with `/tree`. Reloading or quitting pi clears `↩`.

When you jump, pi can summarize the branch you're leaving using its default prompt or one you write. To skip summaries, set `branchSummary.skipPrompt` to `true` in pi's settings.

`/fork` creates a separate session. Open it with `/resume`.

</details>

<details>
<summary>Development</summary>

```sh
npm install
pi -e .         # try the local extension
npm run check   # check formatting, lint and types
npm run fix     # format and apply lint fixes
```

</details>

[MIT License](LICENSE)
