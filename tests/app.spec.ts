import { expect, test } from '@playwright/test'
import { resolve } from 'node:path'

test.describe.configure({ mode: 'serial' })

test('旅行随手记：离线记录、清单、酒店与回顾完整流程', async ({ page, context }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()) })

  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('把今天，记在路上')
  await expect(page.locator('.bottom-nav')).toBeVisible()
  await expect(page.locator('.quick-action')).toHaveCount(3)

  const manifest = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
    return link ? fetch(link.href).then((response) => response.json()) : null
  })
  expect(manifest?.name).toBe('旅行随手记')
  expect(manifest?.display).toBe('standalone')
  expect(manifest?.icons).toHaveLength(3)
  await expect.poll(async () => page.evaluate(async () => Boolean(await navigator.serviceWorker.ready))).toBe(true)

  // 想去清单：粘贴、编辑、标记去过、刷新后仍在。
  await page.getByRole('button', { name: '想去', exact: true }).click()
  const clipboardText = '小红书收藏｜梧桐区的小面包店\n下午两点去，听说海盐卷很好吃'
  await page.evaluate((text) => navigator.clipboard.writeText(text), clipboardText)
  await page.getByRole('button', { name: '粘贴' }).click()
  await expect(page.getByLabel('想去的地方')).toHaveValue(clipboardText)
  await page.getByRole('button', { name: '加入清单' }).click()
  await expect(page.locator('.wish-card')).toHaveCount(1)
  await expect(page.locator('.wish-card')).toContainText('海盐卷')

  await page.getByRole('button', { name: '编辑' }).click()
  await page.locator('.wish-edit-input').fill('梧桐区的小面包店\n周六下午去，带一盒海盐卷回来')
  await page.getByRole('button', { name: '保存', exact: true }).click()
  await expect(page.locator('.wish-card')).toContainText('周六下午去')
  await page.getByRole('button', { name: '标记为已去过' }).click()
  await expect(page.getByRole('button', { name: '标记为还没去' })).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: '想去', exact: true }).click()
  await expect(page.locator('.wish-card')).toContainText('周六下午去')
  await expect(page.getByRole('button', { name: '标记为还没去' })).toBeVisible()

  // 回酒店：用当前位置设为酒店并显示距离与方向。
  await page.getByRole('button', { name: '回酒店', exact: true }).click()
  await page.getByLabel('给酒店起个名字').fill('外滩边的酒店')
  await page.getByRole('button', { name: '设为酒店', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('外滩边的酒店')
  await expect(page.locator('.distance-copy strong')).toContainText(/米|公里/)
  await expect(page.locator('.compass-needle')).toBeVisible()

  await context.setGeolocation({ latitude: 31.252, longitude: 121.503 })
  await expect.poll(async () => page.locator('.distance-copy strong').innerText()).toContain('公里')
  const needleTransform = await page.locator('.compass-needle').evaluate((element) => getComputedStyle(element).transform)
  expect(needleTransform).not.toBe('none')

  // 从相册一次选两张，写入文字、地点和当前位置。
  await page.getByRole('button', { name: '足迹', exact: true }).click()
  await page.getByRole('button', { name: '从相册', exact: true }).click()
  const input = page.locator('input[type="file"]')
  await input.setInputFiles([
    resolve(process.cwd(), 'public/images/memory-empty.webp'),
    resolve(process.cwd(), 'public/images/hotel-empty.webp')
  ])
  await expect(page.locator('.staged-card')).toHaveCount(2)
  await page.locator('.caption-input').nth(0).fill('在江边吹风，等一场落日')
  await page.locator('.caption-input').nth(1).fill('巷口的小店亮起了灯')
  await page.getByLabel('地点名称').fill('外滩')
  await page.getByRole('button', { name: '用我现在的位置' }).click()
  await expect(page.locator('.geo-status.ready')).toContainText('已记录当前位置')
  await page.getByRole('button', { name: '保存 2 条记录' }).click()
  await expect(page.locator('.record-card')).toHaveCount(2)
  const riversideCard = page.locator('.record-card').filter({ hasText: '在江边吹风' })
  await expect(riversideCard).toContainText('在江边吹风')
  await expect(riversideCard.locator('.record-place')).toContainText('外滩')

  // 详情：改字、通过下载兜底分享、关闭详情。
  await riversideCard.getByRole('button', { name: '查看这条记录' }).click()
  const detail = page.getByRole('dialog', { name: '记录详情' })
  await expect(detail).toBeVisible()
  await detail.locator('textarea').fill('在江边吹风，等到了橘子色的落日')
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
    Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true })
  })
  const downloadPromise = page.waitForEvent('download')
  await detail.getByRole('button', { name: '分享' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/^旅行随手记-.*\.webp$/)
  await detail.getByRole('button', { name: '保存修改' }).click()
  await expect(page.locator('.record-card').filter({ hasText: '橘子色' })).toBeVisible()

  // 相机直接拍照，自动记录当前位置。
  await page.getByRole('button', { name: '拍张照', exact: true }).click()
  const shutter = page.getByRole('button', { name: '拍照', exact: true })
  await expect(shutter).toBeEnabled()
  await shutter.click()
  await expect(page.locator('.staged-list.single')).toBeVisible()
  await page.locator('.caption-input').fill('刚拍下的一阵风')
  await expect(page.locator('.geo-status.ready')).toContainText('已自动记下拍摄位置')
  await page.getByRole('button', { name: '保存这条记录' }).click()
  await expect(page.locator('.record-card')).toHaveCount(3)

  // 相机直接录短视频：带音频流，手动停止。
  await page.getByRole('button', { name: '拍视频', exact: true }).click()
  const startRecording = page.getByRole('button', { name: '开始录制视频', exact: true })
  await expect(startRecording).toBeEnabled()
  await startRecording.click()
  await page.waitForTimeout(900)
  await expect(page.locator('.recording-time')).toBeVisible()
  await page.getByRole('button', { name: '停止录制', exact: true }).click()
  await expect(page.locator('.staged-media video')).toBeVisible()
  await page.locator('.caption-input').fill('录下街边的声音')
  await page.getByRole('button', { name: '保存这条记录' }).click()
  await expect(page.locator('.record-card')).toHaveCount(4)
  await expect(page.locator('.record-card').first().locator('video')).toBeVisible()

  // 回顾页：点按钮会换到下一条；动作感应事件也能触发切换。
  await page.getByRole('button', { name: '回顾', exact: true }).click()
  await expect(page.locator('.review-card')).toBeVisible()
  const beforeClick = await page.locator('.review-copy').innerText()
  await page.getByRole('button', { name: '摇一摇，换一条' }).click()
  await expect.poll(async () => page.locator('.review-copy').innerText()).not.toBe(beforeClick)

  await page.evaluate(() => {
    Object.defineProperty(DeviceMotionEvent, 'requestPermission', { value: async () => 'granted', configurable: true })
  })
  await page.getByRole('button', { name: '开启摇一摇' }).click()
  await expect(page.getByRole('button', { name: '开启摇一摇' })).toHaveCount(0)
  const beforeShake = await page.locator('.review-copy').innerText()
  await page.evaluate(() => {
    const fire = (z: number) => {
      const event = new Event('devicemotion')
      Object.defineProperty(event, 'accelerationIncludingGravity', { value: { x: 0, y: 0, z } })
      window.dispatchEvent(event)
    }
    fire(9)
    window.setTimeout(() => fire(42), 80)
  })
  await expect.poll(async () => page.locator('.review-copy').innerText()).not.toBe(beforeShake)

  // 刷新一次让当前页面被 Service Worker 接管，再断网验证离线可开。
  await page.reload()
  await expect(page.locator('.record-card')).toHaveCount(4)
  await page.getByRole('button', { name: '回顾', exact: true }).click()
  await expect(page.locator('.review-card')).toBeVisible()
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('把走过的路')
  await expect(page.locator('.record-card')).toHaveCount(4)
  await context.setOffline(false)

  expect(errors).toEqual([])
})
