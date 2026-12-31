package main

// Updates. Each release on GitHub carries TerraNovaBoard-update.json (its version and the SHA-256 of the
// program) and TerraNovaBoard-update.json.sig, signed with the project's private update key (tools/signrelease).
// Terra Nova only installs what that key signed. A fork puts its own project name and public key here.
//
// A new version is downloaded beside this one and checked. It takes over when Terra Nova is next opened, or
// straight away with "Restart now": this program is renamed to TerraNovaBoard.exe.old (Windows allows that while
// it runs), and the new one takes its name and starts. If its window doesn't open, the old one is put back.

import (
	"context"
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

const (
	updateKey    = "9vGXngVdfhxmAFzT3mDA/A1GE6zvjqepAprHZo/qEWU="
	updateAsset  = "TerraNovaBoard.exe"
	updateList   = "TerraNovaBoard-update.json"
	updateMaxExe = 200 << 20
)

// project is where releases are. Never AuroraDizon/TerraNova: that belongs to Terra Nova, which was called
// Terra Nova until its version 1.14.1.
const project = "Nox-Requiem/TerraNova"

var releasesAPI = "https://api.github.com"

type update struct {
	Version string `json:"version"`
	Page    string `json:"page"`
	Easy    bool   `json:"easy"`            // can be installed from here
	Stage   string `json:"stage,omitempty"` // getting, ready, or error
	Percent int    `json:"percent"`
	Err     string `json:"error,omitempty"`
	exe     string
	list    string
	sig     string
	sum     string
}

// fromStore says whether this copy came from the Microsoft Store, which updates it by itself. The Store
// doesn't allow another way.
func fromStore(exe string) bool { return strings.Contains(strings.ToLower(exe), `\windowsapps\`) }

// newer compares versions like 1.2.10.
func newer(a, b string) bool {
	parts := func(s string) [3]int {
		var out [3]int
		for i, p := range strings.SplitN(strings.TrimPrefix(s, "v"), ".", 3) {
			n, err := strconv.Atoi(p)
			if err != nil {
				return [3]int{-1}
			}
			out[i] = n
		}
		return out
	}
	x, y := parts(a), parts(b)
	for i := range x {
		if x[i] != y[i] {
			return x[i] > y[i]
		}
	}
	return false
}

var errNothingThere = errors.New("The update isn't on GitHub any more.")

func fetch(ctx context.Context, url string) (*http.Response, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "TerraNovaBoard/"+appVersion)
	r, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, errors.New("GitHub couldn't be reached.")
	}
	if r.StatusCode == 404 {
		r.Body.Close()
		return nil, errNothingThere
	}
	if r.StatusCode != 200 {
		r.Body.Close()
		return nil, fmt.Errorf("GitHub answered %d.", r.StatusCode)
	}
	return r, nil
}

func fetchSmall(url string) ([]byte, error) {
	ctx, stop := context.WithTimeout(context.Background(), 20*time.Second)
	defer stop()
	r, err := fetch(ctx, url)
	if err != nil {
		return nil, err
	}
	defer r.Body.Close()
	return io.ReadAll(io.LimitReader(r.Body, 1<<20))
}

// watchUpdates looks for a new version when Terra Nova is opened, and twice a day while it stays open.
func (a *App) watchUpdates() {
	time.Sleep(3 * time.Second)
	for {
		if s := a.settings(); s.Checks {
			if a.lookForUpdate() == nil && s.Auto {
				a.startUpdate(false)
			}
		}
		time.Sleep(12 * time.Hour)
	}
}

func (a *App) lookForUpdate() error {
	if a.store {
		return errors.New("This copy comes from the Microsoft Store, which updates it by itself.")
	}
	b, err := fetchSmall(releasesAPI + "/repos/" + project + "/releases/latest")
	if err == errNothingThere {
		return nil // nothing released yet
	}
	if err != nil {
		return err
	}
	var rel struct {
		Tag    string `json:"tag_name"`
		Page   string `json:"html_url"`
		Assets []struct {
			Name string `json:"name"`
			URL  string `json:"browser_download_url"`
		} `json:"assets"`
	}
	if json.Unmarshal(b, &rel) != nil || !newer(rel.Tag, appVersion) {
		return nil
	}
	u := &update{Version: strings.TrimPrefix(rel.Tag, "v"), Page: rel.Page}
	for _, x := range rel.Assets {
		if !strings.HasPrefix(x.URL, "https://github.com/"+project+"/releases/download/") && releasesAPI == "https://api.github.com" {
			continue
		}
		switch x.Name {
		case updateAsset:
			u.exe = x.URL
		case updateList:
			u.list = x.URL
		case updateList + ".sig":
			u.sig = x.URL
		}
	}
	if u.list == "" {
		return nil // not a release of this program
	}
	u.Easy = u.exe != "" && u.sig != ""
	a.mu.Lock()
	if a.update == nil || a.update.Stage == "" || a.update.Stage == "error" || a.update.Stage == "ready" && newer(u.Version, a.update.Version) {
		a.update = u
	}
	a.mu.Unlock()
	a.changed()
	return nil
}

// checkList reads the release's signed list and gives the program's SHA-256.
func checkList(list, sig []byte, key, version string) (string, error) {
	pub, err := base64.StdEncoding.DecodeString(key)
	s, err2 := base64.StdEncoding.DecodeString(strings.TrimSpace(string(sig)))
	if err != nil || err2 != nil || len(pub) != ed25519.PublicKeySize || !ed25519.Verify(pub, list, s) {
		return "", errors.New("The update's signature doesn't match, so it wasn't installed.")
	}
	var m struct {
		App, Version string
		Files        map[string]string
	}
	if json.Unmarshal(list, &m) != nil || m.App != "terranovaboard" || m.Version != version || !newer(m.Version, appVersion) || m.Files[updateAsset] == "" {
		return "", errors.New("The update's list doesn't match this release, so it wasn't installed.")
	}
	return m.Files[updateAsset], nil
}

func ownPath() (string, error) {
	exe, err := os.Executable()
	if err != nil {
		return "", err
	}
	if e, err := filepath.EvalSymlinks(exe); err == nil {
		exe = e
	}
	return exe, nil
}

// startUpdate gets the new version. It takes over at once if that's asked for, or else the next time.
func (a *App) startUpdate(now bool) error {
	a.mu.Lock()
	defer a.mu.Unlock()
	u := a.update
	if u == nil || !u.Easy {
		return errors.New("There's no update to install.")
	}
	switch u.Stage {
	case "getting":
		return nil
	case "ready":
		if now {
			a.swapTo(u.Version)
		}
		return nil
	}
	u.Stage, u.Err, u.Percent = "getting", "", 0
	go func() {
		err := a.getUpdate(u, updateKey)
		if err == nil && !now {
			err = save(a.dir, waitingFile, waiting{u.Version, u.sum})
		}
		a.mu.Lock()
		if u.Stage = "ready"; err != nil {
			u.Stage, u.Err = "error", err.Error()
		} else if now {
			a.swapTo(u.Version)
		}
		a.mu.Unlock()
		a.changed()
	}()
	go a.changed()
	return nil
}

func (a *App) swapTo(version string) {
	os.Remove(filepath.Join(a.dir, waitingFile+".json"))
	select {
	case a.swap <- version:
	default:
	}
}

const waitingFile = "update-waiting"

// waiting is a version that was downloaded and checked, and takes over when Terra Nova is next opened.
type waiting struct{ Version, Sum string }

// takeWaiting puts such a version in place. It's true when that one now runs instead of this one.
func takeWaiting(dir, exe string, args []string) bool {
	w := load[waiting](dir, waitingFile)
	if w.Version == "" {
		return false
	}
	os.Remove(filepath.Join(dir, waitingFile+".json")) // one try only
	b, err := os.ReadFile(exe + ".new")
	if sum := sha256.Sum256(b); err != nil || hex.EncodeToString(sum[:]) != w.Sum || !newer(w.Version, appVersion) {
		os.Remove(exe + ".new")
		return false
	}
	ok := filepath.Join(dir, "update-ok")
	defer os.Remove(ok)
	return takeOver(exe, ok, append(args, "-updated", ok), 60*time.Second) == nil
}

// getUpdate downloads the new program beside this one, and checks it.
func (a *App) getUpdate(u *update, key string) error {
	list, err := fetchSmall(u.list)
	if err != nil {
		return err
	}
	sig, err := fetchSmall(u.sig)
	if err != nil {
		return err
	}
	want, err := checkList(list, sig, key, u.Version)
	if err != nil {
		return err
	}
	u.sum = want
	exe, err := ownPath()
	if err != nil {
		return err
	}
	f, err := os.OpenFile(exe+".new", os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0o755)
	if err != nil {
		return errors.New("Terra Nova can't change the folder it's in (" + filepath.Dir(exe) + "). Move Terra Nova to a folder of your own, or get the update from its page.")
	}
	ctx, stop := context.WithTimeout(context.Background(), 30*time.Minute)
	defer stop()
	r, err := fetch(ctx, u.exe)
	if err == nil {
		h, got, last := sha256.New(), int64(0), -1
		_, err = io.Copy(io.MultiWriter(f, h), &counted{io.LimitReader(r.Body, updateMaxExe), func(n int64) {
			got += n
			if p := int(got * 100 / max(r.ContentLength, 1)); r.ContentLength > 0 && p != last {
				last = p
				a.mu.Lock()
				u.Percent = p
				a.mu.Unlock()
				a.changed()
			}
		}})
		r.Body.Close()
		if err != nil {
			err = errors.New("The download stopped part way. Try again.")
		} else if hex.EncodeToString(h.Sum(nil)) != want {
			err = errors.New("The downloaded file isn't the one that was signed, so it wasn't installed.")
		}
	}
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		os.Remove(exe + ".new")
	}
	return err
}

// takeOver puts the new program in place and starts it. It runs when the windows are closed and the
// port is free. ok is the file the new one writes once its window is open.
func takeOver(exe, ok string, args []string, wait time.Duration) error {
	old := exe + ".old"
	os.Remove(ok)
	os.Remove(old)
	if err := os.Rename(exe, old); err != nil {
		return err
	}
	if err := os.Rename(exe+".new", exe); err != nil {
		os.Rename(old, exe)
		return err
	}
	c := exec.Command(exe, args...)
	err := c.Start()
	if err == nil {
		gone := make(chan bool)
		go func() { c.Wait(); close(gone) }()
		end := time.After(wait)
		for err == nil {
			select {
			case <-gone:
				err = errors.New("it closed again")
			case <-end:
				c.Process.Kill()
				<-gone
				err = errors.New("its window didn't open")
			case <-time.After(300 * time.Millisecond):
				if _, e := os.Stat(ok); e == nil {
					return nil
				}
			}
		}
	}
	os.Remove(exe + ".failed")
	os.Rename(exe, exe+".failed")
	os.Rename(old, exe)
	return err
}

// counted tells how much has been read so far.
type counted struct {
	io.Reader
	tell func(n int64)
}

func (c *counted) Read(b []byte) (int, error) {
	n, err := c.Reader.Read(b)
	c.tell(int64(n))
	return n, err
}
