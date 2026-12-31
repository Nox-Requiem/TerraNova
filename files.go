package main

// Keeping things on disk so that nothing you wrote or worked is lost: a file is swapped in whole,
// and the first change of each day keeps a copy of the day before.

import (
	"encoding/json"
	"os"
	"path/filepath"
	"slices"
	"time"
)

const keepCopies = 30

func save(dir, name string, v any) error {
	b, err := json.Marshal(v)
	if err != nil {
		return err
	}
	return swapIn(filepath.Join(dir, name+".json"), b)
}

func swapIn(file string, b []byte) error {
	tmp := file + ".new"
	f, err := os.OpenFile(tmp, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600)
	if err != nil {
		return err
	}
	_, err = f.Write(b)
	if err == nil {
		err = f.Sync() // on the disk before the old one goes, also if the power fails
	}
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		return err
	}
	return os.Rename(tmp, file)
}

// saveKept is save, for what can't be made again.
func saveKept(dir, name string, v any) error {
	old := filepath.Join(dir, name+".json")
	copies := filepath.Join(dir, "backup")
	today := filepath.Join(copies, name+" "+time.Now().Format("2006-01-02")+".json")
	if _, err := os.Stat(today); os.IsNotExist(err) {
		if b, err := os.ReadFile(old); err == nil && os.MkdirAll(copies, 0o700) == nil && swapIn(today, b) == nil {
			if all := copiesOf(dir, name); len(all) > keepCopies {
				for _, f := range all[:len(all)-keepCopies] {
					os.Remove(f)
				}
			}
		}
	}
	return save(dir, name, v)
}

// copiesOf lists the kept copies, oldest first.
func copiesOf(dir, name string) []string {
	all, _ := filepath.Glob(filepath.Join(dir, "backup", name+" ????-??-??.json"))
	slices.Sort(all)
	return all
}

// load reads a file saved here. A damaged one is put aside and the newest good copy is used.
func load[T any](dir, name string) T {
	var v T
	file := filepath.Join(dir, name+".json")
	b, err := os.ReadFile(file)
	if err != nil && os.IsNotExist(err) {
		return v
	}
	if err == nil && json.Unmarshal(b, &v) == nil {
		return v
	}
	os.Rename(file, filepath.Join(dir, name+" damaged "+time.Now().Format("2006-01-02 150405")+".json"))
	all := copiesOf(dir, name)
	slices.Reverse(all)
	for _, f := range all {
		var w T
		if b, err := os.ReadFile(f); err == nil && json.Unmarshal(b, &w) == nil {
			return w
		}
	}
	var none T
	return none
}
