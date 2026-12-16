// 只在预览页里用：假装有 NextTodo 的 nt 和几条数据，看界面长什么样。不进插件包。
export {};

const store = new Map<string, unknown>([
  ["e:1", { id: "1", title: "小鱼的生日", type: "birthday", calendar: "solar", month: 11, day: 12, year: 2003, repeat: true, counting: "down", remind: true, time: "09:00", created: 1 }],
  ["e:2", { id: "2", title: "高考", type: "countdown", calendar: "solar", month: 6, day: 7, year: 2027, repeat: false, counting: "down", remind: true, time: "08:00", created: 2 }],
  ["e:3", { id: "3", title: "去看演唱会", type: "festival", calendar: "solar", month: 10, day: 17, year: 2026, repeat: false, counting: "up", remind: false, time: "09:00", created: 3 }],
  ["e:4", { id: "4", title: "出生", type: "birthday", calendar: "solar", month: 11, day: 23, year: 2002, repeat: false, counting: "up", remind: false, time: "09:00", created: 4 }],
  ["e:5", { id: "5", title: "姐姐生日", type: "birthday", calendar: "lunar", month: 8, day: 15, year: 2026, repeat: true, counting: "down", remind: true, time: "09:00", created: 5 }],
]);

Object.assign(globalThis, {
  nt: {
    context: {
      place: "page",
      user: "preview",
      language: "zh",
      theme: { base: "default", dark: false },
      layout: "narrow",
      can: { notify: true },
    },
    on: () => () => {},
    data: async () => ({ tasks: [], folders: [], dependencies: [], completions: [], shares: [], people: [] }),
    apply: async () => {},
    id: () => crypto.randomUUID(),
    storage: {
      get: async (key: string) => store.get(key),
      set: async (key: string, value: unknown) => void store.set(key, value),
      remove: async (key: string) => void store.delete(key),
      keys: async () => [...store.keys()],
    },
    badges: { set: async () => {}, list: async () => [] },
    notify: { schedule: async () => {}, cancel: async () => {} },
    ui: {
      open: async () => {},
      toast: async (text: string) => console.log("toast", text),
      confirm: async () => true,
      pickTask: async () => null,
      pickFolder: async () => null,
      pickDate: async () => "2027-02-14",
      choose: async () => null,
      openUrl: async () => {},
      close: async () => {},
    },
    format: {
      date: async (date: string) => date,
      due: async () => "",
      markdown: async (text: string) => text,
    },
  },
});

await import("./main");
