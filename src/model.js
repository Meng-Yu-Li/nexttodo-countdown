import lunarCalendar from 'lunar-javascript'
import { dateKey, daysBetween, readAll, today } from './common.js'

const { Solar, Lunar, LunarYear } = lunarCalendar
export const cardName = { zh: '倒计时', en: 'Countdown', page: 'countdown' }
export const quickLog = null
export const lunarMonths = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊']
export const lunarDays = Array.from({ length: 30 }, (_, i) => {
  const d = i + 1
  return (
    { 10: '初十', 20: '二十', 30: '三十' }[d] ||
    ['初', '十', '廿'][Math.floor(i / 10)] + '一二三四五六七八九十'[i % 10]
  )
})
export const leapMonth = (year) => LunarYear.fromYear(year).getLeapMonth()
export const validTime = (time) =>
  typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
export function solarFields(key) {
  const [year, month, day] = key.split('-').map(Number)
  return { calendar: 'solar', year, month, day, leap: false }
}
export function lunarFields(key) {
  const date = Solar.fromYmd(...key.split('-').map(Number)).getLunar()
  return {
    calendar: 'lunar',
    year: date.getYear(),
    month: Math.abs(date.getMonth()),
    day: date.getDay(),
    leap: date.getMonth() < 0,
  }
}
export function lunarText({ year, month, day, leap }, cn, showYear = true) {
  const y = showYear ? year + (cn ? '年' : ' ') : ''
  if (cn) return `农历${y}${leap ? '闰' : ''}${lunarMonths[month - 1]}月${lunarDays[day - 1]}`
  return `Lunar ${y}${leap ? 'leap ' : ''}${month}/${day}`
}
export function solarText(key, cn, showYear = true) {
  if (!cn) return showYear ? key : key.slice(5)
  const { year, month, day } = solarFields(key)
  return `${showYear ? year + '年' : ''}${month}月${day}日`
}

// Keep the source day intact for later years with a longer month.
export function inYear(event, year) {
  const { calendar, month } = event
  if (calendar === 'solar') {
    const limit = new Date(Date.UTC(year, month, 0)).getUTCDate()
    return { calendar, year, month, day: Math.min(limit, event.day), leap: false }
  }
  const lunarYear = LunarYear.fromYear(year)
  const leap = !!event.leap && lunarYear.getLeapMonth() === month
  const limit = lunarYear.getMonth(leap ? -month : month).getDayCount()
  return { calendar, year, month, day: Math.min(limit, event.day), leap }
}
export function toSolar(event, year = event.year) {
  const fields = inYear(event, year)
  if (fields.calendar === 'solar') return dateKey(year, fields.month, fields.day)
  const date = Lunar.fromYmd(
    year,
    fields.leap ? -fields.month : fields.month,
    fields.day,
  ).getSolar()
  return dateKey(date.getYear(), date.getMonth(), date.getDay())
}
export function normalize(record, id) {
  if (!record || !id || typeof record.title !== 'string' || !record.title.trim()) return null
  const { order: rawOrder, ...rest } = record
  const e = { ...rest, id }
  if (Number.isFinite(rawOrder)) e.order = Math.max(0, Math.floor(rawOrder))
  if (e.counting === 'progress' && !e.year) {
    const start = new Date(Number(e.created) || Date.now())
    Object.assign(e, solarFields(today(start)))
  }
  e.calendar = e.calendar === 'lunar' ? 'lunar' : 'solar'
  e.year = Number(
    e.year || (e.calendar === 'lunar' ? lunarFields(today()).year : new Date().getFullYear()),
  )
  e.month = Number(e.month)
  e.day = Number(e.day)
  if (
    ![e.year, e.month, e.day].every(Number.isInteger) ||
    e.year < 1 ||
    e.year > 9999 ||
    e.month < 1 ||
    e.month > 12 ||
    e.day < 1 ||
    e.day > 31
  )
    return null
  if (e.calendar === 'lunar' && (e.year < 1800 || e.year > 2200 || e.day > 30)) return null
  e.repeat = !!e.repeat
  e.remind = !!e.remind
  if (!validTime(e.time)) e.time = '09:00'
  if (e.counting === 'progress') e.counting = 'up'
  return e
}
// Keep the ordering preference independent of edits to individual dates.
const ORDER = 'order:v1'

export function withOrder(items, ids) {
  if (!ids.length) return items.map(({ order, ...item }) => item)
  const remaining = new Map(items.map((item) => [item.id, item]))
  const sequence = []
  for (const id of ids) {
    const item = remaining.get(id)
    if (item) {
      sequence.push(item)
      remaining.delete(id)
    }
  }
  // New dates, including ones created offline or from a shortcut, stay at the end.
  const added = [...remaining.values()].sort(
    (a, b) => (a.created || 0) - (b.created || 0) || a.id.localeCompare(b.id),
  )
  return sequence.concat(added).map((item, order) => ({ ...item, order }))
}

export async function readItems() {
  const [items, ids] = await Promise.all([readAll('e:', normalize), nt.storage.get(ORDER)])
  return Array.isArray(ids) ? withOrder(items, ids) : items
}

export async function reorderItems(ids) {
  const current = await readItems()
  const manual = current.some((item) => Number.isFinite(item.order))
  if (!ids.length) {
    if (!manual) return false
    await nt.storage.set(ORDER, [])
    return true
  }
  const sequence = withOrder(current, ids).map((item) => item.id)
  const previous = ordered(current)
  if (sequence.every((id, i) => id === previous[i].event.id)) return false
  await nt.storage.set(ORDER, sequence)
  return true
}

export function newItem() {
  return {
    id: nt.id(),
    title: '',
    type: 'countdown',
    ...solarFields(today()),
    repeat: false,
    counting: 'down',
    remind: false,
    time: '09:00',
    created: Date.now(),
  }
}

// Resolve once per item and day. Never trust the counting mode saved on another day.
export function occurrence(event, day = today(), lunarYear) {
  let year = event.year
  if (event.repeat) {
    const current =
      event.calendar === 'lunar' ? (lunarYear ?? lunarFields(day).year) : solarFields(day).year
    year = Math.max(year, current)
  }
  let date = toSolar(event, year)
  if (event.repeat && date < day) date = toSolar(event, year + 1)
  const delta = daysBetween(day, date)
  return { event, date, delta, mode: delta < 0 ? 'up' : 'down', days: Math.abs(delta) }
}
export function ordered(items, day = today()) {
  const year = items.some((e) => e.repeat && e.calendar === 'lunar')
    ? lunarFields(day).year
    : undefined
  return items
    .map((e) => occurrence(e, day, year))
    .sort(
      (a, b) =>
        (a.event.order ?? Number.MAX_SAFE_INTEGER) - (b.event.order ?? Number.MAX_SAFE_INTEGER) ||
        Number(a.delta < 0) - Number(b.delta < 0) ||
        a.delta - b.delta ||
        a.event.title.localeCompare(b.event.title, 'zh') ||
        a.event.id.localeCompare(b.event.id),
    )
}
export function distance({ delta, days }, cn) {
  if (delta === 0) return cn ? '今天' : 'Today'
  if (cn) return `${delta < 0 ? '已经' : '还有'} ${days} 天`
  return delta < 0 ? `${days} d ago` : `In ${days} d`
}
export function summary(items, day, cn) {
  const all = ordered(items, day)
  const count = all.filter((r) => r.delta >= 0).length
  return {
    value: String(count),
    label: cn ? '个倒计时' : 'Upcoming',
    rows: all.map((r) => ({ id: r.event.id, title: r.event.title, caption: distance(r, cn) })),
  }
}
