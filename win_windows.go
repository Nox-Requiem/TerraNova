package main

// Everything Terra Nova asks of Windows itself: its window, its taskbar button, and opening a web page.

import (
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sync"
	"syscall"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	user32  = windows.NewLazySystemDLL("user32.dll")
	shell32 = windows.NewLazySystemDLL("shell32.dll")

	pEnumWindows    = user32.NewProc("EnumWindows")
	pIsVisible      = user32.NewProc("IsWindowVisible")
	pGetClassName   = user32.NewProc("GetClassNameW")
	pGetWindowText  = user32.NewProc("GetWindowTextW")
	pIsIconic       = user32.NewProc("IsIconic")
	pIsZoomed       = user32.NewProc("IsZoomed")
	pShowWindow     = user32.NewProc("ShowWindow")
	pSetForeground  = user32.NewProc("SetForegroundWindow")
	pSendMessage    = user32.NewProc("SendMessageTimeoutW")
	pPostMessage    = user32.NewProc("PostMessageW")
	pLoadImage      = user32.NewProc("LoadImageW")
	pGetDpi         = user32.NewProc("GetDpiForWindow")
	pSendInput      = user32.NewProc("SendInput")
	pGetWindowRect  = user32.NewProc("GetWindowRect")
	pSetWindowPos   = user32.NewProc("SetWindowPos")
	pMonitorAt      = user32.NewProc("MonitorFromRect")
	pMonitorOf      = user32.NewProc("MonitorFromWindow")
	pMonitorInfo    = user32.NewProc("GetMonitorInfoW")
	pGetWindowLong  = user32.NewProc("GetWindowLongW")
	pFlash          = user32.NewProc("FlashWindowEx")
	pGetOpenFile    = windows.NewLazySystemDLL("comdlg32.dll").NewProc("GetOpenFileNameW")
	pPlaySound      = windows.NewLazySystemDLL("winmm.dll").NewProc("PlaySoundW")
	pDpiAware       = user32.NewProc("SetProcessDpiAwarenessContext")
	pChangeNotify   = shell32.NewProc("SHChangeNotify")
	pPropertyStore  = shell32.NewProc("SHGetPropertyStoreForWindow")
	pCoInitializeEx = windows.NewLazySystemDLL("ole32.dll").NewProc("CoInitializeEx")
)

const (
	edgeClass = "Chrome_WidgetWin_1"
	taskbarID = "TerraNovaBoard.Desktop"
)

// Its window is found by its title. The launcher that had this name until its version 1.14.1 takes windows
// called just "Terra Nova" for its own, so this title must stay longer than that.
func isOurs(class, title string) bool { return pageOf(class, title) != "" }

func pageOf(class, title string) string {
	for id, t := range titles {
		if class == edgeClass && title == t {
			return id
		}
	}
	return ""
}

func isPage(id string) func(class, title string) bool {
	return func(class, title string) bool { return pageOf(class, title) == id }
}

// openPage hands a web address to the default browser.
func openPage(address string) error {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	pCoInitializeEx.Call(0, 2)
	verb, _ := windows.UTF16PtrFromString("open")
	page, err := windows.UTF16PtrFromString(address)
	if err != nil {
		return err
	}
	return windows.ShellExecute(0, verb, page, nil, nil, windows.SW_SHOWNORMAL)
}

// openWindow uses Edge (or Chrome) without its toolbars, with a profile of its own.
func openWindow(address, profile string) error {
	for _, base := range []string{os.Getenv("ProgramFiles(x86)"), os.Getenv("ProgramFiles"), os.Getenv("LOCALAPPDATA")} {
		for _, rel := range []string{`Microsoft\Edge\Application\msedge.exe`, `Google\Chrome\Application\chrome.exe`} {
			p := filepath.Join(base, rel)
			if _, err := os.Stat(p); base == "" || err != nil {
				continue
			}
			cmd := exec.Command(p, "--app="+address, "--user-data-dir="+profile, "--no-first-run", "--no-default-browser-check",
				"--disable-sync", "--autoplay-policy=no-user-gesture-required", "--disable-extensions", "--disable-default-apps", "--no-pings", "--disable-breakpad", "--disable-component-update", "--disable-background-networking", "--disable-domain-reliability", "--disable-component-extensions-with-background-pages", "--disable-background-mode",
				"--disable-features=SpareRendererForSitePerProcess,MediaRouter,Translate,OptimizationHints,AutofillServerCommunication,msEdgeShopping,msUndersideButton,EdgeCollections,msEdgeSidebarV2")
			if cmd.Start() == nil {
				go cmd.Wait()
				return nil
			}
		}
	}
	return errors.New("no browser")
}

func showError(msg string) {
	m, _ := windows.UTF16PtrFromString(msg)
	t, _ := windows.UTF16PtrFromString("Terra Nova")
	windows.MessageBox(0, m, t, windows.MB_ICONERROR)
}

// One shared callback: Windows only allows a program so many of them.
var (
	enumMu    sync.Mutex
	enumVisit func(uintptr)
	enumCB    = syscall.NewCallback(func(h, _ uintptr) uintptr { enumVisit(h); return 1 })
)

func describe(h uintptr) (class, title string) {
	b := make([]uint16, 512)
	pGetClassName.Call(h, uintptr(unsafe.Pointer(&b[0])), 256)
	class = windows.UTF16ToString(b)
	n, _, _ := pGetWindowText.Call(h, uintptr(unsafe.Pointer(&b[0])), 512)
	return class, windows.UTF16ToString(b[:n])
}

func eachWindow(want func(class, title string) bool, fn func(hwnd uintptr)) {
	enumMu.Lock()
	defer enumMu.Unlock()
	enumVisit = func(h uintptr) {
		if v, _, _ := pIsVisible.Call(h); v != 0 && want(describe(h)) {
			fn(h)
		}
	}
	pEnumWindows.Call(enumCB, 0)
}

// findWindow gives the frontmost visible window that fits, or 0.
func findWindow(want func(class, title string) bool) (found uintptr) {
	eachWindow(want, func(h uintptr) {
		if found == 0 {
			found = h
		}
	})
	return
}

// raise brings a window to the front. Windows only lets the program that had the last input do
// that, and the click went to Edge, so Terra Nova first sends a mouse movement of nothing.
func raise(h uintptr) {
	if r, _, _ := pIsIconic.Call(h); r != 0 {
		pShowWindow.Call(h, 9) // SW_RESTORE
	}
	var nothing [40]byte // INPUT, all zero: a mouse event that doesn't move or press anything
	pSendInput.Call(1, uintptr(unsafe.Pointer(&nothing[0])), unsafe.Sizeof(nothing))
	pSetForeground.Call(h)
}

type guid struct {
	a    uint32
	b, c uint16
	d    [8]byte
}
type propKey struct {
	set guid
	id  uint32
}
type propVariant struct {
	vt         uint16
	r1, r2, r3 uint16
	val, pad   uintptr
}

var (
	iidPropertyStore = guid{0x886d8eeb, 0x8cf2, 0x4446, [8]byte{0x8d, 0x02, 0xcd, 0xba, 0x1d, 0xbd, 0xcf, 0x99}}
	fmtAppUserModel  = guid{0x9F4C2855, 0x9F79, 0x4B39, [8]byte{0xA8, 0xD0, 0xE1, 0xD4, 0x2D, 0xE1, 0xD5, 0xF3}}
)

// watchWindow gives the windows their own taskbar button and icon (Windows would count them as Edge otherwise),
// puts them where they were last time, and keeps them on top of other apps if asked.
func watchWindow(fr *Frames) {
	exe, err := os.Executable()
	if err != nil {
		return
	}
	go func() {
		runtime.LockOSThread()
		pCoInitializeEx.Call(0, 2)
		done, at := map[uintptr]bool{}, map[uintptr]*placed{}
		for i := 0; ; i++ {
			eachWindow(isOurs, func(h uintptr) {
				id := pageOf(describe(h))
				if at[h] == nil || at[h].id != id {
					at[h] = &placed{id: id}
				}
				at[h].hold(h, fr)
				giveIcon(h, !done[h], i%20 == 0)
				if !done[h] && tag(h, exe) {
					done[h] = true
				}
			})
			time.Sleep(250 * time.Millisecond)
		}
	}()
}

type placed struct {
	id    string
	times int
	want  Frame
	last  Frame
}

func (x *placed) hold(h uintptr, fr *Frames) {
	style, _, _ := pGetWindowLong.Call(h, ^uintptr(19)) // GWL_EXSTYLE
	if on := fr.pin(x.id); on != (style&8 != 0) {
		layer := ^uintptr(1) // HWND_NOTOPMOST
		if on {
			layer = ^uintptr(0) // HWND_TOPMOST
		}
		pSetWindowPos.Call(h, layer, 0, 0, 0, 0, 0x1|0x2|0x10)
	}
	small, _, _ := pIsIconic.Call(h)
	big, _, _ := pIsZoomed.Call(h)
	now, ok := rectOf(h)
	if small != 0 || !ok {
		return
	}
	saved := fr.where(x.id)
	if x.times > 3 && (big != 0) != saved.Big {
		saved.Big = big != 0
		fr.moved(x.id, saved)
	}
	if big != 0 {
		return
	}
	x.times++
	switch {
	case x.times == 1:
		if x.want = saved; !inView(x.want) {
			if x.want, ok = first(h, x.id); !ok {
				x.times = 9
				return
			}
		}
		moveTo(h, x.want)
	case x.times == 2: // moving to a screen with another scale makes the browser resize itself: once more
		x.want.Big = false
		if now != x.want {
			moveTo(h, x.want)
		}
		if saved.Big {
			pShowWindow.Call(h, 3) // SW_MAXIMIZE
			x.times = 4
		}
	case x.times > 3 && now == x.last && now != saved: // it has come to rest
		fr.moved(x.id, now)
	}
	x.last = now
}

var icons = map[int]uintptr{} // by size; only watchWindow uses it

// giveIcon puts Terra Nova's own icon on its window and taskbar button. The browser would show the
// one it remembers for the page, which can be an older one, and may put that back later. When the
// window doesn't say which icon it has, it's only set again if unsure is true.
func giveIcon(h uintptr, first, unsure bool) {
	const getIcon, setIcon = 0x7F, 0x80
	dpi := 96
	if pGetDpi.Find() == nil {
		if d, _, _ := pGetDpi.Call(h); d != 0 {
			dpi = int(d)
		}
	}
	for which, size := range []int{16, 32} { // the small one, then the big one
		size = size * dpi / 96
		icon := icons[size]
		if icon == 0 {
			var self windows.Handle
			windows.GetModuleHandleEx(0, nil, &self)
			icon, _, _ = pLoadImage.Call(uintptr(self), 1, 1, uintptr(size), uintptr(size), 0)
			if icon == 0 {
				return
			}
			icons[size] = icon
		}
		var now uintptr
		ok, _, _ := pSendMessage.Call(h, getIcon, uintptr(which), 0, 0, 200, uintptr(unsafe.Pointer(&now)))
		if first || ok == 0 && unsure || ok != 0 && uint32(now) != uint32(icon) {
			pPostMessage.Call(h, setIcon, uintptr(which), icon)
		}
	}
}

func tag(h uintptr, exe string) bool {
	var obj *struct{ vtbl *[8]uintptr }
	if r, _, _ := pPropertyStore.Call(h, uintptr(unsafe.Pointer(&iidPropertyStore)), uintptr(unsafe.Pointer(&obj))); r != 0 || obj == nil {
		return false
	}
	vt, self := obj.vtbl, uintptr(unsafe.Pointer(obj))
	defer syscall.SyscallN(vt[2], self) // Release
	set := func(id uint32, s string) {
		p, _ := windows.UTF16PtrFromString(s)
		k, v := propKey{fmtAppUserModel, id}, propVariant{vt: 31, val: uintptr(unsafe.Pointer(p))}
		syscall.SyscallN(vt[6], self, uintptr(unsafe.Pointer(&k)), uintptr(unsafe.Pointer(&v)))
		runtime.KeepAlive(p)
	}
	set(2, `"`+exe+`"`) // the name, command and icon first: Windows reads them when the ID changes
	set(4, "Terra Nova")
	set(3, exe+",0")
	set(5, taskbarID)
	return true
}

func prepare() { // sizes in real pixels, on every screen
	if pDpiAware.Find() == nil {
		pDpiAware.Call(^uintptr(3)) // PER_MONITOR_AWARE_V2
	}
}

type winRect struct{ left, top, right, bottom int32 }

func rectOf(h uintptr) (Frame, bool) {
	var r winRect
	ok, _, _ := pGetWindowRect.Call(h, uintptr(unsafe.Pointer(&r)))
	return Frame{X: int(r.left), Y: int(r.top), W: int(r.right - r.left), H: int(r.bottom - r.top)}, ok != 0
}

func moveTo(h uintptr, f Frame) {
	pSetWindowPos.Call(h, 0, uintptr(f.X), uintptr(f.Y), uintptr(f.W), uintptr(f.H), 0x4|0x10) // same layer, not the keyboard
}

// inView says whether the window's top edge, to drag it by, is on a screen that's there.
func inView(f Frame) bool {
	r := winRect{int32(f.X + f.W/4), int32(f.Y + 4), int32(f.X + f.W*3/4), int32(f.Y + 24)}
	m, _, _ := pMonitorAt.Call(uintptr(unsafe.Pointer(&r)), 0)
	return m != 0 && f.W > 100 && f.H > 100
}

// first gives a window its size when it hasn't been opened before, in the middle of its screen.
func first(h uintptr, id string) (Frame, bool) {
	size := firstSize[id]
	m, _, _ := pMonitorOf.Call(h, 2)
	info := struct {
		size           uint32
		monitor, inner winRect
		flags          uint32
	}{size: 40}
	if r, _, _ := pMonitorInfo.Call(m, uintptr(unsafe.Pointer(&info))); r == 0 {
		return Frame{}, false
	}
	dpi := 96
	if pGetDpi.Find() == nil {
		if d, _, _ := pGetDpi.Call(h); d != 0 {
			dpi = int(d)
		}
	}
	in := info.inner
	w, t := min(size[0]*dpi/96, int(in.right-in.left)), min(size[1]*dpi/96, int(in.bottom-in.top))
	return Frame{X: int(in.left) + (int(in.right-in.left)-w)/2, Y: int(in.top) + (int(in.bottom-in.top)-t)/2, W: w, H: t}, true
}

// refreshIcons asks Windows to forget the icon it remembers, so that shortcuts show the one in this version.
func refreshIcons() { pChangeNotify.Call(0x08000000, 0, 0, 0) }

// flash asks for attention on the taskbar, without taking the keyboard from what's being typed in.
func flash(h uintptr) {
	info := struct {
		size           uint32
		hwnd           uintptr
		flags, n, wait uint32
	}{hwnd: h, flags: 3 | 12, n: 5} // caption and taskbar, until it's looked at
	info.size = uint32(unsafe.Sizeof(info))
	pFlash.Call(uintptr(unsafe.Pointer(&info)))
}

func play(wav []byte) {
	pPlaySound.Call(uintptr(unsafe.Pointer(&wav[0])), 0, 0x4|0x1|0x2) // from memory (which must stay), meanwhile, no beep instead
}

type openFileName struct {
	size            uint32
	owner, instance uintptr
	filter          *uint16
	custom          *uint16
	maxCustom       uint32
	filterIndex     uint32
	file            *uint16
	maxFile         uint32
	fileTitle       *uint16
	maxFileTitle    uint32
	initialDir      *uint16
	title           *uint16
	flags           uint32
	offset, ext     uint16
	defExt          *uint16
	custData, hook  uintptr
	template        *uint16
	reserved1       uintptr
	reserved2       uint32
	flagsEx         uint32
}

// pickFile lets a file be chosen, starting where the one from now is. The filter is what Windows shows
// ("Programs (*.exe)") and means ("*.exe").
func pickFile(title, now, shown, pattern string) string {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	pCoInitializeEx.Call(0, 2)
	buf := make([]uint16, 4096)
	t, _ := windows.UTF16PtrFromString(title)
	filter := append(windows.StringToUTF16(shown), windows.StringToUTF16(pattern)...)
	filter = append(filter, 0)
	o := openFileName{file: &buf[0], maxFile: uint32(len(buf)), title: t, filter: &filter[0], flags: 0x1000 | 0x800 | 0x8 | 0x4 | 0x80000} // must exist, keep folder, no read-only box
	dir := filepath.Dir(now)
	if i, err := os.Stat(dir); now == "" || err != nil || !i.IsDir() {
		dir, _ = windows.KnownFolderPath(windows.FOLDERID_Downloads, 0)
	}
	o.initialDir, _ = windows.UTF16PtrFromString(dir)
	o.owner = findWindow(isPage("main"))
	o.size = uint32(unsafe.Sizeof(o))
	if r, _, _ := pGetOpenFile.Call(uintptr(unsafe.Pointer(&o))); r == 0 {
		return ""
	}
	return windows.UTF16ToString(buf)
}
