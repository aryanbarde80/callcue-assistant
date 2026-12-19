import { router } from "expo-router";
import { useEffect, useMemo } from "react";
import { Linking } from "react-native";

import { NotificationPrimer } from "@/components/os/NotificationPrimer";
import { callNotifications } from "@/lib/notify";
import { planCalls } from "@/lib/notify/plan";
import type { NotificationEvent } from "@/lib/os/notifications";
import { loadPrefs } from "@/lib/prefs";
import { cleanPhone } from "@/lib/reminders/logic";
import { completeReminder, getReminder, loadReminders, snoozeReminder, useReminders } from "@/lib/reminders/store";

/** Keeps the phone's pending alerts equal to the saved reminders, and carries out the buttons on an alert. */
export function CallBridge() {
  const { reminders, loaded } = useReminders();
  useEffect(() => {
    loadPrefs();
  }, []);

  const planned = useMemo(() => planCalls(reminders, Date.now()), [reminders]);
  callNotifications.useSchedule(loaded ? planned : []);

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
  callNotifications.useAction("call", onAction);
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
