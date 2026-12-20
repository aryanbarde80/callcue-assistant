import { Platform } from "react-native";

import { defineNotifications } from "../os/notifications";
import { canSpeak } from "../voice/tts";

const actions = [
  { id: "call", title: "Call Now", opensApp: true },
  { id: "snooze10", title: "Remind Me in 10 Minutes", snoozeMinutes: 10 },
  { id: "snooze30", title: "Remind Me in 30 Minutes", snoozeMinutes: 30 },
  { id: "done", title: "Mark as Done" },
];

/** The sounds bundled with the app (see the expo-notifications plugin in app.json). */
const RING = "callmate_ring.wav";
const VOICE = "callmate_voice.wav";

/**
 * Declared once for the whole app: the same alert with a ringing tone, a spoken line, or no sound. While the app is
 * open a voice alert shows quietly and CallMate says the person's name itself (see CallBridge).
 */
export const callNotifications = defineNotifications({
  callRing: { label: "Call reminders (ringtone)", interruption: "timeSensitive", hiddenPreview: "Call reminder", actions, sound: RING },
  callVoice: {
    label: "Call reminders (voice)",
    interruption: "timeSensitive",
    hiddenPreview: "Call reminder",
    actions,
    sound: VOICE,
    whileOpen: canSpeak ? "noSound" : "banner",
  },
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
