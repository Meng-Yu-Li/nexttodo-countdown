import test from 'node:test'
import assert from 'node:assert/strict'
import {
  solarFields,
  lunarFields,
  lunarText,
  newItem,
  toSolar,
  normalize,
  ordered,
  occurrence,
  readItems,
  reorderItems,
  summary,
  distance,
} from '../src/model.js'
import { CARD, makeCard, publish, SETTINGS } from '../src/widget.js'
import { planReminders, syncReminders } from '../src/reminders.js'
import { today } from '../src/common.js'
import { dropIndex } from '../src/drag.js'

test('widget defaults on and respects saved visibility and disabled settings', async () => {
  let saved, card
  globalThis.nt = {
    context: { language: 'zh' },
    storage: { get: async (key) => (key === SETTINGS ? saved : undefined) },
    cards: {
      list: async () => (card ? [{ name: CARD, card }] : []),
      set: async (_, value) => {
        card = value
      },
    },
  }
  await publish([base])
  assert.match(card.html, /考试/)
  saved = { titles: false }
  await publish([base])
  assert.doesNotMatch(card.html, /考试/)
  saved = { enabled: false }
  await publish([base])
  assert.equal(card, null)
  await publish([base])
  assert.equal(card, null)
})

const base = {
  id: 'one',
  title: '考试',
  ...solarFields('2026-12-27'),
  remind: true,
  time: '08:30',
  counting: 'down',
}
const lunar = { ...base, calendar: 'lunar', year: 2026, month: 1, day: 1, repeat: true }
test('new dates start with reminders off and card shortcuts respect title privacy', () => {
  globalThis.nt = { id: () => 'new' }
  const item = newItem()
  assert.equal(item.remind, false)
  assert.equal(item.repeat, false)
  assert.equal(toSolar(item), today())
  const prefs = { lang: 'en', titles: true }
  const { html } = makeCard([base], prefs, today())
  assert.match(html, /data-shortcut="add"/)
  assert.match(html, /data-open="countdown" data-item="one"/)
  assert.doesNotMatch(
    makeCard([base], { ...prefs, titles: false }, today()).html,
    /data-shortcut|data-item|考试/,
  )
  assert.doesNotMatch(makeCard([{ ...base, id: 'x'.repeat(65) }], prefs, today()).html, /data-item/)
})
test('yesterday, today and upcoming are consistent on every surface', () => {
  const day = '2026-12-28'
  const events = [base, { ...base, id: 'today', day: 28 }, { ...base, id: 'new', day: 29 }]
  const rows = ordered(events, day)
  assert.deepEqual(
    rows.map((r) => r.event.id),
    ['today', 'new', 'one'],
  )
  assert.equal(rows[2].mode, 'up')
  assert.deepEqual(
    rows.map((r) => distance(r, true)),
    ['今天', '还有 1 天', '已经 1 天'],
  )
  assert.equal(summary(events, day, true).rows[2].caption, '已经 1 天')
  const card = makeCard(events, { lang: 'zh', titles: true }, day)
  assert.match(card.html, /已经 1 天/)
  assert.doesNotMatch(makeCard(events, { lang: 'en', titles: false }, day).text, /考试/)
})

function mockStorage(records) {
  const data = new Map(records.map((item) => ['e:' + item.id, item]))
  const writes = []
  globalThis.nt = {
    storage: {
      keys: async () => [...data.keys()],
      get: async (key) => structuredClone(data.get(key)),
      set: async (key, value) => {
        writes.push(key)
        data.set(key, structuredClone(value))
      },
    },
  }
  return { data, writes }
}

const idsFor = (items, day) => ordered(items, day).map((row) => row.event.id)

test('dragging back after auto-scroll uses current row positions and allows either end', () => {
  let scroll = 0
  const rows = Array.from({ length: 12 }, (_, i) => ({
    getBoundingClientRect: () => ({ top: i * 60 - scroll, height: 60 }),
  }))
  assert.equal(dropIndex(rows, 5, 330), 5)
  assert.equal(dropIndex(rows, 5, 10), 0)
  assert.equal(dropIndex(rows, 5, 710), 11)
  scroll = 240
  assert.equal(dropIndex(rows, 5, 240), 7)
})

test('custom order survives reloads and midnight, with new dates appended in creation order', async () => {
  const first = { ...base, order: 0 }
  const second = { ...base, id: 'two', title: '生日', day: 28, order: 1 }
  const { data, writes } = mockStorage([first, second])
  const day = '2026-12-28'
  assert.deepEqual(idsFor(await readItems(), day), ['one', 'two'])
  assert.equal(await reorderItems(['two', 'one']), true)
  assert.deepEqual(writes, ['order:v1'])
  assert.deepEqual(idsFor(await readItems(), day), ['two', 'one'])
  assert.equal(await reorderItems(['two', 'one']), false)

  data.set('e:four', { ...base, id: 'four', title: '新年', created: 200, day: 30 })
  data.set('e:three', { ...base, id: 'three', title: '旅行', created: 100, day: 31 })
  const rows = await readItems()
  const expected = ['two', 'one', 'three', 'four']
  assert.deepEqual(idsFor(rows, '2026-12-29'), expected)
  assert.deepEqual(
    summary(rows, '2026-12-29', true).rows.map((row) => row.id),
    expected,
  )
  const card = makeCard(rows, { lang: 'zh', titles: true }, '2026-12-29')
  assert.match(card.text, /生日.*\n考试.*\n旅行.*\n新年/)
  assert.equal(card.value, '2')
  assert.equal(writes.length, 1)

  assert.equal(await reorderItems([]), true)
  assert.deepEqual(idsFor(await readItems(), day), ['two', 'four', 'three', 'one'])
  assert.equal(await reorderItems([]), false)
  assert.deepEqual(data.get('e:one'), first)
  assert.deepEqual(data.get('e:two'), second)
})

test('one write for a long list, ignoring removed and duplicate IDs without replacing synced edits', async () => {
  const records = Array.from({ length: 120 }, (_, n) => ({
    ...base,
    id: String(n),
    title: String(n).padStart(3, '0'),
    created: n,
  }))
  const { data, writes } = mockStorage(records)
  const ids = idsFor(await readItems())
  assert.equal(await reorderItems(ids), false)
  assert.deepEqual(writes, [])
  data.delete('e:10')
  data.set('e:5', { ...records[5], title: '已同步', time: '15:28' })
  data.set('e:extra', { ...base, id: 'extra', created: 130 })
  const requested = ids.reverse()
  await reorderItems(['removed', ...requested, '1'])
  assert.deepEqual(writes, ['order:v1'])
  const expected = [...requested.filter((id) => id !== '10'), 'extra']
  assert.deepEqual(idsFor(await readItems()), expected)
  assert.equal(data.get('e:5').title, '已同步')
  assert.equal(data.get('e:5').time, '15:28')
  assert.equal(data.has('e:10'), false)
  data.delete('e:100')
  assert.deepEqual(
    idsFor(await readItems()),
    expected.filter((id) => id !== '100'),
  )
})

test('a failed order write keeps the saved sequence and dates intact', async () => {
  const { data } = mockStorage([base, { ...base, id: 'two', day: 28 }])
  const before = idsFor(await readItems())
  nt.storage.set = async () => {
    throw Error('offline')
  }
  await assert.rejects(reorderItems([...before].reverse()), /offline/)
  assert.deepEqual(idsFor(await readItems()), before)
  assert.equal(data.size, 2)
})

test('round trip across lunar New Year and leap months', () => {
  for (const date of [
    '2025-07-25',
    '2025-08-22',
    '2026-01-01',
    '2026-02-16',
    '2026-02-17',
    '2027-02-06',
  ]) {
    assert.equal(toSolar(lunarFields(date)), date)
  }
  assert.equal(lunarFields('2026-01-01').year, 2025)
  assert.equal(lunarText(lunarFields(toSolar(lunar)), true, false), '农历正月初一')
  assert.equal(occurrence(lunar, '2026-12-28').date, '2027-02-06')
  assert.equal(
    occurrence({ ...lunar, year: 2025, month: 12, day: 1 }, '2026-01-01').date,
    '2026-01-19',
  )
  const leap = lunarFields('2025-07-25')
  assert.equal(leap.leap, true)
  assert.equal(lunarFields(toSolar(leap, 2026)).leap, false)
  assert.equal(lunarFields(toSolar({ ...leap, day: 30 })).day, 29)
})
test('annual dates respect start year, leap days and legacy progress', () => {
  const feb = { ...base, ...solarFields('2024-02-29'), repeat: true }
  assert.equal(occurrence(feb, '2025-01-01').date, '2025-02-28')
  assert.equal(occurrence(feb, '2027-03-01').date, '2028-02-29')
  assert.equal(occurrence({ ...feb, year: 2032 }, '2027-03-01').date, '2032-02-29')
  const old = normalize(
    { title: '旅行', counting: 'progress', created: new Date(2020, 8, 15).getTime() },
    'p',
  )
  assert.equal(toSolar(old), '2020-09-15')
  assert.equal(occurrence(old, '2020-09-16').mode, 'up')
  assert.equal(normalize({ month: 13, day: 20, title: 'Bad' }, 'bad'), null)
})
test('native reminders are isolated, batched, idempotent and support date changes', () => {
  const plugin = 'file/countdown'
  const day = '2026-01-01'
  let n = 0
  const plan = (data, events) =>
    planReminders(data, plugin, events, day, () => String(++n), new Set())
  const [folder, task] = plan({ folders: [], tasks: [] }, [base])
  assert.deepEqual(folder.show, ['reminders'])
  assert.equal(folder.access, 'view')
  assert.deepEqual(task.remind_at, [{ date: '2026-12-27', time: '08:30' }])
  const data = {
    folders: [{ ...folder, plugin: { id: plugin, access: 'view', show: folder.show } }],
    tasks: [
      task,
      { ...task, folder_id: 'other', id: 'unrelated' },
      { ...task, id: 'manual', description: 'other data' },
    ],
  }
  assert.deepEqual(plan(data, [base]), [])
  assert.equal(plan(data, [{ ...base, time: '07:30' }])[0].op, 'task.update')
  assert.deepEqual(plan(data, [{ ...base, remind: false }]), [{ op: 'task.delete', id: task.id }])
  assert.deepEqual(plan(data, []), [{ op: 'task.delete', id: task.id }])
  const next = plan(data, [lunar])[0]
  assert.equal(next.remind_at[0].date, '2026-02-17')
  assert.deepEqual(plan(data, [{ ...base, year: 2020 }]), [{ op: 'task.delete', id: task.id }])
  data.folders[0].plugin.id = 'someone-else'
  assert.deepEqual(plan(data, []), [])
})
test('a failed batch never cancels old local notifications', async () => {
  const log = []
  globalThis.nt = {
    context: { plugin: 'file/countdown', can: { notify: true } },
    id: () => String(Math.random()),
    storage: { keys: async () => ['e:one'] },
    data: async () => ({ folders: [], tasks: [] }),
    apply: async () => {
      throw Error('conflict')
    },
    notify: {
      list: async () => [{ id: 'e:one' }, { id: 'unrelated' }],
      cancel: async (id) => log.push(id),
    },
  }
  const event = { ...base, ...solarFields(today()) }
  await assert.rejects(syncReminders([event]), /conflict/)
  assert.deepEqual(log, [])
  nt.apply = async (ops) => log.push(ops.length)
  await syncReminders([event])
  assert.deepEqual(log, [2, 'e:one'])
})
