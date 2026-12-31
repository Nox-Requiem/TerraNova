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
	c.do("pomodoro", 1)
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
	c.do("pomodoro", 0)
	if c.t.Pomo || c.t.Break != 0 {
		t.Error("it didn't turn off")
	}
}
