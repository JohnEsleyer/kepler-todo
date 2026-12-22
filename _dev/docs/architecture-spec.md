# Kepler Todo Cross-Platform Spec (v1.0)

## Database (`kepler_todo.db`, SQLite)
- `settings(key TEXT PRIMARY KEY, value TEXT)` — includes `workspace_name` (default `Kepler-Main`).
- `projects(id, name, description, emoji, color, is_pinned, position, created_at, updated_at)`
- `tasks(id, project_id FK -> projects.id ON DELETE SET NULL, title, notes, emoji, color, status, priority, due_date YYYY-MM-DD, starred, tags_json, position, created_at, updated_at)`
- `subtasks(id, task_id FK -> tasks.id ON DELETE CASCADE, title, done, position)`

Stored at `<UserConfigDir>/KeplerTodo/kepler_todo.db` (WAL mode, foreign keys on).
Snapshots for transfer are produced with `VACUUM INTO`, yielding a single
self-contained SQLite file.

## LAN Transfer Protocol (Android Kotlin compatible)
- **UDP Discovery Port**: `53328` — send `KEPLER_TODO_DISCOVER_V1`, receive JSON `DeviceInfo`.
- **HTTP Port**: `53329`
  - `GET /kepler-todo/info` → returns `DeviceInfo`
  - `POST /kepler-todo/transfer` → raw SQLite snapshot (`VACUUM INTO`), headers:
    - `X-Kepler-Todo-Workspace` (URL-encoded; must match receiver)
    - `X-Kepler-Todo-Sender-Name` (URL-encoded)
    - `X-Kepler-Todo-Sender-Platform` (URL-encoded)
- Receiver shows an approval dialog before streaming and swaps the SQLite DB atomically
  (old DB is kept as `kepler_todo.db.bak-<nano>` until the new file opens cleanly).
- Ports are deliberately offset from Kepler Notes (`53318` / `53319`) so both apps can
  run side-by-side on the same machine.

### DeviceInfo JSON
```json
{
  "id": "host-1700000000000000000",
  "name": "host",
  "platform": "linux/amd64",
  "workspaceName": "Kepler-Main",
  "address": "192.168.1.20",
  "port": 53329,
  "version": "1.0"
}
```

### Incoming transfer phases
`pending` → `receiving` → `installing` → `done` | `refused` | `error`

## Design Conventions
- **Icons**: `lucide-react` for all chrome (navigation, buttons, statuses, priorities,
  modals). Custom SVG for the task checkbox. Emojis are reserved exclusively for
  user-defined items (project icons and optional task icons).
- **Motion**: Google Material-style easing `cubic-bezier(0.2, 0, 0, 1)` for layout and
  overlay transitions, playful spring `cubic-bezier(0.34, 1.56, 0.64, 1)` for checkbox
  and micro-interactions.
- **Collapsible sidebar**: `<` (ChevronLeft) in the sidebar header. Below `900px`
  viewport width the sidebar becomes an overlay drawer; clicking the scrim over the
  open right area closes it.
- **No auto-scroll on check**: toggling a task never calls `scrollIntoView`; the
  scroll position of the active view is captured before the optimistic update and
  restored in a layout effect after React commits.
- **Calendar**: custom full-screen or full-right-screen calendar used for browsing
  and picking due dates.
