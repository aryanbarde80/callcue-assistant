import { defineNotifications } from "../os/notifications";

const actions = [
  { id: "call", title: "Call Now", opensApp: true },
  { id: "snooze10", title: "Remind Me in 10 Minutes", snoozeMinutes: 10 },
  { id: "snooze30", title: "Remind Me in 30 Minutes", snoozeMinutes: 30 },
  { id: "done", title: "Mark as Done" },
];

/** Declared once for the whole app. The quiet kind is the same alert without a sound. */
export const callNotifications = defineNotifications({
  call: { label: "Call reminders", interruption: "timeSensitive", hiddenPreview: "Call reminder", actions },
  callQuiet: { label: "Silent call reminders", interruption: "active", hiddenPreview: "Call reminder", actions, sound: false },
});
