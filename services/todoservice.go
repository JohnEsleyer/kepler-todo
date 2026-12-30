package services

import (
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	_ "modernc.org/sqlite"
)

const dbFileName = "kepler_todo.db"

type TodoService struct {
	app       *application.App
	configDir string
	dbPath    string
	db        *sql.DB
	mu        sync.RWMutex
	appMu     sync.RWMutex
}

func NewTodoService() (*TodoService, error) {
	cfgDir, err := os.UserConfigDir()
	if err != nil {
		cfgDir = os.TempDir()
	}
	dir := filepath.Join(cfgDir, "KeplerTodo")
	if err := os.MkdirAll(dir, 0755); err != nil {
		return nil, err
	}
	s := &TodoService{
		configDir: dir,
		dbPath:    filepath.Join(dir, dbFileName),
	}
	if err := s.openAndMigrate(); err != nil {
		return nil, err
	}
	if err := s.seedIfEmpty(); err != nil {
		return nil, err
	}
	return s, nil
}

func (s *TodoService) SetApp(app *application.App) {
	s.appMu.Lock()
	s.app = app
	s.appMu.Unlock()
}

func (s *TodoService) emit(event string, payload any) {
	s.appMu.RLock()
	app := s.app
	s.appMu.RUnlock()
	if app != nil {
		app.Event.Emit(event, payload)
	}
}

func openSQLite(path string) (*sql.DB, error) {
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	pragmas := []string{
		"PRAGMA foreign_keys = ON;",
		"PRAGMA journal_mode = WAL;",
		"PRAGMA busy_timeout = 5000;",
	}
	for _, p := range pragmas {
		if _, err := db.Exec(p); err != nil {
			_ = db.Close()
			return nil, err
		}
	}
	return db, nil
}

func (s *TodoService) openAndMigrate() error {
	db, err := openSQLite(s.dbPath)
	if err != nil {
		return err
	}
	schema := `
	CREATE TABLE IF NOT EXISTS settings (
		key   TEXT PRIMARY KEY,
		value TEXT NOT NULL
	);

	CREATE TABLE IF NOT EXISTS projects (
		id          TEXT PRIMARY KEY,
		name        TEXT NOT NULL,
		description TEXT NOT NULL DEFAULT '',
		emoji       TEXT NOT NULL DEFAULT '🚀',
		color       TEXT NOT NULL DEFAULT 'indigo',
		is_pinned   INTEGER NOT NULL DEFAULT 0,
		position    INTEGER NOT NULL DEFAULT 0,
		created_at  INTEGER NOT NULL,
		updated_at  INTEGER NOT NULL
	);

	CREATE TABLE IF NOT EXISTS tasks (
		id          TEXT PRIMARY KEY,
		project_id  TEXT REFERENCES projects(id) ON DELETE SET NULL,
		title       TEXT NOT NULL,
		notes       TEXT NOT NULL DEFAULT '',
		emoji       TEXT NOT NULL DEFAULT '',
		color       TEXT NOT NULL DEFAULT '',
		status      TEXT NOT NULL DEFAULT 'todo',
		priority    TEXT NOT NULL DEFAULT 'medium',
		due_date    TEXT NOT NULL DEFAULT '',
		due_time    TEXT NOT NULL DEFAULT '',
		starred     INTEGER NOT NULL DEFAULT 0,
		tags_json   TEXT NOT NULL DEFAULT '[]',
		position    INTEGER NOT NULL DEFAULT 0,
		created_at  INTEGER NOT NULL,
		updated_at  INTEGER NOT NULL
	);

	CREATE TABLE IF NOT EXISTS subtasks (
		id        TEXT PRIMARY KEY,
		task_id   TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
		title     TEXT NOT NULL,
		done      INTEGER NOT NULL DEFAULT 0,
		position  INTEGER NOT NULL DEFAULT 0
	);

	CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id);
	CREATE INDEX IF NOT EXISTS idx_tasks_status  ON tasks(status);
	CREATE INDEX IF NOT EXISTS idx_tasks_due     ON tasks(due_date);
	CREATE INDEX IF NOT EXISTS idx_subtasks_task ON subtasks(task_id);
	`
	if _, err := db.Exec(schema); err != nil {
		_ = db.Close()
		return err
	}
	if err := ensureColumn(db, "tasks", "due_time", "TEXT NOT NULL DEFAULT ''"); err != nil {
		_ = db.Close()
		return err
	}
	_, _ = db.Exec(`INSERT OR IGNORE INTO settings(key, value) VALUES ('workspace_name', 'Kepler-Main')`)
	s.db = db
	return nil
}

func ensureColumn(db *sql.DB, table, column, definition string) error {
	rows, err := db.Query(fmt.Sprintf(`PRAGMA table_info(%s);`, table))
	if err != nil {
		return err
	}
	found := false
	for rows.Next() {
		var cid int
		var name, colType string
		var notNull int
		var dflt sql.NullString
		var pk int
		if err := rows.Scan(&cid, &name, &colType, &notNull, &dflt, &pk); err != nil {
			_ = rows.Close()
			return err
		}
		if strings.EqualFold(name, column) {
			found = true
			break
		}
	}
	scanErr := rows.Err()
	_ = rows.Close()
	if scanErr != nil {
		return scanErr
	}
	if found {
		return nil
	}
	_, err = db.Exec(fmt.Sprintf(`ALTER TABLE %s ADD COLUMN %s %s;`, table, column, definition))
	return err
}

func (s *TodoService) seedIfEmpty() error {
	var count int
	if err := s.db.QueryRow(`SELECT COUNT(*) FROM projects`).Scan(&count); err != nil {
		return err
	}
	if count > 0 {
		return nil
	}
	now := time.Now().UnixMilli()
	today := time.Now().Format("2006-01-02")
	tomorrow := time.Now().AddDate(0, 0, 1).Format("2006-01-02")
	yesterday := time.Now().AddDate(0, 0, -1).Format("2006-01-02")
	in3Days := time.Now().AddDate(0, 0, 3).Format("2006-01-02")

	projects := []struct {
		id, name, desc, emoji, color string
		pinned                       int
	}{
		{"proj-kepler", "Kepler Notes", "Markdown editor plugins, visuals, and LAN sync.", "🪐", "indigo", 1},
		{"proj-android", "Kepler Android", "Native Kotlin companion app with live block editor.", "📱", "emerald", 1},
		{"proj-todo", "Kepler Todo", "Simple, colorful multi-project tasks with SQLite.", "✨", "nebula", 0},
		{"proj-study", "Quantum Study", "Derivations, problem sets, and interactive plots.", "⚛️", "quantum", 0},
		{"proj-life", "Personal", "Habits, errands, workouts, and weekend plans.", "🌿", "solar", 0},
	}
	for i, p := range projects {
		_, err := s.db.Exec(
			`INSERT INTO projects(id,name,description,emoji,color,is_pinned,position,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)`,
			p.id, p.name, p.desc, p.emoji, p.color, p.pinned, i, now, now,
		)
		if err != nil {
			return err
		}
	}

	pKepler := "proj-kepler"
	pAndroid := "proj-android"
	pTodo := "proj-todo"
	pStudy := "proj-study"
	pLife := "proj-life"

	tasks := []struct {
		id       string
		proj     *string
		title    string
		notes    string
		emoji    string
		color    string
		status   string
		priority string
		due      string
		dueTime  string
		starred  int
		tags     string
		subtasks [][2]any
	}{
		{"t-1", &pKepler, "Optimize Lexical table paste performance", "Benchmark large markdown tables containing inline KaTeX formulas.", "", "", "in_progress", "urgent", today, "10:00", 1, `["editor","perf"]`, [][2]any{{"Profile parseMarkdownToLexicalNodes", 1}, {"Avoid redundant TextNode transforms", 0}, {"Verify 25-row matrix table", 0}}},
		{"t-2", &pKepler, "Add retry state on LAN transfer cancel", "Give clear feedback when the peer refuses a transfer.", "", "celestial", "todo", "high", tomorrow, "", 0, `["sync","ux"]`, nil},
		{"t-3", &pKepler, "Clean up unused greetservice.go file", "", "", "", "done", "low", yesterday, "", 0, `["cleanup"]`, nil},
		{"t-4", &pAndroid, "Wire double-tap block editing in Compose", "Follow markdown-blocks-spec section 6 strictly.", "", "", "in_progress", "high", today, "14:30", 1, `["kotlin","ui"]`, [][2]any{{"Split markdown on blank lines", 1}, {"Focus full block on double tap", 1}, {"Test slash command sheet", 0}}},
		{"t-5", &pAndroid, "Verify MediaScanner ignores book.cover", "", "", "", "review", "medium", in3Days, "", 0, `["qa"]`, nil},
		{"t-6", &pTodo, "Polish circular checkbox spring animations", "Keep the click feel snappy with zero auto-scroll.", "🎨", "", "in_progress", "high", today, "", 1, `["design"]`, [][2]any{{"SVG stroke draw animation", 1}, {"Preserve scroll position", 1}}},
		{"t-7", &pTodo, "Test desktop-to-desktop SQLite LAN transfer", "Verify atomic replacement and backup rollback.", "", "", "todo", "medium", tomorrow, "", 0, `["sqlite","sync"]`, nil},
		{"t-8", &pStudy, "Derive infinite square well eigenstates", "Use \\braket macros inside chapter notes.", "📐", "", "todo", "medium", today, "18:00", 0, `["physics","math"]`, nil},
		{"t-9", &pLife, "Buy fresh coffee beans", "", "☕", "crimson", "todo", "medium", yesterday, "", 0, `["errand"]`, nil},
		{"t-10", &pLife, "Evening 5km run around the park", "", "🏃", "", "todo", "low", tomorrow, "17:30", 0, `["health"]`, nil},
		{"t-11", nil, "Sketch recurring task schema for v1.1", "Quick capture waiting in Inbox.", "💡", "indigo", "todo", "low", "", "", 0, `["idea"]`, nil},
	}

	for i, t := range tasks {
		_, err := s.db.Exec(
			`INSERT INTO tasks(id,project_id,title,notes,emoji,color,status,priority,due_date,due_time,starred,tags_json,position,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
			t.id, t.proj, t.title, t.notes, t.emoji, t.color, t.status, t.priority, t.due, t.dueTime, t.starred, t.tags, i, now-int64(i*60000), now,
		)
		if err != nil {
			return err
		}
		for j, st := range t.subtasks {
			_, _ = s.db.Exec(
				`INSERT INTO subtasks(id,task_id,title,done,position) VALUES(?,?,?,?,?)`,
				fmt.Sprintf("st-%s-%d", t.id, j), t.id, st[0].(string), st[1].(int), j,
			)
		}
	}
	return nil
}

func randomID(prefix string) string {
	b := make([]byte, 5)
	_, _ = rand.Read(b)
	return fmt.Sprintf("%s-%s", prefix, hex.EncodeToString(b))
}

func (s *TodoService) getSettingLocked(key, fallback string) string {
	var val string
	if err := s.db.QueryRow(`SELECT value FROM settings WHERE key = ?`, key).Scan(&val); err != nil {
		return fallback
	}
	if strings.TrimSpace(val) == "" {
		return fallback
	}
	return val
}

func (s *TodoService) GetWorkspaceName() string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.getSettingLocked("workspace_name", "Kepler-Main")
}

func (s *TodoService) SetWorkspaceName(name string) (string, error) {
	clean := strings.TrimSpace(name)
	if clean == "" {
		return "", fmt.Errorf("workspace name cannot be empty")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	_, err := s.db.Exec(`INSERT INTO settings(key, value) VALUES('workspace_name', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`, clean)
	if err != nil {
		return "", err
	}
	return clean, nil
}

func (s *TodoService) GetSnapshot() (*WorkspaceSnapshot, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	wsName := s.getSettingLocked("workspace_name", "Kepler-Main")

	pRows, err := s.db.Query(`SELECT id,name,description,emoji,color,is_pinned,position,created_at,updated_at FROM projects ORDER BY is_pinned DESC, position ASC, created_at ASC`)
	if err != nil {
		return nil, err
	}
	defer pRows.Close()

	projects := []Project{}
	for pRows.Next() {
		var p Project
		var pinned int
		if err := pRows.Scan(&p.ID, &p.Name, &p.Description, &p.Emoji, &p.Color, &pinned, &p.Position, &p.CreatedAt, &p.UpdatedAt); err != nil {
			return nil, err
		}
		p.IsPinned = pinned != 0
		projects = append(projects, p)
	}

	stRows, err := s.db.Query(`SELECT id,task_id,title,done,position FROM subtasks ORDER BY position ASC`)
	if err != nil {
		return nil, err
	}
	defer stRows.Close()

	subtasksByTask := map[string][]Subtask{}
	for stRows.Next() {
		var st Subtask
		var done int
		if err := stRows.Scan(&st.ID, &st.TaskID, &st.Title, &done, &st.Position); err != nil {
			return nil, err
		}
		st.Done = done != 0
		subtasksByTask[st.TaskID] = append(subtasksByTask[st.TaskID], st)
	}

	tRows, err := s.db.Query(`SELECT id,project_id,title,notes,emoji,color,status,priority,due_date,due_time,starred,tags_json,position,created_at,updated_at FROM tasks ORDER BY position ASC, created_at DESC`)
	if err != nil {
		return nil, err
	}
	defer tRows.Close()

	tasks := []Task{}
	for tRows.Next() {
		var t Task
		var projID sql.NullString
		var starred int
		var tagsJSON string
		if err := tRows.Scan(&t.ID, &projID, &t.Title, &t.Notes, &t.Emoji, &t.Color, &t.Status, &t.Priority, &t.DueDate, &t.DueTime, &starred, &tagsJSON, &t.Position, &t.CreatedAt, &t.UpdatedAt); err != nil {
			return nil, err
		}
		if projID.Valid && projID.String != "" {
			v := projID.String
			t.ProjectID = &v
		}
		t.Starred = starred != 0
		_ = json.Unmarshal([]byte(tagsJSON), &t.Tags)
		if t.Tags == nil {
			t.Tags = []string{}
		}
		t.Subtasks = subtasksByTask[t.ID]
		if t.Subtasks == nil {
			t.Subtasks = []Subtask{}
		}
		tasks = append(tasks, t)
	}

	return &WorkspaceSnapshot{
		WorkspaceName: wsName,
		DBPath:        s.dbPath,
		Projects:      projects,
		Tasks:         tasks,
	}, nil
}

// ------------------------------------------------------------------ Projects

func (s *TodoService) SaveProject(in SaveProjectInput) (*Project, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return nil, fmt.Errorf("project name is required")
	}
	if strings.TrimSpace(in.Emoji) == "" {
		in.Emoji = "📁"
	}
	if strings.TrimSpace(in.Color) == "" {
		in.Color = "indigo"
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	now := time.Now().UnixMilli()
	pinned := 0
	if in.IsPinned {
		pinned = 1
	}

	if in.ID == "" {
		id := randomID("proj")
		var maxPos int
		_ = s.db.QueryRow(`SELECT COALESCE(MAX(position), -1) FROM projects`).Scan(&maxPos)
		_, err := s.db.Exec(
			`INSERT INTO projects(id,name,description,emoji,color,is_pinned,position,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)`,
			id, name, strings.TrimSpace(in.Description), in.Emoji, in.Color, pinned, maxPos+1, now, now,
		)
		if err != nil {
			return nil, err
		}
		return &Project{ID: id, Name: name, Description: strings.TrimSpace(in.Description), Emoji: in.Emoji, Color: in.Color, IsPinned: in.IsPinned, Position: maxPos + 1, CreatedAt: now, UpdatedAt: now}, nil
	}

	_, err := s.db.Exec(
		`UPDATE projects SET name=?, description=?, emoji=?, color=?, is_pinned=?, updated_at=? WHERE id=?`,
		name, strings.TrimSpace(in.Description), in.Emoji, in.Color, pinned, now, in.ID,
	)
	if err != nil {
		return nil, err
	}
	var p Project
	var pinInt int
	err = s.db.QueryRow(`SELECT id,name,description,emoji,color,is_pinned,position,created_at,updated_at FROM projects WHERE id=?`, in.ID).
		Scan(&p.ID, &p.Name, &p.Description, &p.Emoji, &p.Color, &pinInt, &p.Position, &p.CreatedAt, &p.UpdatedAt)
	if err != nil {
		return nil, err
	}
	p.IsPinned = pinInt != 0
	return &p, nil
}

func (s *TodoService) DeleteProject(projectID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	// Tasks cascade to project_id = NULL (Inbox) via FK ON DELETE SET NULL.
	_, err := s.db.Exec(`DELETE FROM projects WHERE id=?`, projectID)
	return err
}

// --------------------------------------------------------------------- Tasks

func (s *TodoService) SaveTask(in SaveTaskInput) (*Task, error) {
	title := strings.TrimSpace(in.Title)
	if title == "" {
		return nil, fmt.Errorf("task title is required")
	}
	if in.Status == "" {
		in.Status = "todo"
	}
	if in.Priority == "" {
		in.Priority = "medium"
	}
	if in.Tags == nil {
		in.Tags = []string{}
	}
	dueDate := strings.TrimSpace(in.DueDate)
	dueTime := strings.TrimSpace(in.DueTime)
	if dueDate == "" {
		dueTime = ""
	}
	tagsBytes, _ := json.Marshal(in.Tags)

	var projArg any
	if in.ProjectID != nil && strings.TrimSpace(*in.ProjectID) != "" {
		projArg = *in.ProjectID
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	now := time.Now().UnixMilli()
	starred := 0
	if in.Starred {
		starred = 1
	}

	id := in.ID
	if id == "" {
		id = randomID("task")
		var minPos int
		_ = s.db.QueryRow(`SELECT COALESCE(MIN(position), 0) FROM tasks`).Scan(&minPos)
		_, err := s.db.Exec(
			`INSERT INTO tasks(id,project_id,title,notes,emoji,color,status,priority,due_date,due_time,starred,tags_json,position,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
			id, projArg, title, in.Notes, in.Emoji, in.Color, in.Status, in.Priority, dueDate, dueTime, starred, string(tagsBytes), minPos-1, now, now,
		)
		if err != nil {
			return nil, err
		}
	} else {
		_, err := s.db.Exec(
			`UPDATE tasks SET project_id=?, title=?, notes=?, emoji=?, color=?, status=?, priority=?, due_date=?, due_time=?, starred=?, tags_json=?, updated_at=? WHERE id=?`,
			projArg, title, in.Notes, in.Emoji, in.Color, in.Status, in.Priority, dueDate, dueTime, starred, string(tagsBytes), now, id,
		)
		if err != nil {
			return nil, err
		}
	}

	return s.getTaskLocked(id)
}

func (s *TodoService) getTaskLocked(id string) (*Task, error) {
	var t Task
	var projID sql.NullString
	var starred int
	var tagsJSON string
	err := s.db.QueryRow(
		`SELECT id,project_id,title,notes,emoji,color,status,priority,due_date,due_time,starred,tags_json,position,created_at,updated_at FROM tasks WHERE id=?`, id,
	).Scan(&t.ID, &projID, &t.Title, &t.Notes, &t.Emoji, &t.Color, &t.Status, &t.Priority, &t.DueDate, &t.DueTime, &starred, &tagsJSON, &t.Position, &t.CreatedAt, &t.UpdatedAt)
	if err != nil {
		return nil, err
	}
	if projID.Valid && projID.String != "" {
		v := projID.String
		t.ProjectID = &v
	}
	t.Starred = starred != 0
	_ = json.Unmarshal([]byte(tagsJSON), &t.Tags)
	if t.Tags == nil {
		t.Tags = []string{}
	}
	rows, err := s.db.Query(`SELECT id,task_id,title,done,position FROM subtasks WHERE task_id=? ORDER BY position ASC`, id)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var st Subtask
			var done int
			if rows.Scan(&st.ID, &st.TaskID, &st.Title, &done, &st.Position) == nil {
				st.Done = done != 0
				t.Subtasks = append(t.Subtasks, st)
			}
		}
	}
	if t.Subtasks == nil {
		t.Subtasks = []Subtask{}
	}
	return &t, nil
}

func (s *TodoService) DeleteTask(taskID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, err := s.db.Exec(`DELETE FROM tasks WHERE id=?`, taskID)
	return err
}

func (s *TodoService) DeleteTasks(taskIDs []string) error {
	if len(taskIDs) == 0 {
		return nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	stmt, err := tx.Prepare(`DELETE FROM tasks WHERE id=?`)
	if err != nil {
		_ = tx.Rollback()
		return err
	}
	defer stmt.Close()
	for _, id := range taskIDs {
		if _, err := stmt.Exec(id); err != nil {
			_ = tx.Rollback()
			return err
		}
	}
	return tx.Commit()
}

func (s *TodoService) DuplicateTask(taskID string) (*Task, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	orig, err := s.getTaskLocked(taskID)
	if err != nil {
		return nil, err
	}
	newID := randomID("task")
	now := time.Now().UnixMilli()
	tagsBytes, _ := json.Marshal(orig.Tags)
	var projArg any
	if orig.ProjectID != nil {
		projArg = *orig.ProjectID
	}
	starred := 0
	if orig.Starred {
		starred = 1
	}
	_, err = s.db.Exec(
		`INSERT INTO tasks(id,project_id,title,notes,emoji,color,status,priority,due_date,due_time,starred,tags_json,position,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
		newID, projArg, orig.Title+" (copy)", orig.Notes, orig.Emoji, orig.Color, orig.Status, orig.Priority, orig.DueDate, orig.DueTime, starred, string(tagsBytes), orig.Position-1, now, now,
	)
	if err != nil {
		return nil, err
	}
	for i, st := range orig.Subtasks {
		done := 0
		if st.Done {
			done = 1
		}
		_, _ = s.db.Exec(`INSERT INTO subtasks(id,task_id,title,done,position) VALUES(?,?,?,?,?)`, randomID("st"), newID, st.Title, done, i)
	}
	return s.getTaskLocked(newID)
}

// ------------------------------------------------------------------ Subtasks

func (s *TodoService) AddSubtask(taskID, title string) (*Subtask, error) {
	clean := strings.TrimSpace(title)
	if clean == "" {
		return nil, fmt.Errorf("subtask title required")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	var maxPos int
	_ = s.db.QueryRow(`SELECT COALESCE(MAX(position), -1) FROM subtasks WHERE task_id=?`, taskID).Scan(&maxPos)
	id := randomID("st")
	_, err := s.db.Exec(`INSERT INTO subtasks(id,task_id,title,done,position) VALUES(?,?,?,0,?)`, id, taskID, clean, maxPos+1)
	if err != nil {
		return nil, err
	}
	_, _ = s.db.Exec(`UPDATE tasks SET updated_at=? WHERE id=?`, time.Now().UnixMilli(), taskID)
	return &Subtask{ID: id, TaskID: taskID, Title: clean, Done: false, Position: maxPos + 1}, nil
}

func (s *TodoService) ToggleSubtask(subtaskID string, done bool) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	d := 0
	if done {
		d = 1
	}
	_, err := s.db.Exec(`UPDATE subtasks SET done=? WHERE id=?`, d, subtaskID)
	return err
}

func (s *TodoService) DeleteSubtask(subtaskID string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_, err := s.db.Exec(`DELETE FROM subtasks WHERE id=?`, subtaskID)
	return err
}

// --------------------------------------------------------- Snapshot & Replace

// CreateConsistentSnapshot writes a clean single-file SQLite backup via VACUUM INTO.
func (s *TodoService) CreateConsistentSnapshot() (string, int64, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	tmp, err := os.CreateTemp("", "kepler-todo-snap-*.db")
	if err != nil {
		return "", 0, err
	}
	snapPath := tmp.Name()
	_ = tmp.Close()
	_ = os.Remove(snapPath)

	_, _ = s.db.Exec(`PRAGMA wal_checkpoint(TRUNCATE);`)
	escaped := strings.ReplaceAll(snapPath, "'", "''")
	if _, err := s.db.Exec(fmt.Sprintf(`VACUUM INTO '%s';`, escaped)); err != nil {
		_ = os.Remove(snapPath)
		return "", 0, err
	}
	info, err := os.Stat(snapPath)
	if err != nil {
		_ = os.Remove(snapPath)
		return "", 0, err
	}
	return snapPath, info.Size(), nil
}

// ReplaceDatabaseAtomically verifies an incoming SQLite file and swaps it in safely.
func (s *TodoService) ReplaceDatabaseAtomically(incomingPath string) error {
	checkDB, err := openSQLite(incomingPath)
	if err != nil {
		return fmt.Errorf("invalid sqlite archive: %w", err)
	}
	var cnt int
	if err := checkDB.QueryRow(`SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name IN ('projects','tasks','subtasks')`).Scan(&cnt); err != nil || cnt < 3 {
		_ = checkDB.Close()
		return fmt.Errorf("incoming database schema is incompatible")
	}
	_ = checkDB.Close()

	s.mu.Lock()
	defer s.mu.Unlock()

	if s.db != nil {
		_ = s.db.Close()
		s.db = nil
	}

	backup := fmt.Sprintf("%s.bak-%d", s.dbPath, time.Now().UnixNano())
	hadOld := false
	if _, err := os.Stat(s.dbPath); err == nil {
		if err := os.Rename(s.dbPath, backup); err != nil {
			s.db, _ = openSQLite(s.dbPath)
			return err
		}
		hadOld = true
	}
	_ = os.Remove(s.dbPath + "-wal")
	_ = os.Remove(s.dbPath + "-shm")

	if err := os.Rename(incomingPath, s.dbPath); err != nil {
		if hadOld {
			_ = os.Rename(backup, s.dbPath)
		}
		s.db, _ = openSQLite(s.dbPath)
		return err
	}

	if err := s.openAndMigrate(); err != nil {
		_ = os.Remove(s.dbPath)
		if hadOld {
			_ = os.Rename(backup, s.dbPath)
		}
		_ = s.openAndMigrate()
		return err
	}
	if hadOld {
		_ = os.Remove(backup)
	}
	s.emit("data:refreshed", true)
	return nil
}

func (s *TodoService) ResetDemoData() (*WorkspaceSnapshot, error) {
	s.mu.Lock()
	for _, stmt := range []string{`DELETE FROM subtasks;`, `DELETE FROM tasks;`, `DELETE FROM projects;`} {
		if _, err := s.db.Exec(stmt); err != nil {
			s.mu.Unlock()
			return nil, err
		}
	}
	err := s.seedIfEmpty()
	s.mu.Unlock()
	if err != nil {
		return nil, err
	}
	snap, err := s.GetSnapshot()
	if err == nil {
		s.emit("data:refreshed", true)
	}
	return snap, err
}

func (s *TodoService) ExportJSON() (string, error) {
	snap, err := s.GetSnapshot()
	if err != nil {
		return "", err
	}
	b, err := json.MarshalIndent(snap, "", "  ")
	return string(b), err
}
