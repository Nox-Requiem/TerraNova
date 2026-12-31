//go:build !windows

package main

// Only so Terra Nova can be built and tested away from Windows.

import (
	"fmt"
	"os"
)

const edgeClass = ""

func isOurs(_, _ string) bool                      { return false }
func openPage(address string) error                { fmt.Println("open", address); return nil }
func openWindow(address, _ string) error           { fmt.Println(address); return nil }
func showError(s string)                           { fmt.Fprintln(os.Stderr, s) }
func findWindow(func(string, string) bool) uintptr { return 0 }
func raise(uintptr)                                {}
func watchWindow(*Frames)                          {}
func isPage(string) func(string, string) bool      { return isOurs }
func flash(uintptr)                                {}
func play([]byte)                                  {}
func pickFile(_, _, _, _ string) string            { return "" }
func prepare()                                     {}
func refreshIcons()                                {}
