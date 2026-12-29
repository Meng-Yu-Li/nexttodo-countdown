import { escape, tr, watchPage, zh } from './common.js'
import { ordered, distance, readItems } from './model.js'
import './panel.css'

const panel = document.querySelector('#app')
let items = []
function render() {
  const visible = ordered(items).slice(0, 6)
  if (!visible.length) {
    panel.innerHTML = `<button>${tr('添加倒计时', 'Add a countdown')} ＋</button>`
  } else {
    panel.innerHTML =
      `<button class="head">${tr('倒计时', 'Countdown')}<span>${items.length} ›</span></button>` +
      visible
        .map(
          (
            r,
          ) => `<button data-id="${escape(r.event.id)}"><span class="name">${escape(r.event.title)}</span>
        <span class="${r.delta === 0 ? 'today' : ''}">${distance(r, zh())}</span></button>`,
        )
        .join('')
  }
  for (const btn of panel.querySelectorAll('button')) {
    btn.onclick = () =>
      nt.ui.go('page', { id: 'countdown', ...(btn.dataset.id ? { item: btn.dataset.id } : {}) })
  }
}
nt.on('context', render)
watchPage(
  readItems,
  (rows) => {
    items = rows
    render()
  },
  (error) => {
    panel.textContent = error.message
  },
)
