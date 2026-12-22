# GitHub PR

Shows the workspace's pull request on github.com inside Paseo, in the Explorer sidebar or in a tab.
Without a pull request it shows the repository page.
It is the real page: overview, commits, checks, files, reviews, and merging all work as they do in a
browser.

## Use

- Every workspace with a GitHub remote gets a header button: **#123** when it has a pull request,
  **GitHub** for the repository page when it does not. It opens the page in the Explorer
  sidebar.
- Press the button again to reveal the tab and return it to the pull request or repository overview.
- When the workspace gains, loses or changes its pull request, only the button changes. An open
  page stays where it is until you press the button, which then loads the new overview.
- **Open GitHub page** and **Open GitHub page in split** are in the Command Center. The second puts it
  to the right of the focused pane.
- The tab can be dragged between panes and the Explorer like any other. The button then reveals it
  where you left it.

The toolbar has back, forward, reload, a button back to the overview, and one that
opens the current page in the system browser. Links that ask for a new tab open in place when they
stay on the same site, and in the system browser otherwise.

Sign in to GitHub once, inside the panel. The first load of a private repository shows GitHub's 404
page until you do; sign in at `https://github.com/login` through **Sign in** on that page.

## Session

The page runs in its own Paseo browser profile, **GitHub PR**, created on first use. Cookies are
separate from the default profile that agents' browser tabs use, and the page is not registered as a
Paseo browser tab, so agents' browser tools neither list nor control it. The login survives restarts.

The profile is listed with Paseo's other browser profiles in Settings. Clearing or deleting it there
signs you out. Anyone who picks that profile for an ordinary browser tab shares the login with that
tab, which agents can then control.

## Limits

- **Desktop app only.** GitHub refuses to be framed, so a browser or phone cannot embed it. There the
  button and **Open GitHub page** open the page in the system browser. A panel that is open anyway
  offers a link and Paseo's own pull request panel.
- The pull request is the one Paseo detects for the workspace branch, and the repository is its
  `origin` remote. Other forges are ignored.
- Paseo can unload a hidden tab, and moving one reloads it. The panel returns to the same page, but an unsent
  comment is lost.
- It relies on two desktop internals that are not plugin API: the `paseoDesktop.browser` profile
  bridge and the `persist:paseo-profile-<slug>` partition name. If a Paseo update changes them, the
  panel shows an error or the link instead of falling back to the default session.

## Install

Needs Paseo 0.21 or newer.

```bash
paseo plugin install /absolute/path/to/paseo-plugins/gh-summary
```

After source edits: `npm run typecheck --workspace=gh-summary` and `paseo plugin reload gh-summary`.
