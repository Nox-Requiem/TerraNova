# Building Terra Nova

Needs Go 1.27.5 or newer. The pages in `web/` are built into the program.

- `main.go` starting up, one copy at a time; `web.go` the window's side (a web server only this PC can reach) and the board, one JSON document with a number that goes up with every change; `files.go` saving, with a copy a day; `update.go` new versions; `win_windows.go` all that's asked of Windows
- `web/app.js` the board, `web/themes.js` the themes and the sky, `web/starts.js` the first lanes and the ready-made release lists

Not to be confused with Solarium, which had this name until 1.14.1 and still keeps its settings in `%AppData%\TerraNova`. So this one has a program (`TerraNovaBoard.exe`), a folder, a window title ("Terra Nova · Board"), a taskbar ID, a port (48001 and up) and an update key of its own. Keep them different.

    python tools/icofix.py terranova.ico          # after changing the icon
    python tools/winres.py terranova.ico 0.1.0    # after changing the icon or the version
    go build -trimpath -ldflags "-H windowsgui" -o TerraNovaBoard.exe .

The version is also `appVersion` in `main.go`. Test with `go test .`, and the pages with `test/board.js` and a whole update with `test/update.js` (Node.js with playwright-core; they use Edge).

A release tagged `vX.Y.Z`, not a pre-release, needs `TerraNovaBoard.exe`, and the two files that `go run ./tools/signrelease -key update.key -version X.Y.Z -out DIR TerraNovaBoard.exe` writes. A copy from the Microsoft Store (in a WindowsApps folder) never updates itself.
