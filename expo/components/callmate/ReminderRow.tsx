import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";

import { dayLabel, dueAt, initials, statusOf, timeLabel } from "@/lib/reminders/logic";
import type { Reminder } from "@/lib/reminders/types";
import { lamp, useAppColorScheme, useThemeColors } from "@/lib/theme";

import { Icon } from "./Icon";

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2 }} className="items-center justify-center bg-primary/15">
      <Text style={{ fontSize: size * 0.36 }} className="font-semibold text-primary">
        {initials(name)}
      </Text>
    </View>
  );
}

/** The small word under the time: what state the call is in, or why it stands out. */
export function useReminderTag(r: Reminder, now: number): { text: string; color: string; icon?: string } | undefined {
  const c = useThemeColors();
  const flag = lamp[useAppColorScheme()].flag;
  const status = statusOf(r, now);
  if (status === "completed") return { text: "Done", color: c.mutedForeground, icon: "checkmark" };
  if (status === "missed") return { text: "Missed", color: flag };
  if (status === "due") return { text: "Now", color: c.primary };
  if (status === "snoozed") return { text: "Snoozed", color: c.mutedForeground, icon: "zzz" };
  if (r.priority === "high") return { text: "High", color: flag, icon: "flag.fill" };
  if (r.recurrence.kind !== "none") return { text: "Repeats", color: c.mutedForeground, icon: "repeat" };
  if (r.priority === "low") return { text: "Low", color: c.mutedForeground };
  return undefined;
}

/** One call: who, what about, when. The whole row opens it; the tick marks it done. */
export function ReminderRow({ r, now, showDay, onDone }: { r: Reminder; now: number; showDay?: boolean; onDone?: (r: Reminder) => void }) {
  const c = useThemeColors();
  const tag = useReminderTag(r, now);
  const at = r.status === "completed" && r.completedAt ? r.completedAt : dueAt(r);
  const day = dayLabel(at, now);
  const when = showDay && day !== "Today" ? day : timeLabel(at);
  const second = showDay && day !== "Today" ? timeLabel(at) : undefined;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${r.title}, ${day} at ${timeLabel(at)}${tag ? `, ${tag.text}` : ""}`}
      onPress={() => router.push({ pathname: "/reminder/[id]", params: { id: r.id } })}
      className="min-h-[68px] flex-row items-center gap-item px-margin py-item active:bg-secondary"
    >
      <Avatar name={r.name} />
      <View className="flex-1 gap-[2px]">
        <Text className="text-[17px] font-semibold text-foreground">{r.name}</Text>
        {r.notes ? (
          <Text numberOfLines={1} className="text-[15px] text-muted-foreground">
            {r.notes}
          </Text>
        ) : null}
      </View>
      <View className="items-end gap-[2px]">
        <Text style={{ fontVariant: ["tabular-nums"] }} className="text-[15px] font-semibold text-foreground">
          {when}
        </Text>
        {second ? (
          <Text style={{ fontVariant: ["tabular-nums"] }} className="text-[13px] text-muted-foreground">
            {second}
          </Text>
        ) : null}
        {tag ? (
          <View className="flex-row items-center gap-inline">
            {tag.icon ? <Icon name={tag.icon} size={12} color={tag.color} /> : null}
            <Text style={{ color: tag.color }} className="text-[13px] font-medium">
              {tag.text}
            </Text>
          </View>
        ) : null}
      </View>
      {onDone ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Mark call with ${r.name} as done`}
          onPress={() => onDone(r)}
          className="min-h-[44px] min-w-[44px] items-center justify-center active:opacity-60"
        >
          <View className="h-[30px] w-[30px] items-center justify-center rounded-full border-hairline border-muted-foreground">
            <Icon name="checkmark" size={16} color={c.mutedForeground} />
          </View>
        </Pressable>
      ) : null}
    </Pressable>
  );
}

export function RowDivider() {
  // From the text edge to the trailing edge, one device pixel.
  return <View className="ml-[76px] h-hairline bg-border" />;
}
