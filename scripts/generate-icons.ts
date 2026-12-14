/**
 * Rasterises the app icon (speech bubble with </>) into PNGs without any
 * image library: pixels are computed with simple signed-distance shapes and
 * encoded with node:zlib. Run: npx tsx scripts/generate-icons.ts
 */
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT } from './lib'

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc32 = (buf: Buffer) => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}
function png(size: number, px: (x: number, y: number) => [number, number, number, number]) {
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = px(x, y)
      const o = y * (size * 4 + 1) + 1 + x * 4
      raw[o] = r
      raw[o + 1] = g
      raw[o + 2] = b
      raw[o + 3] = a
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

const roundRect = (x: number, y: number, x0: number, y0: number, x1: number, y1: number, r: number) => {
  const cx = Math.max(x0 + r, Math.min(x, x1 - r))
  const cy = Math.max(y0 + r, Math.min(y, y1 - r))
  return Math.hypot(x - cx, y - cy) <= r && x >= x0 && x <= x1 && y >= y0 && y <= y1
}
const segDist = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => {
  const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)))
  return Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay)))
}
const strokes: Array<[number, number, number, number]> = [
  [190, 210, 140, 255], [140, 255, 190, 300], [322, 210, 372, 255], [372, 255, 322, 300], [282, 196, 230, 314],
]

function icon(size: number, maskable: boolean) {
  const s = 512 / size
  return png(size, (px, py) => {
    // 2x2 supersampling
    let acc = [0, 0, 0, 0]
    for (const [ox, oy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
      let x = (px + ox) * s
      let y = (py + oy) * s
      if (maskable) {
        x = 256 + (x - 256) / 0.8
        y = 256 + (y - 256) / 0.8
      }
      let c: [number, number, number, number] = [0, 0, 0, 0]
      if (maskable || roundRect(x, y, 0, 0, 512, 512, 112)) c = [11, 17, 32, 255]
      const inBubble = roundRect(x, y, 56, 140, 456, 370, 40) || (y >= 360 && y <= 436 && x >= 144 && x <= 230 && x - 144 <= ((436 - y) / 76) * 86 + 0)
      if (inBubble) {
        const t = Math.max(0, Math.min(1, (x + y) / 1024))
        c = [Math.round(56 + (167 - 56) * t), Math.round(189 + (139 - 189) * t), Math.round(248 + (250 - 248) * t), 255]
        if (strokes.some(([ax, ay, bx, by]) => segDist(x, y, ax, ay, bx, by) <= 13)) c = [11, 17, 32, 255]
      }
      acc = acc.map((v, i) => v + c[i] / 4)
    }
    return acc.map((v) => Math.round(v)) as [number, number, number, number]
  })
}

const dir = join(ROOT, 'public/assets/icons')
writeFileSync(join(dir, 'icon-192.png'), icon(192, false))
writeFileSync(join(dir, 'icon-512.png'), icon(512, false))
writeFileSync(join(dir, 'icon-maskable-512.png'), icon(512, true))
writeFileSync(join(dir, 'apple-touch-icon.png'), icon(180, true))
console.log('icons written to public/assets/icons')
