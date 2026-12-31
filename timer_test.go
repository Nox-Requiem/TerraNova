package main

import (
	"testing"
	"time"
)

// Four times 25 minutes with breaks of 5, 5, 5 and 15, and only the focus counts.
func TestPomodoro(t *testing.T) {
	c := openClock(t.TempDir())
	now := time.Date(2026, 3, 2, 9, 0, 0, 0, time.Local)
	c.now = func() time.Time { return now }
	pass := func(d time.Duration) {
		for end := now.Add(d); now.Before(end); {
			now = now.Add(20 * time.Second)
			c.tick()
		}
	}
	c.do("mode", byPomodoro)
	c.project("Moonbase")
	for i, rest := range []int{5, 5, 5, 15, 5} {
		c.do("play", 0)
		pass(25 * time.Minute)
		if c.t.Phase != "break" || c.t.Total != rest*60 || !c.t.Running {
			t.Fatal(i, c.t)
		}
		pass(time.Duration(rest) * time.Minute)
		if !c.ready() || c.t.Total != 25*60 { // the next one waits for you
			t.Fatal(i, c.t)
		}
	}
	sum := 0
	for _, e := range c.log.Entries {
		sum += e.Secs
		if e.Proj != "Moonbase" || !e.Done {
			t.Error(e)
		}
	}
	if len(c.log.Entries) != 5 || sum != 5*25*60 {
		t.Error(len(c.log.Entries), sum)
	}
	now = now.Add(5 * time.Hour)
	c.do("play", 0)
	pass(25 * time.Minute)
	if c.t.Round != 1 {
		t.Error("yesterday's rounds still count", c.t.Round)
	}
	c.do("mode", byTimer)
	if c.t.Pomo || c.t.Break != 0 || c.t.Length != usual {
		t.Error("it didn't turn off")
	}
}

// The stopwatch counts what was worked between play and stop, for each project, without the pauses.
func TestStopwatch(t *testing.T) {
	d := t.TempDir()
	c := openClock(d)
	now := time.Date(2026, 3, 2, 9, 0, 0, 0, time.Local)
	c.now = func() time.Time { return now }
	pass := func(d time.Duration) {
		for end := now.Add(d); now.Before(end); {
			now = now.Add(20 * time.Second)
			c.tick()
		}
	}
	c.do("mode", byStopwatch)
	c.project("Moonbase")
	c.do("play", 0)
	pass(50 * time.Minute)
	c.do("pause", 0)
	pass(30 * time.Minute)
	c.do("play", 0)
	pass(20 * time.Minute)
	c.project("Star Atlas")
	pass(10 * time.Minute)
	c.do("add", 300)
	if c.length(600) == nil {
		t.Error("a stopwatch has no length")
	}
	if got := c.t.Total - int(c.t.End.Sub(now).Seconds()); got != 80*60 {
		t.Error("it shows", got)
	}
	c.do("reset", 0) // stop
	sums := map[string]int{}
	for _, e := range c.log.Entries {
		sums[e.Proj] += e.Secs
		if e.Done {
			t.Error("no hourglass ran out")
		}
	}
	if sums["Moonbase"] != 70*60 || sums["Star Atlas"] != 10*60 || !c.ready() || !c.t.Open {
		t.Error(sums, c.t)
	}
	c.do("play", 0) // forgotten: it stops after a day
	pass(25 * time.Hour)
	if c.t.Running || !c.t.Done {
		t.Error("it went on for ever")
	}
	c.do("play", 0)
	pass(5 * time.Minute)
	c.do("mode", byTimer) // what was worked isn't lost
	if n := len(c.log.Entries); c.log.Entries[n-1].Secs != 300 || c.t.Total != usual {
		t.Error(c.log.Entries[n-1], c.t)
	}
}

// Closing the window stops everything, and the timer pauses, unless it was meant to go on.
func TestClosing(t *testing.T) {
	d := t.TempDir()
	a := newApp(d)
	a.seen = time.Now().Add(-time.Minute)
	a.clock.do("play", 0)
	a.clock.t.From = time.Now().Add(-10 * time.Minute)
	if !a.idle() {
		t.Error("a timer kept it running unasked")
	}
	a.clock.halt(a.seen)
	if c := openClock(d); c.t.Running || c.t.Slept || len(c.t.Parts) != 1 || c.t.Parts[0].Secs != 9*60 {
		t.Error("the time wasn't kept", c.t)
	}
	post(a, "settings?linger=1", "")
	a.clock.do("play", 0)
	if a.idle() || !newApp(d).set.Linger {
		t.Error("it should go on now")
	}
	a.clock.do("pause", 0)
	if !a.idle() {
		t.Error("it stays without a timer")
	}
}
