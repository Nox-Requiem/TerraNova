package main

// The time that was worked: Terra Nova's own, and what came from Toggl.

import (
	"errors"
	"slices"
)

// Entry is a stretch of work. The names are short because there can be thousands.
type Entry struct {
	Start int64  `json:"s"`           // seconds since 1970
	Secs  int    `json:"n"`           // how long
	Proj  string `json:"p,omitempty"` // Toggl's project
	Desc  string `json:"d,omitempty"`
	Toggl bool   `json:"t,omitempty"`
	Day   bool   `json:"x,omitempty"` // only the day is known, not the hour
	Done  bool   `json:"done,omitempty"`
	Twin  bool   `json:"w,omitempty"` // Toggl logged the one next to it twice: kept, but never counted
}

// Total is time that Toggl only added up, for a whole year perhaps: it says between which days, not when.
type Total struct {
	From string `json:"from"` // 2024-01-01
	To   string `json:"to"`   // 2024-12-31, that day too
	Proj string `json:"p,omitempty"`
	Desc string `json:"d,omitempty"`
	Secs int    `json:"n"`
}

type Log struct {
	Version int     `json:"version"` // goes up with every change, so the charts know to look again
	Entries []Entry `json:"entries"`
	Totals  []Total `json:"totals"`
}

func (l *Log) sort() {
	l.Version++
	slices.SortStableFunc(l.Entries, func(a, b Entry) int { return int(a.Start - b.Start) })
}

// added says what an import changed.
type added struct {
	New   int    `json:"new"`
	Known int    `json:"known"`
	Twins int    `json:"twins"`
	Secs  int    `json:"secs"` // in the file
	From  string `json:"from"`
	To    string `json:"to"`
	Dated bool   `json:"dated"`
}

type dayKey struct {
	start      int64
	proj, desc string
}

func (e Entry) key() dayKey {
	if e.Day {
		return dayKey{e.Start, e.Proj, e.Desc}
	}
	return dayKey{start: e.Start} // one person can't start two things in the same second
}

// twins marks sessions that were logged twice: they overlap and start within a minute of each other.
// The one with a project counts. Other overlaps are left alone. The entries come back in order.
func twins(in []Entry) {
	slices.SortStableFunc(in, func(a, b Entry) int { return int(a.Start - b.Start) })
	last := -1 // the one that counts
	for i := range in {
		if in[i].Day {
			continue
		}
		if last >= 0 && in[i].Start-in[last].Start <= 60 && in[i].Start < in[last].Start+int64(in[last].Secs) {
			if in[last].Proj == "" && in[i].Proj != "" {
				in[last].Twin = true
				last = i
			} else {
				in[i].Twin = true
			}
			continue
		}
		last = i
	}
}

// merge puts a file's time in. What was there from Toggl already, from the same moment, is replaced
// rather than added, so the same file (or a newer one of the same year) can come in again.
func (l *Log) merge(in []Entry) added {
	r := added{Dated: true}
	theirs, had := map[dayKey]bool{}, map[dayKey]bool{}
	lo, hi := in[0].Start, in[0].Start
	for _, e := range in {
		theirs[e.key()] = true
		lo, hi = min(lo, e.Start), max(hi, e.Start)
		if !e.Twin {
			r.Secs += e.Secs
		}
	}
	l.Entries = slices.DeleteFunc(l.Entries, func(e Entry) bool {
		if e.Toggl && theirs[e.key()] {
			had[e.key()] = true
			return true
		}
		return false
	})
	for _, e := range in {
		if e.Twin {
			r.Twins++
		} else if had[e.key()] {
			r.Known++
		} else {
			r.New++
		}
	}
	l.Entries = append(l.Entries, in...)
	l.sort()
	r.From, r.To = day(lo), day(hi)
	return r
}

// mergeTotals does the same for a file without days.
func (l *Log) mergeTotals(in []Total) (added, error) {
	from, to := in[0].From, in[0].To
	r := added{From: from, To: to}
	for _, t := range l.Totals {
		inside := t.From >= from && t.To <= to || from >= t.From && to <= t.To
		if apart := t.To < from || t.From > to; !apart && !inside {
			return r, errors.New("It overlaps with another summary, from " + t.From + " to " + t.To + ", so some time would count twice.")
		}
	}
	had := map[Total]bool{}
	l.Totals = slices.DeleteFunc(l.Totals, func(t Total) bool {
		same := t.From == from && t.To == to
		if same {
			had[Total{Proj: t.Proj, Desc: t.Desc}] = true
		}
		return same
	})
	for _, t := range in {
		r.Secs += t.Secs
		if had[Total{Proj: t.Proj, Desc: t.Desc}] {
			r.Known++
		} else {
			r.New++
		}
	}
	l.Totals = append(l.Totals, in...)
	slices.SortStableFunc(l.Totals, func(a, b Total) int {
		if a.From < b.From {
			return -1
		} else if a.From > b.From {
			return 1
		}
		return 0
	})
	l.Version++
	return r, nil
}

// undated is one project's time in a summary that isn't also there with its days.
type undated struct {
	From string `json:"from"`
	To   string `json:"to"`
	Proj string `json:"p"`
	Secs int    `json:"n"`
}

// leftover takes what is known by the day out of the summaries, so nothing counts twice. A summary
// inside a longer one is left out as well.
func (l *Log) leftover() []undated {
	type span struct{ from, to string }
	sums, order := map[span]map[string]int{}, []span{}
	for _, t := range l.Totals {
		s := span{t.From, t.To}
		if sums[s] == nil {
			sums[s] = map[string]int{}
			order = append(order, s)
		}
		sums[s][t.Proj] += t.Secs
	}
	out := []undated{}
	for _, s := range order {
		if slices.ContainsFunc(order, func(o span) bool { return o != s && o.from <= s.from && o.to >= s.to }) {
			continue
		}
		known, knownAll, all := map[string]int{}, 0, 0
		for _, e := range l.Entries {
			if d := day(e.Start); e.Toggl && d >= s.from && d <= s.to {
				known[e.Proj] += e.Secs
				knownAll += e.Secs
			}
		}
		var names []string
		for p, n := range sums[s] {
			names = append(names, p)
			all += n
		}
		slices.Sort(names)
		// a project renamed since then would look like missing time, so never more than is missing in all
		room := all - knownAll
		for _, p := range names {
			if n := min(room, sums[s][p]-known[p]); n >= 60 { // less is only rounding
				out = append(out, undated{s.from, s.to, p, n})
				room -= n
			}
		}
	}
	return out
}
