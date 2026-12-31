package main

// The sound when the sand has run out: three soft bells, made here.

import (
	"bytes"
	"encoding/binary"
	"math"
	"sync"
)

var chime = sync.OnceValue(func() []byte {
	const rate, secs = 44100, 5
	sound := make([]float64, rate*secs)
	bell := func(at, pitch, loud float64) {
		// a bell's overtones aren't neat multiples, and the high ones fade first
		for _, o := range [][3]float64{{1, 1, 1.5}, {2.0, .35, 1.0}, {2.76, .22, .7}, {5.4, .07, .35}} {
			for i := int(at * rate); i < len(sound); i++ {
				t := float64(i)/rate - at
				sound[i] += loud * o[1] * min(1, t/.006) * math.Exp(-t/o[2]) * math.Sin(2*math.Pi*pitch*o[0]*t)
			}
		}
	}
	bell(0, 523.25, .8)
	bell(.55, 659.26, .75)
	bell(1.1, 783.99, .85)
	var b bytes.Buffer
	b.WriteString("RIFF")
	binary.Write(&b, binary.LittleEndian, uint32(36+2*len(sound)))
	b.WriteString("WAVEfmt ")
	binary.Write(&b, binary.LittleEndian, []uint32{16, 1 | 1<<16, rate, rate * 2, 2 | 16<<16})
	b.WriteString("data")
	binary.Write(&b, binary.LittleEndian, uint32(2*len(sound)))
	for i, v := range sound {
		end := min(1, float64(len(sound)-i)/(rate/2)) // to silence, without a click
		binary.Write(&b, binary.LittleEndian, int16(9000*v*end))
	}
	return b.Bytes()
})
