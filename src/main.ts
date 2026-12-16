import "./style.css";
import {
  LUNAR_DAYS,
  LUNAR_MONTHS,
  daysSince,
  decideCounting,
  leapMonthIn,
  loadEvents,
  lunarMonthDays,
  lunarText,
  newEvent,
  nextOccurrence,
  occurrenceIn,
  originOf,
  remindAt,
  removeEvent,
  saveEvent,
  solarToLunar,
  sortEvents,
  today,
  weekOf,
  type CountdownEvent,
} from "./core";

const app = document.querySelector<HTMLElement>("#app")!;
const zh = () => nt.context.language === "zh";
const t = (zhText: string, enText: string) => (zh() ? zhText : enText);

type Mode = CountdownEvent["counting"];

const MODE_NAME: Record<Mode, [string, string]> = {
  down: ["倒计时", "Countdown"],
  up: ["正计时", "Count up"],
};

type View =
  | { name: "list" }
  | { name: "detail"; id: string }
  | { name: "edit"; event: CountdownEvent; isNew: boolean };

let events: CountdownEvent[] = [];
let filter: "all" | "down" | "up" = "all";
let view: View = { name: "list" };

const esc = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const WEEK: [string, string][] = [
  ["周日", "Sunday"],
  ["周一", "Monday"],
  ["周二", "Tuesday"],
  ["周三", "Wednesday"],
  ["周四", "Thursday"],
  ["周五", "Friday"],
  ["周六", "Saturday"],
];

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const EMPTY_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12"/><path d="M6 21h12"/><path d="M8 3v3.5c0 2.2 4 3.8 4 5.5s-4 3.3-4 5.5V21"/><path d="M16 3v3.5c0 2.2-4 3.8-4 5.5s4 3.3 4 5.5V21"/></svg>`;

/** 日期写多长：auto 是今年只写月日、跨年带年；点一下在短、长之间换。 */
let dateStyle: "auto" | "short" | "full" = "auto";

const shortFor = (day: { y: number; m: number; d: number }) =>
  dateStyle === "short" || (dateStyle === "auto" && day.y === today().y);

/** “2026年12月14日” / “12月14日” / “Dec 14, 2026” / “Dec 14”。 */
function dateText(day: { y: number; m: number; d: number }): string {
  if (!zh()) return shortFor(day) ? `${MONTHS_EN[day.m - 1]} ${day.d}` : `${MONTHS_EN[day.m - 1]} ${day.d}, ${day.y}`;
  return shortFor(day) ? `${day.m}月${day.d}日` : `${day.y}年${day.m}月${day.d}日`;
}

/** 农历的写法：“农历八月十五” / “农历2026年八月十五”。 */
function lunarDateText(day: { y: number; m: number; d: number }): string {
  const lunar = solarToLunar(day);
  const month = `${lunar.leap ? t("闰", "leap ") : ""}${LUNAR_MONTHS[lunar.month - 1]}${zh() ? "月" : " "}`;
  if (!zh()) return `${month}${lunar.day}, lunar ${shortFor(day) ? "" : day.y}`.trim();
  return shortFor(day) ? `农历${month}${LUNAR_DAYS[lunar.day - 1]}` : `农历${day.y}年${month}${LUNAR_DAYS[lunar.day - 1]}`;
}

/** 卡片下面那行小字：日期，点一下在“12月14日”和“2026年12月14日”之间换。 */
function subText(event: CountdownEvent): string {
  const day = { y: event.year ?? today().y, m: event.month, d: event.day };
  return event.calendar === "lunar" ? lunarDateText(day) : dateText(day);
}

/** 右边那个数：倒计时写“还有 N 天”，正计时写“已经 N 天”。 */
function numberHtml(event: CountdownEvent): string {
  const tag = event.counting === "up" ? t("已经", "since") : t("还有", "in");
  const days =
    event.counting === "up"
      ? (() => {
          const origin = originOf(event);
          return origin ? Math.max(0, daysSince(origin)) : 0;
        })()
      : Math.abs(nextOccurrence(event).days);
  return `<span class="tag">${esc(tag)}</span><b>${days}</b><span class="tag">${esc(t("天", "d"))}</span>`;
}

/** 这条日子数出来的天数与说法，详情和编辑里的提示共用。 */
function measure(event: CountdownEvent): { mode: Mode; days: number } {
  const mode = decideCounting(event);
  if (mode === "up") {
    const origin = originOf(event);
    return { mode, days: origin ? Math.max(0, daysSince(origin)) : 0 };
  }
  return { mode, days: Math.abs(nextOccurrence(event).days) };
}

function render() {
  if (view.name === "list") renderList();
  else if (view.name === "detail") renderDetail(view.id);
  else renderEdit(view.event, view.isNew);
}

/** 点日期：短、长两种写法来回换。 */
function toggleDateStyle() {
  dateStyle = dateStyle === "full" ? "short" : "full";
  render();
}

function go(next: View) {
  view = next;
  render();
  window.scrollTo(0, 0);
}

/* ---------- 列表 ---------- */

function renderList() {
  const counts = { all: events.length, down: 0, up: 0 };
  for (const event of events) counts[event.counting] += 1;

  const chips = (["all", "down", "up"] as const)
    .map((key) => {
      const name = key === "all" ? t("所有", "All") : t(...MODE_NAME[key]);
      return `<button class="chip${filter === key ? " on" : ""}" data-filter="${key}">${name}</button>`;
    })
    .join("");

  const shown = sortEvents(filter === "all" ? events : events.filter((event) => event.counting === filter));
  const cards = shown
    .map((event) => {
      const past = event.counting === "down" && nextOccurrence(event).days < 0;
      return `<button class="card${past ? " past" : ""}" data-id="${event.id}">
        <span class="meta"><span class="title">${esc(event.title)}</span><span class="sub tap-date">${esc(subText(event))}</span></span>
        <span class="num">${numberHtml(event)}</span>
      </button>`;
    })
    .join("");

  app.innerHTML = `<div class="page">
    <div class="chips">${chips}</div>
    <div class="cards">${cards}</div>
    ${
      events.length === 0
        ? `<div class="empty">${EMPTY_ICON}<span>${t("还没有记下的日子", "Nothing yet")}</span></div>`
        : ""
    }
    <div class="add-wrap"><button class="add-big" id="add">${t("添加", "Add")}</button></div>
  </div>`;

  app.querySelectorAll<HTMLElement>(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      filter = chip.dataset.filter as "all" | "down" | "up";
      render();
    });
  });
  app.querySelectorAll<HTMLElement>(".card").forEach((card) => {
    card.addEventListener("click", () => go({ name: "detail", id: card.dataset.id! }));
  });
  app.querySelectorAll<HTMLElement>(".tap-date").forEach((node) => {
    node.addEventListener("click", (click) => {
      click.stopPropagation();
      toggleDateStyle();
    });
  });
  app.querySelector("#add")?.addEventListener("click", () => go({ name: "edit", event: newEvent(), isNew: true }));
}

/* ---------- 详情 ---------- */

function renderDetail(id: string) {
  const event = events.find((item) => item.id === id);
  if (!event) return go({ name: "list" });

  const occurrence = nextOccurrence(event);
  const origin = event.counting === "up" ? originOf(event) : null;
  const shown = origin ?? occurrence;

  const rows: [string, string][] = [];
  if (event.counting === "down") rows.push([t("下一次", "Next"), dateText(occurrence)]);
  if (origin) rows.push([t("起点", "Since"), dateText(origin)]);
  rows.push([t("农历", "Lunar"), shortFor(shown) ? lunarText(shown) : `${shown.y}年${lunarText(shown)}`]);
  rows.push([t("星期", "Weekday"), t(...WEEK[weekOf(shown)])]);
  rows.push([t("提醒", "Reminder"), event.remind ? `${t("当天", "On the day")} ${event.time}` : t("不提醒", "Off")]);

  const big =
    event.counting === "up"
      ? `<div class="big"><span class="label">${t("已经", "Since")}</span><span class="num">${origin ? Math.max(0, daysSince(origin)) : 0}</span><span class="unit">${t("天", "days")}</span></div>`
      : `<div class="big"><span class="label">${occurrence.days < 0 ? t("已过", "Ago") : t("还有", "In")}</span><span class="num">${Math.abs(occurrence.days)}</span><span class="unit">${t("天", "days")}</span></div>`;

  app.innerHTML = `<div class="page">
    <div class="bar">
      <button class="back" id="back">‹ ${t("返回", "Back")}</button>
    </div>
    <div class="hero">
      <h1>${esc(event.title)}</h1>
      <span class="sub tap-date">${esc(subText(event))}</span>
    </div>
    ${big}
    <div class="info">
      ${rows.map(([name, value]) => `<div class="info-row"><span>${name}</span><span class="tap-date">${esc(value)}</span></div>`).join("")}
    </div>
    <div class="actions">
      <button class="btn tonal" id="edit">${t("编辑", "Edit")}</button>
      <button class="btn danger" id="remove">${t("删除", "Delete")}</button>
    </div>
  </div>`;

  app.querySelector("#back")?.addEventListener("click", () => go({ name: "list" }));
  app.querySelectorAll<HTMLElement>(".tap-date").forEach((node) => {
    node.addEventListener("click", () => toggleDateStyle());
  });
  app.querySelector("#edit")?.addEventListener("click", () => go({ name: "edit", event: { ...event }, isNew: false }));
  app.querySelector("#remove")?.addEventListener("click", async () => {
    if (!(await nt.ui.confirm(t(`删除“${event.title}”？`, `Delete “${event.title}”?`)))) return;
    await removeEvent(event.id);
    if (nt.context.can.notify) await nt.notify.cancel(`e:${event.id}`).catch(() => {});
    events = events.filter((item) => item.id !== event.id);
    go({ name: "list" });
  });
}

/* ---------- 编辑 ---------- */

function renderEdit(event: CountdownEvent, isNew: boolean) {
  const year = event.year ?? today().y;
  const leap = event.calendar === "lunar" ? leapMonthIn(year) : 0;
  const monthDays = event.calendar === "lunar" ? lunarMonthDays(year, event.month, Boolean(event.leap)) : 31;

  const lunarMonthOptions = LUNAR_MONTHS.map(
    (name, index) =>
      `<option value="${index + 1}"${event.month === index + 1 ? " selected" : ""}>${event.leap && leap === index + 1 ? t("闰", "Leap ") : ""}${name}${t("月", "")}</option>`,
  ).join("");
  const lunarDayOptions = Array.from({ length: monthDays }, (_, index) => index + 1)
    .map((day) => `<option value="${day}"${event.day === day ? " selected" : ""}>${LUNAR_DAYS[day - 1]}</option>`)
    .join("");

  const dateRow =
    event.calendar === "solar"
      ? `<div class="row"><span class="label">${t("日期", "Date")}</span><span class="value"><button class="date-button" id="pick">${dateText(occurrenceIn(event, year))} ›</button></span></div>`
      : `<div class="row"><span class="label">${t("农历月", "Lunar month")}</span><span class="value"><nt-select id="lmonth" value="${event.month}">${lunarMonthOptions}</nt-select></span></div>
         <div class="row"><span class="label">${t("农历日", "Lunar day")}</span><span class="value"><nt-select id="lday" value="${event.day}">${lunarDayOptions}</nt-select></span></div>`;

  const leapRow =
    event.calendar === "lunar" && leap && leap === event.month
      ? `<div class="row"><span class="label">${t(`闰${LUNAR_MONTHS[leap - 1]}月`, "Leap month")}</span><span class="value"><nt-switch id="leap"${event.leap ? " checked" : ""}></nt-switch></span></div>`
      : "";

  const reminderRow = event.remind
    ? `<div class="row"><span class="label">${t("提醒", "Remind")}</span><span class="value"><input class="text time" id="time" type="time" value="${event.time}" /></span></div>`
    : "";

  const measured = measure(event);
  const preview = `${t(...MODE_NAME[measured.mode])}：${measured.mode === "up" ? t("已经", "已经") : t("还有", "还有")} ${measured.days} ${t("天", "days")}`;

  app.innerHTML = `<div class="page">
    <div class="bar">
      <button class="back" id="cancel">‹ ${t("取消", "Cancel")}</button>
      <span class="sub">${isNew ? t("添加", "Add") : t("编辑", "Edit")}</span>
    </div>
    <div class="form">
      <div class="field">
        <div class="row"><input class="text" id="title" placeholder="${t("名称，比如 小鱼的生日", "Name, e.g. Fish's birthday")}" value="${esc(event.title)}" maxlength="40" /></div>
      </div>
      <div class="field">
        <div class="row"><span class="label">${t("日历", "Calendar")}</span><span class="value">
          <nt-segmented id="calendar" value="${event.calendar}"><option value="solar">${t("公历", "Solar")}</option><option value="lunar">${t("农历", "Lunar")}</option></nt-segmented>
        </span></div>
        ${dateRow}
        ${leapRow}
        ${event.calendar === "lunar" ? `<div class="row"><span class="label">${t("农历年", "Lunar year")}</span><span class="value"><nt-stepper id="year" value="${year}" min="1900" max="2100" step="1"></nt-stepper></span></div>` : ""}
        <div class="row"><span class="label">${t("每年重复", "Every year")}</span><span class="value"><nt-switch id="repeat"${event.repeat ? " checked" : ""}></nt-switch></span></div>
      </div>
      <div class="field">
        <div class="row"><span class="label">${t("当天提醒", "Remind")}</span><span class="value"><nt-switch id="remind"${event.remind ? " checked" : ""}></nt-switch></span></div>
        ${reminderRow}
      </div>
      <div class="hint">${t("会记成", "Counts as")} <b>${esc(preview)}</b>${t("。日期在今天之后数倒计时，之前数正计时；打开每年重复就一直数下一次。", ". Past dates count up, future dates count down; yearly repeats always count down to the next one.")}</div>
      <div class="hint">${t("提醒只在手机和电脑的 App 上响，网页版没有通知。", "Reminders only ring in the apps.")}</div>
      <button class="btn primary save" id="save">${t("保存", "Save")}</button>
    </div>
  </div>`;

  const title = app.querySelector<HTMLInputElement>("#title")!;
  title.addEventListener("input", () => {
    event.title = title.value;
  });
  /** 开关的新值：拿不到 `checked` 时按当前状态取反。 */
  const switchValue = (change: Event, before: boolean) => {
    const target = change.target as HTMLElement & { checked?: boolean };
    return typeof target.checked === "boolean" ? target.checked : !before;
  };
  const fieldValue = (change: Event) => {
    const target = change.target as HTMLElement & { value?: string };
    return target.value ?? target.getAttribute("value") ?? "";
  };

  app.querySelector("#cancel")?.addEventListener("click", () => {
    go(isNew ? { name: "list" } : { name: "detail", id: event.id });
  });
  app.querySelector<HTMLElement>("#calendar")?.addEventListener("change", (change) => {
    const next = fieldValue(change) === "lunar" ? "lunar" : "solar";
    if (next !== event.calendar) {
      // 换一种记法，日子还是同一天。
      const solar = occurrenceIn(event, year);
      if (next === "lunar") {
        const lunar = solarToLunar(solar);
        event.month = lunar.month;
        event.day = lunar.day;
        event.leap = lunar.leap;
      } else {
        event.month = solar.m;
        event.day = solar.d;
        event.leap = false;
      }
      event.calendar = next;
    }
    renderEdit(event, isNew);
  });
  app.querySelector<HTMLElement>("#pick")?.addEventListener("click", async () => {
    const picked = await nt.ui.pickDate();
    if (!picked) return;
    const [y, m, d] = picked.split("-").map(Number);
    event.year = y;
    event.month = m;
    event.day = d;
    event.leap = false;
    renderEdit(event, isNew);
  });
  app.querySelector<HTMLElement>("#lmonth")?.addEventListener("change", (change) => {
    event.month = Number(fieldValue(change)) || event.month;
    if (event.leap && leap !== event.month) event.leap = false;
    event.day = Math.min(event.day, lunarMonthDays(year, event.month, Boolean(event.leap)));
    renderEdit(event, isNew);
  });
  app.querySelector<HTMLElement>("#lday")?.addEventListener("change", (change) => {
    event.day = Number(fieldValue(change)) || event.day;
    renderEdit(event, isNew);
  });
  app.querySelector<HTMLElement>("#year")?.addEventListener("change", (change) => {
    event.year = Number(fieldValue(change)) || year;
    renderEdit(event, isNew);
  });
  app.querySelector<HTMLElement>("#leap")?.addEventListener("change", (change) => {
    event.leap = switchValue(change, Boolean(event.leap));
    renderEdit(event, isNew);
  });
  app.querySelector<HTMLElement>("#repeat")?.addEventListener("change", (change) => {
    event.repeat = switchValue(change, event.repeat);
    renderEdit(event, isNew);
  });
  app.querySelector<HTMLElement>("#remind")?.addEventListener("change", (change) => {
    event.remind = switchValue(change, event.remind);
    if (event.remind && !event.time) event.time = "09:00";
    renderEdit(event, isNew);
  });
  app.querySelector<HTMLInputElement>("#time")?.addEventListener("change", (input) => {
    event.time = (input.target as HTMLInputElement).value || "09:00";
  });
  app.querySelector("#save")?.addEventListener("click", async () => {
    const name = title.value.trim();
    if (!name) {
      await nt.ui.toast(t("先给它起个名字", "Give it a name first"));
      title.focus();
      return;
    }
    event.title = name;
    if (!event.year) event.year = today().y;
    // 数哪一头由日期决定，不用人挑。
    event.counting = decideCounting(event);
    try {
      await saveEvent(event);
    } catch (error) {
      await nt.ui.toast(t(`没存上：${(error as Error).message}`, `Couldn't save: ${(error as Error).message}`));
      return;
    }
    events = [...events.filter((item) => item.id !== event.id), event];
    await syncNotifications();
    go({ name: "detail", id: event.id });
  });
}

/* ---------- 提醒 ---------- */

async function syncNotifications() {
  if (!nt.context.can.notify) return;
  const now = Date.now();
  for (const event of events) {
    const id = `e:${event.id}`;
    try {
      if (!event.remind || event.counting === "up") {
        await nt.notify.cancel(id);
        continue;
      }
      const occurrence = nextOccurrence(event);
      const at = remindAt(occurrence, event.time || "09:00");
      if (occurrence.days < 0 || at <= now || at - now > 29 * 86400000) {
        await nt.notify.cancel(id);
        continue;
      }
      await nt.notify.schedule({
        id,
        at,
        title: event.title,
        body: occurrence.days === 0 ? t("就是今天", "It's today") : `${t("还有", "In")} ${occurrence.days} ${t("天", "days")}`,
      });
    } catch {
      // 排不上就等下次打开页面再排。
    }
  }
}

/* ---------- 起 ---------- */

function untilMidnight() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime() + 1000;
}

async function start() {
  events = await loadEvents();
  render();
  await syncNotifications();
  nt.on("context", () => render());
  // 过了零点数字要变，数据却没动，只能自己重画。
  const tick = () => {
    render();
    setTimeout(tick, untilMidnight());
  };
  setTimeout(tick, untilMidnight());
}

function fatal(reason: unknown) {
  const message = reason instanceof Error ? reason.message : String(reason);
  app.innerHTML = `<div class="page"><div class="empty">${EMPTY_ICON}<span>${esc(
    t(`没能打开：${message}`, `Couldn't open: ${message}`),
  )}</span><button class="btn primary save" id="reload">${esc(t("重新加载", "Reload"))}</button></div></div>`;
  app.querySelector("#reload")?.addEventListener("click", () => location.reload());
}

window.addEventListener("error", (event) => {
  if (!document.querySelector(".page")) fatal(event.error ?? event.message);
});
window.addEventListener("unhandledrejection", (event) => {
  if (!document.querySelector(".page")) fatal(event.reason);
});

start().catch(fatal);
