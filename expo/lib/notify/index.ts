import { Platform } from "react-native";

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

/**
 * True once the phone really holds an alert for this reminder. Quick view has no alerts to hold, so it answers yes
 * there; the installed app is what delivers them.
 */
export async function confirmAlert(reminderId: string): Promise<boolean> {
  if (Platform.OS === "web") return true;
  for (let i = 0; i < 8; i++) {
    const pending = await callNotifications.upcoming().catch(() => []);
    if (pending.some((p) => p.id === reminderId)) return true;
    await new Promise<void>((resolve) => setTimeout(() => resolve(), 250));
  }
  return false;
}
