// Screen coordinates can reverse while the list is scrolling underneath.
// Find the insertion gap among the current midpoints, then omit the source.
export function dropIndex(rows, from, y) {
  let low = 0
  let high = rows.length
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    const rect = rows[mid].getBoundingClientRect()
    if (rect.top + rect.height / 2 < y) low = mid + 1
    else high = mid
  }
  return low > from ? low - 1 : low
}

// A quick vertical swipe scrolls the list. Hold a row first to move it instead.
export function bindSortDrag(card, move) {
  const rows = [...card.querySelectorAll('[data-sort-id]')]
  let drag

  function clear() {
    if (!drag) return
    clearTimeout(drag.timer)
    cancelAnimationFrame(drag.frame)
    window.removeEventListener('blur', clear)
    drag.ghost?.remove()
    drag.row.classList.remove('is-dragging')
    rows[drag.to]?.classList.remove('drop-before', 'drop-after')
    drag = null
  }

  function position() {
    const { from, y, ghost, offset } = drag
    ghost.style.transform = `translateY(${y - offset}px)`
    const to = dropIndex(rows, from, y)
    if (to === drag.to) return
    rows[drag.to].classList.remove('drop-before', 'drop-after')
    if (to !== from) rows[to].classList.add(to < from ? 'drop-before' : 'drop-after')
    drag.to = to
  }

  function scroll() {
    const { y, startY } = drag
    const edge = Math.min(72, window.innerHeight / 5)
    const speed = y < edge ? -8 : y > window.innerHeight - edge ? 8 : 0
    if (speed && Math.abs(y - startY) >= 8) {
      const before = window.scrollY
      window.scrollBy(0, speed)
      if (before !== window.scrollY) position()
    }
    drag.frame = requestAnimationFrame(scroll)
  }

  function start() {
    const { row } = drag
    const rect = row.getBoundingClientRect()
    const ghost = row.cloneNode(true)
    ghost.classList.add('countdown-drag-ghost')
    ghost.removeAttribute('data-sort-id')
    ghost.setAttribute('inert', '')
    ghost.style.left = `${rect.left}px`
    ghost.style.width = `${rect.width}px`
    document.body.appendChild(ghost)
    drag.ghost = ghost
    drag.offset = drag.startY - rect.top
    row.classList.add('is-dragging')
    position()
    drag.frame = requestAnimationFrame(scroll)
  }

  card.addEventListener('pointerdown', (event) => {
    if (drag || !event.isPrimary || event.button !== 0 || event.target.closest('button')) return
    const row = event.target.closest('[data-sort-id]')
    if (!row) return
    const from = rows.indexOf(row)
    drag = {
      row,
      from,
      to: from,
      pointer: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      y: event.clientY,
    }
    row.setPointerCapture(event.pointerId)
    window.addEventListener('blur', clear)
    if (event.pointerType !== 'mouse') drag.timer = setTimeout(start, 260)
  })
  card.addEventListener(
    'touchmove',
    (event) => {
      if (drag?.ghost && event.cancelable) event.preventDefault()
    },
    { passive: false },
  )
  card.addEventListener('pointermove', (event) => {
    if (drag?.pointer !== event.pointerId) return
    drag.y = event.clientY
    if (drag.ghost) return position()
    if (Math.hypot(event.clientX - drag.startX, drag.y - drag.startY) < 8) return
    if (event.pointerType === 'mouse') start()
    else clear()
  })
  card.addEventListener('pointerup', (event) => {
    if (drag?.pointer !== event.pointerId) return
    const { from, to, ghost } = drag
    clear()
    if (ghost) move(from, to)
  })
  for (const type of ['pointercancel', 'lostpointercapture']) {
    card.addEventListener(type, (event) => {
      if (drag?.pointer === event.pointerId) clear()
    })
  }
  return clear
}
