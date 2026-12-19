// The app's four places, in one list both tab layouts read.
export const tabs = [
  { name: "index", title: "Home", sf: { default: "house", selected: "house.fill" }, md: "home", web: "home" },
  { name: "reminders", title: "Reminders", sf: { default: "bell", selected: "bell.fill" }, md: "notifications", web: "notifications" },
  { name: "history", title: "History", sf: { default: "clock.arrow.circlepath", selected: "clock.arrow.circlepath" }, md: "history", web: "history" },
  { name: "settings", title: "Settings", sf: { default: "gearshape", selected: "gearshape.fill" }, md: "settings", web: "settings" },
] as const;
