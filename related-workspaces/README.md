# related-workspaces

Paseo plugin that adds a **Related** composer pill to an agent when other workspaces belong with
its workspace. The pill reads `Related · N` and is hidden when there are none.

Pressing it opens a popover (a bottom sheet on phones) that lists the related workspaces: strongest
link first (parent, child, sibling, spawn tree, pull request, task ID, `#123`, prefix), then the
most links, then the newest activity. Pressing a row switches to that workspace, opening its most important agent.

## What counts as related

The same rules as the quick groups of [agents-dash-list](../agents-dash-list), minus labels and
projects. Each row carries a badge per rule that links it:

- **`parent` / `child` / `sibling`**: an agent in one workspace started an agent in the other, or
  both were started from the same workspace. Workspaces further apart in the same chain get
  **`same spawn tree`**.
- **`PR #12`**: both workspaces track the same pull request URL.
- **`CT-123`**: the same task ID in the name, branch, or pull request title, matched
  case-insensitively.
- **`#123`**: the same `#123` reference in the same project.
- **`billing:`**: the same prefix at the start of the workspace name (`billing: …` or
  `fix(billing): …`). Bare conventional-commit types such as `fix:` or `chore:` do not count.

Unlike the dash, which names a group after its strongest rule only, every matching rule gets a
badge. Workspaces being archived are left out.
Workspaces on every configured, online host are considered.

## Popover rows

- Status icon and label, as in the agents dash: waiting, unread, in progress, failing, approved,
  idle, or merged/closed.
- Workspace name and time since the last activity.
- Project, branch (when it differs from the name), and host (when the list spans hosts).
- The relation badges, then chips for the pull request number and state and the root agent count.

## How switching works

Composer pill popovers receive no `navigation`, so a row press opens the plugin's small
**Related workspace** screen, which calls `navigation.openAgent` (or `openWorkspace` when the
workspace has no agent) right away. Going Back to that screen shows an **Open** button instead of
switching again.

## Requirements and data

- Paseo 0.20 or newer (`addComposerPillItem` and `ComposerPill`).
- No settings screen and no server entry. Reads the workspace and agent directories through the
  Paseo SDK, `useHosts`, and `getPaseoClient`; changes nothing.
- `shared/model.ts` and `shared/quick-groups.ts` are copies of the agents-dash-list files of the
  same name. Change both.

## Development

```bash
npm run typecheck --workspace=related-workspaces
npm test --workspace=related-workspaces
paseo plugin install /absolute/path/to/paseo-plugins/related-workspaces
paseo plugin reload related-workspaces
```
