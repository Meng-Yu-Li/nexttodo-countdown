import "./panel.css";
import { daysSince, loadEvents, nextOccurrence, originOf, sortEvents, type CountdownEvent } from "./core";

const panel = document.querySelector<HTMLElement>("#panel")!;
const zh = () => nt.context.language === "zh";
const t = (zhText: string, enText: string) => (zh() ? zhText : enText);

const esc = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** 和列表里一样：倒计时写“还有 N 天”，正计时写“已经 N 天”。 */
function numberHtml(event: CountdownEvent): string {
  const tag = event.counting === "up" ? t("已经", "since") : t("还有", "in");
  const days =
    event.counting === "up"
      ? (() => {
          const origin = originOf(event);
          return origin ? Math.max(0, daysSince(origin)) : 0;
        })()
      : Math.abs(nextOccurrence(event).days);
  return `<span class="tag">${esc(tag)}</span>${days}<small>${t("天", "d")}</small>`;
}

async function draw() {
  const events = sortEvents(await loadEvents());
  if (events.length === 0) {
    panel.innerHTML = `<div class="hint">${t("还没有记录", "Nothing here yet")}</div>`;
    return;
  }
  panel.innerHTML =
    `<div class="head"><span>${t("倒计时", "Countdown")}</span><span class="count">${events.length}</span></div>` +
    events
      .slice(0, 6)
      .map((event) => {
        const past = event.counting === "down" && nextOccurrence(event).days < 0;
        return `<div class="row${past ? " past" : ""}">
        <span class="title">${esc(event.title)}</span>
        <span class="num">${numberHtml(event)}</span>
      </div>`;
      })
      .join("");
}

void draw();
nt.on("context", () => void draw());
nt.on("data", () => void draw());
