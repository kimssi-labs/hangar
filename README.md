# Hangar

A session manager for [Claude Code](https://claude.com/claude-code) on Windows and Linux. It lists every project you have opened and its sessions, and lets you resume, rename or delete them from one window.

![Projects and their running sessions](docs/screens/projects.png)

## Features

- All your projects and their Claude Code sessions in one list, with search and pinning.
- Resume, rename or delete a session, or start a new one, from a right-click menu.
- Running sessions are marked by what they are doing (answering, asking you something, finished, or finished but still waiting on background shells and monitors), with their own CPU and memory, and a double-click raises their terminal window or tab.
- A project file panel: folder tree, or just the files git says changed, with open, rename, move and delete.
- Side pane tabs for Running (every live session across the projects, the ones asking first), Files, Skills and Artifacts.
- Paste a clipboard screenshot into a terminal as a file path.
- PC and Claude usage gauges (CPU, memory, five-hour and weekly limits).
- Dock the window as a reserved band on a screen edge, keeping your desktop icons.
- Side by side or stacked layout, with resizable panes.
- Always-on-top pin, and a switch beside it that minimises and restores the session terminals together with Hangar (Windows).
- Git status on project rows, update from the base branch, and worktrees under their repository with the branch beside the name (`app [feature/x]`).
- Works from the keyboard: Tab between areas, arrow keys inside lists.
- Updates itself, with a prompt when a new version is out.
- English and Korean.

## License

Hangar is released under the MIT License (see [LICENSE](LICENSE)).
Its installers also carry open-source packages under their own licenses (MIT, ISC, BlueOak-1.0.0, Python-2.0); each is listed with its license text in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), which an installed copy keeps beside the executable together with Electron's and Chromium's notices.

Hangar is an independent project and is not affiliated with or endorsed by Anthropic.
Claude and Claude Code are trademarks of Anthropic, PBC; they are used here only to say which tool Hangar works with.
