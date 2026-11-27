import { describe, expect, it } from 'vitest'
import { crc32, encodeWav, manifestFor, trimBounds, zip } from './recorder'

describe('recorder', () => {
  it('trims leading and trailing silence, keeping a little padding', () => {
    const s = new Float32Array(1000)
    for (let i = 400; i < 600; i++) s[i] = 0.5
    const [a, b] = trimBounds(s, 1000, 0.02, 10)
    expect(a).toBe(390)
    expect(b).toBe(610)
    expect(trimBounds(new Float32Array(100), 1000)).toEqual([0, 0])
  })

  it('writes a valid WAV header', () => {
    const w = encodeWav(new Float32Array([0, 0.5, -0.5]), 16000)
    const v = new DataView(w.buffer)
    expect(new TextDecoder().decode(w.slice(0, 4))).toBe('RIFF')
    expect(v.getUint32(24, true)).toBe(16000)
    expect(v.getUint32(40, true)).toBe(6)
    expect(w.length).toBe(50)
  })

  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })

  it('builds a zip whose directory lists every file', () => {
    const files = [
      { name: 'manifest.json', data: new TextEncoder().encode('{}') },
      { name: 'wu-s1-greet-01.wav', data: new Uint8Array([1, 2, 3]) },
    ]
    const z = zip(files)
    const v = new DataView(z.buffer)
    expect(v.getUint32(0, true)).toBe(0x04034b50)
    const end = z.length - 22
    expect(v.getUint32(end, true)).toBe(0x06054b50)
    expect(v.getUint16(end + 10, true)).toBe(2)
  })

  it('writes the manifest the app reads', () => {
    const m = manifestFor(['wu-s1-greet-01'], { speaker: 'A. Speaker', licence: 'CC BY 4.0', date: '2026-11-27' })
    expect(m.recordings['wu-s1-greet-01']).toEqual({ file: 'wu-s1-greet-01.wav', speaker: 'A. Speaker', licence: 'CC BY 4.0', date: '2026-11-27' })
  })
})
