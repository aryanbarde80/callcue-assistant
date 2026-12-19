import { router } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";

import { Icon } from "@/components/callmate/Icon";
import { ReminderRow, RowDivider } from "@/components/callmate/ReminderRow";
import { useTabInsets } from "@/components/callmate/useTabInsets";
import { SegmentedControl, useNow } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { readable } from "@/lib/layout";
import { dueAt, isActive, statusOf } from "@/lib/reminders/logic";
import { completeReminder, reopenReminder, useReminders } from "@/lib/reminders/store";
import type { Reminder } from "@/lib/reminders/types";
import { useThemeColors } from "@/lib/theme";

type Filter = "upcoming" | "snoozed" | "missed";

const EMPTY: Record<Filter, string> = {
  upcoming: "No upcoming calls. Reminders you set will wait here.",
  snoozed: "Nothing snoozed. A reminder you put off shows up here.",
  missed: "No missed calls.",
};

export default function RemindersScreen() {
  const c = useThemeColors();
  const pad = useTabInsets();
  const toast = useToast();
  const now = useNow("minute").getTime();
  const { reminders } = useReminders();
  const [filter, setFilter] = useState<Filter>("upcoming");

  const data = reminders
    .filter(isActive)
    .filter((r) => {
      const s = statusOf(r, now);
      if (filter === "missed") return s === "missed";
      if (filter === "snoozed") return s === "snoozed";
      return s === "upcoming" || s === "due";
    })
    .sort((a, b) => (filter === "missed" ? dueAt(b) - dueAt(a) : dueAt(a) - dueAt(b)));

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

  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ ...readable, paddingTop: pad.top, paddingBottom: pad.bottom + 32 }}
      data={data}
      keyExtractor={(r) => r.id}
      renderItem={({ item }) => <ReminderRow r={item} now={now} showDay onDone={markDone} />}
      ItemSeparatorComponent={RowDivider}
      ListHeaderComponent={
        <View className="gap-inset px-margin pb-item pt-inset">
          <View className="flex-row items-center justify-between">
            <Text accessibilityRole="header" className="text-[28px] font-bold leading-[34px] tracking-tight text-foreground">
              Reminders
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add reminder"
              onPress={() => router.push("/edit")}
              className="min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-primary active:opacity-80"
            >
              <Icon name="plus" size={22} color={c.primaryForeground} />
            </Pressable>
          </View>
          <SegmentedControl
            options={[
              { label: "Upcoming", value: "upcoming" },
              { label: "Snoozed", value: "snoozed" },
              { label: "Missed", value: "missed" },
            ]}
            value={filter}
            onChange={setFilter}
          />
        </View>
      }
      ListEmptyComponent={
        <View className="items-start gap-item px-margin py-group">
          <Text className="text-[15px] text-muted-foreground">{EMPTY[filter]}</Text>
          {filter === "upcoming" ? <Button onPress={() => router.push("/edit")}>Add a reminder</Button> : undefined}
        </View>
      }
    />
  );
}
