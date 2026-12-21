# GitHub PR

Shows the workspace's pull request on github.com inside Paseo, in a tab or in the Explorer sidebar.
It is the real page: overview, commits, checks, files, reviews, and merging all work as they do in a
browser.

## Use

- Every workspace with a GitHub pull request gets a **#123** button in its header. It opens the page
  to the right of the focused pane, or reveals it if it is already open.
- **Open GitHub pull request** and **Open GitHub pull request in sidebar** are in the Command Center.
- The tab can be dragged between panes and the Explorer like any other.

The toolbar has back, forward, reload, a button back to the pull request overview, and one that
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
  panel offers a link and Paseo's own pull request panel.
- The pull request is the one Paseo detects for the workspace branch. Other forges are ignored.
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
