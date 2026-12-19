import { useState } from "react";
import { FlatList, Text, View } from "react-native";

import { ReminderRow, RowDivider } from "@/components/callmate/ReminderRow";
import { useTabInsets } from "@/components/callmate/useTabInsets";
import { SegmentedControl, useNow } from "@/components/native";
import { readable } from "@/lib/layout";
import { dueAt, statusOf } from "@/lib/reminders/logic";
import { useReminders } from "@/lib/reminders/store";
import type { Reminder } from "@/lib/reminders/types";

type Filter = "all" | "completed" | "missed";

const EMPTY: Record<Filter, string> = {
  all: "Calls you finish or miss will be listed here.",
  completed: "No completed calls yet. Mark a call done and it lands here.",
  missed: "No missed calls.",
};

export default function HistoryScreen() {
  const pad = useTabInsets();
  const now = useNow("minute").getTime();
  const { reminders } = useReminders();
  const [filter, setFilter] = useState<Filter>("all");

  const moment = (r: Reminder) => (r.status === "completed" ? (r.completedAt ?? r.at) : dueAt(r));
  const data = reminders
    .filter((r) => {
      const s = statusOf(r, now);
      if (filter === "completed") return s === "completed";
      if (filter === "missed") return s === "missed";
      return s === "completed" || s === "missed";
    })
    .sort((a, b) => moment(b) - moment(a));
  const done = reminders.filter((r) => r.status === "completed").length;
  const missed = reminders.filter((r) => statusOf(r, now) === "missed").length;

  return (
    <FlatList
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ ...readable, paddingTop: pad.top, paddingBottom: pad.bottom + 32 }}
      data={data}
      keyExtractor={(r) => r.id}
      renderItem={({ item }) => <ReminderRow r={item} now={now} showDay />}
      ItemSeparatorComponent={RowDivider}
      ListHeaderComponent={
        <View className="gap-inset px-margin pb-item pt-inset">
          <View>
            <Text accessibilityRole="header" className="text-[28px] font-bold leading-[34px] tracking-tight text-foreground">
              History
            </Text>
            <Text className="text-[15px] text-muted-foreground">
              {done} completed, {missed} missed
            </Text>
          </View>
          <SegmentedControl
            options={[
              { label: "All", value: "all" },
              { label: "Completed", value: "completed" },
              { label: "Missed", value: "missed" },
            ]}
            value={filter}
            onChange={setFilter}
          />
        </View>
      }
      ListEmptyComponent={<Text className="px-margin py-group text-[15px] text-muted-foreground">{EMPTY[filter]}</Text>}
    />
  );
}
