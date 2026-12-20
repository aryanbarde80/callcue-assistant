import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { AppState, Linking, Platform } from "react-native";

import { NotificationPrimer } from "@/components/os/NotificationPrimer";
import { useToast } from "@/components/ui/Toast";
import { callNotifications } from "@/lib/notify";
import { planCalls } from "@/lib/notify/plan";
import type { NotificationEvent } from "@/lib/os/notifications";
import { loadPrefs } from "@/lib/prefs";
import { cleanPhone } from "@/lib/reminders/logic";
import { speak } from "@/lib/voice/tts";
import { completeReminder, getReminder, loadReminders, snoozeReminder, useReminders } from "@/lib/reminders/store";

/** Keeps the phone's pending alerts equal to the saved reminders, and carries out the buttons on an alert. */
export function CallBridge() {
  const { reminders, loaded } = useReminders();
  useEffect(() => {
    loadPrefs();
  }, []);

  const planned = useMemo(() => planCalls(reminders, Date.now()), [reminders]);
  callNotifications.useSchedule(loaded ? planned : []);

  // With CallMate open, a voice reminder is said aloud with the person's name. Quick view has no phone alerts, so
  // there every due reminder also shows on screen.
  const toast = useToast();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => s === "active" && setTick((t) => t + 1));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!loaded) return;
    const now = Date.now();
    const ahead = planned.filter((p) => p.at.getTime() > now);
    if (!ahead.length) return;
    const next = Math.min(...ahead.map((p) => p.at.getTime()));
    // Timers cannot wait longer than about 24 days; the effect runs again long before then.
    if (next - now > 2_000_000_000) return;
    const timer = setTimeout(() => {
      setTick((t) => t + 1);
      // A timer that slept through the background fires late; the phone's own alert already covered it.
      if (AppState.currentState !== "active" || Date.now() - next > 5000) return;
      const due = ahead.filter((p) => p.at.getTime() - next < 1000);
      for (const p of due) {
        if (Platform.OS === "web") {
          const id = p.data.reminderId;
          toast.show({ message: p.title, action: { label: "Open", onPress: () => router.push({ pathname: "/reminder/[id]", params: { id } }) } });
        }
      }
      const voiced = due.filter((p) => p.kind === "callVoice");
      if (voiced.length) speak(voiced.map((p) => `${p.title.replace("!", ".")} ${p.body ?? ""}`).join(" "));
    }, next - now);
    return () => clearTimeout(timer);
  }, [planned, loaded, tick, toast]);

  const onAction = async (e: NotificationEvent) => {
    await loadReminders();
    const id = String(e.data.reminderId ?? e.id.split(/[~@]/)[0]);
    const r = getReminder(id);
    if (!r) return;
    if (e.action === "done") {
      await completeReminder(id).catch(() => {});
    } else if (e.action === "snooze10" || e.action === "snooze30") {
      // The saved reminder takes over from the alert's own snooze, so it rings once, not twice.
      await callNotifications.done(e.id).catch(() => {});
      await snoozeReminder(id, e.action === "snooze10" ? 10 : 30).catch(() => {});
    } else {
      // Call Now opens the dialer with the number filled in; the person presses call themselves.
      if (e.action === "call" && r.phone) Linking.openURL(`tel:${cleanPhone(r.phone)}`).catch(() => {});
      router.push({ pathname: "/reminder/[id]", params: { id } });
    }
  };
  callNotifications.useAction("callRing", onAction);
  callNotifications.useAction("callVoice", onAction);
  callNotifications.useAction("callQuiet", onAction);

  return (
    <NotificationPrimer
      when={loaded && reminders.some((r) => !r.sample)}
      symbol="bell.badge"
      title="Get the reminder when it's time"
      body="CallMate will alert you when a call is due, with buttons to call, be reminded later or mark it done."
    />
  );
}
