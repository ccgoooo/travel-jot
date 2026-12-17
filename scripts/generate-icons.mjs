import sharp from 'sharp'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const publicDir = join(process.cwd(), 'public')
await mkdir(publicDir, { recursive: true })

const mark = `
  <g>
    <circle cx="392" cy="132" r="42" fill="#F4B942"/>
    <path d="M268 108c-65 0-118 51-118 115 0 86 118 187 118 187s118-101 118-187c0-64-53-115-118-115Z" fill="#F56B4A"/>
    <circle cx="268" cy="220" r="39" fill="#FFFDF7"/>
  </g>`

const icon = (maskable = false) => `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${maskable ? 0 : 112}" fill="#0D766E"/>
  <path d="M74 384c78-59 142-72 214-39 58 27 105 22 154-17" fill="none" stroke="#FFFDF7" stroke-width="15" stroke-linecap="round" stroke-dasharray="3 30" opacity=".86"/>
  ${maskable ? `<g transform="translate(0 -10) scale(1)">${mark}</g>` : mark}
</svg>`

const svg = icon(false)
await writeFile(join(publicDir, 'favicon.svg'), svg)
await sharp(Buffer.from(svg)).resize(192, 192).png().toFile(join(publicDir, 'pwa-192.png'))
await sharp(Buffer.from(svg)).resize(512, 512).png().toFile(join(publicDir, 'pwa-512.png'))
await sharp(Buffer.from(icon(true))).resize(512, 512).png().toFile(join(publicDir, 'pwa-maskable-512.png'))
await sharp(Buffer.from(svg)).resize(180, 180).png().toFile(join(publicDir, 'apple-touch-icon.png'))

console.log('PWA icons generated.')
