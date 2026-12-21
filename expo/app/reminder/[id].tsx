import { router, useLocalSearchParams } from "expo-router";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/callmate/Icon";
import { Avatar, useReminderTag } from "@/components/callmate/ReminderRow";
import { useNow } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { readable } from "@/lib/layout";
import { cleanPhone, dayLabel, dueAt, recurrenceLabel, statusOf, timeLabel } from "@/lib/reminders/logic";
import {
  completeReminder,
  removeReminder,
  reopenReminder,
  restoreReminder,
  snoozeReminder,
  useReminders,
} from "@/lib/reminders/store";
import type { Reminder } from "@/lib/reminders/types";
import { useThemeColors } from "@/lib/theme";

const PRIORITY = { low: "Low", medium: "Medium", high: "High" } as const;

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View className="min-h-[44px] flex-row items-center justify-between gap-inset py-stack">
      <Text className="text-[15px] text-muted-foreground">{label}</Text>
      <Text className="flex-1 text-right text-[15px] font-medium text-foreground">{value}</Text>
    </View>
  );
}

function Details({ r, now }: { r: Reminder; now: number }) {
  const c = useThemeColors();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const tag = useReminderTag(r, now);
  const status = statusOf(r, now);
  const open = status !== "completed";
  const at = dueAt(r);
  const failed = () => toast.show({ message: "Couldn't save that. Try again." });

  const call = () => {
    // Opens the dialer with the number filled in. The call itself is always the person's own tap.
    Linking.openURL(`tel:${cleanPhone(r.phone)}`).catch(() => toast.show({ message: "This device can't open the dialer." }));
  };
  const snooze = (minutes: number) =>
    snoozeReminder(r.id, minutes)
      .then(() => {
        toast.show({ message: `I'll remind you again in ${minutes} minutes` });
        (router.canGoBack() ? router.back() : router.replace("/reminders"));
      })
      .catch(failed);
  const done = () =>
    completeReminder(r.id)
      .then(() => {
        toast.show({
          message: `Call with ${r.name} marked done`,
          action: r.recurrence.kind === "none" ? { label: "Undo", onPress: () => reopenReminder(r.id) } : undefined,
        });
        (router.canGoBack() ? router.back() : router.replace("/reminders"));
      })
      .catch(failed);
  const remove = () =>
    removeReminder(r.id)
      .then((removed) => {
        (router.canGoBack() ? router.back() : router.replace("/reminders"));
        toast.show({ message: "Reminder deleted", action: removed ? { label: "Undo", onPress: () => restoreReminder(removed) } : undefined });
      })
      .catch(failed);

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ ...readable, padding: 20, paddingBottom: insets.bottom + 32, gap: 32 }}
    >
      <View className="items-center gap-item pt-inset">
        <Avatar name={r.name} size={84} />
        <View className="items-center gap-inline">
          <Text accessibilityRole="header" className="text-center text-[28px] font-bold leading-[34px] tracking-tight text-foreground">
            {r.title}
          </Text>
          <Text style={{ fontVariant: ["tabular-nums"] }} className="text-[17px] text-muted-foreground">
            {dayLabel(at, now)}, {timeLabel(at)}
          </Text>
          {tag ? (
            <Text style={{ color: tag.color }} className="text-[15px] font-semibold">
              {status === "snoozed" ? `Snoozed until ${timeLabel(at)}` : tag.text}
            </Text>
          ) : undefined}
        </View>
      </View>

      {open ? (
        <View className="gap-item">
          {r.phone ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Call ${r.name} now`}
              onPress={call}
              className="min-h-[56px] flex-row items-center justify-center gap-stack rounded-full bg-primary active:opacity-80"
            >
              <Icon name="phone.fill" size={20} color={c.primaryForeground} />
              <Text className="text-[17px] font-semibold text-primary-foreground">Call now</Text>
            </Pressable>
          ) : (
            <Text className="text-center text-[15px] text-muted-foreground">Add a phone number to call {r.name} from here.</Text>
          )}
          <View className="flex-row gap-item">
            <Button variant="tinted" className="flex-1" onPress={() => snooze(10)}>
              In 10 min
            </Button>
            <Button variant="tinted" className="flex-1" onPress={() => snooze(30)}>
              In 30 min
            </Button>
            <Button variant="tinted" className="flex-1" onPress={done}>
              Done
            </Button>
          </View>
        </View>
      ) : (
        <Button variant="tinted" onPress={() => reopenReminder(r.id).catch(failed)}>
          Mark as not done
        </Button>
      )}

      <View className="rounded-card bg-card px-inset py-stack">
        {r.notes ? <Fact label="About" value={r.notes} /> : undefined}
        {r.phone ? <Fact label="Phone" value={r.phone} /> : undefined}
        <Fact label="Priority" value={PRIORITY[r.priority]} />
        <Fact label="Repeats" value={recurrenceLabel(r.recurrence)} />
        <Fact label="Alert" value={r.sound === "silent" ? "Silent" : r.sound === "voice" ? "Voice reminder" : "Ringtone"} />
        <Fact label="Keep reminding" value={r.repeatUntilAck ? "Until I answer" : "Off"} />
      </View>

      <View className="gap-item">
        <Button variant="tinted" onPress={() => router.push({ pathname: "/edit", params: { id: r.id } })}>
          {open ? "Edit or reschedule" : "Edit"}
        </Button>
        <Pressable accessibilityRole="button" onPress={remove} className="min-h-[44px] items-center justify-center rounded-control active:bg-secondary">
          <Text className="text-[17px] text-destructive">Delete reminder</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

export default function ReminderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { reminders, loaded } = useReminders();
  const now = useNow("minute").getTime();
  const r = reminders.find((x) => x.id === id);
  if (!r) {
    return (
      <View className="flex-1 items-center justify-center gap-item bg-background p-margin">
        <Text className="text-center text-[17px] text-muted-foreground">{loaded ? "This reminder is no longer here." : ""}</Text>
        {loaded ? <Button onPress={() => (router.canGoBack() ? router.back() : router.replace("/reminders"))}>Go back</Button> : undefined}
      </View>
    );
  }
  return <Details r={r} now={now} />;
}
