package main

// What the timer and the statistics ask for, and where the two windows are: the board, and a small timer.

import (
	"encoding/json"
	"io"
	"maps"
	"net/http"
	"os"
	"strconv"
	"sync"
	"time"
)

// titles of the windows, by which they're found again.
var titles = map[string]string{"main": windowTitle, "timer": "Terra Nova · Timer"}

// firstSize is for a window that wasn't open before.
var firstSize = map[string][2]int{"main": {1440, 900}, "timer": {380, 600}}

// Frame is where a window is, in the screen's own dots.
type Frame struct {
	X, Y, W, H int
	Big        bool // it filled the screen
}

// Frames remembers where each window was and which ones stay on top.
type Frames struct {
	mu    sync.Mutex
	dir   string
	Pins  map[string]bool  `json:"pins"`
	Where map[string]Frame `json:"where"`
}

func openFrames(dir string) *Frames {
	l := load[struct {
		Pins  map[string]bool
		Where map[string]Frame
	}](dir, "windows")
	f := &Frames{dir: dir, Pins: l.Pins, Where: l.Where}
	if f.Pins == nil {
		f.Pins = map[string]bool{"timer": true} // a timer is there to be seen
	}
	if f.Where == nil {
		f.Where = map[string]Frame{}
		if w := load[Frame](dir, "window"); w.W > 0 { // 0.1.0 had one window
			f.Where["main"] = w
		}
	}
	return f
}

func (f *Frames) pin(id string) bool    { f.mu.Lock(); defer f.mu.Unlock(); return f.Pins[id] }
func (f *Frames) where(id string) Frame { f.mu.Lock(); defer f.mu.Unlock(); return f.Where[id] }
func (f *Frames) pinned() map[string]bool {
	f.mu.Lock()
	defer f.mu.Unlock()
	return maps.Clone(f.Pins)
}

func (f *Frames) setPin(id string, on bool) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.Pins[id] = on
	save(f.dir, "windows", f)
}

func (f *Frames) moved(id string, to Frame) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.Where[id] != to {
		f.Where[id] = to
		save(f.dir, "windows", f)
	}
}

func isFile(p string) bool { i, err := os.Stat(p); return err == nil && !i.IsDir() }

// rang: the sand ran out.
func (a *App) rang(string) {
	if !a.clock.quiet() {
		play(chime())
	}
	for _, id := range []string{"timer", "main"} {
		if h := findWindow(isPage(id)); h != 0 {
			flash(h)
			return
		}
	}
	a.mu.Lock()
	open := len(a.windows) > 0
	if !open {
		a.seen = time.Now().Add(30 * time.Second) // wait for the new window
	}
	a.mu.Unlock()
	if !open && a.profile != "" && a.settings().Linger {
		openWindow(a.ticket("timer"), a.profile)
	}
}

// focusAPI answers what's asked here, or says it's not for it.
func (a *App) focusAPI(w http.ResponseWriter, r *http.Request, what string) bool {
	q := r.URL.Query()
	n, _ := strconv.Atoi(q.Get("n"))
	var err error
	switch what {
	case "timer":
		if !a.clock.do(q.Get("do"), n) {
			fail(w, 404, "That isn't possible.")
			return true
		}
	case "length":
		err = a.clock.length(n)
	case "project":
		a.clock.project(q.Get("name"))
	case "time":
		a.clock.mu.Lock()
		out, e := json.Marshal(map[string]any{"version": a.clock.log.Version, "entries": append([]Entry{}, a.clock.log.Entries...), "undated": a.clock.log.leftover(), "imported": len(a.clock.log.Totals) > 0})
		a.clock.mu.Unlock()
		if err = e; err == nil {
			reply(w, 200, json.RawMessage(out))
			return true
		}
	case "import":
		b, e := io.ReadAll(http.MaxBytesReader(w, r.Body, 64<<20))
		if e != nil {
			fail(w, 400, "That file is too big.")
			return true
		}
		var got added
		if got, err = a.clock.bringIn(q.Get("name"), b); err == nil {
			reply(w, 200, got)
			return true
		}
	case "forget-toggl":
		err = a.clock.forgetToggl()
	case "song":
		a.songAPI(w, q)
		return true
	case "pin", "pop":
		id := q.Get("win")
		if titles[id] == "" {
			fail(w, 404, "That isn't possible.")
			return true
		}
		if what == "pin" {
			a.frames.setPin(id, q.Get("on") == "1")
			a.changed()
			break
		}
		h := findWindow(isPage(id))
		if h != 0 {
			raise(h)
		}
		reply(w, 200, map[string]any{"already": h != 0})
		return true
	default:
		return false
	}
	if err != nil {
		fail(w, 400, err.Error())
		return true
	}
	reply(w, 200, map[string]any{})
	return true
}

// bringIn adds a file from Toggl to the time.
func (c *Clock) bringIn(name string, b []byte) (got added, err error) {
	entries, totals, err := readToggl(name, b)
	if err != nil {
		return
	}
	twins(entries)
	c.mu.Lock()
	if entries != nil {
		got = c.log.merge(entries)
	} else {
		got, err = c.log.mergeTotals(totals)
	}
	if err == nil {
		err = saveKept(c.dir, "time", c.log)
	}
	c.mu.Unlock()
	c.tell()
	return
}

// forgetToggl takes everything from Toggl out again and leaves Terra Nova's own time.
func (c *Clock) forgetToggl() error {
	c.mu.Lock()
	own := []Entry{}
	for _, e := range c.log.Entries {
		if !e.Toggl {
			own = append(own, e)
		}
	}
	c.log.Entries, c.log.Totals = own, nil
	c.log.Version++
	err := saveKept(c.dir, "time", c.log)
	c.mu.Unlock()
	c.tell()
	return err
}
