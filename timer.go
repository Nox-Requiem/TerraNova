package main

// The focus timer. It runs here rather than in a window, so it goes on when windows are closed.

import (
	"cmp"
	"errors"
	"maps"
	"slices"
	"strings"
	"sync"
	"time"
)

const (
	focus = "focus"
	rest  = "break"

	usual    = 45 * 60
	step     = 5 * 60 // of the buttons beside play
	shortest = 60
	longest  = 600 * 60
	worthIt  = 60 // seconds; less than this was only a try

	pomodoro   = 25 * 60
	shortBreak = 5 * 60
	longBreak  = 15 * 60
	rounds     = 4            // to a long break
	wholeDay   = 24 * 60 * 60 // a stopwatch nobody stopped does so by itself
)

// part is a stretch of work without a pause.
type part struct {
	From time.Time `json:"from"`
	Secs int       `json:"secs"`
	Proj string    `json:"proj,omitempty"`
}

type Timer struct {
	Phase   string    `json:"phase"`
	Running bool      `json:"running"`
	Done    bool      `json:"done"`   // the sand has run out and nothing new was started
	Length  int       `json:"length"` // seconds of focus, as chosen
	Total   int       `json:"total"`  // seconds of what's on now
	Left    float64   `json:"left"`   // seconds, while it isn't running
	End     time.Time `json:"end"`    // while it is
	Break   int       `json:"break"`  // seconds of break to follow; 0 for none
	Parts   []part    `json:"parts"`  // worked so far
	From    time.Time `json:"from"`   // since when it's running
	Beat    time.Time `json:"beat"`   // last known to be running
	Slept   bool      `json:"slept"`  // paused because the computer was off or asleep
	Quiet   bool      `json:"quiet"`  // no chime
	Proj    string    `json:"proj"`   // what is being worked on; stays until another is chosen
	Pomo    bool      `json:"pomo"`   // Pomodoro: a break follows by itself, a longer one after every fourth
	Open    bool      `json:"open"`   // a stopwatch: it counts up until it's stopped
	Own     int       `json:"own"`    // the length to go back to after Pomodoro
	Round   int       `json:"round"`  // how many were done since the last long break
	Last    time.Time `json:"last"`   // when one was last done; after a long while the count starts over
}

// Clock looks after the timer and the time that was worked.
type Clock struct {
	mu   sync.Mutex
	dir  string
	now  func() time.Time
	t    Timer
	log  Log
	tell func()             // something changed
	ring func(phase string) // the sand ran out
	busy bool               // ringing
}

// wall is the time without Go's own stopwatch, which stands still while the computer sleeps.
func wall() time.Time { return time.Now().Round(0) }

func openClock(dir string) *Clock {
	c := &Clock{dir: dir, now: wall, t: load[Timer](dir, "timer"), log: load[Log](dir, "time"), tell: func() {}, ring: func(string) {}}
	if c.t.Length < shortest || c.t.Length > longest {
		c.t.Length = usual
	}
	if c.t.Phase != focus && c.t.Phase != rest || c.t.Total <= 0 {
		c.fresh()
	}
	if c.t.Running { // the computer was shut down in the middle
		if c.t.Phase == rest {
			c.fresh()
		} else {
			c.stopAt(c.t.Beat)
			c.t.Slept = true
		}
	}
	return c
}

func (c *Clock) fresh() {
	c.t.Phase, c.t.Running, c.t.Done, c.t.Slept, c.t.Parts = focus, false, false, false, nil
	c.t.Total = c.t.Length
	if c.t.Open {
		c.t.Total = wholeDay
	}
	c.t.Left = float64(c.t.Total)
}

// the ways to work
const (
	byTimer = iota
	byPomodoro
	byStopwatch
)

// mode changes the way to work. What was worked until now is kept.
func (c *Clock) mode(n int) {
	if c.t.Running {
		c.stopAt(c.now())
	}
	c.keep(false)
	if c.t.Pomo && c.t.Own >= shortest {
		c.t.Length = c.t.Own
	}
	c.t.Pomo, c.t.Open, c.t.Round, c.t.Break = n == byPomodoro, n == byStopwatch, 0, 0
	if c.t.Pomo {
		c.t.Own, c.t.Length = c.t.Length, pomodoro
	}
	c.fresh()
}

func (c *Clock) start() {
	now := c.now()
	c.t.Running, c.t.Slept = true, false
	c.t.From, c.t.Beat = now, now
	c.t.End = now.Add(time.Duration(c.t.Left * float64(time.Second)))
}

// stopAt stops the sand as it was at that moment.
func (c *Clock) stopAt(at time.Time) {
	if at.Before(c.t.From) {
		at = c.t.From
	}
	if at.After(c.t.End) {
		at = c.t.End
	}
	if n := int(at.Sub(c.t.From).Round(time.Second) / time.Second); c.t.Phase == focus && n > 0 {
		c.t.Parts = append(c.t.Parts, part{c.t.From, n, c.t.Proj})
	}
	c.t.Left, c.t.Running = c.t.End.Sub(at).Seconds(), false
}

// keep writes down what was worked.
func (c *Clock) keep(done bool) {
	sum := 0
	for _, p := range c.t.Parts {
		sum += p.Secs
	}
	if c.t.Phase == focus && sum >= worthIt {
		for i, p := range c.t.Parts {
			c.log.Entries = append(c.log.Entries, Entry{Start: p.From.Unix(), Secs: p.Secs, Proj: p.Proj, Done: done && i == len(c.t.Parts)-1})
		}
		c.log.sort()
		saveKept(c.dir, "time", c.log)
	}
	c.t.Parts = nil
}

func (c *Clock) ready() bool {
	return c.t.Phase == focus && !c.t.Running && !c.t.Done && len(c.t.Parts) == 0
}

// do is a button. It says whether there is one like that.
func (c *Clock) do(what string, n int) bool {
	c.mu.Lock()
	ok := true
	switch what {
	case "play":
		if c.t.Done {
			c.fresh()
		}
		if !c.t.Running {
			c.start()
		}
	case "pause":
		if c.t.Running {
			c.stopAt(c.now())
		}
	case "reset": // also ends a break
		if c.t.Running {
			c.stopAt(c.now())
		}
		c.keep(false)
		c.fresh()
	case "add": // n seconds more, or less
		if c.t.Open {
			break
		}
		if c.t.Done || c.ready() {
			if l := c.t.Length; n > 0 { // to the next round number, up or down
				c.t.Length = min(longest, (l/step+1)*step)
			} else if l > step {
				c.t.Length = (l - 1) / step * step
			}
			c.fresh()
			break
		}
		left := c.t.Left
		if c.t.Running {
			left = c.t.End.Sub(c.now()).Seconds()
		}
		if left+float64(n) < 60 || c.t.Total+n > 2*longest {
			break
		}
		c.t.Total += n
		c.t.Left += float64(n)
		c.t.End = c.t.End.Add(time.Duration(n) * time.Second)
	case "break": // to follow this focus time
		if !c.t.Open {
			c.t.Break = min(longest, max(0, n))
		}
	case "break-now":
		if c.t.Phase == focus && c.t.Break > 0 {
			if c.t.Running {
				c.stopAt(c.now())
			}
			c.keep(false)
			c.rest()
		}
	case "sound":
		c.t.Quiet = n == 0
	case "mode":
		if ok = n >= byTimer && n <= byStopwatch; ok {
			c.mode(n)
		}
	default:
		ok = false
	}
	if ok {
		save(c.dir, "timer", c.t)
	}
	c.mu.Unlock()
	if ok {
		c.tell()
	}
	return ok
}

// length sets how long this focus time is, and the next ones. In a break it's only for that break.
func (c *Clock) length(n int) error {
	if n < shortest || n > longest {
		return errors.New("Pick something from 1 to 600 minutes.")
	}
	c.mu.Lock()
	defer c.tell()
	defer c.mu.Unlock()
	switch {
	case c.t.Open:
		return errors.New("The stopwatch goes on until you stop it.")
	case c.t.Done || c.ready():
		c.t.Length = n
		c.fresh()
	default: // under way: what's done stays done
		now, left := c.now(), c.t.Left
		if c.t.Running {
			left = c.t.End.Sub(now).Seconds()
		}
		if left += float64(n - c.t.Total); left < 1 {
			return errors.New("You're already past that. Pick something longer, or start over.")
		}
		c.t.Total, c.t.Left = n, left
		c.t.End = now.Add(time.Duration(left * float64(time.Second)))
		if c.t.Phase == focus {
			c.t.Length = n
		}
	}
	return save(c.dir, "timer", c.t)
}

// project says what is being worked on from now on. If nothing was chosen before, it's for what was
// already worked in this focus time as well.
func (c *Clock) project(name string) {
	name = strings.Join(strings.Fields(name), " ")
	if r := []rune(name); len(r) > 60 {
		name = strings.TrimSpace(string(r[:60]))
	}
	c.mu.Lock()
	for _, p := range c.projects() { // "writing" is Writing
		if strings.EqualFold(p, name) {
			name = p
			break
		}
	}
	if was := c.t.Proj; was == "" {
		for i := range c.t.Parts {
			c.t.Parts[i].Proj = name
		}
	} else if was != name && c.t.Running && c.t.Phase == focus && c.now().Before(c.t.End) {
		c.stopAt(c.now())
		c.start()
	}
	c.t.Proj = name
	save(c.dir, "timer", c.t)
	c.mu.Unlock()
	c.tell()
}

// projects lists the ones there are, the most worked on first.
func (c *Clock) projects() []string {
	secs := map[string]int{}
	for _, e := range c.log.Entries {
		if !e.Twin {
			secs[e.Proj] += e.Secs
		}
	}
	for _, t := range c.log.Totals {
		secs[t.Proj] += t.Secs
	}
	for _, p := range c.t.Parts {
		secs[p.Proj] += p.Secs
	}
	secs[c.t.Proj] += 0
	delete(secs, "")
	names := slices.AppendSeq([]string{}, maps.Keys(secs)) // a list, also when there are none
	slices.SortFunc(names, func(a, b string) int {
		return cmp.Or(cmp.Compare(secs[b], secs[a]), strings.Compare(a, b))
	})
	return names
}

func (c *Clock) rest() {
	c.t.Phase, c.t.Done, c.t.Total, c.t.Left, c.t.Break = rest, false, c.t.Break, float64(c.t.Break), 0
	c.start()
}

// tick looks whether the sand has run out.
func (c *Clock) tick() {
	c.mu.Lock()
	if !c.t.Running {
		c.mu.Unlock()
		return
	}
	now, was := c.now(), c.t.Phase
	switch {
	case was == focus && now.Sub(c.t.Beat) > 2*time.Minute: // the computer slept: that wasn't work
		c.stopAt(c.t.Beat)
		c.t.Slept = true
	case !now.Before(c.t.End):
		c.stopAt(c.t.End)
		c.keep(true)
		if was == focus && c.t.Pomo {
			if now.Sub(c.t.Last) > 3*time.Hour {
				c.t.Round = 0
			}
			c.t.Round, c.t.Last = c.t.Round%rounds+1, now
			if c.t.Break = shortBreak; c.t.Round == rounds {
				c.t.Break = longBreak
			}
		}
		if was == focus && c.t.Break > 0 {
			c.rest()
		} else if was == focus {
			c.t.Done, c.t.Left = true, 0
		} else {
			c.fresh()
		}
	default:
		if now.Sub(c.t.Beat) >= 20*time.Second || now.Before(c.t.Beat) {
			c.t.Beat = now
			save(c.dir, "timer", c.t)
		}
		c.mu.Unlock()
		return
	}
	rang := !c.t.Slept
	c.busy = rang
	save(c.dir, "timer", c.t)
	c.mu.Unlock()
	c.tell()
	if rang {
		c.ring(was)
		c.mu.Lock()
		c.busy = false
		c.mu.Unlock()
	}
}

func (c *Clock) run() {
	for {
		time.Sleep(200 * time.Millisecond)
		c.tick()
	}
}

// running is also true while the end is being announced, so that Terra Nova doesn't stop just then.
func (c *Clock) running() bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t.Running || c.busy
}

// halt pauses for a program that stops: what was worked until then is kept, and can go on another time.
func (c *Clock) halt(at time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.t.Running {
		c.stopAt(at)
		save(c.dir, "timer", c.t)
	}
}

func (c *Clock) quiet() bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t.Quiet
}

// state is what the windows show.
func (c *Clock) state() map[string]any {
	c.mu.Lock()
	defer c.mu.Unlock()
	now := c.now()
	y, m, d := now.Date()
	day, next := time.Date(y, m, d, 0, 0, 0, 0, now.Location()).Unix(), time.Date(y, m, d+1, 0, 0, 0, 0, now.Location()).Unix()
	today := 0
	add := func(start int64, secs int) {
		today += int(max(0, min(next, start+int64(secs))-max(day, start)))
	}
	for _, e := range c.log.Entries {
		if !e.Twin {
			add(e.Start, e.Secs)
		}
	}
	for _, p := range c.t.Parts {
		add(p.From.Unix(), p.Secs)
	}
	return map[string]any{"phase": c.t.Phase, "running": c.t.Running, "done": c.t.Done, "ready": c.ready(), "slept": c.t.Slept,
		"length": c.t.Length, "total": c.t.Total, "left": c.t.Left, "end": c.t.End.UnixMilli(), "break": c.t.Break,
		"sound": !c.t.Quiet, "pomo": c.t.Pomo, "round": c.t.Round, "open": c.t.Open, "today": today, "project": c.t.Proj, "projects": c.projects(), "log": c.log.Version}
}
