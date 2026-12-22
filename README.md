# Kepler Todo

A simple, colorful, multi-project desktop task manager built with **Wails v3**, **Go**, pure-Go **SQLite** (`modernc.org/sqlite`), **React**, **TypeScript**, **Tailwind CSS**, and **Lucide** icons.

## Features

- Multi-project tasks with priorities, due dates, tags, notes, subtasks, starring, and drag-free progress tracking
- Collapsible `<` sidebar; below `900px` wide it becomes a floating drawer that closes when the open area is clicked
- Custom full-screen / full-right-screen calendar for browsing dates and choosing due dates
- Spring-animated custom SVG task checkboxes; toggling a task never auto-scrolls or hijacks scroll position
- LAN transfer between Kepler Todo devices (UDP discovery + HTTP snapshot replacement) with an approval dialog before replacing local data
- Local-only storage: nothing leaves the machine unless you explicitly transfer it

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
