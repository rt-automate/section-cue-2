import { expect, test, type Browser, type Page } from '@playwright/test'
import { SECTIONS } from '../../shared/protocol'

const display = (page: Page) => page.locator('.display strong')
const section = (page: Page, name: string) => page.locator('.sections').getByRole('button', { name, exact: true })

async function createRoom(browser: Browser, name = 'Ana') {
  const page = await (await browser.newContext()).newPage()
  await page.goto('/')
  await page.getByLabel('Your name').fill(name)
  await page.getByRole('button', { name: 'Create a new room' }).click()
  await expect(page.getByRole('status').first()).toHaveText('1 online')
  return { page, code: page.url().split('/r/')[1] }
}

async function joinRoom(browser: Browser, code: string, name: string) {
  const page = await (await browser.newContext()).newPage()
  await page.goto(`/r/${code}`)
  await page.getByLabel('Your name').fill(name)
  await page.getByRole('button', { name: 'Join room' }).click()
  await expect(section(page, 'Chorus')).toBeEnabled()
  return page
}

test('three phones stay in sync, and other rooms see nothing', async ({ browser }) => {
  const { page: ana, code } = await createRoom(browser)
  const [ben, cara, other] = await Promise.all([
    joinRoom(browser, code, 'Ben'),
    joinRoom(browser, code, 'Cara'),
    createRoom(browser, 'Dan').then((r) => r.page),
  ])
  const band = [ana, ben, cara]
  for (const page of band) await expect(page.locator('.status')).toHaveText('3 online')

  for (const [i, s] of SECTIONS.entries()) {
    await section(band[i % 3], s.label).click()
    for (const page of band) await expect(display(page)).toHaveText(s.label)
  }

  await Promise.all([section(ana, 'Verse 1').click(), section(ben, 'Bridge 2').click(), section(cara, 'Coda').click()])
  await ana.waitForTimeout(500)
  const final = await Promise.all(band.map((page) => display(page).textContent()))
  expect(new Set(final).size).toBe(1)
  expect(['Verse 1', 'Bridge 2', 'Coda']).toContain(final[0])

  await expect(display(other)).toHaveText('Ready')
  await cara.close()
  await expect(ana.locator('.status')).toHaveText('2 online')
})

test('a phone that loses signal catches up', async ({ browser }) => {
  const { page: ana, code } = await createRoom(browser)
  const ben = await joinRoom(browser, code, 'Ben')
  await section(ana, 'Verse 1').click()
  await expect(display(ben)).toHaveText('Verse 1')

  await ben.context().setOffline(true)
  await expect(ben.locator('.status')).toHaveText('Reconnecting…')
  await expect(section(ben, 'Chorus')).toBeDisabled()
  await section(ana, 'Bridge 1').click()
  await expect(display(ana)).toHaveText('Bridge 1')
  await expect(display(ben)).toHaveText('Verse 1')

  await ben.context().setOffline(false)
  await expect(display(ben)).toHaveText('Bridge 1')
  await expect(ana.locator('.status')).toHaveText('2 online')
  await section(ben, 'Outro').click()
  await expect(display(ana)).toHaveText('Outro')

  await ben.reload()
  await expect(display(ben)).toHaveText('Outro')
})

test('extra cues show briefly and song details are shared', async ({ browser }) => {
  const { page: ana, code } = await createRoom(browser)
  const ben = await joinRoom(browser, code, 'Ben')
  await ben.evaluate(() => {
    ;(window as any).buzzes = 0
    navigator.vibrate = () => ((window as any).buzzes++, true)
  })
  await section(ana, 'Chorus').click()
  await expect(display(ben)).toHaveText('Chorus')
  await ana.getByRole('button', { name: 'Stop' }).click()
  await expect(display(ben)).toHaveText('Stop')
  await expect(ben.locator('.flash')).toHaveCount(1)
  await expect(display(ben)).toHaveText('Chorus', { timeout: 6000 })
  expect(await ben.evaluate(() => (window as any).buzzes)).toBe(2)

  await ben.getByRole('button', { name: 'Flash on' }).click()
  await expect(ben.locator('.flash')).toHaveCount(0)

  await ana.getByRole('button', { name: 'Add song, key and BPM' }).click()
  await ana.getByLabel('Title').fill('Way Maker')
  await ana.getByLabel('Key').fill('E')
  await ana.getByLabel('BPM').fill('68')
  await ana.getByRole('button', { name: 'Save for everyone' }).click()
  await expect(ben.locator('.song')).toHaveText('Way MakerKey E68 BPM')

  await ana.getByRole('button', { name: /invite/i }).click()
  await expect(ana.getByRole('img', { name: 'QR code for this room' })).toBeVisible()
  await ana.getByRole('button', { name: 'Leave room' }).click()
  await expect(ana.getByRole('heading', { name: 'Section Cue' })).toBeVisible()
  await expect(ben.locator('.status')).toHaveText('1 online')
})

test('unknown and expired rooms explain themselves', async ({ browser, page }) => {
  await page.goto('/r/ZZZZZZ')
  await page.getByLabel('Your name').fill('Ana')
  await page.getByRole('button', { name: 'Join room' }).click()
  await expect(page.getByRole('alert')).toContainText('Room not found')

  const shortLived = await (await browser.newContext({ baseURL: 'http://localhost:8791' })).newPage()
  await shortLived.goto('/')
  await shortLived.getByLabel('Your name').fill('Ana')
  await shortLived.getByRole('button', { name: 'Create a new room' }).click()
  await expect(section(shortLived, 'Chorus')).toBeEnabled()
  const url = shortLived.url()
  await expect(shortLived.getByRole('alert')).toContainText('expired', { timeout: 12_000 })
  await shortLived.goto(url)
  await expect(shortLived.getByRole('alert')).toContainText('Room not found')
})

test('a flooding client is limited', async ({ browser }) => {
  const { page } = await createRoom(browser)
  const errors = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const ws = new WebSocket(`ws://${location.host}/api/rooms/${location.pathname.split('/')[2]}/ws`)
        let limited = 0
        ws.onmessage = (e) => (limited += e.data.includes('rate-limited') ? 1 : 0)
        ws.onopen = () => {
          ws.send(JSON.stringify({ type: 'join', id: 'flooder-1', name: 'Flood' }))
          for (let i = 0; i < 40; i++) ws.send(JSON.stringify({ type: 'section', section: 'verse' }))
          setTimeout(() => resolve(limited), 1500)
        }
      }),
  )
  expect(errors).toBeGreaterThan(20)
})

for (const [width, height] of [[320, 568], [375, 553], [390, 664], [430, 740], [667, 331]]) {
  test(`everything fits at ${width}x${height}`, async ({ browser }) => {
    const { page } = await createRoom(browser)
    await page.setViewportSize({ width, height })
    for (const label of ['Instrumental', 'Pre-Chorus', 'Coda']) {
      await section(page, label).click()
      await expect(display(page)).toHaveText(label)
      const problems = await page.evaluate(() => {
        const out: string[] = []
        const root = document.documentElement
        if (root.scrollHeight > innerHeight || root.scrollWidth > innerWidth) out.push('page scrolls')
        for (const el of document.querySelectorAll<HTMLElement>('.room button, .display, .display strong, .status')) {
          const r = el.getBoundingClientRect()
          const what = el.textContent!
          if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push(`${what}: off screen`)
          if (el.scrollWidth > el.clientWidth && el.clientWidth) out.push(`${what}: clipped`)
          if (el.closest('.sections') && r.height < 44) out.push(`${what}: ${r.height}px tall`)
        }
        const panel = document.querySelector('.display')!.getBoundingClientRect()
        const word = document.querySelector('.display strong')!.getBoundingClientRect()
        if (word.width > panel.width - 8 || word.height > panel.height) out.push('display text overflows')
        if (panel.height < 90) out.push(`display only ${panel.height}px`)
        return out
      })
      expect(problems).toEqual([])
    }
  })
}
