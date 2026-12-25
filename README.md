<h1 align="center">
  <img src="https://raw.githubusercontent.com/builtbyleo/pi-branches/main/assets/logo.svg" width="64" height="64" alt="" />
  <br />
  pi-branches
</h1>

<p align="center">
  Browse and switch branches in your current <a href="https://github.com/earendil-works/pi">pi</a> session.
  <br />
  An alternative to <code>/tree</code> for sessions with lots of forks.
</p>

![The branch list on the left and a preview of the selected conversation on the right](https://raw.githubusercontent.com/builtbyleo/pi-branches/main/assets/screenshot.png)

## Install

Install from GitHub:

```sh
pi install git:github.com/builtbyleo/pi-branches
```

For releases published to npm:

```sh
pi install npm:pi-branches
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
npm ci
pi -e .         # try the local extension
npm run check   # check formatting, lint and types
npm run fix     # format and apply lint fixes
```

</details>

<details>
<summary>Releasing</summary>

For the first release only, publish from a clean checkout of `main`:

```sh
npm ci
npm login
npm publish
```

Once the package exists, enable [trusted publishing](https://docs.npmjs.com/trusted-publishers/) with npm 11.15 or newer:

```sh
npm trust github pi-branches --repo builtbyleo/pi-branches --file release.yml --allow-publish
```

For the next release, run these commands on `main`:

```sh
npm version patch
git push --follow-tags origin main
```

Use `minor` or `major` for larger changes. A tag like `v0.1.1` must match the version in `package.json`. Once CI passes, GitHub Actions publishes to npm and creates a GitHub release.

</details>

[MIT License](https://github.com/builtbyleo/pi-branches/blob/main/LICENSE)
