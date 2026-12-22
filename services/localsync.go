package services

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

const (
	LocalSyncDiscoveryPort = 53328
	LocalSyncHTTPPort      = 53329
	discoverProbe          = "KEPLER_TODO_DISCOVER_V1"
	localSyncVersion       = "1.0"
)

var errTransferRefused = errors.New("Transfer was refused by the receiving device.")

type incomingController struct {
	id         string
	decisionCh chan bool
	decided    sync.Once
	cancelled  atomic.Bool
}

func (c *incomingController) decide(accept bool) {
	c.decided.Do(func() {
		if !accept {
			c.cancelled.Store(true)
		}
		c.decisionCh <- accept
	})
}

type LocalSyncService struct {
	todo           *TodoService
	deviceID       string
	startOnce      sync.Once
	incomingMu     sync.Mutex
	activeIncoming *incomingController
}

func NewLocalSyncService(todo *TodoService) *LocalSyncService {
	host := localDeviceName()
	ls := &LocalSyncService{
		todo:     todo,
		deviceID: fmt.Sprintf("%s-%d", host, time.Now().UnixNano()),
	}
	ls.startOnce.Do(func() {
		go ls.startDiscoveryResponder()
		go ls.startHTTPServer()
	})
	return ls
}

func localDeviceName() string {
	host, err := os.Hostname()
	if err != nil || strings.TrimSpace(host) == "" {
		return "Kepler Todo Device"
	}
	return host
}

func (l *LocalSyncService) localInfo() DeviceInfo {
	ws := ""
	if l.todo != nil {
		ws = l.todo.GetWorkspaceName()
	}
	return DeviceInfo{
		ID:            l.deviceID,
		Name:          localDeviceName(),
		Platform:      runtime.GOOS + "/" + runtime.GOARCH,
		WorkspaceName: ws,
		Port:          LocalSyncHTTPPort,
		Version:       localSyncVersion,
	}
}

func (l *LocalSyncService) GetLocalInfo() DeviceInfo {
	return l.localInfo()
}

func (l *LocalSyncService) AcceptIncomingTransfer(id string) bool {
	l.incomingMu.Lock()
	ctrl := l.activeIncoming
	l.incomingMu.Unlock()
	if ctrl == nil || ctrl.id != id || ctrl.cancelled.Load() {
		return false
	}
	ctrl.decide(true)
	return true
}

func (l *LocalSyncService) RefuseIncomingTransfer(id string) bool {
	l.incomingMu.Lock()
	ctrl := l.activeIncoming
	l.incomingMu.Unlock()
	if ctrl == nil || ctrl.id != id {
		return false
	}
	ctrl.cancelled.Store(true)
	ctrl.decide(false)
	return true
}

func (l *LocalSyncService) emitProgress(phase string, percent int, msg string) {
	if l.todo != nil {
		l.todo.emit("sync:progress", TransferProgress{Phase: phase, Percent: percent, Message: msg})
	}
}

func (l *LocalSyncService) emitIncoming(state IncomingTransferState) {
	if l.todo != nil {
		l.todo.emit("sync:incoming", state)
	}
}

func (l *LocalSyncService) startDiscoveryResponder() {
	addr, err := net.ResolveUDPAddr("udp4", fmt.Sprintf(":%d", LocalSyncDiscoveryPort))
	if err != nil {
		return
	}
	conn, err := net.ListenUDP("udp4", addr)
	if err != nil {
		return
	}
	buf := make([]byte, 512)
	for {
		n, remote, err := conn.ReadFromUDP(buf)
		if err != nil {
			continue
		}
		if strings.TrimSpace(string(buf[:n])) != discoverProbe {
			continue
		}
		info := l.localInfo()
		if ip := localIPForRemote(remote); ip != "" {
			info.Address = ip
		}
		payload, _ := json.Marshal(info)
		_, _ = conn.WriteToUDP(payload, remote)
	}
}

func localIPForRemote(remote *net.UDPAddr) string {
	if remote == nil {
		return ""
	}
	conn, err := net.DialTimeout("udp4", remote.IP.String()+":"+strconv.Itoa(LocalSyncDiscoveryPort), 300*time.Millisecond)
	if err != nil {
		return ""
	}
	defer conn.Close()
	if local, ok := conn.LocalAddr().(*net.UDPAddr); ok {
		return local.IP.String()
	}
	return ""
}

func localBroadcastAddresses() []string {
	ifaces, err := net.Interfaces()
	if err != nil {
		return nil
	}
	out := []string{}
	for _, iface := range ifaces {
		if iface.Flags&net.FlagUp == 0 || iface.Flags&net.FlagBroadcast == 0 {
			continue
		}
		addrs, err := iface.Addrs()
		if err != nil {
			continue
		}
		for _, a := range addrs {
			ipNet, ok := a.(*net.IPNet)
			if !ok || ipNet.IP.To4() == nil || len(ipNet.Mask) != 4 {
				continue
			}
			ip := ipNet.IP.To4()
			bcast := make(net.IP, 4)
			for i := 0; i < 4; i++ {
				bcast[i] = ip[i] | ^ipNet.Mask[i]
			}
			out = append(out, bcast.String())
		}
	}
	return out
}

func (l *LocalSyncService) DiscoverDevices() []DeviceInfo {
	conn, err := net.ListenUDP("udp4", &net.UDPAddr{IP: net.IPv4zero, Port: 0})
	if err != nil {
		return []DeviceInfo{}
	}
	defer conn.Close()

	_ = conn.SetWriteDeadline(time.Now().Add(time.Second))
	payload := []byte(discoverProbe)
	targets := []string{
		fmt.Sprintf("255.255.255.255:%d", LocalSyncDiscoveryPort),
		fmt.Sprintf("127.0.0.1:%d", LocalSyncDiscoveryPort),
	}
	for _, b := range localBroadcastAddresses() {
		targets = append(targets, fmt.Sprintf("%s:%d", b, LocalSyncDiscoveryPort))
	}
	for _, t := range targets {
		if addr, err := net.ResolveUDPAddr("udp4", t); err == nil {
			_, _ = conn.WriteToUDP(payload, addr)
		}
	}

	seen := map[string]bool{}
	results := []DeviceInfo{}
	deadline := time.Now().Add(1500 * time.Millisecond)
	buf := make([]byte, 4096)
	for {
		remaining := time.Until(deadline)
		if remaining <= 0 {
			break
		}
		_ = conn.SetReadDeadline(time.Now().Add(remaining))
		n, remote, err := conn.ReadFromUDP(buf)
		if err != nil {
			if ne, ok := err.(net.Error); ok && ne.Timeout() {
				break
			}
			continue
		}
		var info DeviceInfo
		if json.Unmarshal(buf[:n], &info) != nil || info.ID == l.deviceID {
			continue
		}
		if info.Address == "" && remote != nil {
			info.Address = remote.IP.String()
		}
		if info.Port == 0 {
			info.Port = LocalSyncHTTPPort
		}
		key := info.ID
		if key == "" {
			key = info.Address + ":" + strconv.Itoa(info.Port)
		}
		if seen[key] {
			continue
		}
		seen[key] = true
		results = append(results, info)
	}
	return results
}

func (l *LocalSyncService) startHTTPServer() {
	mux := http.NewServeMux()
	mux.HandleFunc("/kepler-todo/info", l.handleInfo)
	mux.HandleFunc("/kepler-todo/transfer", l.handleTransfer)
	srv := &http.Server{
		Addr:              fmt.Sprintf(":%d", LocalSyncHTTPPort),
		Handler:           mux,
		ReadHeaderTimeout: 10 * time.Second,
	}
	_ = srv.ListenAndServe()
}

func writeJSONErr(w http.ResponseWriter, status int, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{"success": false, "message": msg})
}

func (l *LocalSyncService) handleInfo(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	info := l.localInfo()
	if host, _, err := net.SplitHostPort(r.RemoteAddr); err == nil {
		info.Address = host
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(info)
}

func (l *LocalSyncService) handleTransfer(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	localWS := l.todo.GetWorkspaceName()
	senderWS, _ := url.QueryUnescape(r.Header.Get("X-Kepler-Todo-Workspace"))
	senderWS = strings.TrimSpace(senderWS)
	if senderWS == "" || senderWS != strings.TrimSpace(localWS) {
		writeJSONErr(w, http.StatusConflict, fmt.Sprintf("Workspace names do not match. Sender: %q, Receiver: %q.", senderWS, localWS))
		return
	}

	ctrl := &incomingController{
		id:         fmt.Sprintf("in-%d", time.Now().UnixNano()),
		decisionCh: make(chan bool, 1),
	}
	l.incomingMu.Lock()
	if l.activeIncoming != nil {
		l.incomingMu.Unlock()
		writeJSONErr(w, http.StatusConflict, "Another transfer is already in progress on this device.")
		return
	}
	l.activeIncoming = ctrl
	l.incomingMu.Unlock()
	defer func() {
		l.incomingMu.Lock()
		if l.activeIncoming == ctrl {
			l.activeIncoming = nil
		}
		l.incomingMu.Unlock()
	}()

	senderName, _ := url.QueryUnescape(r.Header.Get("X-Kepler-Todo-Sender-Name"))
	senderName = strings.TrimSpace(senderName)
	if senderName == "" {
		senderName = "Nearby Device"
	}
	senderPlatform, _ := url.QueryUnescape(r.Header.Get("X-Kepler-Todo-Sender-Platform"))
	totalBytes := r.ContentLength

	update := func(phase string, received int64, pct int, msg string) {
		l.emitIncoming(IncomingTransferState{
			ID: ctrl.id, SenderName: senderName, SenderPlatform: senderPlatform,
			WorkspaceName: localWS, Phase: phase, ReceivedBytes: received,
			TotalBytes: totalBytes, Percent: pct, Message: msg,
		})
	}

	update("pending", 0, -1, fmt.Sprintf("%s wants to replace all tasks and projects in %q.", senderName, localWS))

	timer := time.NewTimer(5 * time.Minute)
	defer timer.Stop()
	select {
	case ok := <-ctrl.decisionCh:
		if !ok || ctrl.cancelled.Load() {
			update("refused", 0, 0, errTransferRefused.Error())
			writeJSONErr(w, http.StatusForbidden, errTransferRefused.Error())
			return
		}
	case <-timer.C:
		update("refused", 0, 0, "Transfer timed out waiting for approval.")
		writeJSONErr(w, http.StatusForbidden, "Transfer timed out waiting for approval.")
		return
	case <-r.Context().Done():
		update("error", 0, 0, "Sender disconnected.")
		return
	}

	tmp, err := os.CreateTemp(filepath.Dir(l.todo.dbPath), ".kepler-todo-in-*.db")
	if err != nil {
		update("error", 0, 0, err.Error())
		writeJSONErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	tmpPath := tmp.Name()
	defer os.Remove(tmpPath)

	initPct := -1
	if totalBytes > 0 {
		initPct = 0
	}
	update("receiving", 0, initPct, fmt.Sprintf("Receiving SQLite database from %s...", senderName))

	buf := make([]byte, 64*1024)
	var written int64
	for {
		if ctrl.cancelled.Load() {
			_ = tmp.Close()
			update("refused", written, 0, errTransferRefused.Error())
			writeJSONErr(w, http.StatusForbidden, errTransferRefused.Error())
			return
		}
		n, rErr := r.Body.Read(buf)
		if n > 0 {
			if _, wErr := tmp.Write(buf[:n]); wErr != nil {
				_ = tmp.Close()
				update("error", written, 0, "failed writing database")
				writeJSONErr(w, http.StatusInternalServerError, "failed writing database")
				return
			}
			written += int64(n)
			pct := -1
			if totalBytes > 0 {
				pct = min(100, int(written*100/totalBytes))
			}
			update("receiving", written, pct, fmt.Sprintf("Receiving database from %s...", senderName))
		}
		if rErr == io.EOF {
			break
		}
		if rErr != nil {
			_ = tmp.Close()
			update("error", written, 0, "transfer interrupted")
			writeJSONErr(w, http.StatusBadRequest, "transfer interrupted")
			return
		}
	}
	_ = tmp.Close()

	update("installing", written, -1, "Verifying & installing SQLite database...")
	if err := l.todo.ReplaceDatabaseAtomically(tmpPath); err != nil {
		update("error", written, 0, err.Error())
		writeJSONErr(w, http.StatusInternalServerError, err.Error())
		return
	}

	update("done", written, 100, fmt.Sprintf("Database replaced cleanly from %s.", senderName))
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(TransferResult{
		Success:             true,
		Message:             "Database received and replaced atomically.",
		Bytes:               written,
		TargetWorkspaceName: localWS,
	})
}

func (l *LocalSyncService) TransferToDevice(host string, port int) (TransferResult, error) {
	host = strings.TrimSpace(strings.TrimSuffix(strings.TrimPrefix(host, "http://"), "/"))
	if host == "" {
		return TransferResult{}, fmt.Errorf("target device address is required")
	}
	if port <= 0 {
		port = LocalSyncHTTPPort
	}
	baseURL := "http://" + net.JoinHostPort(host, strconv.Itoa(port))
	localWS := l.todo.GetWorkspaceName()

	l.emitProgress("verifying", 8, "Checking target device...")
	client := &http.Client{Timeout: 20 * time.Second}
	resp, err := client.Get(baseURL + "/kepler-todo/info")
	if err != nil {
		return TransferResult{}, fmt.Errorf("could not reach target device: %w", err)
	}
	defer resp.Body.Close()

	var target DeviceInfo
	if err := json.NewDecoder(resp.Body).Decode(&target); err != nil {
		return TransferResult{}, fmt.Errorf("invalid response from target device")
	}
	if strings.TrimSpace(target.WorkspaceName) != strings.TrimSpace(localWS) {
		msg := fmt.Sprintf("Workspace names do not match. This device: %q, Target: %q.", localWS, target.WorkspaceName)
		l.emitProgress("error", 0, msg)
		return TransferResult{}, fmt.Errorf("%s", msg)
	}

	l.emitProgress("preparing", 25, "Creating consistent SQLite snapshot...")
	snapPath, size, err := l.todo.CreateConsistentSnapshot()
	if err != nil {
		l.emitProgress("error", 0, err.Error())
		return TransferResult{}, err
	}
	defer os.Remove(snapPath)

	f, err := os.Open(snapPath)
	if err != nil {
		return TransferResult{}, err
	}
	defer f.Close()

	reader := &progressReader{
		r: f, total: size,
		onPct: func(pct int) { l.emitProgress("sending", 35+pct*60/100, "Sending database to target...") },
	}
	req, err := http.NewRequest(http.MethodPost, baseURL+"/kepler-todo/transfer", reader)
	if err != nil {
		return TransferResult{}, err
	}
	req.Header.Set("Content-Type", "application/octet-stream")
	req.Header.Set("X-Kepler-Todo-Workspace", url.QueryEscape(localWS))
	req.Header.Set("X-Kepler-Todo-Sender-Name", url.QueryEscape(localDeviceName()))
	req.Header.Set("X-Kepler-Todo-Sender-Platform", url.QueryEscape(runtime.GOOS+"/"+runtime.GOARCH))
	req.ContentLength = size

	l.emitProgress("sending", 35, "Waiting for receiver approval...")
	upClient := &http.Client{Timeout: 10 * time.Minute}
	upResp, err := upClient.Do(req)
	if err != nil {
		l.emitProgress("error", 0, err.Error())
		return TransferResult{}, err
	}
	defer upResp.Body.Close()

	var result TransferResult
	_ = json.NewDecoder(upResp.Body).Decode(&result)
	if upResp.StatusCode != http.StatusOK || !result.Success {
		msg := result.Message
		if msg == "" {
			msg = fmt.Sprintf("Target rejected transfer (HTTP %d)", upResp.StatusCode)
		}
		l.emitProgress("error", 0, msg)
		return TransferResult{}, fmt.Errorf("%s", msg)
	}
	result.TargetName = target.Name
	result.TargetWorkspaceName = target.WorkspaceName
	result.Bytes = size
	result.Message = fmt.Sprintf("Synced cleanly to %s.", target.Name)
	l.emitProgress("done", 100, result.Message)
	return result, nil
}

type progressReader struct {
	r       io.Reader
	total   int64
	read    int64
	lastPct int
	onPct   func(int)
}

func (p *progressReader) Read(buf []byte) (int, error) {
	n, err := p.r.Read(buf)
	p.read += int64(n)
	if p.total > 0 {
		pct := int(p.read * 100 / p.total)
		if pct != p.lastPct {
			p.lastPct = pct
			p.onPct(pct)
		}
	}
	return n, err
}
