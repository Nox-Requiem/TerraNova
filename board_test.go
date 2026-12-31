package main

import (
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func post(a *App, what, body string) (int, map[string]any) {
	r := httptest.NewRequest("POST", a.origin()+"/api/"+what, strings.NewReader(body))
	r.Header.Set("Origin", a.origin())
	r.AddCookie(&http.Cookie{Name: a.cookie(), Value: a.token})
	w := httptest.NewRecorder()
	a.ServeHTTP(w, r)
	var m map[string]any
	json.Unmarshal(w.Body.Bytes(), &m)
	return w.Code, m
}

func TestBoard(t *testing.T) {
	d := t.TempDir()
	a := newApp(d)
	if code, m := post(a, "board?rev=0", `{"projects":[1]}`); code != 200 || m["rev"] != 1.0 {
		t.Fatal(code, m)
	}
	if code, _ := post(a, "board?rev=0", `{"projects":[2]}`); code != 409 {
		t.Error("an old window wrote over a newer board", code)
	}
	for _, bad := range []string{"", "null", "[1]", "{"} {
		if code, _ := post(a, "board?rev=1", bad); code != 400 {
			t.Error("took", bad, code)
		}
	}
	if b := newApp(d); b.board.Rev != 1 || string(b.board.Doc) != `{"projects":[1]}` {
		t.Error("not kept", b.board)
	}
	// a damaged file is put aside, and yesterday's copy is used
	os.MkdirAll(filepath.Join(d, "backup"), 0o700)
	os.WriteFile(filepath.Join(d, "backup", "board 2026-01-01.json"), []byte(`{"rev":7,"doc":{"a":1}}`), 0o600)
	os.WriteFile(filepath.Join(d, "board.json"), []byte(`{"rev":`), 0o600)
	if b := newApp(d); b.board.Rev != 7 {
		t.Error("the copy wasn't used", b.board)
	}
}

func TestDoor(t *testing.T) {
	a := newApp(t.TempDir())
	try := func(host, origin, cookie string) int {
		r := httptest.NewRequest("POST", "http://"+host+"/api/settings?auto=0", nil)
		r.Header.Set("Origin", origin)
		r.AddCookie(&http.Cookie{Name: a.cookie(), Value: cookie})
		w := httptest.NewRecorder()
		a.ServeHTTP(w, r)
		return w.Code
	}
	if c := try("127.0.0.1:0", a.origin(), "wrong"); c != 401 {
		t.Error("wrong key", c)
	}
	if c := try("127.0.0.1:0", "http://127.0.0.1:9", a.token); c != 403 {
		t.Error("another page", c)
	}
	if c := try("evil.example", a.origin(), a.token); c != 403 {
		t.Error("another name", c)
	}
	if c := try("127.0.0.1:0", a.origin(), a.token); c != 200 || a.settings().Auto {
		t.Error("our own window", c)
	}
	for _, u := range []string{"file:///C:/x.exe", "javascript:1", "calc.exe", "https://a:b@c.d/", `\\pc\share`} {
		if c, _ := post(a, "open?url="+strings.NewReplacer(":", "%3A", "/", "%2F", `\`, "%5C", "@", "%40").Replace(u), ""); c != 400 {
			t.Error("opened", u, c)
		}
	}
}

func TestUpdate(t *testing.T) {
	pub, priv, _ := ed25519.GenerateKey(nil)
	exe := []byte("a new Terra Nova")
	sum := sha256.Sum256(exe)
	app := "terranovaboard"
	var s *httptest.Server
	list := func() []byte {
		b, _ := json.Marshal(map[string]any{"app": app, "version": "99.0.0", "files": map[string]string{updateAsset: hex.EncodeToString(sum[:])}})
		return b
	}
	s = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch filepath.Base(r.URL.Path) {
		case "latest":
			fmt.Fprintf(w, `{"tag_name":"v99.0.0","html_url":"x","assets":[{"name":%q,"browser_download_url":"%[4]s/exe"},{"name":%[2]q,"browser_download_url":"%[4]s/list"},{"name":%[3]q,"browser_download_url":"%[4]s/sig"}]}`, updateAsset, updateList, updateList+".sig", s.URL)
		case "exe":
			w.Write(exe)
		case "list":
			w.Write(list())
		case "sig":
			fmt.Fprint(w, base64.StdEncoding.EncodeToString(ed25519.Sign(priv, list())))
		}
	}))
	defer s.Close()
	releasesAPI = s.URL
	defer func() { releasesAPI = "https://api.github.com" }()
	a := newApp(t.TempDir())
	if err := a.lookForUpdate(); err != nil || a.update == nil || !a.update.Easy {
		t.Fatal(err, a.update)
	}
	own, _ := ownPath()
	defer os.Remove(own + ".new")
	key := base64.StdEncoding.EncodeToString(pub)
	if a.getUpdate(a.update, updateKey) == nil {
		t.Error("took an update signed with another key")
	}
	if err := a.getUpdate(a.update, key); err != nil {
		t.Fatal(err)
	}
	app = "terranova"
	if a.getUpdate(a.update, key) == nil {
		t.Error("took Solarium for a Terra Nova")
	}
	app = "terranovaboard"
	exe = []byte("something else")
	if a.getUpdate(a.update, key) == nil {
		t.Error("took a changed program")
	}
	// one that was changed while it waited isn't started
	os.WriteFile(own+".new", []byte("changed"), 0o755)
	save(a.dir, waitingFile, waiting{"99.0.0", hex.EncodeToString(sum[:])})
	if takeWaiting(a.dir, own, nil) {
		t.Error("started a changed program")
	}
	a.store = true
	if a.lookForUpdate() == nil {
		t.Error("a copy from the Store looked for itself")
	}
}
