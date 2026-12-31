package main

// The window's side of things: a small web server only this computer can reach, only with the key handed to
// Terra Nova's own window. The board itself is one JSON document. The page changes it, and this keeps it safe.

import (
	"crypto/rand"
	"crypto/subtle"
	"embed"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"net/url"
	"os"
	"path"
	"strconv"
	"strings"
	"sync"
	"time"
)

//go:embed web
var webFS embed.FS

const maxBoard = 32 << 20

type App struct {
	dir   string
	port  int
	token string
	store bool // from the Microsoft Store, which does the updates
	swap  chan string

	clock   *Clock
	song    *Song
	frames  *Frames
	profile string // the browser's, for a window that opens by itself; "" while testing

	mu      sync.Mutex
	board   Board
	set     Settings
	update  *update
	leaving bool
	okFile  string
	busy    int // file choosers open
	tickets map[string]ticket
	windows map[chan struct{}]bool
	seen    time.Time // when the last window left (or, at first, how long to wait for one)
}

type ticket struct {
	at   time.Time
	page string
}

// Board is what's kept in board.json. Rev goes up with every change, so that a window with an old copy
// can't undo what another one did.
type Board struct {
	Rev int             `json:"rev"`
	Doc json.RawMessage `json:"doc,omitempty"`
}

type Settings struct {
	Checks bool `json:"checks"` // look for new versions
	Auto   bool `json:"auto"`   // and install them without asking
	Linger bool `json:"linger"` // a running timer goes on when the window is closed; otherwise everything stops
}

func newApp(dir string) *App {
	a := &App{dir: dir, token: newID(24), swap: make(chan string, 1), tickets: map[string]ticket{}, clock: openClock(dir), song: openSong(dir), frames: openFrames(dir), windows: map[chan struct{}]bool{}, seen: time.Now().Add(time.Minute)}
	a.clock.tell, a.clock.ring = a.timerChanged, a.rang
	a.board = load[Board](dir, "board")
	a.set = Settings{Checks: true, Auto: true}
	if _, err := os.Stat(dir + "/settings.json"); err == nil {
		a.set = load[Settings](dir, "settings")
	}
	return a
}

func (a *App) settings() Settings { a.mu.Lock(); defer a.mu.Unlock(); return a.set }

func newID(n int) string {
	b := make([]byte, n)
	rand.Read(b)
	return hex.EncodeToString(b)
}

// idle says the windows have been closed for a little while, so Terra Nova stops: nothing of it stays behind
// unseen, unless a timer runs and was meant to go on.
func (a *App) idle() bool {
	going := a.clock.running()
	a.mu.Lock()
	defer a.mu.Unlock()
	return len(a.windows) == 0 && a.busy == 0 && time.Since(a.seen) > 5*time.Second && !(going && a.set.Linger)
}

func (a *App) origin() string { return fmt.Sprintf("http://127.0.0.1:%d", a.port) }
func (a *App) cookie() string { return fmt.Sprintf("terranovaboard_%d", a.port) }

// ticket makes an address that lets one window in, once.
func (a *App) ticket(page string) string {
	t := newID(20)
	a.mu.Lock()
	a.tickets[t] = ticket{time.Now(), page}
	a.mu.Unlock()
	return a.origin() + "/enter?t=" + t
}

func same(x, y string) bool { return subtle.ConstantTimeCompare([]byte(x), []byte(y)) == 1 }

func (a *App) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h := w.Header()
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Referrer-Policy", "no-referrer")
	h.Set("X-Frame-Options", "DENY")
	h.Set("Cache-Control", "no-store")
	h.Set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
	// a web page somewhere else can't reach in under another name
	if r.Host != fmt.Sprintf("127.0.0.1:%d", a.port) {
		http.Error(w, "Terra Nova only answers on this computer.", 403)
		return
	}
	switch p := r.URL.Path; {
	case p == "/ping": // a second start of Terra Nova asks the first one to open up
		if !same(r.Header.Get("X-Terra-Nova"), a.token) {
			http.Error(w, "no", 403)
			return
		}
		a.mu.Lock()
		open := len(a.windows) > 0 && (findWindow(isPage("main")) != 0 || a.profile == "") // it may be only the timer that's open
		if !open {
			a.seen = time.Now().Add(20 * time.Second) // wait for the new window
		}
		a.mu.Unlock()
		out := map[string]any{"open": open}
		if !open {
			out["url"] = a.ticket("")
		}
		reply(w, 200, out)
	case p == "/enter":
		t := r.URL.Query().Get("t")
		a.mu.Lock()
		tk, ok := a.tickets[t]
		delete(a.tickets, t)
		a.mu.Unlock()
		if ok && time.Since(tk.at) < 2*time.Minute {
			http.SetCookie(w, &http.Cookie{Name: a.cookie(), Value: a.token, Path: "/", HttpOnly: true, SameSite: http.SameSiteStrictMode})
		}
		http.Redirect(w, r, "/"+tk.page, http.StatusFound)
	case strings.HasPrefix(p, "/api/"):
		c, err := r.Cookie(a.cookie())
		if err != nil || !same(c.Value, a.token) {
			fail(w, 401, "Open Terra Nova from its icon to get in.")
			return
		}
		// other programs on this computer have pages too (same address, other port): only ours may ask
		if o := r.Header.Get("Origin"); o != a.origin() && !(o == "" && r.Header.Get("Sec-Fetch-Site") == "same-origin") {
			fail(w, 403, "Not from Terra Nova's window.")
			return
		}
		a.api(w, r, strings.TrimPrefix(p, "/api/"))
	default:
		static(w, r)
	}
}

func static(w http.ResponseWriter, r *http.Request) {
	name := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
	if name == "" {
		name = "index.html"
	} else if path.Ext(name) == "" {
		name += ".html"
	}
	b, err := fs.ReadFile(webFS, "web/"+name)
	ct := map[string]string{".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".html": "text/html; charset=utf-8",
		".woff2": "font/woff2", ".webp": "image/webp", ".png": "image/png", ".txt": "text/plain; charset=utf-8", ".ogg": "audio/ogg"}[path.Ext(name)]
	if err != nil || ct == "" {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", ct)
	w.Write(b)
}

func reply(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(v)
}
func fail(w http.ResponseWriter, code int, msg string) {
	reply(w, code, map[string]string{"error": msg})
}

func (a *App) api(w http.ResponseWriter, r *http.Request, what string) {
	q := r.URL.Query()
	switch {
	case what == "live":
		a.live(w, r)
		return
	case what == "board" && r.Method == "GET":
		a.mu.Lock()
		b := a.board
		a.mu.Unlock()
		reply(w, 200, b)
		return
	case what == "song-file":
		a.song.serve(w, r)
		return
	case r.Method != "POST":
		fail(w, 405, "That isn't possible.")
		return
	}
	if a.focusAPI(w, r, what) {
		return
	}
	var err error
	out := map[string]any{}
	switch what {
	case "board":
		rev, _ := strconv.Atoi(q.Get("rev"))
		doc, e := io.ReadAll(http.MaxBytesReader(w, r.Body, maxBoard))
		var o map[string]json.RawMessage
		if e != nil || json.Unmarshal(doc, &o) != nil || o == nil {
			err = fmt.Errorf("Terra Nova couldn't read that board.")
			break
		}
		a.mu.Lock()
		if rev != a.board.Rev {
			a.mu.Unlock()
			fail(w, 409, "The board was changed in another window.")
			return
		}
		b := Board{rev + 1, doc}
		if err = saveKept(a.dir, "board", b); err == nil {
			a.board = b
			out["rev"] = b.Rev
		} else {
			err = fmt.Errorf("Terra Nova couldn't save your board. %w", err)
		}
		a.mu.Unlock()
	case "settings":
		a.mu.Lock()
		if v := q.Get("checks"); v != "" {
			a.set.Checks = v == "1"
		}
		if v := q.Get("auto"); v != "" {
			a.set.Auto = v == "1"
		}
		if v := q.Get("linger"); v != "" {
			a.set.Linger = v == "1"
		}
		err = save(a.dir, "settings", a.set)
		a.mu.Unlock()
		a.changed()
	case "update-look":
		if err = a.lookForUpdate(); err == nil {
			a.mu.Lock()
			out["found"] = a.update != nil
			a.mu.Unlock()
		}
	case "update":
		if a.clock.running() {
			err = fmt.Errorf("The timer is running. Restart when it's done, or pause it.")
			break
		}
		err = a.startUpdate(true)
	case "open": // only an ordinary web address, in the default browser
		u, e := url.Parse(q.Get("url"))
		if e != nil || u.Scheme != "https" && u.Scheme != "http" || u.Host == "" || u.User != nil {
			err = fmt.Errorf("That isn't a web address.")
			break
		}
		err = openPage(u.String())
	default:
		fail(w, 404, "That isn't possible.")
		return
	}
	if err != nil {
		fail(w, 400, err.Error())
		return
	}
	reply(w, 200, out)
}

func (a *App) changed() {
	a.mu.Lock()
	defer a.mu.Unlock()
	for c := range a.windows {
		select {
		case c <- struct{}{}:
		default: // already has news waiting
		}
	}
}

func (a *App) state() []byte {
	timer, song, pins := a.clock.state(), a.song.state(), a.frames.pinned()
	a.mu.Lock()
	defer a.mu.Unlock()
	b, _ := json.Marshal(map[string]any{"version": appVersion, "settings": a.set, "update": a.update, "leaving": a.leaving, "store": a.store, "timer": timer, "song": song, "pins": pins})
	return b
}

// live keeps a line open to the window. It carries news, and its end means the window was closed.
func (a *App) live(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/event-stream")
	c := make(chan struct{}, 1)
	a.mu.Lock()
	a.windows[c] = true
	ok := a.okFile
	a.okFile = ""
	a.mu.Unlock()
	if ok != "" {
		os.WriteFile(ok, []byte(appVersion), 0o600)
	}
	defer func() {
		a.mu.Lock()
		delete(a.windows, c)
		a.seen = time.Now()
		a.mu.Unlock()
	}()
	for {
		if _, err := fmt.Fprintf(w, "data: %s\n\n", a.state()); err != nil {
			return
		}
		w.(http.Flusher).Flush()
		select {
		case <-c:
		case <-r.Context().Done():
			return
		}
	}
}
