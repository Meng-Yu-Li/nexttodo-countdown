import { escape, plain, today, tr, validDate, watchPage, zh } from './common.js'
import {
  distance,
  inYear,
  leapMonth,
  lunarDays,
  lunarFields,
  lunarMonths,
  lunarText,
  newItem,
  normalize,
  occurrence,
  ordered,
  readItems,
  reorderItems,
  solarFields,
  solarText,
  toSolar,
  validTime,
  withOrder,
} from './model.js'
import { bindSortDrag } from './drag.js'
import { publish } from './widget.js'
import { syncReminders } from './reminders.js'
import {
  app,
  back,
  bindTitle,
  button,
  chip,
  click,
  commit,
  controls,
  editActions,
  find,
  focusInput,
  listen,
  listBody,
  loadFailed,
  row,
  titleField,
} from './view.js'
import './countdown.css'

let items = []
const shortcut = nt.context.place === 'shortcut'
let screen = { name: 'list' }
let filter = 'all'
let years = 'auto'
let itemLink = nt.context.item
let loaded = false
let clearDrag
function go(next = { name: 'list' }) {
  back()
  screen = next
  draw()
  window.scrollTo(0, 0)
}
const detail = (id) => go({ name: 'detail', id })
function edit(event) {
  go({ name: 'edit', draft: event ? { ...event } : newItem(), initial: event })
  if (!event) focusInput(find('#title'))
}
const hasYear = (year) =>
  years === 'full' || (years === 'auto' && year !== new Date().getFullYear())
function label({ date, event }) {
  if (event.calendar === 'lunar') {
    const lunar = lunarFields(date)
    return lunarText(lunar, zh(), hasYear(lunar.year))
  }
  return solarText(date, zh(), hasYear(solarFields(date).year))
}
function toggleYear(item) {
  const year =
    item.event.calendar === 'lunar' ? lunarFields(item.date).year : solarFields(item.date).year
  years = hasYear(year) ? 'short' : 'full'
  draw()
}
function dateButton(item) {
  return `<button class="date" data-date="${escape(item.event.id)}" aria-label="${label(item)} · ${tr('切换年份显示', 'Toggle year')}">${label(item)}</button>`
}

function list() {
  const visible = ordered(items).filter((r) => filter === 'all' || r.mode === filter)
  const filters = [
    ['all', tr('所有', 'All')],
    ['down', tr('倒计时', 'Countdown')],
    ['up', tr('正计时', 'Count up')],
  ]
  const content = visible
    .map(
      (item) => `<nt-row clickable data-id="${escape(item.event.id)}">
    <span class="title">${escape(item.event.title)}</span>
    <span slot="sub">${dateButton(item)}</span>
    <span slot="end" class="counter ${item.delta === 0 ? 'today' : ''}">
      ${
        item.days
          ? `<small>${item.delta < 0 ? tr('已经', '') : tr('还有', 'In')}</small>
        <strong>${item.days}</strong><small>${tr('天', item.delta < 0 ? 'd ago' : 'd')}</small>`
          : tr('今天', 'Today')
      }
    </span>
  </nt-row>`,
    )
    .join('')
  const reorder =
    filter === 'all' && (visible.length > 1 || items.some((item) => Number.isFinite(item.order)))
      ? button('reorder', tr('调整顺序', 'Reorder'), 'tonal')
      : ''
  app.innerHTML = `<div class="list-tools">
      <div class="chips">${filters.map(([key, text]) => chip(key, text, filter === key)).join('')}</div>
      ${reorder}
    </div>
    ${listBody(content, items.length ? tr('这一栏还没有', 'Nothing here yet') : tr('还没有记下的日子', 'No dates yet'))}`
  click('nt-chip', (el) => {
    filter = el.dataset.value
    list()
  })
  click('[data-id]', (el) => detail(el.dataset.id))
  click('[data-date]', (el, e) => {
    e.stopPropagation()
    toggleYear(visible.find((r) => r.event.id === el.dataset.date))
  })
  click('#add', () => edit())
  click('#reorder', () => go({ name: 'sort', ids: null }))
}

async function finishSorting(ids) {
  if (!ids) return go()
  let wrote
  await commit(
    async () => {
      wrote = await reorderItems(ids)
    },
    async () => {
      await refresh()
      go()
      if (!wrote) return nt.ui.toast(tr('顺序没有变化', 'Order unchanged'))
      try {
        await publish()
      } catch {
        return nt.ui.toast(tr('已保存，卡片稍后刷新', 'Saved. Widget will refresh later.'))
      }
      await nt.ui.toast(
        ids.length ? tr('顺序已保存', 'Order saved') : tr('已恢复按日期排序', 'Sorted by date'),
      )
    },
  )
}

function sortList(draft) {
  back(tr('调整顺序', 'Reorder'), () => go())
  // null follows the saved order. An empty draft previews automatic date sorting.
  const rows = ordered(draft.ids === null ? items : withOrder(items, draft.ids))
  const manual =
    draft.ids === null ? items.some((item) => Number.isFinite(item.order)) : draft.ids.length
  const content = rows
    .map(
      (item, i) => `<nt-row class="sortable-row" data-sort-id="${escape(item.event.id)}">
        <span class="sort-name"><span class="drag-handle" aria-hidden="true">≡</span>
          <span class="title">${escape(item.event.title)}</span></span>
        <span slot="sub" class="sort-date">${label(item)}</span>
        <span slot="end" class="order-actions">
          <button class="square order-button" data-move="-1" ${i === 0 ? 'disabled' : ''} aria-label="${tr('上移', 'Move up')} · ${escape(item.event.title)}">↑</button>
          <button class="square order-button" data-move="1" ${i === rows.length - 1 ? 'disabled' : ''} aria-label="${tr('下移', 'Move down')} · ${escape(item.event.title)}">↓</button>
        </span>
      </nt-row>`,
    )
    .join('')
  app.innerHTML = `<div class="sort-bar">
      ${button('cancel', tr('取消', 'Cancel'), 'text')}
      ${manual ? button('by-date', tr('按日期排序', 'Sort by date'), 'text') : ''}
      ${button('reorder', tr('完成排序', 'Done'), 'tonal')}
    </div>
    <div class="hint">${
      draft.ids?.length === 0
        ? tr(
            '已按日期排列，点「完成排序」恢复自动排序。',
            'Tap Done to return to automatic date sorting.',
          )
        : tr(
            '长按日子拖动，或点右侧箭头调整顺序。',
            'Press and hold to drag, or use the arrows to reorder.',
          )
    }</div>
    <nt-card>${content}</nt-card>`

  function move(from, to, direction) {
    if (from === to || to < 0 || to >= rows.length) return
    const ids = rows.map((r) => r.event.id)
    const [moved] = ids.splice(from, 1)
    ids.splice(to, 0, moved)
    draft.ids = ids
    draw()
    const row = app.querySelectorAll('[data-sort-id]')[to]
    if (direction) {
      const next =
        row.querySelector(`[data-move="${direction}"]:enabled`) || row.querySelector(':enabled')
      next?.focus({ preventScroll: true })
    }
    row.scrollIntoView({ block: 'nearest' })
  }
  click('#cancel', () => go())
  click('#by-date', () => {
    draft.ids = []
    draw()
    window.scrollTo(0, 0)
  })
  click('#reorder', () => finishSorting(draft.ids))
  click('[data-move]', (el) => {
    const id = el.closest('[data-sort-id]').dataset.sortId
    const from = rows.findIndex((r) => r.event.id === id)
    move(from, from + Number(el.dataset.move), el.dataset.move)
  })
  clearDrag = bindSortDrag(find('nt-card'), move)
}

async function changed(next) {
  if (!shortcut) {
    await refresh()
    next()
  }
  try {
    const records = await readItems()
    const [reminders, widget] = await Promise.allSettled([syncReminders(records), publish(records)])
    if (reminders.status === 'rejected') throw reminders.reason
    if (widget.status === 'rejected') {
      await nt.ui.toast(tr('已保存，卡片稍后刷新', 'Saved. Widget will refresh later.'))
    }
  } catch (e) {
    await nt.ui.toast(
      tr('记录已更新，提醒同步失败，后台将重试。', 'Saved. Reminder sync failed and will retry. ') +
        e.message,
    )
  }
  if (shortcut) await nt.ui.close()
}
function show(event) {
  back(event.title, () => go())
  const item = occurrence(event)
  const { date, delta } = item
  const weekday = new Date(date).getUTCDay()
  const reminder = !event.remind
    ? tr('不提醒', 'Off')
    : delta < 0
      ? tr('已过期', 'Past')
      : tr('当天 ', 'On the day ') + event.time
  const original =
    event.calendar === 'lunar' ? lunarText(event, zh()) : solarText(toSolar(event), zh())
  app.innerHTML = `<div class="big">${dateButton(item)}<strong>${distance(item, zh())}</strong></div>
    <nt-card>
      ${row(delta < 0 ? tr('起点', 'Since') : tr('日期', 'Date'), solarText(date, zh()))}
      ${row(tr('农历', 'Lunar'), lunarText(lunarFields(date), zh()))}
      ${row(tr('星期', 'Weekday'), zh() ? '周' + '日一二三四五六'[weekday] : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][weekday])}
      ${event.repeat ? row(tr('每年重复', 'Yearly'), original) : ''}
      ${row(tr('提醒', 'Reminder'), reminder)}
    </nt-card>
    ${editActions()}`
  click('[data-date]', () => toggleYear(item))
  click('#edit', () => edit(event))
  click('#remove', async () => {
    if (
      await nt.ui.confirm(
        tr(`删除“${event.title}”及其提醒？`, `Delete “${event.title}” and its reminder?`),
      )
    ) {
      await commit(
        () => nt.storage.remove('e:' + event.id),
        () => changed(() => go()),
      )
    }
  })
}
function lunarInputs(event) {
  const { year, month, day, leap } = event
  const leapIn = leapMonth(year)
  const limit = inYear({ ...event, day: 30 }, year).day
  const select = (id, current, choices) =>
    `<nt-select id="${id}" value="${current}">${choices
      .map(
        (name, i) =>
          `<option value="${i + 1}"${current === i + 1 ? ' selected' : ''}>${name}</option>`,
      )
      .join('')}</nt-select>`
  return (
    row(
      tr('农历年', 'Lunar year'),
      `<nt-stepper id="year" value="${year}" min="1899" max="2100" step="1"></nt-stepper>`,
    ) +
    row(
      tr('农历月', 'Month'),
      select(
        'lmonth',
        month,
        lunarMonths.map((m, i) => (zh() ? m + '月' : i + 1)),
      ),
    ) +
    (leapIn === month
      ? row(tr(`闰${lunarMonths[month - 1]}月`, 'Leap month'), toggle('leap', leap))
      : '') +
    row(
      tr('农历日', 'Day'),
      select(
        'lday',
        day,
        lunarDays.slice(0, limit).map((d, i) => (zh() ? d : i + 1)),
      ),
    )
  )
}
const toggle = (id, on) => `<nt-switch id="${id}"${on ? ' checked' : ''}></nt-switch>`
const selected = (el) => el.value ?? el.getAttribute('value')

async function save(draft, initial) {
  const updated = { ...draft, title: draft.title.trim(), counting: occurrence(draft).mode }
  await commit(
    async () => {
      if (initial) {
        const latest = normalize(await nt.storage.get('e:' + initial.id), initial.id)
        if (!latest)
          throw Error(
            tr('该日子已删除，请返回列表', 'This date has been removed. Return to the list.'),
          )
        const fields = [
          'title',
          'calendar',
          'year',
          'month',
          'day',
          'leap',
          'repeat',
          'remind',
          'time',
        ]
        if (fields.some((k) => latest[k] !== initial[k]))
          throw Error(
            tr(
              '该日子已在别处更改，请返回详情后重新编辑',
              'This date changed elsewhere. Return to details and edit again.',
            ),
          )
        // A rank derived from the list preference doesn't belong in the event.
        updated.order = latest.order
      }
      await nt.storage.set('e:' + updated.id, plain(updated))
    },
    () => changed(() => detail(updated.id)),
  )
}
function form({ draft, initial }) {
  const cancel = () => (shortcut ? nt.ui.close() : initial ? detail(initial.id) : go())
  if (!shortcut) back(initial ? tr('编辑', 'Edit') : tr('添加', 'Add'), cancel)
  const item = occurrence(draft)
  const calendar = `<nt-segmented id="calendar" value="${draft.calendar}"><option value="solar">${tr('公历', 'Solar')}</option><option value="lunar">${tr('农历', 'Lunar')}</option></nt-segmented>`
  const picker = row(
    tr('日期', 'Date'),
    `<button id="pick" class="link">${solarText(toSolar(draft), zh())} ›</button>`,
  )
  const dateInput = draft.calendar === 'solar' ? picker : lunarInputs(draft)
  app.innerHTML = `${titleField(draft.title, tr('比如，小鱼的生日', 'e.g. Sam’s birthday'))}
    <nt-card>
      ${row(tr('日历', 'Calendar'), calendar)}
      ${dateInput}
      ${row(tr('每年重复', 'Every year'), toggle('repeat', draft.repeat))}
    </nt-card>
    <nt-card>
      ${row(tr('当天提醒', 'Remind'), toggle('remind', draft.remind))}
      ${draft.remind ? row(tr('时间', 'Time'), `<nt-time id="time" value="${draft.time}"></nt-time>`) : ''}
    </nt-card>
    <div class="hint"><b>${distance(item, zh())}</b> · ${solarText(item.date, zh())} · ${lunarText(lunarFields(item.date), zh())}</div>
    ${draft.remind ? `<div class="hint">${item.delta < 0 ? tr('已过期的日期不会提醒。', 'Past dates have no reminders.') : tr('由 NextTodo 提醒，不占用「接下来」列表。', 'NextTodo handles reminders without adding the date to Next.')}</div>` : ''}
    ${controls()}`
  bindTitle(draft, () => save(draft, initial))
  click('#cancel', cancel)
  click('#pick', async () => {
    const day = await nt.ui.pickDate()
    if (screen.draft === draft && validDate(day)) {
      Object.assign(draft, solarFields(day))
      draw()
    }
  })
  listen('#calendar', 'change', (el) => {
    const calendar = selected(el)
    if (calendar === draft.calendar) return
    const key = toSolar(draft)
    Object.assign(draft, calendar === 'lunar' ? lunarFields(key) : solarFields(key))
    draw()
  })
  listen('#year,#lmonth,#lday', 'change', (el) => {
    const key = { year: 'year', lmonth: 'month', lday: 'day' }[el.id]
    const n = Number(selected(el))
    if (!Number.isInteger(n) || n < 1) return
    draft[key] = n
    Object.assign(draft, inYear(draft, draft.year))
    draw()
  })
  listen('nt-switch', 'change', (el) => {
    draft[el.id] = el.checked ?? !draft[el.id]
    if (el.id === 'leap') Object.assign(draft, inYear(draft, draft.year))
    draw()
  })
  listen('#time', 'change', (el) => {
    const time = selected(el)
    if (validTime(time)) draft.time = time
  })
}
function draw() {
  clearDrag?.()
  clearDrag = null
  if (screen.name === 'edit') return form(screen)
  if (screen.name === 'sort') return sortList(screen)
  if (screen.name === 'list') return list()
  const event = items.find((r) => r.id === screen.id)
  if (event) show(event)
  else go()
}
function openLink() {
  if (itemLink && items.some((item) => item.id === itemLink)) detail(itemLink)
  else go()
}
nt.on('context', () => {
  if (!loaded) return
  if (itemLink !== nt.context.item) {
    itemLink = nt.context.item
    if (screen.name !== 'edit') openLink()
  } else if (screen.name !== 'edit') draw()
})
// Open the shortcut immediately, without loading the user's history first.
const refresh = shortcut
  ? null
  : watchPage(
      readItems,
      (rows) => {
        items = rows
        if (!loaded) {
          loaded = true
          itemLink = nt.context.item
          openLink()
        } else if (screen.name !== 'edit') draw()
      },
      loadFailed,
    )
if (shortcut) edit()
