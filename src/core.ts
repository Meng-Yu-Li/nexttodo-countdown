// 纪念日的模型、农历换算和“下一次”的计算。页面和面板都用这一份。
import { Lunar, Solar } from "lunar-javascript";

export type EventType = "countdown" | "anniversary" | "birthday" | "festival";
export type CalendarKind = "solar" | "lunar";

/** 一条纪念日，存在 nt.storage 里，一个键一条。 */
export interface CountdownEvent {
  id: string;
  title: string;
  type: EventType;
  calendar: CalendarKind;
  /** 公历或农历的月，1 到 12。 */
  month: number;
  day: number;
  /** 起始的公历或农历年；不每年重复时就是这一天的年。 */
  year?: number;
  /** 农历闰月。 */
  leap?: boolean;
  /** 每年重复。 */
  repeat: boolean;
  /** down 数还有多少天；up 数从那天起已经过了多少天。保存时按日期自动定，不用选。 */
  counting: "down" | "up";
  remind: boolean;
  /** "09:00"，当天几点提醒。 */
  time: string;
  created: number;
}

export interface Day {
  y: number;
  m: number;
  d: number;
}

export interface Occurrence extends Day {
  /** 离今天还有几天，已经过了是负数。 */
  days: number;
}

const KEY = "e:";

export const TYPES: EventType[] = ["countdown", "anniversary", "birthday", "festival"];

const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (d: Day) => `${d.y}-${pad(d.m)}-${pad(d.d)}`;
export const dayNumber = (y: number, m: number, d: number) => Math.round(Date.UTC(y, m - 1, d) / 86400000);

/** 这台设备的今天，按它的时区。 */
export function today(): Day {
  const now = new Date();
  return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() };
}

const solarDays = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** 农历某月的天数，取不到时按 30 天算。 */
function lunarDays(y: number, month: number, leap: boolean): number {
  try {
    return Lunar.fromYmd(y, leap ? -month : month, 30).getDay() === 30 ? 30 : 29;
  } catch {
    return 29;
  }
}

/** 农历转公历：闰月那一年没有这个闰月时退回不闰的那个月，日子超过月长时按月末算。 */
export function lunarToSolar(y: number, month: number, day: number, leap = false): Day {
  for (const isLeap of leap ? [true, false] : [false]) {
    for (let d = Math.min(day, 30); d >= 1; d--) {
      try {
        const solar = Lunar.fromYmd(y, isLeap ? -month : month, d).getSolar();
        return { y: solar.getYear(), m: solar.getMonth(), d: solar.getDay() };
      } catch {
        continue;
      }
    }
  }
  // 闰月和不闰的月都取不到，只能是年份不对，按公历月日兜底。
  return { y, m: month, d: Math.min(day, solarDays(y, month)) };
}

/** 这条纪念日在 `year` 那年的公历日子。 */
export function occurrenceIn(event: CountdownEvent, year: number): Day {
  if (event.calendar === "lunar") return lunarToSolar(year, event.month, event.day, event.leap);
  return { y: year, m: event.month, d: Math.min(event.day, solarDays(year, event.month)) };
}

/** 它的起点：不每年重复的那一天，和“已经过了多少天”数起的那天。 */
export function originOf(event: CountdownEvent): Day | null {
  if (!event.year) return null;
  return occurrenceIn(event, event.year);
}

/** 下一次：没重复的就是那一天，重复的从今年起往后找。 */
export function nextOccurrence(event: CountdownEvent, from: Day = today()): Occurrence {
  const fromNumber = dayNumber(from.y, from.m, from.d);
  if (!event.repeat) {
    const day = occurrenceIn(event, event.year ?? from.y);
    return { ...day, days: dayNumber(day.y, day.m, day.d) - fromNumber };
  }
  for (let year = from.y; year <= from.y + 3; year++) {
    const day = occurrenceIn(event, year);
    if (dayNumber(day.y, day.m, day.d) >= fromNumber) return { ...day, days: dayNumber(day.y, day.m, day.d) - fromNumber };
  }
  const day = occurrenceIn(event, from.y + 1);
  return { ...day, days: dayNumber(day.y, day.m, day.d) - fromNumber };
}

/** 从那年的那天到今天过了多少天。 */
export function daysSince(origin: Day, from: Day = today()): number {
  return dayNumber(from.y, from.m, from.d) - dayNumber(origin.y, origin.m, origin.d);
}

/** 公历日子在农历里是哪个月、哪天，是不是闰月。 */
export function solarToLunar(day: Day): { month: number; day: number; leap: boolean } {
  const lunar = Solar.fromYmd(day.y, day.m, day.d).getLunar();
  const month = lunar.getMonth();
  return { month: Math.abs(month), day: lunar.getDay(), leap: month < 0 };
}

/** 某个公历日子的农历写法：“冬月初六”“八月十五”“闰二月初一”。 */
export function lunarText(day: Day): string {
  const lunar = Solar.fromYmd(day.y, day.m, day.d).getLunar();
  return `${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`;
}

export function zodiacOf(day: Day): string {
  return Solar.fromYmd(day.y, day.m, day.d).getLunar().getYearShengXiao();
}

export function constellationOf(day: Day): string {
  return `${Solar.fromYmd(day.y, day.m, day.d).getXingZuo()}座`;
}

export function weekOf(day: Day): number {
  return new Date(Date.UTC(day.y, day.m - 1, day.d)).getUTCDay();
}

/** 农历月、日的名字，写农历输入用。 */
export const LUNAR_MONTHS = ["正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "冬", "腊"];
export const LUNAR_DAYS = Array.from({ length: 30 }, (_, i) => {
  const n = i + 1;
  if (n === 10) return "初十";
  if (n === 20) return "二十";
  if (n === 30) return "三十";
  const head = ["初", "十", "廿"][Math.floor(i / 10)];
  return head + ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"][i % 10];
});

/** 那一年闰的月是几月；lunar-javascript 的 LunarYear 给出闰月，这里按月份表推。 */
export function leapMonthIn(year: number): number {
  for (let month = 1; month <= 12; month++) {
    try {
      const lunar = Lunar.fromYmd(year, -month, 1);
      if (lunar.getMonth() === -month) return month;
    } catch {
      continue;
    }
  }
  return 0;
}

/** 这一年的农历这个月有多少天。 */
export function lunarMonthDays(year: number, month: number, leap: boolean): number {
  return lunarDays(year, month, leap);
}

/** 早先版本存过“进度”和表情图标，读的时候顺手改成现在的样子。 */
function normalize(raw: Record<string, unknown>): CountdownEvent {
  const event = raw as unknown as CountdownEvent;
  if ((event.counting as string) === "progress") {
    event.counting = "up";
    if (!event.year) {
      const created = new Date(Number(event.created) || Date.now());
      event.year = created.getFullYear();
      event.month = created.getMonth() + 1;
      event.day = created.getDate();
    }
  }
  delete (event as unknown as Record<string, unknown>).current;
  delete (event as unknown as Record<string, unknown>).target;
  delete (event as unknown as Record<string, unknown>).emoji;
  return event;
}

export async function loadEvents(): Promise<CountdownEvent[]> {
  const keys = (await nt.storage.keys()).filter((key) => key.startsWith(KEY));
  const events: CountdownEvent[] = [];
  for (const key of keys) {
    const value = await nt.storage.get(key);
    if (value && typeof value === "object" && !Array.isArray(value)) events.push(normalize(value as Record<string, unknown>));
  }
  return events;
}

/** 交给 `nt.storage` 的值只能是 JSON：`undefined` 的字段要去掉，不然整次保存会被拒。 */
function toJson(event: CountdownEvent): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(event)) {
    if (value !== undefined) out[key] = value as string | number | boolean;
  }
  return out;
}

export async function saveEvent(event: CountdownEvent): Promise<void> {
  await nt.storage.set(KEY + event.id, toJson(event) as unknown as Parameters<typeof nt.storage.set>[1]);
}

export async function removeEvent(id: string): Promise<void> {
  await nt.storage.remove(KEY + id);
}

export function newEvent(): CountdownEvent {
  const day = today();
  return {
    id: nt.id(),
    title: "",
    type: "countdown",
    calendar: "solar",
    month: day.m,
    day: day.d,
    year: day.y,
    // 默认就一条日子：过去的数“已经多少天”，往后的数“还有多少天”。
    repeat: false,
    counting: "down",
    remind: true,
    time: "09:00",
    created: Date.now(),
  };
}

/** 这条日子该数哪一头：每年重复的永远数下一次；不重复的，日子还没到数“还有”，过了数“已经”。 */
export function decideCounting(event: CountdownEvent): CountdownEvent["counting"] {
  if (event.repeat) return "down";
  const from = today();
  const day = occurrenceIn(event, event.year ?? from.y);
  return dayNumber(day.y, day.m, day.d) >= dayNumber(from.y, from.m, from.d) ? "down" : "up";
}

/** 列表顺序：倒计时在前，按还有几天；正计时在后，按已经多少天从多到少。 */
export function sortEvents(events: CountdownEvent[]): CountdownEvent[] {
  const from = today();
  const group = (event: CountdownEvent) => (event.counting === "down" ? 0 : 1);
  const value = (event: CountdownEvent) => {
    const origin = event.counting === "up" ? originOf(event) : null;
    return origin ? daysSince(origin, from) : nextOccurrence(event, from).days;
  };
  return [...events].sort((a, b) => {
    if (group(a) !== group(b)) return group(a) - group(b);
    const past = (e: CountdownEvent) => (e.counting === "down" && nextOccurrence(e, from).days < 0 ? 1 : 0);
    if (past(a) !== past(b)) return past(a) - past(b);
    return group(a) === 0 ? value(a) - value(b) || a.title.localeCompare(b.title) : value(b) - value(a) || a.title.localeCompare(b.title);
  });
}

/** 早上提醒的时候。 */
export function remindAt(day: Day, time: string): number {
  const [h, m] = time.split(":").map(Number);
  return new Date(day.y, day.m - 1, day.d, h || 0, m || 0).getTime();
}
