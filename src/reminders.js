import { today } from './common.js'
import { occurrence } from './model.js'

// These tasks belong only to this plugin. An occurrence has a single absolute
// reminder and no deadline, so it never becomes an overdue task.
const FOLDER = '倒计时 · 当天提醒'
const MARKER = 'countdown:event:'
function owned(folder, plugin) {
  return (
    folder.name === FOLDER &&
    folder.plugin?.id === plugin &&
    folder.plugin.access === 'view' &&
    folder.plugin.show?.length === 1 &&
    folder.plugin.show[0] === 'reminders'
  )
}

export function planReminders({ folders, tasks }, plugin, items, day, newId, storedKeys) {
  const own = folders.filter((f) => owned(f, plugin)).sort((a, b) => a.id.localeCompare(b.id))
  const folderIds = new Set(own.map((f) => f.id))
  const managed = tasks
    .filter((t) => folderIds.has(t.folder_id) && t.description?.startsWith(MARKER))
    .sort((a, b) => a.id.localeCompare(b.id))
  const wanted = new Map()
  const known = new Set()
  for (const item of items) {
    known.add(item.id)
    if (!item.remind) continue
    const { date, delta } = occurrence(item, day)
    if (delta < 0) continue
    wanted.set(item.id, { title: item.title, remind_at: [{ date, time: item.time }] })
  }
  const ops = []
  for (const task of managed) {
    const id = task.description.slice(MARKER.length)
    const reminder = wanted.get(id)
    if (!reminder) {
      // A key whose contents we could not decode might belong to a newer version.
      if (known.has(id) || !storedKeys.has('e:' + id)) ops.push({ op: 'task.delete', id: task.id })
      continue
    }
    const at = task.remind_at?.[0],
      target = reminder.remind_at[0]
    if (
      task.title !== reminder.title ||
      task.remind_at?.length !== 1 ||
      at.date !== target.date ||
      at.time !== target.time
    ) {
      ops.push({ op: 'task.update', id: task.id, ...reminder })
    }
    wanted.delete(id)
  }
  if (!wanted.size) return ops
  const folder = own[0]?.id ?? newId()
  if (!own.length)
    ops.push({ op: 'folder.create', id: folder, name: FOLDER, access: 'view', show: ['reminders'] })
  for (const [id, reminder] of wanted) {
    ops.push({
      op: 'task.create',
      id: newId(),
      folder_id: folder,
      description: MARKER + id,
      ...reminder,
    })
  }
  return ops
}

export async function syncReminders(items) {
  const data = await nt.data()
  const keys = new Set(await nt.storage.keys())
  const ops = planReminders(data, nt.context.plugin, items, today(), () => nt.id(), keys)
  // Bulk upgrades can span several batches. A failed batch is retried on the next reconciliation.
  for (let i = 0; i < ops.length; i += 1000) await nt.apply(ops.slice(i, i + 1000))
  // Only retire legacy device notifications after their replacements were accepted.
  if (nt.context.can.notify) {
    const validKeys = new Set(items.map((item) => 'e:' + item.id))
    const legacy = (await nt.notify.list()).filter(
      (n) => n.id.startsWith('e:') && (validKeys.has(n.id) || !keys.has(n.id)),
    )
    for (const n of legacy) await nt.notify.cancel(n.id)
  }
}
