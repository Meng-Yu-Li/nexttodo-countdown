import { runBackground } from './common.js'
import { readItems } from './model.js'
import { syncReminders } from './reminders.js'
import { handleCard, publish } from './widget.js'

runBackground(async () => {
  const items = await readItems()
  await Promise.all([syncReminders(items), publish(items)])
}, handleCard)
