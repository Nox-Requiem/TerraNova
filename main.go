// Terra Nova: a board under the stars for everything you still want to do, project by project.
package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"time"
)

const (
	appVersion  = "0.3.2"
	firstPort   = 48001
	folder      = "TerraNovaBoard" // of the settings; "TerraNova" is Solarium's, from when that had this name
	windowTitle = "Terra Nova · Board"
)

type session struct {
	Port  int    `json:"port"`
	Token string `json:"token"`
}

func main() {
	dir := flag.String("data", "", "folder to keep your board in")
	noWindow := flag.Bool("no-window", false, "don't open a window; print its address (for testing)")
	okFile := flag.String("updated", "", "written once the window is open (used by updates)")
	releases := flag.String("releases", "", "another place to look for releases (for testing)")
	flag.Parse()
	ownDir := *dir != ""
	profile := filepath.Join(*dir, "window")
	if !ownDir {
		c, err := os.UserConfigDir()
		if err != nil {
			stopWith("Terra Nova couldn't find where Windows keeps settings. " + err.Error())
		}
		*dir = filepath.Join(c, folder)
		if c, err = os.UserCacheDir(); err != nil {
			c = *dir
		}
		profile = filepath.Join(c, folder, "window")
	}
	if err := os.MkdirAll(*dir, 0o700); err != nil {
		stopWith("Terra Nova couldn't make its folder. " + err.Error())
	}
	if *releases != "" {
		releasesAPI = *releases
	}
	sesFile := filepath.Join(*dir, "session.json")
	if *okFile != "" {
		os.Remove(sesFile) // the version before this one has just stopped
	}
	if handOver(sesFile, profile, *noWindow) {
		return
	}
	exe, err := ownPath()
	if err != nil {
		stopWith("Terra Nova couldn't find itself. " + err.Error())
	}
	var args []string // for a new version that takes over
	if ownDir {
		args = append(args, "-data", *dir)
	}
	if *noWindow {
		args = append(args, "-no-window")
	}
	if *okFile == "" && !fromStore(exe) && takeWaiting(*dir, exe, args) {
		return
	}

	prepare()
	a := newApp(*dir)
	a.okFile, a.store = *okFile, fromStore(exe)
	var ln net.Listener
	for p := firstPort; p < firstPort+20; p++ {
		if ln, err = net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", p)); err == nil {
			a.port = p
			break
		}
	}
	if ln == nil {
		stopWith("Terra Nova couldn't start. " + err.Error())
	}
	b, _ := json.Marshal(session{a.port, a.token})
	os.WriteFile(sesFile, b, 0o600)
	web := &http.Server{Handler: a, ReadHeaderTimeout: 10 * time.Second}
	go web.Serve(ln)
	if !a.store {
		go a.watchUpdates()
	}
	go a.clock.run()
	if *noWindow {
		fmt.Println(a.ticket(""))
	} else {
		if openWindow(a.ticket(""), profile) != nil {
			os.Remove(sesFile)
			stopWith("Terra Nova couldn't open its window. It needs Microsoft Edge (part of Windows) or Google Chrome.")
		}
		a.profile = profile
		watchWindow(a.frames)
	}
	seen := filepath.Join(*dir, "last-version")
	if b, _ := os.ReadFile(seen); string(b) != appVersion {
		refreshIcons()
		os.WriteFile(seen, []byte(appVersion), 0o600)
	}
	if *okFile != "" {
		go func() { time.Sleep(20 * time.Second); os.Remove(exe + ".old") }()
	}
	next := ""
	for next == "" && (*noWindow || !a.idle()) {
		select {
		case next = <-a.swap:
		case <-time.After(time.Second):
		}
	}
	if next == "" {
		a.mu.Lock()
		left := a.seen
		a.mu.Unlock()
		a.clock.halt(left)
		os.Remove(sesFile)
		return
	}
	// an update is ready: the window saves and closes itself, then the new version takes over
	a.mu.Lock()
	a.leaving = true
	a.mu.Unlock()
	a.changed()
	time.Sleep(1200 * time.Millisecond)
	web.Close()
	os.Remove(sesFile)
	ok := filepath.Join(*dir, "update-ok")
	if err := takeOver(exe, ok, append(args, "-updated", ok), 60*time.Second); err != nil {
		exec.Command(exe, args...).Start()
		showError("Terra Nova " + next + " couldn't start (" + err.Error() + "), so the version you had is back.")
	}
	os.Remove(ok)
}

// handOver: when Terra Nova is already running, bring that one forward (or give it a window again).
func handOver(sesFile, profile string, noWindow bool) bool {
	b, err := os.ReadFile(sesFile)
	if err != nil {
		return false
	}
	var s session
	if json.Unmarshal(b, &s) != nil || s.Port == 0 {
		return false
	}
	req, _ := http.NewRequest("GET", fmt.Sprintf("http://127.0.0.1:%d/ping", s.Port), nil)
	req.Header.Set("X-Terra-Nova", s.Token)
	cl := &http.Client{Timeout: 2 * time.Second, Transport: &http.Transport{}}
	r, err := cl.Do(req)
	if err != nil {
		return false
	}
	defer r.Body.Close()
	var v struct {
		Open bool
		URL  string
	}
	if r.StatusCode != 200 || json.NewDecoder(r.Body).Decode(&v) != nil {
		return false
	}
	if v.Open {
		if h := findWindow(isPage("main")); h != 0 {
			raise(h)
		}
	} else if !noWindow {
		openWindow(v.URL, profile)
	}
	return true
}

func stopWith(msg string) {
	showError(msg)
	os.Exit(1)
}
