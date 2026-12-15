# Changelog

Every release is built from the tag by CI, which uses the matching section below as the release
notes. Add the section **before** tagging.

## v2.30.0

- **The side column's sections fold and resize.** Side by side, the right column's three sections
  (the session and project details, the side pane's tabs, and the usage gauges) each fold to their
  heading and unfold from it, and the lines between them drag to share the height; a double-click
  on a line brings back the default heights. A section dragged smaller than one row folds itself
  and gives its room to the others. Heights and folds are remembered across runs, and the headings
  are reachable with Tab.
- **Usage lies across when it is short.** Dragged lower than its stack of cards, the usage section
  lays them side by side in one row, as the stacked layout's strip does. A narrow card stands as a
  low bar, about 60 px tall: its name and value above, the time to the reset below. Taller again,
  the cards stack as before.
- A divider drag ends where the mouse button comes up. A busy page could drop the last moves and
  leave the section short of where it was let go.

## v2.29.0

- **Running tab.** A new first tab in the side pane gathers every session running in a terminal,
  across the projects, in the order they need you: asking a question first, then finished, then
  waiting on background work, then still answering. Each row shows the state and the project, and a
  double-click or Enter brings its terminal forward with its tab selected. The tab carries the
  number of sessions asking something, seen from any tab. Settings can hide it.
- **Clearer session marks.** Asking and finished no longer share one bell: a question mark while a
  session asks you something, a tick once it has finished, a ringed dot while it answers.
- **Waiting on background work.** A session that finished its turn while shells or monitors it
  started are still running shows an hourglass and "background work", with the count (shells 3 ·
  monitors 4), read from its transcript.
- **Terminals go down with Hangar** (Windows). A button beside the pin makes minimising Hangar
  minimise the terminal windows of the running sessions too, and restoring it bring back exactly
  those windows. Off, Hangar goes down and comes back alone. Remembered across runs. A band
  narrower than 360 px leaves the button out so the close button stays on screen; the setting still applies.
- **Faster double-click to a running session.** The helper that raises a session's terminal stays
  running between double-clicks for two minutes, and finds the Windows Terminal window holding the
  tab directly: switching between sessions takes under 0.1 s after the first.
- **Pressed caption buttons look pressed.** The pin, the terminals button and the dock button show
  the accent on a tinted ground while on; the accent was overridden and never showed.
- A settings save no longer undoes the pin or the terminals button set while the settings screen
  was open.

## v2.28.1

- **Open-source notices.** `THIRD_PARTY_NOTICES.md` lists every open-source package the installers
  carry, with its license text, and an installed copy keeps it and Hangar's `LICENSE.txt` beside
  the executable, next to Electron's and Chromium's notices. The build writes it afresh, so it
  follows the dependencies. README gains a License section.

## v2.28.0

- **Move a closed session to another project** from its right-click menu. A picker lists the other
  projects, searchable, or Choose another folder… takes any folder, which then becomes a project.
  The transcript and its folded /clear predecessors move together, and the working folder written
  in each is rewritten byte for byte, so the session resumes in its new folder.
- **Change a project's path** from its menu or its details, when its folder has moved on disk. If a
  project already sits at the new folder, Hangar asks before merging: its sessions stay, this
  project's sessions and memory join them, and a memory file both have keeps that project's copy
  with this one's saved beside it.
- **Deleting a project asks whether its memory folder goes too.** Unchecked, the sessions go and
  `memory/` stays.
- A running session is never moved, and while a move runs, opening, renaming, deleting and
  reopening wait for it.
- **Closing with the sessions now keeps exactly the ones still open.** A session closed a moment
  before Hangar was closed with them stayed on the list for a minute and came back on the next
  start; the close now writes the list as it is at that moment.

## v2.27.0

- **Copy a session's ID** from its right-click menu.
- **Skills can be renamed and deleted** from their menu in the Skills tab. A rename changes the
  folder and the `name:` in its SKILL.md together, and refuses a name Claude Code would not take
  or one already used; a skill linked in from elsewhere is not renamed. Delete asks first, sends the
  folder to the Recycle Bin, and for a linked skill takes away only the link. Plugin skills have no
  menu.
- **Artifacts can be renamed and deleted** from their menu in the Artifacts tab, on claude.ai
  itself. Delete asks first.
- **A docked band takes the keyboard when clicked, as any window does.** Since 2.17.2 a band kept
  the keyboard away from itself, after a report that Korean typed into the terminal went nowhere
  once the band was clicked: the keys had gone to the band, which held the focus. Measured now,
  coming back to the terminal by a click or Alt+Tab keeps the IME in Hangul mode and the Korean
  reaches Claude Code. Clicking a session still brings its terminal forward with the keyboard.
- **Copying works in a docked band.** A band that took no keyboard could not write to the clipboard
  from the page, so Copy session ID and the other copies left the old clipboard (an image, say) in
  place. Every copy now goes through the app itself.

## v2.26.0

- **Hangar asks what to do with running sessions when it closes.** Closing the window while
  sessions run in terminals offers three answers: close them too, close Hangar only, or stay.
  Closing them writes the list down first, then a small helper ends each `claude` and types `exit`
  into its shell, which closes the tab the way a person would (Windows Terminal keeps a tab whose
  shell was ended by force, measured). Windows Terminal itself is never touched, a pid that no
  longer belongs to a claude is left alone, and the window waits, covered, until they have ended.
  An app quit, an update or a Windows shutdown closes without asking.
- **The sessions open last time are offered back on start.** The running sessions are kept in
  `cache/hangar-open-sessions.json`; one that stops is dropped only after a minute on a running
  desk, so a reboot leaves the list whole. The next start asks once, and Open all resumes each in
  the sessions window.
- **Text size.** A Settings card shows the size as a browser does: a percentage you can type
  (50 to 200), − and +, and Reset. Ctrl + / Ctrl - / Ctrl 0 work anywhere in the window, and the
  size is kept across restarts.
- **Sessions opened from Hangar name local files as links.** A launch appends a one-line
  instruction to the session's system prompt, so the files it names open with Ctrl+click; on
  Windows a path with spaces or non-ASCII characters is linked by its 8.3 short path. A Launch
  setting turns it off.
- **A project's own skill can be copied or moved to the global skills** from its menu in the
  Skills tab. A move asks first; a global skill of the same name is never replaced.
- **The files panel remembers All or Changed** across restarts once chosen by hand.
- A settings card's title no longer wraps beside a long hint.

## v2.25.2

- **Reading the project list no longer stalls the window.** A scan opens the transcripts that
  changed, and opening a file blocks the thread that asks: on a machine whose endpoint agent scans
  a large, growing transcript on every open, one open took 1.4 to 2.4 s, and the window froze for
  as long. The scan now runs on its own worker with its own caches, sends the list across only
  when it changed, and falls back to the main thread only if the worker cannot start or dies. A
  scan asked for while one runs is answered by a scan that starts after it, so a rename or delete
  is always in the list it gets back.

## v2.25.1

- **The window no longer freezes every fifteen seconds.** Starting a process blocks the thread that
  starts it until the OS has made it, and on a machine whose endpoint agent inspects every process
  start that took 0.2 s each and up to 1.9 s. The file panel and the change count ran `git status`
  on every refresh from the thread that draws the window, so it stalled every fifteen seconds and
  Windows marked it Not Responding. git now runs on a worker thread that ends itself when idle.
- **No process start on the window's thread at all.** Looking up git, claude and Windows Terminal
  read PATH in place instead of starting `where` (0.6 s while settings loaded), and the desktop
  icon helper that runs on dock and undock starts on the same worker (0.7 s each time).

## v2.25.0

- **Projects a session started fold under it.** A script that prepares folders and runs `claude -p`
  in each used to leave a project per folder at the top of the list. A project whose sessions are
  all headless now sits under the project whose running session named its folder just before the
  first run, whatever the folder is called or wherever it is. Only the half hour before that run is
  read, found by a binary search on the transcript's timestamps, so a long conversation costs a few
  small reads.
- **Rows under rows fold.** A row with rows under it carries a `▸ N` switch, and → / ← open and
  fold it from the keyboard. Worktrees start open, runs a session started start folded, a search
  opens every match, and the choice is remembered.
- **Headless sessions fold at the end of a session list** behind one `▸ N headless runs` line, when
  the project also has sessions a person opened.
- **A docked band gives its edge back when minimised again right after a restore.** The re-dock
  that a restore starts took up to a second, and a minimise inside it released nothing; the re-dock
  then reserved the edge for a minimised window. Dock operations now run one at a time, and a
  re-dock that finishes on a minimised window gives the edge straight back.
- **Quitting no longer can abort the process.** Leaving while the CPU and memory sampler was still
  inside a native call made koffi abort the process (exit code 134, seen in a crash dump). The way
  out now waits for the sampler to end, the exit watchdog covers one that never does, and nothing
  starts the sampler again once the app is leaving.
- **A gauge at 0 % is empty.** The bars kept a sliver so a small figure still shows, and drew it at
  0 % too, so an unused window looked used.

## v2.24.0

- **The search box finds sessions too.** A query matches a session's title or its first prompt (still
  found after a session was renamed), keeps the project that holds it, and the project row says how
  many of its sessions match. The preview beside the list and the sessions screen show only the
  matching sessions.
- **The top bar no longer squeezes.** The project name and its session count stay together on one
  line; when the search box would get narrower than 16rem, the search, `+` and New session move to a
  line of their own, with the settings button beside them.
- **The middle list keeps its room in a narrow window.** The project list and the side panel give way
  in proportion, down to their own minimums, so the session list keeps at least 280 px instead of
  shrinking to 60 px with New session drawn over the search box.

## v2.23.3

- **The docked band's resize edge can be grabbed beside a maximised window.** A maximised window
  reaches over the band by its invisible 8 px frame and takes the clicks there, so the 6 px grip
  under it could not be grabbed. The grip is 14 px deep now, and only a thin line on the edge
  lights up when it is hovered.

## v2.23.2

- **A repository's branch is back on its own line** under the path, with its uncommitted count, as
  before v2.23.1. Only a worktree shows its branch beside its name, `⑂ app [feature/x]`, under its
  repository's row, and the sessions screen's top bar says a worktree the same way.
- **The `memory` mark is gone from project rows.** Claude Code makes a memory folder for every
  project, so it marked every row that had a session. The detail panel and the delete question
  still say when deleting a project takes its memory folder with it.

## v2.23.1

- **Every repository row shows its branch beside the name**: `app [main]`. The branch line under
  the path is gone, so a row is a line shorter and more of the list fits. A worktree is called by
  its repository, `⑂ app [feature/x]`, under that repository's row, and in a narrow list the name
  gives way before the branch. The sessions screen's top bar says it the same way.
- **A repository whose git folder is kept elsewhere is no longer taken for a worktree.** A checkout
  made with `git init --separate-git-dir`, like a submodule, has a `.git` file just as a linked
  worktree does. Such a row lost its name to the branch, and its menu offered "Remove this
  worktree…" (git refused, so nothing was removed). Only a checkout whose git directory holds a
  `commondir` counts as a worktree now.
- A checkout reached through a relative `.git` pointer (a submodule, or a worktree made with
  `worktree.useRelativePaths`) now shows its branch; the pointer was read from the app's own folder.

## v2.23.0

- **Much lighter while it sits there.** Hangar is meant to stay open all day, so the work it does
  while nobody touches it was cut:
  - A CPU/memory sample once a second used to redraw the whole window; now only the gauges and the
    running rows redraw. Charts draw only when their data, size or theme changes, labels measure
    themselves only when their text changes, and the busy mark no longer pulses for hours.
  - The project scan every 15 s reads only what changed: folder listings are reused while unchanged,
    only running sessions are looked at again, `history.jsonl` and live transcripts are read from
    where the last read stopped, settings files are cached, and an unchanged list is not sent to
    the window at all. A full rescan still runs every three minutes as a safety net.
  - Minimised or covered, the window stops refreshing and drawing, and catches up the moment it is
    seen again. A docked band stays visible, so it keeps updating.
  - The Files panel reads the folder and runs `git status` only while the Files tab is on screen,
    at most every 30 s. The process tree behind the session gauges is walked every 5 s instead of
    every second. Program lookups are cached and open no console window.
- **The keyboard reaches everything.** Tab moves between the areas (top bar, project list,
  sessions, side pane tabs and their lists, details); the arrow keys, Page Up/Down and Home/End move
  inside a list; Enter opens; Escape goes back; the menu key or Shift+F10 opens a row's menu; F2
  renames and Delete deletes in the project and session lists. Dialogs keep Tab inside themselves
  and give focus back when they close. In a docked band a search box takes typing; the lists stay
  for the mouse there, so the band never takes the keyboard from your terminal on its own.
- **Single-letter shortcuts are gone** (O, N, V, S, F5, /, ? and Ctrl+Q, with the help overlay),
  and with them a bug: typing those letters into a dialog, a search box or a settings field ran the
  shortcut instead of typing the letter. Everything they did is still a button or a menu entry;
  saving the clipboard image is in the project menu, and the global paste hotkey (Ctrl+Alt+V) stays.
- **Worktrees are easy to tell apart.** A worktree row is named by its branch, with a fork icon and
  an indent rail in a colour nothing else uses; its repository row shows how many worktrees it has
  (`⑂2`); the sessions screen's title reads `repository ⑂ branch`, also for a worktree whose
  repository is not in the list. The branch and the uncommitted count sit in the same style on
  every row. The push/pull counts, which were never filled in, are gone; what changed is the Files
  panel's job.
- **A clicked row that is cut off scrolls into view.** Once the double-click time has passed, a row
  half hidden at the top or bottom of its list slides fully into view, so a double-click still opens
  the row it was aimed at. The keyboard still scrolls at once.
- **Images copied in Teams, browsers and chat apps paste as a path.** They come with an HTML copy of
  the picture, which was taken for text, so Ctrl+V in a terminal pasted nothing. The HTML now
  survives the round trip, Office charts and shapes are still left alone, and a copy read while
  another program holds the clipboard is tried again.
- **Fixes**
  - A session between 64 KB and 512 KB long now shows its newer AI title instead of its first one.
  - In a short window with the full layout, the CPU and memory cards were drawn over the Files /
    Skills / Artifacts tabs; the details now give way first and the side pane keeps its tabs.
  - A dock note at start-up (a saved monitor that is not connected) now reaches the window.
  - A `.claude.json` saved with a byte-order mark no longer reads as having no projects.
  - A save is never lost when a virus or DLP scanner holds the file open: settings are written
    atomically, and in place if the file is held.
  - The test suite's windows no longer take the foreground, which cancelled drags in other windows
    while it ran.
- **Smaller and simpler inside**: one helper each for native calls, JSON, JSON Lines and git; the
  usage-hook clean-up for 2.15.1 and older, a second loading screen and the unused application
  menu are gone.

## v2.22.0

- **Installing again keeps Hangar pinned to the taskbar.** Running the setup file over an existing
  install deleted and recreated the Start entry, and with it unpinned Hangar from the taskbar; only
  the in-app update kept it. The installer now keeps the Start entry, and the pin, whenever it
  installs into the folder Hangar is already in. Picking a different folder still makes new
  shortcuts there.
- **The installer no longer asks "just me or everyone".** Hangar installs for every account, under
  Program Files by default, and the folder can still be chosen. An existing install is updated in
  the folder it is in.
- **A shorter README:** what Hangar is, one screenshot and the feature list.

## v2.21.2

- **The stacked panes resize after docking from the settings screen.** Docking from the settings
  card turned the window into a stack while the settings screen covered it, so the height the
  dividers work inside was read as 0; back in the list both dividers were pinned at their minimum
  and would not move until the window changed shape again. The stack is now measured whenever it
  is drawn. The same happened after switching the layout to vertical in settings, or a monitor
  change while settings was open.

## v2.21.1

- **Minimising a docked band gives the screen edge back at once.** The caption's minimise button
  now releases the reserved strip first and minimises in the same moment, instead of waiting for
  the minimise animation to finish; the edge comes back in about a quarter of a second (it took
  0.7 to 1.1). Clicking the taskbar button docks it again as before. Releasing no longer reads the
  desktop icons first: the arrangement kept when docking is put back as it was, so an icon moved
  by hand while docked returns to its place from before.

## v2.21.0

- **Hangar asks about a new version as it opens.** A few seconds after start it checks, and when a
  newer version is out a small dialog says what is happening with it: found, downloading, or
  downloaded and ready. Yes updates in place, restarting into the new version as soon as it has
  been downloaded; no closes the dialog, and "Don't show this for a week" keeps it away for seven
  days, across restarts. It is asked once a run, and not at all with updates set to manual.
- **The loading window appears with its words.** It used to show as an empty dark panel for a
  moment before "Starting…" was drawn; it now appears once its first frame is painted, with the
  current step already in it.

## v2.20.2

- **The window opens inside the screen.** A size and place remembered on a large monitor were
  reused as they were whenever they touched any screen, so on a smaller one the window opened past
  its edge, with its buttons out of reach. It is now fitted into the screen it overlaps most —
  moved, and shrunk only if it has to be — and so is the window Undock gives back.
- **A project's sessions are all in the list.** The "show all N sessions" button at its end is gone;
  scroll down and the rest are there.
- Releases are quicker to make: the tests run once, on the pull request, instead of again on every
  push to main and on the tag; a tag only checks its notes and builds.

## v2.20.1

- **The top bar lines up with the panes below it.** The project search, the + button and New now
  span the project and session lists and end at the side panel's divider — drag the divider and
  the search box follows. Settings alone sits at the far right, over the side panel. In a window
  too narrow for the side panel, the search box takes whatever width is left.

## v2.20.0

- **The file panel is now a side pane with three tabs: Files, Skills and Artifacts.**
  - **Skills** lists what the selected project can use, in two sections: the project's own
    (`.claude/skills`) and the global ones — your skills folder and every plugin that is switched on.
    Search them; double-click copies `/name`, and a SKILL.md opens from its row.
  - **Artifacts** lists your Artifacts on claude.ai, newest first, with how long ago each changed.
    It is fetched the first time the tab is shown and again from its refresh button, and the last
    list is kept for the next start. A switch narrows it to **this project** or **this session** —
    worked out from the sessions that published each one — and "all" groups them by project.
    claude.ai offers no public list for this; Hangar asks it the way Claude Code itself does, so a
    change on that side shows as a note above the last list rather than as an error.
  - Every group starts closed, one button opens or closes them all, and the groups you open stay
    open across restarts. Settings → Side pane switches each tab on or off.
- **A pin beside the dock button keeps Hangar above every other window**, and is remembered.
- **The project search box and the + button moved into the top bar**, beside the project count, so
  the list below has one more row.
- **Stacked, the side pane under the sessions can be resized** by its divider, and keeps its height;
  every divider's position now comes back after a restart, checked for both layouts.

## v2.19.2

- **A docked Hangar shows on the taskbar.** A band takes no keyboard, and the taskbar button used to
  go with it, so a docked Hangar looked as if it were not running. The button now stays, and the
  band still leaves the keyboard with the terminal.
- **Minimised by any route, a band leaves nothing behind.** v2.19.1 fixed the caption button only;
  Win+M, the taskbar or a change of monitors could still leave a small dark bar in a corner of a
  screen. A minimised band now always goes where every minimised window goes.
- Monitors coming and going while Hangar is minimised no longer reserve an edge for the hidden
  window; the band docks again when the window is restored.

## v2.19.1

- **Minimising a docked band leaves nothing behind.** A band takes no keyboard, so it has no taskbar
  button, and Windows draws a minimised window without one as a small title-bar stub at the
  bottom-left of the screen — the little dark square that stayed there until the window came back.
  The band now gets its taskbar button back before it is minimised, so it goes where every
  minimised window goes, and it is a band again — keyboard left with the terminal — once restored.

## v2.19.0

- **Docking keeps the desktop icons where they were.** Reported from a three-monitor desk with the
  primary monitor in the middle: a band on its left edge pushed desktop icons onto the next screen.
  Windows places desktop icons relative to the top-left of the work area, so a band on the left or
  the top of a monitor shifts every icon on it by the band's width, and the ones that run off the
  far side land on the neighbouring screen. Hangar now reads the icons before it reserves the edge
  and puts them back afterwards: each one where it was, except those under the band, which move
  just clear of it. Undocking puts the original arrangement back, and an icon you move while docked
  is left where you put it. Settings → Dock → Desktop icons turns it off; with Windows' "Auto
  arrange icons" on, Hangar leaves the desktop alone.
- **The first dock after installing works.** The monitor list showed the primary monitor as chosen,
  but "Dock now" sent no monitor at all and was refused; it now docks to the monitor the list shows.
- **The caption button docks to the primary monitor while none is chosen**, and remembers it. It is
  shown disabled when the saved monitor is not connected, saying so on hover. Starting up on an
  arrangement of screens nobody has set up still does not dock by itself.
- Dragging the band's grip stops at the largest band the setting allows (60 %), instead of following
  the pointer past the edge of the monitor.

## v2.18.1

- **A band is only ever docked to a monitor you chose.** Reported from a machine with three screens:
  the primary monitor's desktop icons moved to another screen. Docking is remembered globally as
  well as per arrangement of screens, so a machine meeting an arrangement nobody had set up there
  read it as docked, naming a monitor that was somewhere else — and the band fell back to the
  primary one. Reserving space there shrinks its work area, and Windows re-flows every desktop icon
  that no longer fits, which on a multi-monitor desktop puts them on the next screen along. A saved
  monitor that is not connected, or a dock with no monitor named at all, is now refused with a note
  rather than placed on whatever screen happens to be primary.

## v2.18.0

- **A row says what its session is doing, before its name.** Claude Code writes that into its own
  registry — busy while it answers, waiting while it stops to ask you something, idle once the turn
  is yours — so the row draws a pulsing dot while it works and a bell once it wants you. A session
  that is not running keeps the quiet dot it always had. The pointer names the state in the window's
  language: `busy`, `waiting`, `idle`, `closed`, or 답변 중, 확인 대기, 대기 중, 닫힘.
- **A project row says the same thing about itself**: the busiest state among its sessions, in the
  same four words, so a glance down the project list finds the one waiting for you.
- The readme now describes the window rather than its shortcuts, and covers the project's file panel,
  the folded `/clear` row and the settings cards that had been added since it was last written.

## v2.17.3

- **An automatic update can no longer leave a machine with no app.** The installer removes the old
  version before it writes the new one, and the update that runs when the app quits runs silently —
  so a copy installed for all users, which needs administrator rights to replace, had no way to ask
  for them and could be removed without being replaced. Such a copy now keeps the download and
  installs it when you press the button, where Windows can show its prompt. A copy installed for one
  user updates itself on quit exactly as before.
- **The updater keeps a log**, `cache/hangar-update.log`, so an update that fails on a machine you
  are not sitting at can be read afterwards rather than guessed at.

## v2.17.2

- **A docked band no longer takes the keyboard.** Clicking it used to move the keyboard to Hangar,
  which Windows shows by turning the taskbar's input indicator into an X — the focused window
  accepts no text — so the next keystrokes meant for the terminal went nowhere and Korean input had
  to be started again. The band answers the mouse instead: clicking, double-clicking, the context
  menu and dragging all work with the keyboard left where it was. It asks for the keyboard only
  while something in the page needs typing — renaming, the settings screen, a dialog — and hands it
  straight back. An undocked window behaves like any other window. What this costs: while docked,
  the band's own arrows / Enter / F2 wait until a field is open.
- **A conversation cleared while Hangar was closed is one row too.** Until now the fold needed the
  app to have watched the session change hands, so a `/clear` with Hangar shut left both rows for
  good. Claude Code names the previous session inside the new transcript, and that is read now, so
  the rows come together whenever the app is next opened.
- **Clicking a row no longer bounces the list.** Selecting a row scrolled it into view, and for the
  row the top edge clips that pulled the whole list down — the jump seen when double-clicking a
  session in a narrow band. Only the keyboard moves the list now.

## v2.17.1

- **`/clear` replaces a session's row instead of adding one.** Clearing does not empty a session: it
  starts a new session id in the same terminal and leaves the finished transcript on disk, so the
  list grew a row every time. The app now watches the swap happen — Claude Code's live-session
  registry keeps the process and changes the session id — and shows one row for the conversation,
  saying how many transcripts came before it. Timestamps could not do this: a clear typed after a
  pause leaves the old transcript minutes, hours, sometimes days behind the new one's first line.
- **Deleting such a row deletes all of it.** It used to remove only the newest transcript, and the
  earlier ones reappeared as rows of their own; the confirmation now says how many files go.
- **A session that has not been named yet reads "Claude Code"**, which is what the terminal calls
  it, rather than "(no prompt)".
- **The tab keeps the name Claude Code gives it.** Only a session you renamed passes a title of its
  own to the new tab — Claude Code names the tab from the same session name the row shows, and
  keeps renaming it as the conversation grows, so the two agree without competing.
- **A new session keeps its transcript.** Started from a terminal that was itself opened inside a
  Claude Code session, it inherited that session's markers and Claude Code answered by turning
  transcript saving off — the session could not be resumed and never appeared in the list. The
  markers are cleared inside the new tab, whatever environment the terminal was holding.

## v2.17.0

- **The project's folder is drawn beside the lists.** Where the window has room it is a tree in a
  column of its own — in a stacked window that makes three panes, projects, sessions and files,
  each resizable — and where it does not, it is a list of the files git says changed, which is the
  question a session manager is usually asked anyway. The button beside the heading switches
  between the two, so a narrow panel can still be asked for the whole folder.
- **Only what is opened is read.** A directory is read when its folder is expanded, never
  recursively, and a folder with thousands of entries stops at five hundred and says how many it
  left out. Changed files are marked — edited, new, staged, conflicted — from the `git status` the
  project rows already run.
- **Files can be worked with.** Double-click opens one with whatever the machine opens it with;
  right-click offers open, show in Explorer, rename, copy path and delete; a drag onto a folder
  moves it, and a drag onto the empty space below moves it to the project's root. Deleting goes to
  the recycle bin and asks first. Renaming and moving refuse before they write: a name must be a
  name, nothing may leave the project, and neither ever replaces a file that is already there.
- **Settings · Project files** turns the whole panel off, and then no directory is read at all —
  worth having for a project on a network share, where one directory can take seconds to answer.
- **A count that was sometimes wrong**: while a `git status` was already running for a folder, a
  second reader was told "no answer" rather than waiting for the one in flight. The project rows
  hid it by keeping their previous count; the new panel showed "nothing has changed" for a
  repository full of changes. Every reader now waits for the one run.

## v2.16.0

- **The Claude usage gauges no longer need setting up, and no longer lose the per-model window.**
  The figures are read the way Claude Code's own `/usage` reads them — from the usage endpoint,
  with the login Claude Code already keeps. Nothing to install, no separate key, and nothing spent:
  it is a reading, not a model call. They refresh every minute while a Claude Code session is
  running, every ten minutes otherwise, and a double-click on any gauge reads them again at once.
- **The Stop hook that used to collect them is gone.** It was written to copy `rate_limits` from a
  hook's stdin, and Claude Code hands that field to no hook at all (checked against 2.1.263: none
  of its 33 hook events carries it). A hook an earlier version installed is removed at start-up —
  that entry and its script, and nothing else in your settings file.
- **The answer now lands in the app's own `cache/hangar-usage.json`.** It used to share
  `cache/rate-limits.json` with anything else that publishes Claude Code's figures — a status line,
  say — and each of those writes replaced the whole answer with the two windows Claude Code hands
  out, so the weekly window scoped to one model kept disappearing.
- **One settings card, "Claude usage", with On and Off.** It replaces the two cards that asked the
  same question twice. Off hides the gauges and stops the app asking for anything.
- **A narrow gauge keeps what fits.** An upright card measures its own text before drawing the
  second line: the reset time, the clock speed or the gigabytes are dropped only when they would
  overlap the card beside them, "1w Fable" shortens to "Fable", and the bar grows into the space
  the dropped line leaves so a row of gauges stays level.
- **A docked band on a fractional-scale monitor is cut to the screen Windows reports**, not to the
  size Electron converts from its DIP bounds, which can be two pixels taller than the monitor is.

## v2.15.1

- **Usage collection worked, and showed nothing, on a machine whose user name is not plain English.**
  The hook script carried the path it publishes to, and a Windows script is read in the console's
  code page — so a home with a Korean (or any non-ASCII) name in it became a path that does not
  exist. The hook ran every turn and wrote nowhere, while the settings card said "collecting". Both
  scripts now find the file from their own folder, and a script installed by an earlier version is
  brought up to date when Hangar starts.
- **The figures keep themselves current in the background.** They used to be fetched only while the
  window was asking; now the app keeps them up to date on its own, so a band that is docked or
  minimised has today's numbers the moment it is looked at. Nothing to install and nothing to switch
  on: at most one request every ten minutes, and none at all while something else is publishing them.

## v2.15.0

- **A conversation you `/clear` stays one row.** Claude Code's `/clear` starts a new session id in the
  same terminal and hands it the old session's name, so the list showed two rows named alike — one
  finished, one running. The finished one is now folded under its successor: the row is the newest
  transcript, the detail pane says how many came before it, and the first prompt is borrowed until a
  new one is typed. Only a named session is folded, and only under a successor of the same name;
  deleting the head row brings the earlier ones back.
- **Usage shows on any machine you are signed in on.** The gauges used to depend on a hook you had
  to switch on. When nothing has published the figures, or what was published is more than ten
  minutes old, Hangar now asks Anthropic's usage API directly — the same request Claude Code's own
  `/usage` makes, with the login Claude Code keeps, through the machine's proxy settings, at most once
  a minute. The token goes to api.anthropic.com and nowhere else, and is neither refreshed nor
  stored. The settings screen says which source wrote the figures, and — when there is nothing to
  show — whether the login is missing (an API-key machine) or has run out (run Claude Code once).
- **A third gauge for a weekly limit scoped to one model**, labelled after the model ("1w Fable"),
  when the account has one.
- Claude Code's own home override, `CLAUDE_CONFIG_DIR`, is honoured when Hangar has none of its own.

## v2.14.1

- **On a 125 % display, a band docked to the right no longer sits one pixel off the screen.**
  Converting the band's rectangle to pixels rounded its position and its size separately, and for
  some widths the two roundings added up to a right edge one column past the screen; the reservation
  followed suit. The band is now cut to the monitor before anything else is decided.
- **A band docked to the bottom of a 125 % display no longer shows two rows of desktop above the
  taskbar.** The two-row correction for how such a display draws a window was applied to a band that
  did not need it; it now applies only where the window's top is not a whole DIP.
- **The remembered window size no longer grows on every launch at 125 %.** The size was saved with
  the frame in it and restored without, two DIP wider each time; the frame is taken off before
  remembering.

## v2.14.0

- **Double-clicking a running session shows it.** Until now the app only said the session was
  already running. Now its window comes to the front — restored if it was minimised, and in Windows
  Terminal with that session's tab selected — and nothing new is started. A session that is running
  with no window to show (Claude Code's own background sessions, a terminal that is gone) is offered
  a take-over: the dialog says whether it is working right now and that stopping it cuts off the
  response in progress, and on your word its process ends and the session continues in a new tab.
  The first use after an update builds a small helper once, a few seconds, in the background.
- **A screenshot's path is for terminals only.** The clipboard watch put a copied screenshot's path
  beside the picture, and Word — given a bitmap and a text — pastes the text, so Ctrl+V in a document
  gave a file name. The path is now there only while a terminal is the window in front and the
  clipboard goes back to the bare picture the moment another kind of window is; nothing else on the
  machine is affected.

## v2.13.0

- **The CPU clock moves.** It read 3.0 GHz whatever the machine was doing: the processor's base
  clock was asked of Windows through a slow query that gave up under load, and the fallback was the
  figure recorded at boot. The base clock is now read from the power manager directly, in an instant,
  so the live clock is there from the first sample and follows the load.
- **"This PC" and "Claude usage" are separate.** The CPU, memory and clock gauges belong to the PC
  monitor; the 5h and 1w gauges belong to Claude usage. Each panel follows its own setting in every
  shape of the window — before, turning the PC monitor off took the Claude usage gauges, and the whole
  side panel, down with it. The settings sections are named for what they are.
- **Quitting always quits.** Closing the window could end the process the way a crash does — measured
  on one exit in three: the measuring thread was cut off in the middle of a system call — and a
  process could stay behind with no window at all, which, since only one Hangar runs at a time, made
  the next launch hand over to the ghost and look as if Hangar would not start. The measuring thread
  now finishes its sample before the app leaves, every way out goes through the same door, and a
  watchdog ends a process that is still there ten seconds after its window closed.

## v2.12.2

- **Minimising a band gives its edge back.** The space a docked band takes is released while the
  window is minimised — that is the point of minimising — and taken again when the window comes back.
  The band stays docked; nothing changes in the settings.
- **Minimising a band no longer crashes the app.** Restoring a minimised band killed the process
  every time, in every version since the band existed. The band was being put back on its edge while
  minimised, which un-minimised it from inside that very call, and the code that then redrew the frame
  ran inside the first native call — which is not allowed. Nothing native runs from inside a window
  event any more, and a minimised band is left alone until it is restored.
- **The band's border no longer flickers when you click elsewhere.** v2.12.1 painted the border
  again after every focus change, one frame after Windows had repainted it grey — visible as a flash.
  The colour is now handed to Electron as the window's accent colour, which it keeps through focus
  changes and shows without any repainting of ours.
- On a 125 % display the two rows a bottom band sits above are now decided from the display's scale
  instead of read back from the window, which answered inconsistently.

## v2.12.1

- **The band's border stays the page's colour when you click elsewhere.** v2.12.0 gave the border
  its colour again whenever the window was shown, and that held until another window was chosen:
  Chromium also writes its own frame colour on every change of focus, so the band was right while it
  had the focus and wore a grey line the moment it lost it — which, for a band, is most of the time.
  The colour is now given again on focus and on blur as well.
- On a 125 % display, a band docked to the bottom could — now and then — show two rows of whatever
  was behind it along its top. How far such a window draws below itself was read back from the window,
  and the window did not always answer the same; it is now decided from the display's scale.

## v2.12.0

- **The grey ring around a band that comes back at start-up is gone.** v2.11.4 painted the band's
  border in the page's colour, and it was right whenever you docked from Settings — but a band the
  app restores when it starts is placed while the window is still hidden, and showing a window resets
  the border colour Windows was given. So the band you actually live with wore a wallpaper-tinted grey
  line on all four sides, top included, in both themes, and every test passed. The colour is now given
  again every time the window appears, including after a hide or a minimise.
- **One Hangar at a time.** Launching it again — the shortcut, or `claude --p` from another terminal
  — brings the running window to the front and exits, instead of opening a second one to fight over
  the same band and the same settings.
- The weekly usage gauge is labelled **1w**, and the time until a window resets reads with every unit
  from the first day on: `2d 5h 30m`, `3h 5m`, `42m`.
- Under the hood, how the window's frame looks is now one small module with its own tests, asked one
  question by the docking code and one by the shell. A change to where a band goes can no longer
  reach how its edge is drawn — which is how the last three releases each moved a hairline.
- Releases stay unsigned for now; see v2.11.4.

## v2.11.4

- **No more pale hairline around a docked band.** Windows offers a "no border" value for a window's
  frame, and it does not mean none: it paints #f3f3f3, which is invisible against a light desktop
  and a bright line around a dark band, most noticeably along the top. The band's border is now
  painted in the page's own colour and follows the theme, so the one pixel of window that is not
  page cannot be told from the page. On a scaled display there is a second pixel that Chromium draws
  and no setting of ours reaches; the app now tells Chromium which theme it is in, and that pixel
  follows too.
- **A band on a 125 % display no longer shows two rows of desktop.** Everything such a window draws
  lands a whole point below the window itself, unless the window is against the top of the screen —
  so a band docked to the bottom left two transparent rows at its top and painted two rows under the
  taskbar. The window is now placed that far above the band it reserves, and the band's open face is
  kept on the display's own grid, where a whole point is a whole pixel.
- The band is checked by what it looks like, not by where it is. A new test reads the reserved strip
  back from the screen on all four edges of every monitor: the border must be the page's colour and
  no edge pixel may be the desktop. A second one holds the modules apart, so a change to one feature
  cannot start depending on another's insides — the two together are what stop this class of fault
  coming back.
- Releases stay unsigned for now. Windows may warn about an unknown publisher when you download an
  installer by hand; updates from inside the app are unaffected and are still checked against their
  published hash.

## v2.11.3

- **No more hairline of desktop along a docked band.** The band was placed exactly right: Windows
  reports its painted frame flush with the monitor on every edge, to the pixel. But from Electron 43
  the page sits one pixel inside that frame on the left, the right and the open face — the room
  Windows keeps for the window's border, which a band switches off, so what showed through was the
  wallpaper. The band is now placed and measured by the page itself, which is what a band is. The
  window's own background colour was also a shade off the page's, which is what made the sliver
  visible while it lasted.
- **The band's open face can be dragged again.** The grip is a strip in the page rather than a
  window edge, and in v2.11.2 it had no size at all: it moved to a folder the stylesheet was not
  built from, so its classes existed in the markup and nowhere in the CSS.
- Two faults that only showed once the grip worked. Making a window unresizable pins its size to
  whatever it measured at that moment, which was the window before it was docked — so every time
  the shell moved the band it was clamped back to that shape for a frame and then snapped to its
  previous thickness. And putting the band back while our own reservation call was still running
  could take the whole app down; that call is now left to finish.
- **In a thin band, the count of running sessions is below the gauges rather than under them.** The
  gauge row takes whatever height is left, but a gauge has a height of its own, so in a short band
  the cards ran past the bottom of their row and were drawn straight over the line beneath. The row
  now keeps what overflows to itself.

## v2.11.2

- **The caption arrow says what the window is actually doing.** Two paths — the band restored at
  start-up, and the one re-applied when a monitor comes or goes — never told the window, so the
  arrow could offer to dock a window that was already a band, and the title bar stayed undraggable
  for one that was not. Whether the window is a band is now pushed on every change, from the one
  place that knows, and asked for once when the page first draws.
- **Inside, the app is now eight features on one bridge.** Projects, dock, git, usage, metrics,
  clipboard, updates and settings each own their channels, their main-process side and their part
  of the page in one folder; the bridge the page talks through is derived from those contracts, and
  a test pins every key the page can reach. Nothing is meant to look or behave differently — the
  point is that a change to one feature now touches that feature. The settings screen is the same
  cards; each card's body belongs to its feature.

## v2.11.1

- **The strip of desktop along a docked band is gone.** It appeared in v2.11.0 and the runtime is
  why: Windows gives every window an invisible resize border, seven pixels on three sides, and
  Electron 33 painted right out to the window's edge while 43 paints only to the inner one. A band
  is placed on the rectangle it reserved, so those seven pixels showed the wallpaper through.
  Measured on the same code with only the runtime swapped: on 33 the painted rectangle and the
  window's own are identical; on 43 they differ by exactly that border.
  The band is now placed grown by the difference, which puts the invisible part off the edge of the
  screen and the painted edge exactly on the reservation. The difference is asked of the window
  itself each time, so on a runtime that paints to the outer edge this is the same call as before.

## v2.11.0

- **Runs on Electron 43.** The line the app was on last had a security release in April 2025, so it
  had been carrying an unpatched Chromium and an end-of-life Node for over a year. Nothing about the
  app is meant to look different.
- **Docking had to be taught where the window is.** From Electron 43 `getBounds()` answers with the
  frame you can see, which is inset by the invisible resize border Windows puts around a resizable
  window — seven or eight pixels a side. A docked band is placed on the rectangle it reserved, in
  physical pixels, so comparing the two never matched: the band would decide it had been moved, put
  itself back, and be woken again by the event its own placement raised. It now asks Windows for the
  window's rectangle and compares like with like.
- **A band could be asked for one size and answer with another.** Reserving an edge takes the best
  part of half a second and moves every window on the desktop; during that the window is still the
  old band while the reservation is already the new one. Since both span the same edge, that read as
  the user having dragged the thickness, and a request for 20 % was answered by saving back 12 %.
  The window in which the shell is allowed to argue now opens before the reservation, not after it.
- The "Add a project" folder picker starts beside the project used most recently. Electron 43 changed
  the default from the last folder you were in to Downloads, which is nowhere near where code lives.
- CI runs the whole suite on Node 22.
- Two testing repairs while in here: the docking assertions ask the operating system for the window
  rectangle rather than Electron, since Electron no longer reports it; and the band-size test waits
  for the band to actually change before measuring it, instead of for a work area that had already
  shrunk on the previous step — which is what made it fail about one run in three.

## v2.10.0

- **A session is called what Claude Code calls it.** The terminal tab has always shown a tidied
  title — `apiFuncGetStatus vs apiFuncGetSegmentStatus 차이` — while this app showed the raw
  question it was typed as. That title is in the transcript all along, as an `ai-title` entry
  rewritten as the conversation grows; the newest one is now what a row says. A name you chose still
  wins over it, and the original question is still kept and still searchable.
- **This app was destroying that title.** Reopening a session passed its own row text to Claude Code
  as `--name`, which is stored as a *custom* title — so the raw question overwrote the good one
  permanently, in Claude Code's own tab and `/resume` picker as well as here. `--name` is now passed
  only for a session you actually renamed. If one was already overwritten, renaming it to an empty
  name gives the generated title back.
- **Files with no conversation in them are no longer listed.** Claude Code leaves behind a
  few-hundred-byte transcript holding only a title whenever the talking ends up in another file;
  there was nothing in one to open. A file too large to read in one go is never treated this way, so
  a long session cannot be hidden by mistake.
- Titles no longer come from `history.jsonl`, which turned out not to be reliable per session: the
  first prompt of one session here is filed in it under a different session id that has no
  transcript at all. It is now only a fallback.
- Note that `/clear` genuinely starts a new session — a new id and a new transcript — so it still
  adds a row. Those rows are real and resumable, and Claude Code's own `/resume` lists them too;
  they just read as separate pieces of work now instead of near-duplicates.

## v2.9.1

- **Updating itself works again — it never had.** Windows releases carried three different names for
  the same installer: electron-builder built `Hangar Setup 2.9.0.exe`, wrote the space-to-dash form
  `Hangar-Setup-2.9.0.exe` into `latest.yml`, and GitHub stored the uploaded file as
  `Hangar.Setup.2.9.0.exe`, because it turns spaces into dots. The updater asked for the dashed name
  and got a 404 every time, silently, on every release so far. The installer is named without spaces
  now, so all three agree. Linux was never affected — those names had no spaces to begin with.
  An installed copy reads the newest release's metadata on each check, so existing installations
  reach this one and are fixed from here on.
- **A release cannot break that way again unnoticed**: after publishing, CI compares every `url:` in
  `latest*.yml` against the assets GitHub actually hosts, and fails the run if one is missing. The
  check has to live after the upload, because that is where the renaming happens.
- **CI asks for far less.** Write access to the repository is granted to the publish job alone
  instead of to every job in the file, tag names reach scripts through the environment rather than
  being spliced into a shell command, and the four GitHub actions are pinned to commit hashes rather
  than to tags that can be moved under us.
- Node 20 in CI reached end of life in April; the workflow builds on 22.
- Paths in comments, tests and the changelog use a placeholder account name.

## v2.9.0

- **Every question the app asks is drawn in the app.** Deleting a project or a session, naming a
  branch, confirming a forced removal: all of it now appears inside the window, in its theme and its
  language, instead of a system box wearing the OS's own colours. This also fixed a feature that had
  never worked — Electron does not implement `window.prompt`, so the branch-name question returned
  nothing and creating a worktree quietly did nothing at all. The folder picker stays native, because
  a file dialog is the system's to draw.
- **A worktree sits under the repository it came from**, indented, directly beneath it, rather than
  as a sibling row that hides the relationship. The parent is read from the pointer in the worktree's
  own `.git` file, which costs nothing. Matching the two needed a resolved real path: git writes
  `C:/Users/ExampleUser/…` where a transcript can hold the 8.3 form `C:\Users\EXAMPL~1\…`, and
  as strings those never meet.
- **A project's detail panel lists the repository's other checkouts**, marking the one you are on.
- The `worktree` chip and the memory gauge read as English in every language: they name a git concept
  and a machine reading, and "CPU" beside "메모리" looked like two unrelated things.
- A pin test that only failed in a full run is deterministic now: it stamped one file's time and
  trusted the clock for the other, so which project counted as newer depended on how fast the suite
  had been running.

## v2.8.0

Everything here came from running the app on a second machine, where most of it did not work.

### Usage, which was never going to work anywhere else

- **Hangar collects the usage figures itself, if you let it.** The gauges read
  `cache/rate-limits.json`, and nothing in a stock install writes that file — it existed on the
  author's machine because a personal status-line script happened to publish it. Claude Code hands
  its Stop hook the current rate limits at the end of every turn, so **Settings · Usage** can install
  a small hook that writes them down. It is off until asked for, says exactly which files it touches,
  leaves any hook already there alone, and removes what it added. No credentials are read and nothing
  is sent anywhere.
- The hook needs no bash and no curl: a `cmd` script reading stdin through `more.com` on Windows, a
  `sh` script of builtins elsewhere. The path it writes is fixed at install time, because Claude Code
  keys its home off `CLAUDE_CONFIG_DIR` and this app off `CLAUDE_HOME` — a script that worked it out
  at run time published where nothing was reading.
- Turning it on no longer risks the user's `settings.json`: a file that will not parse stops the
  operation instead of being replaced by ours.

### A shell that is actually installed

- **PowerShell 7 → Windows PowerShell → cmd, in that order, using whichever is there.** Availability
  was never passed to the launcher, so Auto always chose `pwsh.exe` and a machine without PowerShell 7
  simply failed to open a session. An explicit choice is now a preference too: settings made on one
  machine still open a session on another, and the fallback is reported rather than silent.

### Git

- **A project row shows its branch** — `main ●3`, read straight from `.git`, which costs nothing.
  Counting changed files runs `git status` for the selected project only.
- **Update from the base branch**, from a project's right-click menu: rebase, merge, or fast-forward
  only. The base is fetched into a private ref first, so a concurrent fetch cannot move it mid-rebase,
  and a conflict stops and leaves the repository alone.
- **On its own, if you want it.** Never, only when it fast-forwards, or using the strategy above. Any
  project with a session running in it, or with uncommitted changes, is skipped whatever the setting.
- **Worktrees.** A project with a repository can grow a worktree on a new branch, which joins the list
  as its own project — a second place to run a session on the same repository. New branches are cut
  with `--no-track`, or `git status` reports them behind the base before they have been pushed, and
  the base is resolved to a full ref so a tag of the same name cannot stand in for it. Removing one
  refuses while it holds uncommitted work, and asks before forcing.
- Where git is not installed, the branch still shows and the rest says so, with a link to install it.

### Updates

- **Hangar updates itself**, through electron-updater and the releases it already publishes.
  **Settings · Updates** chooses automatic or manual and has a Check now button that reports what it
  found, downloads with a progress figure, and installs on restart. Releases now carry the metadata
  that makes this possible, so updating in place works from this version onwards.

### Language

- **한국어.** English by default, Korean available, and a fresh install follows the machine's own
  language. Menus, tooltips, settings and relative times all go through the dictionary; the Korean is
  written as Korean rather than translated word for word. A test scans the source for English left in
  the markup, because three rounds of "there is still English in the settings" is enough.

### Fixed

- **Every settings section is saved.** The save call listed sections by hand and two of them — git and
  updates — were missing, so those choices reverted the moment the main process pushed the settings
  back. Reported as "rebase cannot be selected".
- **A session opened from Hangar is a top-level session**, whatever started Hangar. Launched from
  inside a Claude Code session, the app inherited that session's environment markers and passed them
  on; the new `claude` read them as its own and stopped saving its transcript. Those markers are
  stripped now.
- **The terminal tab and the row say the same thing.** The session's name is passed to `--name`, which
  Claude Code puts in its prompt box, its `/resume` picker and the tab title.

## v2.7.0

- **A project can be added before it has a session.** The list only ever knew folders Claude Code
  had already written a transcript for, so a new folder had to be started from a terminal first. The
  **+** beside the search box opens a folder picker; the folder joins the list at once, selected,
  and its first session can be started from there.
- **New session, as a button**, on both screens, with `N` as its key — the sessions screen had
  `Enter` and `O` to resume the one under the cursor, and nothing to start a fresh one.
- **Right-click menus on every row.** A project offers open sessions, new session (here or in a new
  window), rename, show folder and delete; a session offers resume (here or in a new window), rename
  and delete. Each names the row it was opened on, so it works on a row that was not selected.
- **Pin to top.** In that menu, for projects and sessions alike: a pinned row stays at the head of its
  list, marked with a pin, until it is unpinned. Pins are kept in `config/manager.json`.
- **A leaner toolbar.** **Back** and **Open** are gone: the project list is always one click away and
  `Esc`/`←` still go back, while a row's double-click or `Enter` was already what Open did.
- **A session opened from Hangar is a top-level session, whatever started Hangar.** Started from
  inside a Claude Code session — `claude --p` at its prompt, or a tool call — the app inherited that
  session's environment markers and passed them on, and the new `claude` took itself for a child
  session: "Transcript saving is off — inherited CLAUDE_CODE_CHILD_SESSION marker". Those markers
  are now stripped from the environment of every session launched; a user's own `CLAUDE_CODE_*`
  settings pass through.

## v2.6.3

- **Upright gauges keep their second reading.** Standing a card up dropped everything but the
  percentage: an upright CPU card lost its clock speed and memory lost the quantity. All four now
  carry it on a line of its own — `31%` over `1.8 GHz`, `34%` over `↻ 2h 11m`.
- **The docked band shows all four gauges instead of scrolling two of them out of sight.** A band is
  short, not narrow, and the gauges were stacked down a column: in a 320 px strip the machine graphs
  fell off the bottom. They now lie across the panel, upright and side by side, with the running
  count under them.

## v2.6.2

- **An upright usage bar still says when the window frees up.** Narrowing the pane stood the rate
  cards up and dropped the reset line with the rest of the text — losing the one thing the gauge is
  consulted for. The upright card now carries the time remaining (`↻ 2h 11m`) under the percentage,
  with the exact clock time still in the tooltip.

## v2.6.1

- **A card at the boundary no longer flickers between its two shapes.** Standing a card upright
  frees width, which put it back over the threshold, which laid it down again — one threshold
  cannot decide a question whose answer changes the measurement. Going upright now happens below
  132 px and lying back across only above 168 px, so a card at any width settles.
- **Memory reads as a share as well as a quantity** — `47% · 15 GB` beside CPU's `27% · 1.7 GHz`,
  so both machine gauges answer the same two questions.

## v2.6.0

A day of living in the docked band, fixing what it made visible.

### The window

- **Docking has its own caption button** — leftmost, before the three the OS always has. Maximise
  and docking used to share a button, so "restore" gave back a screen edge in one state and a window
  size in the other; now maximise always means fill the screen, restore always means the last window
  size, and the dock button toggles the band. Its glyph is drawn for the configured edge: a wall on
  that side, an arrow into it to dock, out of it to undock.
- **Undocking puts the window back on screen.** Releasing the band used to leave the window exactly
  where the band was — a strip pressed against the edge, sometimes past it. It now returns to the
  remembered window rectangle, or centred at the default size, clamped inside the work area either
  way. Maximising from a docked state gets the same placement first, so the restore after it has a
  window shape to come back to.
- **The title bar is a title bar**: icon, name, version, caption buttons. Keys moved off button faces
  into tooltips.

### Usage and monitoring

- **The usage gauges moved off the title bar**, where a narrow window cut them off, and sit with the
  CPU and memory graphs in every shape — same cards, same format. **Settings · Status line** ticks
  which windows are drawn.
- **The CPU clock is live now.** `os.cpus()` reports the figure the registry was given at boot — a
  flat 2995 MHz on all twenty cores here while the real clock swung — so the reading came from PDH's
  `% Processor Performance` times the base clock instead, the same sum Task Manager shows. Verified
  against a one-core burner (expected 5.0 % of 20 cores, read 4.9 %) and an independent
  measurement of a live session's tree (5.8 % vs 4.6 %).
- **Memory says what it is out of** (`12 GB / 31.7 GB`), and the label is Memory, not Mem — the
  abbreviation only appears where the card is too narrow for the word.
- **Narrow cards shrink first, then stand up.** Cards share the row's width evenly however many
  there are; below reading width each becomes an upright bar with the short label, and the full
  reading lives in its tooltip.
- **A live session row draws CPU and memory as separate sparklines**, each with its own number, on a
  shared baseline with headroom — one line no longer rides the canvas top while the other sits on
  the bottom border.
- **Rows wrap instead of overlapping.** Too narrow for a name and its numbers on one line, the
  numbers drop to a second line; the thresholds are measured per row kind, because a live session
  row carries 324 px of fixed content and a project row about 110.
- **The per-model weekly gauges are gone.** Verified against the real payload with Fable 5 running:
  Claude Code sends `five_hour` and `seven_day`, and nothing else — so the Fable/Opus and Sonnet
  windows could never draw, and only made the settings list lie.
- **The Outlook and ponytail segments are gone** for the same reason as MCP before them: each read a
  cache only this one machine's own scripts write.

### Settings and launch

- **Pane sizes are remembered as fractions of the window**, saved as you let go of the divider — a
  pixel count set in a wide window was wrong in a docked band, which is how the stacked sessions
  pane ended up eight pixels tall.
- **Custom program means a program like VS Code**: opening a session starts it on the project folder
  — no terminal around it, no claude command passed, which such a program would read as files to
  open. An empty path still falls back to Auto.
- The launch screen now says plainly that the automatic screenshot path has **no shortcut of its
  own** — plain Ctrl+V is the whole gesture — and that Ctrl+Alt+V is a fallback for a clipboard that
  already carries text.
- The stack-below slider is gone from Layout: auto simply stacks when the window is narrow.

## v2.5.1

Both faults were found by living with a docked band, and both are fixed with a case that fails
without the fix.

- **Stacked: entering a project shows its sessions again.** The divider between the project list and
  the sessions is remembered in pixels, and a docked band is usually far shorter than the window it
  was set in — 661 px of project list in a 762 px band left the sessions eight pixels of room, which
  reads as nothing at all. The remembered height is still kept, and still used in full wherever it
  fits; what is drawn is now cut to the space the two panes actually share, measured rather than
  guessed, so the lower pane is never smaller than a list.

- **Dragging a band's grip moves it the distance you dragged.** Re-asserting the band — the guard
  that undoes what the shell does to it behind our back — was also undoing each step of a drag in
  progress, putting the window back to the size it had before the drag started. Measured on a
  left-hand band: a 120 px drag moved it 48 px, the few steps that happened to land between two
  corrections. Re-asserting now stands aside while the hand is on the grip. Verified across both
  monitors on all four edges: 120 px dragged, 120 px given, and the far edge never moves.

## v2.5.0

- **A docked band cannot be dragged or pulled off its edge, and does not pretend it can.** Docking
  is the maximised state, so the title bar no longer drags the window and the frame no longer
  resizes at all — Windows draws the resize cursor for every side of a frame at once, so the only
  way to stop three sides offering a resize that cannot happen was to stop the frame resizing and
  give the fourth side a grip of its own. Measured: arrow on all four sides of the frame, and the
  resize cursor only on the band's inner edge.
- **Resizing the band no longer jumps or flickers.** Two faults, both measured on a top-docked band:
  settling a drag re-applied the whole dock, which recomputed the band from a percentage rounded to
  a whole number and placed the window up to twenty pixels from where the drag ended; and the new
  reservation was asked for at the window's own position, which the shell answers with the free
  space **below the band's existing reservation** — so the band walked down the screen by its own
  height, `y = -81` becoming `y = 499`. The band is now reserved anchored to its edge at exactly the
  thickness dragged to, and the window is not moved at all unless the shell insists.
- **Every usage window says when it resets** — in the docked band too, which used to drop it for
  want of room, and that is the shape the app is left in all day. The reading leads with the time
  left rather than a bare clock time, because "when does this free up" is the question a percentage
  provokes: `9% ↻ 4h 43m left · 19:00`. A weekly window counts in days, not in three-digit hours.
- **The usage strip is legible from across the desk.** The percentage went from 12 px to 16 px and
  the bar from 6 px to 10 px tall, with brighter labels.
- **The MCP segment is gone.** Claude Code exposes no live MCP state, so the dot could only report a
  separate handshake against one configured server — it never moved when a server was reconnected in
  the session, which is the only thing it was being read for. Its settings section went with it.

## v2.4.0

- **Your ordinary paste key now works for screenshots.** Copy one and Hangar writes it out and
  leaves the clipboard holding both the picture and that file's path, so Ctrl+V in a terminal
  pastes the path while Ctrl+V in an image editor still pastes the image — each window takes the
  format it understands. Nothing is intercepted, so no other application's paste is affected, and
  the shortcut remains for a clipboard that already carries text. **Settings · Launch** turns it
  off; the last 50 screenshots are kept and older ones are cleared out. Windows only.
- **The paste shortcut now actually pastes.** It was sending Ctrl+V about 60 ms after the shortcut
  fired — while the hand that pressed Ctrl+Alt+V was still on those keys, so the terminal received
  Ctrl+Alt+V, which is not paste, and nothing appeared. The image was saved and the path was on the
  clipboard the whole time, which is why it looked like nothing had happened at all. Hangar now
  waits for the modifiers to come up before it sends anything (up to 1.2 s, then sends regardless
  rather than swallowing the paste). Measured: a 250 ms hold pasted nothing before, the path after.

## v2.3.1

- **The paste shortcut says what happened.** It is pressed in another window, so a toast inside
  Hangar was the same as saying nothing: there is now a desktop notification either way — the image
  is ready, or there was none on the clipboard — and Settings says plainly when another application
  is holding the shortcut. (Hangar has to be running for it to work at all, which the screen now
  also says.)
- **A Back button on the settings screen**, since `Esc` is only obvious to someone who already knows
  it. `Esc` still works.
- A cut-off label carries its tooltip in the same frame it is cut, not one render later — and the
  test that checks it now names the labels that went quiet instead of counting them.
- The window no longer grows by three pixels each time it is reopened: the saved rectangle was
  restored through the constructor, which does not measure a window the same way `setBounds` does.

## v2.3.0

- **Paste a screenshot into a terminal session.** A terminal cannot take a bitmap, so copying a
  screenshot used to mean saving it somewhere by hand and typing the path. Press **Ctrl+Alt+V** in
  the terminal instead: Hangar writes the clipboard's image out, puts that file's path on the
  clipboard, and sends the paste — the path lands where the cursor already is, ready for Claude Code
  to open. The shortcut is a setting (Launch), and `V` in Hangar's own window does the same thing
  without the keystroke.
- **A docked band has no border of its own.** Measured against the desktop: the top row, the bottom
  row and about three columns at each side were the wallpaper showing through — Windows 11's 1 px
  border and rounded corners. Docked, the window is told to have neither, so the band ends exactly
  where the screen does.

## v2.2.5

- **A loading window, in the order you would expect**: it appears first and alone — measured at
  340 ms from launch, which is as soon as Electron can draw anything — names each step while the app
  starts hidden behind it, and is closed as the app's own window is shown, once that window has
  actually rendered. Nothing half-drawn appears on the way.
- **Each MCP server has its own indicator.** "MCP ✔" answered a question nobody asked; every checked
  server now gets its own dot and its own tooltip — connected, not responding, or never probed.
- **Launch · Custom program**: name the executable that hosts a session, and it is started with the
  claude command as its arguments. Left empty it behaves as Auto, so a session still opens.

## v2.2.4

- **Docked is the maximised state, and now behaves like one.** The maximise button docks — back to
  the band this arrangement remembers — and restore undocks into an ordinary resizable window. While
  docked the window is not movable and not maximisable, so it cannot be dragged off its edge at all;
  putting it back on every move event was fighting the window manager's own drag loop instead.
- **The loading panel is the window itself.** A second window meant a second renderer starting up
  beside the app's own — 800 ms — so the "loading" window arrived after the loading. The panel is
  markup in the page, painted when the document parses, and the window is shown the moment it is
  created: measured **1,000 ms → about 500 ms** from launch, with the taskbar button showing
  progress from that same moment.
- **Text that does not fit says the whole of itself on hover** — measured rather than guessed, so a
  label only carries a tooltip when it is really cut off. The MCP segment lists every server it was
  asked about with its verdict, one per line.
- **The splash arrives about twice as early.** It was waiting for its page to load — 800 ms, because
  its renderer was starting up beside the app's own — and only then appearing. The window is shown
  the moment it is created, painted by the compositor from its background colour, with the text
  filling in behind it: measured 1,000 ms → 400-550 ms from launch.

## v2.2.3

Everything the 2.x line changed, in one place — the terminal manager became a desktop app, and the
faults found while living with it were fixed.

### The app

**Claude Projects became Hangar**, an Electron + TypeScript desktop app for Windows and Linux with
every feature and every key of the terminal version. The name is Hangar; *for Claude Code* is a
subtitle, never part of the name or the appId, so a third-party tool does not read as an official
one. The Python terminal version remains downloadable as **v1.15.0**.

- **No title bar.** The caption buttons are drawn in the app's own header, so a docked window fills
  its band edge to edge. Docked counts as the maximised state: the middle button offers to restore,
  and restoring is what gives the edge back.
- **Four shapes, chosen by the window's own size** — full, compact, a band for a top/bottom dock,
  and a stacked column. **Settings · Layout** picks side-by-side, stacked, or stacked below a width
  you choose. Every pane can be dragged to any width, and the stacked layout has its own divider.
- **Light, dark and system themes**, the system one following the OS without a restart.
- **A splash while it starts**, naming each step, and only when starting takes longer than 450 ms.
- Usage bars for the 5 h, 7 d and weekly Fable/Opus and Sonnet windows, each percentage beside the
  bar it measures, with a refresh button; every segment of the strip — usage, Outlook, ponytail, and
  each MCP server — can be turned on or off.
- **Everything is remembered**: window size and position, pane widths, theme, layout, the shell and
  permission mode, and the dock — per monitor *and* per monitor arrangement, so plugging a screen in
  or out brings back that setup.

### Docking

The band is genuinely reserved — an application desktop toolbar on Windows, `_NET_WM_STRUT_PARTIAL`
on X11 — so a maximised window stops at it. Wayland cannot do this for an ordinary application, and
says so instead of pretending. Faults fixed along the way, each with a test that fails without it:

- The band **fills exactly what it reserved**: Windows enforces a window's minimum size and drags it
  back inside the work area unless both are handled.
- The edge is **given back the moment the window closes**, synchronously — an async release loses the
  race with process exit. A forced kill leaks nothing either; Windows reclaims it.
- **A percentage means the same thing every time.** Three faults compounded into a band that grew on
  its own — 12 % became 26 %, then 35 %, then 53 %.
- **A second monitor works.** Electron's display ids are not stable between runs, so a dock saved for
  the second screen came back on the first; and the DIP-to-pixel conversion used the scale of the
  monitor the *window* was on, not the one being docked to.
- **A resized band stays on its edge** instead of drifting inwards, and **dragging or maximising a
  docked window keeps it docked** — only restoring undocks.
- A dock change made in **Settings** sticks rather than being overridden on the next read.

### Speed

The window used to freeze for tens of seconds. Three causes, all measured:

- A project on an unreachable network share made every scan wait for the SMB timeout — **10.9 s**,
  on the thread that draws the window. Reachability is now answered by a background probe.
- Reading a transcript's first line read the whole file: 48 MB, 23 MB, 20 MB, once per scan. Only
  the first 64 KB is read, and the answer is kept — **a scan went from 21 s to 36 ms**.
- Registering or removing the band makes the shell tell every window on the desktop; that call runs
  on a worker thread now.

**Monitoring costs about 3 % of one core.** The obvious library for it shelled out to WMI —
`processes()` measured 3.6 s per call and `mem()` 3.3 s, once a second — so every reading is taken
in-process (a toolhelp snapshot and `GetProcessTimes` on Windows, `/proc` on Linux, `os.cpus()` for
the machine) on a worker thread. Each running session's whole process tree is sampled once a second
and drawn in its row, with the machine's CPU, clock speed and memory beside the list.
**Settings · Monitoring** turns it off entirely — the timer stops, not just the drawing.

## v1.15.0

- The size setting stops at what the terminal will actually do. Once a refusal has been measured on
  an axis, that floor becomes the lower bound — stepping down stops there instead of changing a
  number nothing acts on — and the row states it: `38 %  →  583 px  min 38 % (terminal floor 580 px)`.
- Opening the settings screen raises a saved size that is under the floor and says so, so what the
  screen shows is what docking will give you.

## v1.14.0

- A left or right dock that seemed to ignore the size setting now explains itself. Windows Terminal
  refuses to shrink past a minimum that depends on its font (measured 580 px here), so every
  percentage below that produced the same window. The manager remembers that floor per axis and
  shows it beside the size — `20 %  →  307 px  ! terminal floor 580 px` — instead of promising a
  width the terminal will not give.
- The floor is stored per axis in `config/manager.json`, so the warning is there before you apply.

## v1.13.0

- **Narrow windows no longer tear the frame.** List rows had minimum column widths that made them
  wider than their box below about 45 columns, so every row wrapped and overlapped the borders.
  Columns are dropped as the window narrows — memory flag, then date, then count, then the path —
  and the name keeps what is left; a dropped column now renders as nothing instead of a stray `…`.
- Box titles, framed rows and detail labels are clamped to the width they actually have, and the
  settings screen never draws more rows than the window is tall.
- Checked across 165 size combinations from 200×60 down to 12×6: nothing exceeds the frame.

## v1.12.0

- Everything the manager remembers now lives in one file, `config/manager.json`, with a section per
  feature (`dock`, `status`, `launch`, `ui`). Settings written by an older build are still read from
  their single-purpose files until the section exists, so nothing is lost on upgrade.
- **Where you were is remembered too**: the project that was open and the row the cursor was on come
  back on the next start.

## v1.11.0

- Sessions start from the resolved `claude` executable with the flags appended, instead of the bare
  name. A `claude` function in the user's PowerShell profile (the `claudex` wrapper, for one)
  outranks the executable in that shell, so the permission mode the manager set could be replaced by
  whatever the wrapper forwarded; now `claude --dangerously-skip-permissions …` means exactly that.

## v1.10.0

- **Much faster redraws.** A frame no longer touches the filesystem: a project's folder check and
  last-used time are resolved by the scan, and an unreachable path (a UNC share whose host is off)
  is probed off the UI thread instead of stalling every row of every frame — 4.5 ms → 0.4 ms per
  frame here. Keystrokes that are already queued skip their frame, so holding a key no longer piles
  up redraws.
- Scanning is cheaper too: `history.jsonl` is only re-parsed when it changes and a transcript's
  folder is remembered per file, halving the idle refresh.
- **Renaming no longer duplicates the line.** A title that reached the end of the row made the
  terminal wrap and scroll, leaving a copy behind on every keystroke; the editor is now one row and
  scrolls sideways, showing the end of what you are typing.
- **The dock is remembered per monitor** — edge, size and on/off belong to the display, and moving
  the cursor in the monitor list shows what that monitor would go back to. Monitors with saved
  settings are marked `(saved)`.

## v1.9.0

- The exe carries a full Windows version resource, so File properties → Details is filled in:
  company and copyright **kimssi-labs** (MIT), product and description, internal and original
  filename, and the version — both File and Product.
- `__version__` in the source is the single origin of that version; `--version` prints it, and CI
  refuses a tag that disagrees with the source, `pyproject.toml`, or the built exe.

## v1.8.0

- **Settings · Permissions**: the mode every session opened from the manager starts in — Ask
  (default), Bypass permissions, Accept edits, Plan, or Auto. Launching the exe directly used to
  mean plain `claude`; the mode is now a setting rather than something only the `claude --p` wrapper
  could pass.
- A mode already given on the command line (`claudex --p`) still wins, and the box says so instead
  of showing a setting that is being overridden.
- Saved in `config/manager-launch.json` next to the shell choice.

## v1.7.0

- The detail box now reports everything the manager knows about the highlighted row, one labelled
  field per fact: a project shows its alias and real folder, path (called out in red when the folder
  is gone), session count with how many are running and their total size, last use, whether a
  `memory/` folder would be deleted with it, and its encoded directory; a session adds whether the
  title is a name or its first prompt, the prompt itself when a name replaced it, when it started,
  its state, and which project it belongs to.
- `--uninstall` no longer prints "removed" when the folder could not be deleted — a manager window
  still running from it now says so.

## v1.6.0

- `--install` adds a Start-menu entry (copying the exe to `%LOCALAPPDATA%\Programs\ClaudeProjects`),
  which is what makes *Pin to taskbar* available — Windows 11 offers that verb only from the Start
  menu, and pinning the running window would pin Windows Terminal instead.
- `--uninstall` removes the entry again.

## v1.5.0

- The screen redraws itself every 15 s while idle, so the status line no longer shows values from
  whenever a key was last pressed — a rolled 5 h or 7 d window, and sessions that started or ended
  meanwhile, now appear on their own.

## v1.4.0

- `Tab` / `Shift+Tab` move between the settings group boxes; the `D` / `M` / `L` letter shortcuts are
  gone, so no key means two things depending on where you are.
- The project and session screens are drawn as group boxes too — the list in one, the detail viewer
  in the other — so every screen in the app now reads the same way.
- The box title carries where you are (project count and path, or the project's folder).

## v1.3.0

- Settings is one screen: **Dock**, **Status line** and **Launch** are each drawn in their own group
  box, all visible at once. The focused box expands; the other two collapse to a summary line.
- `D` / `M` / `L` switch between the boxes from anywhere on the screen.
- One cursor on screen at a time: `▸` marks the focused row, `[x]` marks what is chosen.

## v1.2.0

- **Settings · Launch**: choose the shell that hosts an opened session — Auto (PowerShell 7 when
  installed, else Windows PowerShell), PowerShell 7, Windows PowerShell, Command Prompt, or no shell
  at all (the tab then closes with `claude`).
- A choice whose executable is missing is marked `(not found)` instead of failing when a session is
  opened.
- Saved in `config/manager-launch.json`.

## v1.1.0

- **Settings · Status line**: pick which MCP servers the 🤖 segment reports on, from the servers
  found in `~/.claude.json` and in the probe cache. Each row shows its current verdict.
- The segment reads ✔ when every checked server is healthy, ✘ when one is failing, and a dim `?`
  when a checked server has no verdict yet; unchecking all of them hides it.
- No selection keeps the previous behaviour of reporting every server. Saved in
  `config/manager-status.json`.

## v1.0.0

First public release.

- Project list (last used first) with a live-session mark, session count, memory flag, and the
  session list behind `Enter`.
- Resume, open, rename and delete, each in a tab of the `Claude` window (`Enter`), the current
  window (`T`) or a new window (`O`).
- Renaming a session writes the same `custom-title.json` Claude Code's `/rename` writes, so the new
  title also shows in `/resume`.
- Detail viewer under the list, optional status line (rate limits, MCP, Outlook, ponytail), AppBar
  docking, and Korean-IME-safe keys.
- Single-file `ClaudeProjects.exe`, standard library only.
