# Countdown

[简体中文](README.md)

Keep track of birthdays, anniversaries, holidays and exams. See how many days are left or how many have passed since a date.

## How to use

1. Open **Countdown** in NextTodo’s plugin list and tap **Add** below the list.
2. Enter a name and tap the date to open the calendar. Choose a Gregorian or Chinese lunar date, including leap months.
3. Turn on **Every year** to count down to the next birthday or anniversary. Leave it off to count the days since the date once it passes.
4. For a reminder, turn on **Remind** and choose a time, then save. Tap a date in the list to show or hide the year.
5. The list is sorted by date by default. To move important dates to the top, open **All** and tap **Reorder**. Press and hold to drag a date, or use the arrows, then tap **Done**. New dates go to the end. To restore automatic sorting, choose **Reorder** → **Sort by date** → **Done**.
6. **Countdown** and **Count up** keep the order set in **All**. The Next panel shows the first six dates in that order. Tap a name for details. For a desktop or phone widget, select Countdown in NextTodo’s plugin cards.
7. Long-press the NextTodo icon or right-click its tray icon and choose **Add countdown**. Select a Gregorian or lunar date and optionally enable yearly repetition or a reminder. With titles visible, tap **Add** on the widget for the same window or a name for details.

This version requires plugin API 1.10 on the NextTodo client and server.

## Settings

- **Enable widget** is on by default. If you turn it off, it stays off after updates. The card counts upcoming events and previews the first four dates in list order. Tap ↻ to refresh.
- **Show titles** displays names and day counts. Cards sync across devices and can be read by authorized plugins. Turn this off to share only the total.

## Permissions

- **Notifications** (`notify`) lets Countdown find and cancel old local notifications to prevent duplicates. NextTodo handles new reminders using your app and device notification settings.

## FAQ

- **Can I see my records on another device?** Records are kept in the plugin’s own storage and sync with your NextTodo account. Older “progress” entries appear as count-ups.
- **How do reminders work?** New dates start with reminders off. Enabling one creates a reminder-only task with its title, date and time in a folder managed by Countdown. It stays out of Next and Calendar. Existing reminders transfer automatically. After each yearly event, the background process schedules the next one when it runs again. To stop reminders before uninstalling, turn off **Remind** and save each event.
- **What happens to leap dates?** A missing lunar leap month falls back to its regular month. A shorter month uses its last day, including February 28 for February 29 in a non-leap year.
