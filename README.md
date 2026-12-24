# Kepler Todo

A simple, colorful, multi-project desktop task manager built with **Wails v3**, **Go**, pure-Go **SQLite** (`modernc.org/sqlite`), **React**, **TypeScript**, **Tailwind CSS**, and **Lucide** icons.

## Features

- Multi-project tasks with priorities, due dates, optional time of day (or whole day), tags, notes, subtasks, starring, and drag-free progress tracking
- Hovering quick-add bar with inline `$Project:` and `#Tag:` prefix parsing (e.g. `$ProjectA: #Authentication: Fix login`) and live preview chips
- Collapsible `<` sidebar with vibrant task counts; below `900px` wide it becomes a floating drawer that closes when the open area is clicked
- Custom full-screen / full-right-screen calendar for browsing dates and choosing due dates & times
- Spring-animated custom SVG task checkboxes; toggling a task never auto-scrolls or hijacks scroll position
- LAN transfer between Kepler Todo devices (UDP discovery + HTTP snapshot replacement) with an approval dialog before replacing local data
- Local-only storage: nothing leaves the machine unless you explicitly transfer it

## Quick-Add Syntax (Projects & Tags)

The floating quick-add bar at the bottom of any task view parses **leading colon-delimited (`:`) directives** before the task title so you can assign a project and attach tags without touching the mouse or leaving your current view.

### Syntax

| Prefix | Meaning | Format |
| :--- | :--- | :--- |
| `$` | **Project** | `$<ProjectName>: <Title>` |
| `#` | **Tag** | `#<TagName>: <Title>` |
| Combined | **Project + Tags** | `$<ProjectName>: #<Tag1>: #<Tag2>: <Title>` |

Directives can appear in **any order** and can be chained freely as long as they appear at the beginning of the input and end with `:`.

### Examples

| You type | Project assigned | Tags added | Saved task title |
| :--- | :--- | :--- | :--- |
| `$ProjectA: Ship release notes` | `ProjectA` | *(none)* | `Ship release notes` |
| `#Authentication: Rotate JWT keys` | *(current view)* | `authentication` | `Rotate JWT keys` |
| `$ProjectA: #Authentication: Add OAuth callback` | `ProjectA` | `authentication` | `Add OAuth callback` |
| `#Authentication: $ProjectA: Add OAuth callback` | `ProjectA` | `authentication` | `Add OAuth callback` |
| `$Kepler Notes: #editor: #perf: Profile paste` | `Kepler Notes` | `editor`, `perf` | `Profile paste` |
| `$kepler-notes: #Sync: Retry on cancel` | `Kepler Notes` | `sync` | `Retry on cancel` |
| `$Inbox: Capture quick idea` | `Inbox` (no project) | *(none)* | `Capture quick idea` |
| `$Personal: Call vet at 3:30 PM` | `Personal` | *(none)* | `Call vet at 3:30 PM` |
| `$100: Monthly coffee budget` | *(current view)* | *(none)* | `$100: Monthly coffee budget` |

### Parsing Rules & Edge Cases

- **Delimiter is `:`** — Parsing only inspects leading segments that start with `$` or `#` and contain `:`. As soon as a segment is not a recognized directive, parsing stops and the entire remainder becomes the task title (so URLs like `https://...` and times like `3:30 PM` stay intact).
- **Project matching order**:
  1. **Exact case-insensitive match** against existing project names (e.g. `$kepler notes:` → `Kepler Notes`).
  2. **Unique normalized match** ignoring spaces, hyphens, and underscores (e.g. `$ProjectA:` → `Project A`, `$kepler-notes:` → `Kepler Notes`). If two projects normalize to the same key, neither is guessed.
- **Built-in `$Inbox:`** — Routes the task to Inbox (clearing any project assignment even when adding from inside a project view), unless you literally have a project named `Inbox`.
- **Single project directive** — Only the first `$Project:` directive is consumed.
- **Unknown project names** — If a `$Name:` prefix contains letters and matches no existing project, Kepler Todo shows an amber inline warning pill (`No project matched "$Name"`), keeps the prefix verbatim in the title, and alerts you with a toast upon submitting so nothing is silently discarded.
- **Currency amounts are safe** — Leading `$` prefixes without letters (such as `$100: coffee budget`) are ignored by the parser and kept untouched as part of the task title.
- **Tag normalization** — Tags are trimmed, lowercased, stripped of leading `#`, and spaces are converted to `-` (e.g. `#User Auth:` → `user-auth`). Duplicate tags are automatically removed, and when adding from a `#tag` view the active view's tag is merged in.
- **Empty titles are blocked** — Typing only directives (e.g. `$ProjectA: `) keeps the `Add` button disabled until you enter a title.
- **Live preview & confirmation** — As you type, matching project and tag pills appear right above the floating quick-add bar. Submitting with parsed directives shows a confirmation toast summarizing the assigned project and tags.

## Requirements

- Go 1.26+ (with `CGO_ENABLED=0`; SQLite is pure Go, no C compiler required)
- Node.js 20+ and npm
- Wails v3 CLI (`wails3`) for development builds: `go install github.com/wailsapp/wails/v3/cmd/wails3@latest`
- Linux desktop build dependencies required by Wails v3 (GTK 3 / WebKitGTK 4.1)

## Setup

```bash
cd kepler-todo
task install        # or: cd frontend && npm install
```

## Install (Linux desktop)

```bash
./install.sh              # build + install for the current user (~/.local)
./install.sh --system     # build + install system-wide (/usr/local, uses sudo)
./install.sh --no-build   # install the existing bin/kepler-todo
./install.sh --uninstall  # remove app, launcher entry, and icons (keeps task data)
```

The installer builds the frontend and Go binary, then installs:

- the binary to `<prefix>/bin/kepler-todo`
- the app icon (16–512 px PNGs) to `<prefix>/share/icons/hicolor/<size>x<size>/apps/kepler-todo.png`
- a launcher entry to `<prefix>/share/applications/kepler-todo.desktop`

`./install.sh --prefix DIR` installs to a custom prefix, and `--uninstall --purge` also deletes the local task database. The icon source lives in `assets/icon.png`; regenerate all sizes with `python3 scripts/generate_icons.py` (requires Pillow).

## Development

```bash
task dev            # or: wails3 dev -port 9255
```

`wails3 dev` starts the Vite dev server in `frontend/` and runs the Go app with hot reload. The dev configuration lives in `build/config.yml`.

## Build

```bash
task build          # builds frontend production bundle, then go build -o bin/kepler-todo .
```

Or manually:

```bash
cd frontend && npm run build && cd ..
go build -o bin/kepler-todo .
```

The frontend is embedded into the Go binary via `//go:embed all:frontend/dist`.

## Test

```bash
task test           # or: go test ./... -count=1
```

Backend tests cover SQLite CRUD and the LAN transfer protocol (discovery probe, workspace-mismatch rejection, refused transfer, accepted transfer with atomic database replacement). The LAN tests bind the fixed ports `53328`/`53329`, so make sure no Kepler Todo instance is running when executing them.

## Data Location

The SQLite database is stored at `<UserConfigDir>/KeplerTodo/kepler_todo.db` (on Linux: `~/.config/KeplerTodo/kepler_todo.db`). It runs in WAL mode with foreign keys enabled. The database path is shown in Settings.

## LAN Transfer Protocol

Ports are offset from Kepler Notes (`53318`/`53319`) so both apps can run side by side.

- **Discovery (UDP `53328`)**: broadcast `KEPLER_TODO_DISCOVER_V1`; devices reply with JSON `DeviceInfo`.
- **HTTP `53329`**:
  - `GET /kepler-todo/info` returns `DeviceInfo`.
  - `POST /kepler-todo/transfer` sends a raw SQLite snapshot created with `VACUUM INTO`, with headers `X-Kepler-Todo-Workspace`, `X-Kepler-Todo-Sender-Name`, and `X-Kepler-Todo-Sender-Platform` (URL-encoded). The receiver requires a matching workspace name and asks for approval before replacing its database atomically (the previous file is kept as a `.bak-<nano>` backup).

Full schema and protocol notes are in [`_dev/docs/architecture-spec.md`](_dev/docs/architecture-spec.md).

## Project Layout

```text
kepler-todo/
├── main.go                  # Wails v3 app entry point
├── install.sh               # Linux desktop installer / uninstaller
├── assets/
│   ├── icon.png             # 1024px app icon (embedded in the binary)
│   └── icons/               # Desktop icon sizes (16–512px)
├── scripts/generate_icons.py
├── services/
│   ├── todoservice.go       # SQLite schema, CRUD, snapshots, atomic replacement
│   ├── localsync.go         # UDP discovery + HTTP LAN transfer
│   └── localsync_test.go    # Backend tests
├── frontend/                # React + TypeScript + Tailwind UI (Vite)
├── build/config.yml         # Wails v3 dev configuration
└── _dev/docs/               # Architecture and protocol spec
```

## Desktop Scope

This repository targets desktop only. An Android Kotlin companion using the same LAN transfer protocol is planned as future work.
