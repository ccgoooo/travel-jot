import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

const base = 'http://127.0.0.1:4173/travel-jot/'
const shotDir = resolve(process.cwd(), '../../work/final-shots')
await mkdir(shotDir, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']
})
const viewports = [
  { width: 320, height: 700 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
  { width: 1100, height: 820 }
]
const violations = []

function auditPageScript() {
  const visible = (element) => {
    const style = getComputedStyle(element)
    const rect = element.getBoundingClientRect()
    return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0
  }
  const selectors = 'h1,h2,h3,p,strong,time,button,.record-place,.place-chip,.wish-meta,.hotel-info-title span'
  const clipped = [...document.querySelectorAll(selectors)].filter((element) => {
    if (!visible(element)) return false
    const style = getComputedStyle(element)
    if (style.textOverflow === 'ellipsis' || style.whiteSpace === 'nowrap') return false
    return element.scrollWidth > element.clientWidth + 2 && element.clientWidth > 0
  }).map((element) => `${element.tagName}.${element.className}: ${element.textContent?.trim().slice(0, 26)}`).slice(0, 8)
  const scroller = document.querySelector('.app-scroll')
  const rootOverflow = scroller ? scroller.scrollWidth > scroller.clientWidth + 1 : false
  const pageOverflow = document.documentElement.scrollWidth > window.innerWidth + 1
  const brokenImages = [...document.images].filter((image) => visible(image) && image.complete && image.naturalWidth === 0).map((image) => image.alt)
  if (scroller) scroller.scrollTop = scroller.scrollHeight
  const nav = document.querySelector('.bottom-nav')?.getBoundingClientRect()
  const page = document.querySelector('.page')
  let contentBottom = 0
  if (page) {
    for (const element of page.querySelectorAll('*')) {
      if (visible(element)) contentBottom = Math.max(contentBottom, element.getBoundingClientRect().bottom)
    }
  }
  return { rootOverflow, pageOverflow, clipped, brokenImages, bottomGap: nav ? Math.round(nav.top - contentBottom) : null }
}

for (const viewport of viewports) {
  const context = await browser.newContext({ viewport, locale: 'zh-CN' })
  const page = await context.newPage()
  await page.goto(base, { waitUntil: 'networkidle' })
  const emptyAudit = await page.evaluate(auditPageScript)
  if (emptyAudit.rootOverflow || emptyAudit.pageOverflow || emptyAudit.clipped.length) violations.push({ viewport, view: 'home-empty', emptyAudit })

  await page.evaluate(async () => {
    const blob = await fetch('/travel-jot/images/memory-empty.webp').then((response) => response.blob())
    const now = new Date().toISOString()
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('travel-jot-local', 1)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['records', 'wishlist', 'meta'], 'readwrite')
      tx.objectStore('records').put({ id: 'layout-record', kind: 'photo', blob, mime: 'image/webp', caption: '沿着海岸一直走，风里已经有了傍晚的味道。', locationName: '外滩', lat: 31.24, lng: 121.49, locationSource: 'device', capturedAt: now, createdAt: now })
      tx.objectStore('wishlist').put({ id: 'layout-wish', text: '小红书收藏：一家开在梧桐树下的小面包店，周六下午去，听说海盐卷和肉桂卷都很好吃，最好早点到。', done: false, createdAt: now, updatedAt: now })
      tx.objectStore('meta').put({ key: 'hotel', value: { name: '外滩边的酒店', lat: 31.24, lng: 121.49, setAt: now } })
      tx.oncomplete = resolve
      tx.onerror = () => reject(tx.error)
    })
  })
  await page.reload({ waitUntil: 'networkidle' })
  const tabs = [
    ['足迹', 'home'], ['想去', 'wishlist'], ['回酒店', 'hotel'], ['回顾', 'review']
  ]
  for (const [label, slug] of tabs) {
    await page.getByRole('button', { name: label, exact: true }).click()
    await page.waitForTimeout(420)
    const result = await page.evaluate(auditPageScript)
    if (result.rootOverflow || result.pageOverflow || result.clipped.length || result.brokenImages.length || (result.bottomGap != null && result.bottomGap < 0)) {
      violations.push({ viewport, view: slug, result })
    }
    if (viewport.width === 390 && viewport.height === 844) {
      await page.screenshot({ path: resolve(shotDir, `${slug}.png`) })
    }
  }

  await page.getByRole('button', { name: '足迹', exact: true }).click()
  await page.getByRole('button', { name: '从相册', exact: true }).click()
  await page.locator('input[type="file"]').setInputFiles(resolve(process.cwd(), 'public/images/hotel-empty.webp'))
  await page.waitForTimeout(200)
  const editAudit = await page.evaluate(() => {
    const footer = document.querySelector('.edit-footer')?.getBoundingClientRect()
    const dialog = document.querySelector('.add-flow')?.getBoundingClientRect()
    return { footerInside: Boolean(footer && dialog && footer.bottom <= window.innerHeight + 1 && footer.top >= 0), width: dialog?.width, viewport: window.innerWidth }
  })
  if (!editAudit.footerInside || (editAudit.width ?? 0) > editAudit.viewport + 1) violations.push({ viewport, view: 'add-edit', editAudit })
  if (viewport.width === 390) await page.screenshot({ path: resolve(shotDir, 'add-edit.png') })
  await context.close()
}

await browser.close()
console.log(JSON.stringify({ viewports: viewports.length, violations }, null, 2))
if (violations.length) process.exitCode = 1
