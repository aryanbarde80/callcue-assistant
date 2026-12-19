import { router } from "expo-router";
import { FlatList, Pressable, Text, View } from "react-native";

import { Icon } from "@/components/callmate/Icon";
import { MicOrb } from "@/components/callmate/MicOrb";
import { ReminderRow, RowDivider } from "@/components/callmate/ReminderRow";
import { useTabInsets } from "@/components/callmate/useTabInsets";
import { useNow } from "@/components/native";
import { useToast } from "@/components/ui/Toast";
import { readable } from "@/lib/layout";
import { dueAt, isActive, MONTH_NAMES, sameDay, statusOf, WEEKDAY_NAMES } from "@/lib/reminders/logic";
import { clearSamples, completeReminder, reopenReminder, useReminders } from "@/lib/reminders/store";
import type { Reminder } from "@/lib/reminders/types";
import { useThemeColors } from "@/lib/theme";

function greeting(hour: number): string {
  if (hour < 5) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function QuickAction({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  const c = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="min-h-[84px] flex-1 justify-between rounded-card bg-card p-inset active:bg-secondary"
    >
      <Icon name={icon} size={22} color={c.primary} />
      <Text className="text-[15px] font-semibold text-foreground">{label}</Text>
    </Pressable>
  );
}

export default function HomeScreen() {
  const c = useThemeColors();
  const pad = useTabInsets();
  const toast = useToast();
  const date = useNow("minute");
  const now = date.getTime();
  const { reminders, loaded } = useReminders();

  const active = reminders.filter(isActive);
  const today = active
    .filter((r) => sameDay(dueAt(r), now) && statusOf(r, now) !== "missed")
    .sort((a, b) => dueAt(a) - dueAt(b));
  const missed = active.filter((r) => statusOf(r, now) === "missed").length;
  const examples = reminders.some((r) => r.sample);

  const markDone = async (r: Reminder) => {
    try {
      await completeReminder(r.id);
      toast.show({
        message: `Call with ${r.name} marked done`,
        action: r.recurrence.kind === "none" ? { label: "Undo", onPress: () => reopenReminder(r.id) } : undefined,
      });
    } catch {
      toast.show({ message: "Couldn't save that. Try again." });
    }
  };

  const header = (
    <View>
      <View className="flex-row items-start justify-between px-margin pt-inset">
        <View className="flex-1">
          <Text accessibilityRole="header" className="text-[28px] font-bold leading-[34px] tracking-tight text-foreground">
            {greeting(date.getHours())}
          </Text>
          <Text className="text-[15px] text-muted-foreground">
            {WEEKDAY_NAMES[date.getDay()]}, {date.getDate()} {MONTH_NAMES[date.getMonth()]}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Settings"
          onPress={() => router.navigate("/settings")}
          className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-card active:bg-secondary"
        >
          <Icon name="person.crop.circle" size={24} color={c.foreground} />
        </Pressable>
      </View>

      <View className="items-center gap-inset pb-pause pt-pause">
        <MicOrb onPress={() => router.push({ pathname: "/assistant", params: { listen: "1" } })} label="Speak a reminder" />
        <View className="items-center gap-inline pt-inset">
          <Text className="text-[22px] font-semibold tracking-tight text-foreground">What should I remind you?</Text>
          <Text className="text-[15px] text-muted-foreground">Just speak naturally.</Text>
        </View>
      </View>

      <View className="flex-row items-baseline justify-between px-margin pb-stack">
        <Text accessibilityRole="header" className="text-[22px] font-bold tracking-tight text-foreground">
          Today's reminders
        </Text>
        {examples ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear example calls"
            hitSlop={12}
            onPress={() => clearSamples().catch(() => toast.show({ message: "Couldn't clear the examples. Try again." }))}
            className="active:opacity-60"
          >
            <Text className="text-[15px] font-medium text-primary">Clear examples</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );

  const footer = (
    <View className="gap-group px-margin pt-inset">
      {missed ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.navigate("/history")}
          className="min-h-[52px] flex-row items-center justify-between rounded-control bg-card px-inset active:bg-secondary"
        >
          <Text className="text-[15px] font-medium text-foreground">
            {missed} missed call{missed === 1 ? "" : "s"} to catch up on
          </Text>
          <Icon name="chevron.right" size={16} color={c.mutedForeground} />
        </Pressable>
      ) : null}
      <View className="flex-row gap-item">
        <QuickAction icon="plus" label="Add reminder" onPress={() => router.push("/edit")} />
        <QuickAction icon="bell" label="Upcoming calls" onPress={() => router.navigate("/reminders")} />
        <QuickAction icon="checkmark.circle" label="Completed calls" onPress={() => router.navigate("/history")} />
      </View>
    </View>
  );

  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ ...readable, paddingTop: pad.top, paddingBottom: pad.bottom + 32 }}
      data={today}
      keyExtractor={(r) => r.id}
      renderItem={({ item }) => <ReminderRow r={item} now={now} onDone={markDone} />}
      ItemSeparatorComponent={RowDivider}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      ListEmptyComponent={
        loaded ? (
          <Text className="px-margin py-inset text-[15px] text-muted-foreground">No calls left for today. Tap the microphone to add one.</Text>
        ) : (
          <View className="gap-item px-margin py-item">
            <View className="h-[44px] rounded-control bg-muted" />
            <View className="h-[44px] rounded-control bg-muted" />
          </View>
        )
      }
    />
  );
}
