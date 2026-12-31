package main

// What's to be heard while working: a song of your own on repeat, and sounds like rain to put under
// or instead of it. A window plays them (see song.js); what's on, how loud, and whether it's playing
// is kept here, so that every window shows the same.

import (
	"maps"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
)

// noises are the sounds there are; "song" is the file that was chosen.
var noises = []string{"song", "white", "bells", "river", "rain", "fire", "crackle", "night", "forest", "heart"}

type Song struct {
	mu      sync.Mutex
	dir     string
	Path    string          `json:"path"`
	On      map[string]bool `json:"on"`
	Volume  map[string]int  `json:"volumes"` // of 100
	Alone   bool            `json:"alone"`   // doesn't start and stop with the timer
	playing bool
	number  int  // goes up with every other song
	working bool // whether the timer was running
}

// songs that the browser can play.
var songs = map[string]string{".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".m4b": "audio/mp4", ".mp4": "audio/mp4", ".aac": "audio/aac", ".flac": "audio/flac",
	".wav": "audio/wav", ".ogg": "audio/ogg", ".oga": "audio/ogg", ".opus": "audio/ogg", ".webm": "audio/webm"}

func openSong(dir string) *Song {
	l := load[struct {
		Path    string
		On      map[string]bool
		Volumes map[string]int
		Alone   bool
	}](dir, "song")
	s := &Song{dir: dir, Path: l.Path, Alone: l.Alone, On: map[string]bool{}, Volume: map[string]int{}}
	for _, id := range noises {
		s.On[id], s.Volume[id] = l.On[id], 50
		if v, ok := l.Volumes[id]; ok {
			s.Volume[id] = min(100, max(0, v))
		}
	}
	return s
}

// any says whether there's something to play.
func (s *Song) any() bool {
	for id, on := range s.On {
		if on && (id != "song" || s.Path != "") {
			return true
		}
	}
	return false
}

func (s *Song) state() map[string]any {
	s.mu.Lock()
	defer s.mu.Unlock()
	name := ""
	if s.Path != "" {
		name = strings.TrimSuffix(filepath.Base(s.Path), filepath.Ext(s.Path))
	}
	return map[string]any{"name": name, "gone": s.Path != "" && !isFile(s.Path), "playing": s.playing, "any": s.any(),
		"on": maps.Clone(s.On), "volume": maps.Clone(s.Volume), "timed": !s.Alone, "number": s.number}
}

func (s *Song) serve(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	p := s.Path
	s.mu.Unlock()
	f, err := os.Open(p)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer f.Close()
	i, err := f.Stat()
	if err != nil || i.IsDir() {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", songs[strings.ToLower(filepath.Ext(p))])
	http.ServeContent(w, r, "", i.ModTime(), f) // in pieces, as the browser asks for them
}

// pickSong shows Windows' own window for choosing a file.
func (a *App) pickSong() string {
	a.song.mu.Lock()
	now := a.song.Path
	a.song.mu.Unlock()
	var ends []string
	for e := range songs {
		ends = append(ends, "*"+e)
	}
	slices.Sort(ends)
	a.mu.Lock()
	a.busy++
	a.mu.Unlock()
	defer func() {
		a.mu.Lock()
		a.busy--
		a.mu.Unlock()
	}()
	return pickFile("Which song?", now, "Music", strings.Join(ends, ";"))
}

func (a *App) songAPI(w http.ResponseWriter, q url.Values) {
	s, do, id := a.song, q.Get("do"), q.Get("id")
	p := ""
	if do == "choose" {
		if p = a.pickSong(); p == "" {
			reply(w, 200, map[string]any{"cancelled": true})
			return
		}
		if songs[strings.ToLower(filepath.Ext(p))] == "" || !isFile(p) {
			fail(w, 400, "Terra Nova can't play that kind of file. MP3, M4A, FLAC, WAV and OGG work.")
			return
		}
	}
	if (do == "on" || do == "off" || do == "volume") && !slices.Contains(noises, id) {
		fail(w, 404, "That isn't possible.")
		return
	}
	s.mu.Lock()
	switch do {
	case "choose":
		s.Path, s.On["song"] = p, true
		s.number++
		s.playing = true
	case "forget":
		s.Path, s.On["song"] = "", false
		s.playing = s.playing && s.any()
	case "on": // and let it be heard
		s.On[id] = true
		s.playing = s.any()
	case "off":
		s.On[id] = false
		s.playing = s.playing && s.any()
	case "volume":
		v, _ := strconv.Atoi(q.Get("n"))
		s.Volume[id] = min(100, max(0, v))
	case "play":
		s.playing = s.any()
	case "pause":
		s.playing = false
	case "timed":
		s.Alone = q.Get("n") != "1"
		if !s.Alone && s.working {
			s.playing = s.any()
		}
	default:
		s.mu.Unlock()
		fail(w, 404, "That isn't possible.")
		return
	}
	err := save(s.dir, "song", s)
	s.mu.Unlock()
	a.changed()
	if err != nil {
		fail(w, 500, "Terra Nova couldn't save that. "+err.Error())
		return
	}
	reply(w, 200, map[string]any{})
}

// timerChanged tells the windows, and starts or stops the sounds with the sand.
func (a *App) timerChanged() {
	a.clock.mu.Lock()
	on := a.clock.t.Running && a.clock.t.Phase == focus
	a.clock.mu.Unlock()
	s := a.song
	s.mu.Lock()
	if on != s.working {
		s.working = on
		if !s.Alone {
			s.playing = on && s.any()
		}
	}
	s.mu.Unlock()
	a.changed()
}
