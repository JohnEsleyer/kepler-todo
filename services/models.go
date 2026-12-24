package services

type Project struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description"`
	Emoji       string `json:"emoji"`
	Color       string `json:"color"`
	IsPinned    bool   `json:"isPinned"`
	Position    int    `json:"position"`
	CreatedAt   int64  `json:"createdAt"`
	UpdatedAt   int64  `json:"updatedAt"`
}

type Subtask struct {
	ID       string `json:"id"`
	TaskID   string `json:"taskId"`
	Title    string `json:"title"`
	Done     bool   `json:"done"`
	Position int    `json:"position"`
}

type Task struct {
	ID        string    `json:"id"`
	ProjectID *string   `json:"projectId"`
	Title     string    `json:"title"`
	Notes     string    `json:"notes"`
	Emoji     string    `json:"emoji"`
	Color     string    `json:"color"`
	Status    string    `json:"status"`   // backlog | todo | in_progress | review | done
	Priority  string    `json:"priority"` // urgent | high | medium | low
	DueDate   string    `json:"dueDate"`  // YYYY-MM-DD or ""
	DueTime   string    `json:"dueTime"`  // HH:MM (24h) or "" for whole day
	Starred   bool      `json:"starred"`
	Tags      []string  `json:"tags"`
	Position  int       `json:"position"`
	CreatedAt int64     `json:"createdAt"`
	UpdatedAt int64     `json:"updatedAt"`
	Subtasks  []Subtask `json:"subtasks"`
}

type WorkspaceSnapshot struct {
	WorkspaceName string    `json:"workspaceName"`
	DBPath        string    `json:"dbPath"`
	Projects      []Project `json:"projects"`
	Tasks         []Task    `json:"tasks"`
}

type SaveProjectInput struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description"`
	Emoji       string `json:"emoji"`
	Color       string `json:"color"`
	IsPinned    bool   `json:"isPinned"`
}

type SaveTaskInput struct {
	ID        string   `json:"id"`
	ProjectID *string  `json:"projectId"`
	Title     string   `json:"title"`
	Notes     string   `json:"notes"`
	Emoji     string   `json:"emoji"`
	Color     string   `json:"color"`
	Status    string   `json:"status"`
	Priority  string   `json:"priority"`
	DueDate   string   `json:"dueDate"`
	DueTime   string   `json:"dueTime"`
	Starred   bool     `json:"starred"`
	Tags      []string `json:"tags"`
}

type DeviceInfo struct {
	ID            string `json:"id"`
	Name          string `json:"name"`
	Platform      string `json:"platform"`
	WorkspaceName string `json:"workspaceName"`
	Address       string `json:"address"`
	Port          int    `json:"port"`
	Version       string `json:"version"`
}

type TransferResult struct {
	Success             bool   `json:"success"`
	Message             string `json:"message"`
	TargetName          string `json:"targetName"`
	TargetWorkspaceName string `json:"targetWorkspaceName"`
	Bytes               int64  `json:"bytes"`
}

type TransferProgress struct {
	Phase   string `json:"phase"`
	Percent int    `json:"percent"`
	Message string `json:"message"`
}

type IncomingTransferState struct {
	ID             string `json:"id"`
	SenderName     string `json:"senderName"`
	SenderPlatform string `json:"senderPlatform"`
	WorkspaceName  string `json:"workspaceName"`
	Phase          string `json:"phase"` // pending | receiving | installing | done | refused | error
	ReceivedBytes  int64  `json:"receivedBytes"`
	TotalBytes     int64  `json:"totalBytes"`
	Percent        int    `json:"percent"`
	Message        string `json:"message"`
}
