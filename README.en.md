Countdown: birthdays, anniversaries, holidays and exams, with the days left in sight.

Just a name and a date. Which way it counts is decided for you: a date in the future counts down to it, a date in the past counts up from it, and “Every year” keeps counting down to the next one (birthdays, anniversaries). Solar or lunar with leap months. A reminder on the day.

[简体中文](README.md)

## Using

- Tap “Add” under the list: no kind picker, straight into the form.
- Name it, then pick the date from the calendar (lunar dates and solar terms included).
- Switch to a lunar date if you like; leap months included, and it stays the same day.
- “Every year” repeats it yearly, counting down to the next one; left off, it is one fixed day and counts up once it has passed.
- The list says it outright: “in 13 d”, “since 8786 d”.
- Dates read “Dec 26” this year and “Dec 26, 2026” otherwise; tap one to switch.
- “Remind” rings on the day at the time you set, in the apps only, at most 30 days ahead.

The records live in the plugin's own `nt.storage`, one key each, synced to your devices. Records saved by older versions as “progress” are read back as count-up, nothing is lost.

## Development

```sh
npm install
npm run dev      # reload as you type, in developer mode
npx vite         # open http://127.0.0.1:5180/preview.html to see the interface with fake data
npm run build    # dist/plugin.zip
npm run check -- --strict
```

- `src/core.ts`: the model, lunar conversion (`lunar-javascript`), the next occurrence and which way it counts.
- `src/main.ts`: the list, details and the add/edit form.
- `src/panel.ts`: the panel above “Next”.
- `src/preview.ts`: only for `preview.html`, a fake `nt`; not in the package.

To release, bump `version`, then `git tag -a v1.2.1 -m "what changed"` and push the tag; the template's GitHub Actions makes the Release. The repository must be public for others to install it from GitHub.

## Changes

- 1.2.1: the panel above “Next” spells out “in N d” / “since N d” too, up to six rows.
- 1.2.0: the list spells out “in N d” / “since N d”; dates shorten to the month and day and switch on tap.
- 1.1.0: dropped progress and emoji icons; adding goes straight to the form and the date decides countdown vs count-up.
- 1.0.0: first version.
