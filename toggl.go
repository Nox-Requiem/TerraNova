package main

// Reading what Toggl Track gives you: the Detailed report (every entry with its day), the Summary
// report (only totals), both as CSV, and entries as JSON.

import (
	"bytes"
	"encoding/csv"
	"encoding/json"
	"errors"
	"math"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf16"
)

func day(unix int64) string { return time.Unix(unix, 0).Format("2006-01-02") }

func text(b []byte) string {
	if len(b) > 1 && (b[0] == 0xFF && b[1] == 0xFE || b[0] == 0xFE && b[1] == 0xFF) { // saved again by Excel
		u := make([]uint16, 0, len(b)/2)
		for i := 2; i+1 < len(b); i += 2 {
			if b[0] == 0xFF {
				u = append(u, uint16(b[i])|uint16(b[i+1])<<8)
			} else {
				u = append(u, uint16(b[i+1])|uint16(b[i])<<8)
			}
		}
		return string(utf16.Decode(u))
	}
	return string(bytes.TrimPrefix(b, []byte("\xEF\xBB\xBF")))
}

// readToggl gives entries, or else totals. It takes only the project, the description and the time:
// never the name and e-mail address that are in there too.
func readToggl(name string, b []byte) ([]Entry, []Total, error) {
	s := strings.TrimSpace(text(b))
	if s == "" {
		return nil, nil, errors.New("The file is empty.")
	}
	if s[0] == '{' || s[0] == '[' {
		e, err := readJSON(s)
		return e, nil, err
	}
	return readCSV(name, s)
}

var errNoTime = errors.New("There's no tracked time in it.")

func readCSV(name, s string) ([]Entry, []Total, error) {
	head, _, _ := strings.Cut(s, "\n")
	r := csv.NewReader(strings.NewReader(s))
	r.FieldsPerRecord, r.LazyQuotes = -1, true
	for _, c := range ";\t" {
		if strings.Count(head, string(c)) > strings.Count(head, ",") {
			r.Comma = c
		}
	}
	rows, err := r.ReadAll()
	if err != nil {
		return nil, nil, errors.New("Terra Nova couldn't read it as a CSV file.")
	}
	col := map[string]int{}
	for i, h := range rows[0] {
		h = strings.ToLower(strings.TrimSpace(h))
		if _, ok := col[h]; !ok {
			col[h] = i
		}
	}
	at := func(row []string, names ...string) string {
		for _, n := range names {
			if i, ok := col[n]; ok && i < len(row) {
				return strings.TrimSpace(row[i])
			}
		}
		return ""
	}
	has := func(n string) bool { _, ok := col[n]; return ok }
	project := func(row []string) string {
		if p := at(row, "project"); p != "Without project" && p != "(No project)" && p != "-" {
			return p
		}
		return ""
	}
	desc := func(row []string) string {
		if d := at(row, "description", "time entry"); d != "Without description" && d != "(No description)" && d != "-" {
			return d
		}
		return ""
	}
	if !has("duration") && !has("start date") {
		return nil, nil, errors.New("This doesn't look like a report from Toggl Track.")
	}
	if !has("start date") {
		from, to := span(name)
		if from == "" {
			return nil, nil, errors.New("It has no days in it, and its name doesn't say which dates it's for. Toggl's own name for it does, like “…from_01_01_2024_to_12_31_2024.csv”.")
		}
		var out []Total
		for _, row := range rows[1:] {
			if n, ok := length(at(row, "duration")); ok && n > 0 {
				out = append(out, Total{from, to, project(row), desc(row), n})
			}
		}
		if out == nil {
			return nil, nil, errNoTime
		}
		return nil, out, nil
	}
	var dates []string
	for _, row := range rows[1:] {
		dates = append(dates, at(row, "start date"))
	}
	layout := dateLayout(dates)
	var out []Entry
	bad := 0
	for _, row := range rows[1:] {
		if at(row, "start date") == "" { // a line of totals
			continue
		}
		start, clock, ok := moment(layout, at(row, "start date"), at(row, "start time"))
		n, okLen := length(at(row, "duration"))
		if !okLen {
			if end, c, okEnd := moment(layout, at(row, "end date", "stop date"), at(row, "end time", "stop time")); okEnd && c && clock {
				n, okLen = int(end.Sub(start).Seconds()), true
			}
		}
		if !ok || !okLen {
			bad++
			continue
		}
		if n > 0 {
			out = append(out, Entry{Start: start.Unix(), Secs: n, Proj: project(row), Desc: desc(row), Toggl: true, Day: !clock})
		}
	}
	if bad > 0 {
		return nil, nil, errors.New("Terra Nova couldn't make out the date or duration on " + strconv.Itoa(bad) + " of its lines, so it added nothing.")
	}
	if out == nil {
		return nil, nil, errNoTime
	}
	return out, nil, nil
}

// length reads 1:02:03, 0:45, 1.25 (hours) and 1 h 20 min.
func length(s string) (int, bool) {
	if p := strings.Split(s, ":"); len(p) == 2 || len(p) == 3 {
		n := 0
		for i, unit := range []int{3600, 60, 1}[:len(p)] {
			v, err := strconv.Atoi(strings.TrimSpace(p[i]))
			if err != nil || v < 0 {
				return 0, false
			}
			n += v * unit
		}
		return n, true
	}
	if h, err := strconv.ParseFloat(strings.Replace(s, ",", ".", 1), 64); err == nil && h >= 0 && h < 1e6 {
		return int(math.Round(h * 3600)), true
	}
	if m := words.FindStringSubmatch(strings.ToLower(s)); m != nil && s != "" {
		n := 0
		for i, unit := range []int{3600, 60, 1} {
			v, _ := strconv.Atoi(m[i+1])
			n += v * unit
		}
		return n, true
	}
	return 0, false
}

var words = regexp.MustCompile(`^(?:(\d+) ?h[a-z]*)? ?(?:(\d+) ?m[a-z]*)? ?(?:(\d+) ?s[a-z]*)?$`)
var numbers = regexp.MustCompile(`^(\d{1,4})([-/.])(\d{1,2})[-/.](\d{1,4})$`)

// dateLayout works out, from all the dates in a file, which way round days and months are.
func dateLayout(dates []string) string {
	monthFirst, dayFirst, year, sep := false, false, false, "/"
	for _, d := range dates {
		m := numbers.FindStringSubmatch(d)
		if m == nil {
			continue
		}
		sep = m[2]
		a, _ := strconv.Atoi(m[1])
		b, _ := strconv.Atoi(m[3])
		year = year || len(m[1]) == 4
		dayFirst = dayFirst || a > 12
		monthFirst = monthFirst || b > 12
	}
	switch {
	case year:
		return "2006" + sep + "1" + sep + "2"
	case dayFirst, !monthFirst && sep == ".":
		return "2" + sep + "1" + sep + "2006"
	}
	return "1" + sep + "2" + sep + "2006"
}

func moment(layout, date, clock string) (at time.Time, exact, ok bool) {
	if clock == "" {
		d, err := time.ParseInLocation(layout, date, time.Local)
		return d.Add(12 * time.Hour), false, err == nil
	}
	clock = strings.ToUpper(clock)
	for _, c := range []string{"15:04:05", "15:04", "3:04:05 PM", "3:04 PM", "3:04:05PM", "3:04PM"} {
		if d, err := time.ParseInLocation(layout+" "+c, date+" "+clock, time.Local); err == nil {
			return d, true, true
		}
	}
	return time.Time{}, false, false
}

var isoSpan = regexp.MustCompile(`(\d{4})[-_](\d\d)[-_](\d\d)\D+(\d{4})[-_](\d\d)[-_](\d\d)`)
var otherSpan = regexp.MustCompile(`(\d\d)[-_](\d\d)[-_](\d{4})\D+(\d\d)[-_](\d\d)[-_](\d{4})`)

// span reads the dates in a report's file name.
func span(name string) (from, to string) {
	try := func(layout, a, b string) bool {
		x, err := time.Parse(layout, a)
		y, err2 := time.Parse(layout, b)
		if err != nil || err2 != nil || y.Before(x) {
			return false
		}
		from, to = x.Format("2006-01-02"), y.Format("2006-01-02")
		return true
	}
	if m := isoSpan.FindStringSubmatch(name); m != nil && try("2006 01 02", strings.Join(m[1:4], " "), strings.Join(m[4:7], " ")) {
		return
	}
	if m := otherSpan.FindStringSubmatch(name); m != nil {
		a, b := strings.Join(m[1:4], " "), strings.Join(m[4:7], " ")
		if !try("01 02 2006", a, b) {
			try("02 01 2006", a, b)
		}
	}
	return
}

// readJSON takes every object with a start and a length, however the file is laid out: Toggl has
// changed it over the years.
func readJSON(s string) ([]Entry, error) {
	d := json.NewDecoder(strings.NewReader(s))
	d.UseNumber()
	var v any
	if d.Decode(&v) != nil {
		return nil, errors.New("Terra Nova couldn't read it as a JSON file.")
	}
	var out []Entry
	var walk func(v any, proj, desc string)
	walk = func(v any, proj, desc string) {
		switch v := v.(type) {
		case []any:
			for _, x := range v {
				walk(x, proj, desc)
			}
		case map[string]any:
			str := func(names ...string) string {
				for _, n := range names {
					if s, ok := v[n].(string); ok && s != "" {
						return s
					}
				}
				return ""
			}
			num := func(n string) (float64, bool) {
				if x, ok := v[n].(json.Number); ok {
					f, err := x.Float64()
					return f, err == nil
				}
				return 0, false
			}
			if p := str("project_name", "project"); p != "" {
				proj = p
			}
			if d := str("description"); d != "" {
				desc = d
			}
			if start, err := time.Parse(time.RFC3339, str("start", "at_start", "start_time")); err == nil {
				secs, ok := num("seconds")
				if !ok {
					secs, ok = num("duration")
				}
				if !ok {
					secs, ok = num("dur")
					secs /= 1000
				}
				if !ok {
					if end, err := time.Parse(time.RFC3339, str("stop", "end", "end_time")); err == nil {
						secs, ok = end.Sub(start).Seconds(), true
					}
				}
				if ok && secs >= 1 && secs < 1e7 { // one still running counts down from below zero
					out = append(out, Entry{Start: start.Unix(), Secs: int(math.Round(secs)), Proj: proj, Desc: desc, Toggl: true})
				}
				return
			}
			for _, x := range v {
				walk(x, proj, desc)
			}
		}
	}
	walk(v, "", "")
	if out == nil {
		return nil, errors.New("There are no time entries in it. Toggl's Detailed report as CSV works too.")
	}
	return out, nil
}
