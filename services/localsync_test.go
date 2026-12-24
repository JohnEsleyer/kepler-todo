package services

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func withConfigHome(t *testing.T, dir string) {
	t.Helper()
	t.Setenv("XDG_CONFIG_HOME", dir)
	t.Setenv("HOME", dir)
}

func newTestTodo(t *testing.T) *TodoService {
	t.Helper()
	svc, err := NewTodoService()
	if err != nil {
		t.Fatalf("NewTodoService: %v", err)
	}
	t.Cleanup(func() { _ = svc.db.Close() })
	return svc
}

func strPtr(s string) *string { return &s }

func TestTodoServiceCRUD(t *testing.T) {
	withConfigHome(t, t.TempDir())
	svc := newTestTodo(t)

	snap, err := svc.GetSnapshot()
	if err != nil {
		t.Fatalf("GetSnapshot: %v", err)
	}
	if len(snap.Projects) != 5 || len(snap.Tasks) != 11 {
		t.Fatalf("unexpected seed counts: projects=%d tasks=%d", len(snap.Projects), len(snap.Tasks))
	}

	proj, err := svc.SaveProject(SaveProjectInput{
		Name: "Test Project", Description: "desc", Emoji: "🧪", Color: "emerald", IsPinned: true,
	})
	if err != nil {
		t.Fatalf("SaveProject: %v", err)
	}
	if proj.ID == "" || !proj.IsPinned {
		t.Fatalf("unexpected project: %+v", proj)
	}

	task, err := svc.SaveTask(SaveTaskInput{
		ProjectID: strPtr(proj.ID), Title: "Write tests", Notes: "n", Emoji: "✅",
		Status: "todo", Priority: "high", DueDate: "2026-12-22", DueTime: "09:30", Starred: true, Tags: []string{"qa", "go"},
	})
	if err != nil {
		t.Fatalf("SaveTask: %v", err)
	}
	if task.ID == "" || len(task.Tags) != 2 || task.ProjectID == nil || *task.ProjectID != proj.ID || task.DueTime != "09:30" {
		t.Fatalf("unexpected task: %+v", task)
	}

	st, err := svc.AddSubtask(task.ID, "first")
	if err != nil {
		t.Fatalf("AddSubtask: %v", err)
	}
	if err := svc.ToggleSubtask(st.ID, true); err != nil {
		t.Fatalf("ToggleSubtask: %v", err)
	}
	updated, err := svc.SaveTask(SaveTaskInput{
		ID: task.ID, ProjectID: task.ProjectID, Title: "Write more tests", Notes: "n2",
		Status: "in_progress", Priority: "urgent", DueDate: "2026-12-23", DueTime: "14:45", Starred: false, Tags: []string{"qa"},
	})
	if err != nil {
		t.Fatalf("SaveTask update: %v", err)
	}
	if updated.Title != "Write more tests" || updated.Status != "in_progress" || updated.DueTime != "14:45" || len(updated.Subtasks) != 1 || !updated.Subtasks[0].Done {
		t.Fatalf("update not persisted: %+v", updated)
	}

	dup, err := svc.DuplicateTask(task.ID)
	if err != nil {
		t.Fatalf("DuplicateTask: %v", err)
	}
	if dup.ID == task.ID || len(dup.Subtasks) != 1 || dup.Title != "Write more tests (copy)" || dup.DueTime != "14:45" {
		t.Fatalf("unexpected duplicate: %+v", dup)
	}

	cleared, err := svc.SaveTask(SaveTaskInput{
		ID: dup.ID, ProjectID: dup.ProjectID, Title: dup.Title,
		Status: dup.Status, Priority: dup.Priority, DueDate: "", DueTime: "14:45", Tags: dup.Tags,
	})
	if err != nil {
		t.Fatalf("SaveTask clear date: %v", err)
	}
	if cleared.DueDate != "" || cleared.DueTime != "" {
		t.Fatalf("clearing dueDate should clear dueTime, got %q / %q", cleared.DueDate, cleared.DueTime)
	}

	if err := svc.DeleteProject(proj.ID); err != nil {
		t.Fatalf("DeleteProject: %v", err)
	}
	moved, err := svc.GetSnapshot()
	if err != nil {
		t.Fatalf("GetSnapshot after delete: %v", err)
	}
	for _, tk := range moved.Tasks {
		if tk.ID == task.ID && tk.ProjectID != nil {
			t.Fatalf("task should have moved to Inbox, still in %v", *tk.ProjectID)
		}
	}

	raw, err := svc.ExportJSON()
	if err != nil || len(raw) == 0 {
		t.Fatalf("ExportJSON: %v", err)
	}

	reset, err := svc.ResetDemoData()
	if err != nil {
		t.Fatalf("ResetDemoData: %v", err)
	}
	if len(reset.Projects) != 5 || len(reset.Tasks) != 11 {
		t.Fatalf("reset counts: projects=%d tasks=%d", len(reset.Projects), len(reset.Tasks))
	}
}

func waitForPort(t *testing.T, addr string) {
	t.Helper()
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		c, err := net.DialTimeout("tcp", addr, 150*time.Millisecond)
		if err == nil {
			_ = c.Close()
			return
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatalf("port %s did not open in time", addr)
}

func waitForIncoming(t *testing.T, l *LocalSyncService) *incomingController {
	t.Helper()
	deadline := time.Now().Add(4 * time.Second)
	for time.Now().Before(deadline) {
		l.incomingMu.Lock()
		ctrl := l.activeIncoming
		l.incomingMu.Unlock()
		if ctrl != nil {
			return ctrl
		}
		time.Sleep(25 * time.Millisecond)
	}
	t.Fatal("receiver never announced an incoming transfer")
	return nil
}

func TestLANTransferAcceptAndRefuse(t *testing.T) {
	withConfigHome(t, filepath.Join(t.TempDir(), "receiver"))
	receiver := newTestTodo(t)
	syncSvc := NewLocalSyncService(receiver)
	waitForPort(t, fmt.Sprintf("127.0.0.1:%d", LocalSyncHTTPPort))

	// Mismatched workspace names are rejected before any approval dialog.
	mismatchReq, _ := http.NewRequest(
		http.MethodPost,
		fmt.Sprintf("http://127.0.0.1:%d/kepler-todo/transfer", LocalSyncHTTPPort),
		bytes.NewReader([]byte("not-a-db")),
	)
	mismatchReq.Header.Set("X-Kepler-Todo-Workspace", url.QueryEscape("Some-Other-Workspace"))
	mismatchResp, err := (&http.Client{Timeout: 5 * time.Second}).Do(mismatchReq)
	if err != nil {
		t.Fatalf("mismatch request: %v", err)
	}
	_ = mismatchResp.Body.Close()
	if mismatchResp.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409 for workspace mismatch, got %d", mismatchResp.StatusCode)
	}

	// UDP discovery responder answers the protocol probe.
	udp, err := net.Dial("udp4", fmt.Sprintf("127.0.0.1:%d", LocalSyncDiscoveryPort))
	if err != nil {
		t.Fatalf("dial udp discovery: %v", err)
	}
	defer udp.Close()
	_ = udp.SetDeadline(time.Now().Add(2 * time.Second))
	if _, err := udp.Write([]byte(discoverProbe)); err != nil {
		t.Fatalf("write probe: %v", err)
	}
	buf := make([]byte, 4096)
	n, err := udp.Read(buf)
	if err != nil {
		t.Fatalf("read discovery reply: %v", err)
	}
	var info DeviceInfo
	if err := json.Unmarshal(buf[:n], &info); err != nil {
		t.Fatalf("decode discovery reply: %v", err)
	}
	if info.ID == "" || info.WorkspaceName != "Kepler-Main" || info.Port != LocalSyncHTTPPort {
		t.Fatalf("unexpected discovery reply: %+v", info)
	}

	// Build a distinct sender workspace in a separate config dir.
	withConfigHome(t, filepath.Join(t.TempDir(), "sender"))
	sender := newTestTodo(t)
	proj, err := sender.SaveProject(SaveProjectInput{Name: "From Sender", Emoji: "🛰️", Color: "quantum"})
	if err != nil {
		t.Fatalf("sender SaveProject: %v", err)
	}
	if _, err := sender.SaveTask(SaveTaskInput{
		ProjectID: strPtr(proj.ID), Title: "Transferred task", Status: "todo", Priority: "high", Tags: []string{"lan"},
	}); err != nil {
		t.Fatalf("sender SaveTask: %v", err)
	}

	send := func(accept bool) (int, TransferResult) {
		snapPath, size, err := sender.CreateConsistentSnapshot()
		if err != nil {
			t.Fatalf("CreateConsistentSnapshot: %v", err)
		}
		defer os.Remove(snapPath)
		f, err := os.Open(snapPath)
		if err != nil {
			t.Fatalf("open snapshot: %v", err)
		}
		defer f.Close()

		req, err := http.NewRequest(http.MethodPost, fmt.Sprintf("http://127.0.0.1:%d/kepler-todo/transfer", LocalSyncHTTPPort), io.Reader(f))
		if err != nil {
			t.Fatalf("new request: %v", err)
		}
		req.ContentLength = size
		req.Header.Set("Content-Type", "application/octet-stream")
		req.Header.Set("X-Kepler-Todo-Workspace", url.QueryEscape(sender.GetWorkspaceName()))
		req.Header.Set("X-Kepler-Todo-Sender-Name", url.QueryEscape("Test Sender"))
		req.Header.Set("X-Kepler-Todo-Sender-Platform", url.QueryEscape("test/amd64"))

		type response struct {
			status int
			body   TransferResult
			err    error
		}
		done := make(chan response, 1)
		go func() {
			resp, err := (&http.Client{Timeout: 15 * time.Second}).Do(req)
			if err != nil {
				done <- response{err: err}
				return
			}
			defer resp.Body.Close()
			var body TransferResult
			_ = json.NewDecoder(resp.Body).Decode(&body)
			done <- response{status: resp.StatusCode, body: body}
		}()

		ctrl := waitForIncoming(t, syncSvc)
		if accept {
			if !syncSvc.AcceptIncomingTransfer(ctrl.id) {
				t.Fatalf("AcceptIncomingTransfer returned false")
			}
		} else {
			if !syncSvc.RefuseIncomingTransfer(ctrl.id) {
				t.Fatalf("RefuseIncomingTransfer returned false")
			}
		}
		r := <-done
		if r.err != nil {
			t.Fatalf("transfer request: %v", r.err)
		}
		return r.status, r.body
	}

	// Refused transfer leaves the receiver untouched and returns HTTP 403.
	status, body := send(false)
	if status != http.StatusForbidden || body.Success {
		t.Fatalf("expected refusal 403, got %d %+v", status, body)
	}
	before, _ := receiver.GetSnapshot()
	for _, p := range before.Projects {
		if p.Name == "From Sender" {
			t.Fatal("refused transfer modified receiver database")
		}
	}

	// Accepted transfer replaces the receiver database.
	status, body = send(true)
	if status != http.StatusOK || !body.Success {
		t.Fatalf("expected success, got %d %+v", status, body)
	}
	after, err := receiver.GetSnapshot()
	if err != nil {
		t.Fatalf("receiver GetSnapshot: %v", err)
	}
	if len(after.Projects) != len(before.Projects)+1 {
		t.Fatalf("project count after transfer: got %d want %d", len(after.Projects), len(before.Projects)+1)
	}
	foundProject, foundTask := false, false
	for _, p := range after.Projects {
		if p.Name == "From Sender" {
			foundProject = true
		}
	}
	for _, tk := range after.Tasks {
		if tk.Title == "Transferred task" && len(tk.Tags) == 1 && tk.Tags[0] == "lan" {
			foundTask = true
		}
	}
	if !foundProject || !foundTask {
		t.Fatalf("transferred data missing: project=%v task=%v", foundProject, foundTask)
	}
}
