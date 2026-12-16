import { chromium } from '@playwright/test'
import { registerApi } from './workerd/api.mjs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN,
  args: process.env.CHROME_ARGS?.split(' ').filter(Boolean) || [],
})
const page = await browser.newPage({ viewport: { width: 1360, height: 900 } })
page.setDefaultTimeout(4500)
const errors = []
page.on('pageerror', (e) => {
  errors.push(e)
  console.error(e)
})
const has = async (text) =>
  await page.getByText(text, { exact: true }).first().waitFor({ state: 'attached' })
const click = async (locator) => locator.evaluate((el) => el.click())
const press = async (name) => click(page.getByRole('button', { name, exact: true }).last())
const dialog = page.locator('dialog')
const setValue = (element, value) =>
  element.evaluate((el, value) => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }, value)
const fill = (name, value) => setValue(dialog.locator('[name="' + name + '"]'), value)
const submit = async (name) => {
  await press(name)
  await dialog.waitFor({ state: 'detached' })
}
const nav = async (label) => click(page.locator('nav button').filter({ hasText: label }))
const reload = async () => {
  await page.reload()
  await has('Dashboard')
}
async function fits() {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert.equal(extra, 0)
}
async function addJob() {
  await nav('Projects')
  await press('New project')
  await fill('name', 'Woodland Hall')
  await fill('location', '12 Maple Ave')
  await click(dialog.locator('.budget-details summary'))
  await fill('budgetTotal', '100,000.50')
  await fill('allocation0', '45000')
  await fill('allocation1', '36000.25')
  await submit('Create project')
  await click(page.locator('button.project-link', { hasText: 'Woodland Hall' }))
  await press('Budget')
  await has('$19,000.25')
  await page.setViewportSize({ width: 360, height: 780 })
  await fits()
  await press('Edit budget')
  await press('Add category')
  await fill('category6', 'Dumpster rental')
  await fill('allocation6', '20000')
  await press('Save budget')
  await has('Over budget by $999.75. Reduce allocations or raise the budget.')
  assert.equal(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth), 0)
  await fill('allocation6', '1000.25')
  await press('Remove Permits')
  await submit('Save budget')
  await has('$18,000.00')
  await has('Dumpster rental')
  await fits()
  await page.setViewportSize({ width: 1360, height: 900 })
  await press('Edit project')
  await fill('location', '45 Maple Ave')
  await submit('Save changes')
  await has('$18,000.00')
  await press('Transactions')
  await press('Add transaction')
  await fill('service', 'Labor')
  await fill('amount', '100')
  await fill('rate', '19')
  await submit('Save transaction')
  await press('Add transaction')
  await dialog.locator('[name=direction]').evaluate((el) => (el.value = 'Expense'))
  await press('Brutto · incl. VAT')
  await fill('service', 'Materials')
  await fill('amount', '53.50')
  await fill('rate', '7')
  await submit('Save transaction')
  await has('$15.50')
  await has('$65.50')
  await press('Materials')
  await fill('reference', 'Invoice 210')
  await submit('Save transaction')
  await press('Tasks')
  console.log(
    'PASS budget on project creation, custom categories, overage, mobile fit and project edits',
  )
  await press('New task')
  await fill('title', 'Install wall tiles')
  await dialog.locator('[name=personId]').evaluate((el) => {
    el.selectedIndex = 1
    el.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await fill('trade', 'Tile')
  await submit('Create task')
  await has('Install wall tiles')
  await press('Install wall tiles')
  await fill('comment', 'Order arrived')
  await submit('Save changes')
  await press('Install wall tiles')
  await has('Order arrived')
  await press('Cancel')
  await press('Complete Install wall tiles')
  await has('100%')
  await press('New daily log')
  await fill('workers', '6')
  await fill('weather', 'Clear')
  await fill('work', 'Installed tile on floor two')
  await submit('Save log')
  await nav('Daily logs')
  await has('Installed tile on floor two')
  await nav('Tasks')
  await press('Board')
  await has('Install wall tiles')
  await page.evaluate(() => {
    const tile = [...document.querySelectorAll('.board-task')].find((el) =>
      el.textContent.includes('Install wall tiles'),
    )
    const dataTransfer = new DataTransfer()
    tile.dispatchEvent(new DragEvent('dragstart', { dataTransfer, bubbles: true }))
    document
      .querySelector('.column')
      .dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }))
  })
  await page.locator('.column').first().getByText('Install wall tiles').waitFor({ state: 'attached' })
  await fits()
  await nav('Schedule')
  await page.locator('.schedule').waitFor({ state: 'attached' })
  await has('Install wall tiles')
  await press('Next month')
  await press('Previous month')
  await has('Install wall tiles')
  await fits()
  await nav('Dashboard')
}
try {
  if (process.argv.includes('--standalone')) {
    await page.goto(pathToFileURL(path.resolve('Fieldwork.html')).href)
    await has('Dashboard')
    await click(page.locator('.workspace'))
    await press('New workspace')
    await fill('company', 'Blank local workspace')
    await fill('person', 'Taylor')
    await press('Create workspace')
    await has('Blank local workspace')
    await addJob()
    await reload()
    await has('Woodland Hall')
    await press('Settings')
    const copy = await page.evaluate(async () => {
      let blob
      const original = URL.createObjectURL
      URL.createObjectURL = (file) => {
        blob = file
        return original.call(URL, file)
      }
      const prevent = (e) => {
        if (e.target.tagName === 'A') e.preventDefault()
      }
      document.addEventListener('click', prevent)
      Array.from(document.querySelectorAll('dialog button'))
        .find((el) => el.textContent.includes('Back up workspace'))
        .click()
      document.removeEventListener('click', prevent)
      URL.createObjectURL = original
      return blob.text()
    })
    assert.equal(JSON.parse(copy).workspace.name, 'Blank local workspace')
    await press('Restore workspace')
    await dialog.locator('input[type=file]').evaluate((el, raw) => {
      const list = new DataTransfer()
      const backup = JSON.parse(raw)
      backup.workspace.name = 'Restored copy'
      list.items.add(new File([JSON.stringify(backup)], 'fieldwork.json', { type: 'application/json' }))
      el.files = list.files
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }, copy)
    await press('Restore copy')
    await page.locator('.workspace').filter({ hasText: 'Restored copy' }).waitFor({ state: 'attached' })
    await has('Woodland Hall')
    await click(page.locator('button.project-link', { hasText: 'Woodland Hall' }))
    await press('Budget')
    await has('$18,000.00')
    await press('Edit budget')
    await press('Delete')
    await submit('Confirm delete')
    await press('Add budget')
    await fill('budgetTotal', '200')
    await submit('Save budget')
    await has('$200.00')
    console.log('PASS full backup and restore, budget removal and creation on existing project')
    console.log(
      'PASS standalone local workspace, project and task creation, log, comment, schedule, board and reload',
    )
  } else {
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url())
      assert.equal(url.origin, 'http://localhost')
      await route.fulfill({
        path: path.join(process.cwd(), 'dist', url.pathname === '/' ? 'index.html' : url.pathname),
      })
    })
    await registerApi(page)
    await page.goto('http://localhost/')
    await has('Dashboard')
    for (const width of [1440, 1280, 1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 900 })
      await fits()
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await press('Open menu')
    await nav('Team')
    await fits()
    await press('Add member')
    await fill('name', 'Taylor Reed')
    await submit('Add member')
    await has('Taylor Reed')
    await page.setViewportSize({ width: 1400, height: 900 })
    await addJob()
    await reload()
    await has('Woodland Hall')
    console.log(
      'PASS responsive layout, profile, project, task, comment, log, board, schedule and persistence',
    )
    await press('Settings')
    await press('Import from ClickUp CSV')
    await dialog.locator('input[type=file]').evaluate((el) => {
      const list = new DataTransfer()
      list.items.add(
        new File(['Task Name,Assignee,Status\nSubmit permit request,Alex Morgan,open'], 'jobs.csv', {
          type: 'text/csv',
        }),
      )
      el.files = list.files
      el.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await submit('Import tasks')
    await page.evaluate(() =>
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true })),
    )
    await setValue(dialog.locator('input'), 'permit request')
    await page
      .locator('.results button')
      .filter({ hasText: 'Submit permit request' })
      .waitFor({ state: 'attached' })
    await press('Close')
    console.log('PASS import and search')
    await press('Local · Sync devices')
    await press('Create shared copy')
    const input = page.locator('input[readonly]')
    await input.waitFor({ state: 'attached' })
    const url = await input.inputValue()
    const code = page.locator('canvas.workspace-code')
    assert.ok(await code.evaluate((canvas) => canvas.width === 320 && canvas.toDataURL().length > 1500))
    assert.match(url, /^http:\/\/localhost\/#join=[A-Za-z0-9_-]{43}$/)
    await press('Close')
    await press('New task')
    await fill('title', 'Share with crew')
    await submit('Create task')
    await page.evaluate(() => localStorage.clear())
    await page.goto(url)
    await has('Choose your profile')
    await press('Close')
    await has('Woodland Hall')
    await has('Share with crew')
    await reload()
    await has('Share with crew')
    await click(page.locator('button.project-link', { hasText: 'Woodland Hall' }))
    await press('Budget')
    await has('$18,000.00')
    await press('Edit budget')
    await fill('allocation0', '46000')
    await submit('Save budget')
    await reload()
    await click(page.locator('button.project-link', { hasText: 'Woodland Hall' }))
    await press('Budget')
    await has('$17,000.00')
    await press('Transactions')
    await has('$15.50')
    await has('$65.50')
    await press('Budget')
    console.log('PASS mixed-rate transactions after shared reload')
    assert.equal(page.url(), 'http://localhost/')
    await has('Shared · Link device')
    // A second client changes the same project. Refocusing the first client should pull it in.
    await page.evaluate(async (secret) => {
      const headers = { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' }
      const r = await fetch('/api/workspace', { headers })
      const snapshot = await r.json()
      const job = snapshot.data.projects.find((p) => p.name === 'Woodland Hall')
      if (job.budget.allocations[0].cents !== 4600000) throw Error('Wrong first device allocation')
      job.budget.allocations[0].cents += 100
      const updated = await fetch('/api/workspace', {
        method: 'PUT',
        headers,
        body: JSON.stringify(snapshot),
      })
      if (!updated.ok) throw Error('Second client update failed')
      window.dispatchEvent(new Event('focus'))
    }, url.split('#join=')[1])
    await has('$16,999.00')
    console.log('PASS D1 updates from another client and private QR rendering')
    console.log(
      'PASS shared workspace, SQLite reads and writes, join from clean storage, fragment removal and reload',
    )
  }
  assert.deepEqual(errors, [])
} catch (e) {
  console.error((await page.locator('body').innerText()).slice(-550))
  throw e
} finally {
  await browser.close()
}
