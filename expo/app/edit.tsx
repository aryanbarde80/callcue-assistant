import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { DateField, SegmentedControl, Toggle } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { readable } from "@/lib/layout";
import { confirmAlert } from "@/lib/notify";
import { usePrefs } from "@/lib/prefs";
import { dueAt, HOUR, isActive, sameName, WEEKDAY_NAMES } from "@/lib/reminders/logic";
import { addReminder, getReminder, updateReminder, useReminders } from "@/lib/reminders/store";
import type { AlertSound, Priority, Recurrence } from "@/lib/reminders/types";
import { cn } from "@/lib/utils";

type Repeat = Recurrence["kind"];

const REPEATS: { label: string; value: Repeat }[] = [
  { label: "Never", value: "none" },
  { label: "Daily", value: "daily" },
  { label: "Weekdays", value: "weekdays" },
  { label: "Weekly", value: "weekly" },
  { label: "Monthly", value: "monthly" },
];

const ALERT_NOTE: Record<AlertSound, string> = {
  voice: "A voice tells you it's time for your call. With CallMate open, it says the name too.",
  ringtone: "The alert rings like an incoming call.",
  silent: "The alert shows on screen without a sound.",
};

function Label({ children }: { children: string }) {
  return <Text className="text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">{children}</Text>;
}

function nextHour(): Date {
  const d = new Date(Date.now() + HOUR);
  d.setMinutes(0, 0, 0);
  return d;
}

export default function EditScreen() {
  const params = useLocalSearchParams<{ id?: string; name?: string; phone?: string }>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const prefs = usePrefs();
  const { reminders } = useReminders();
  const existing = params.id ? getReminder(params.id) : undefined;

  const [name, setName] = useState(existing?.name ?? params.name ?? "");
  const [phone, setPhone] = useState(existing?.phone ?? params.phone ?? "");
  const [title, setTitle] = useState(existing && existing.title !== `Call ${existing.name}` ? existing.title : "");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [when, setWhen] = useState(() => (existing ? new Date(dueAt(existing)) : nextHour()));
  const [priority, setPriority] = useState<Priority>(existing?.priority ?? "medium");
  const [repeat, setRepeat] = useState<Repeat>(existing?.recurrence.kind ?? "none");
  const [sound, setSound] = useState<AlertSound>(existing?.sound ?? prefs.alertSound);
  const [keep, setKeep] = useState(existing?.repeatUntilAck ?? prefs.repeatByDefault);
  const [error, setError] = useState<{ field: "name" | "when"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const who = name.trim();
    if (!who) return setError({ field: "name", text: "Add who the call is with." });
    const at = new Date(when);
    at.setSeconds(0, 0);
    if (at.getTime() <= Date.now() && (!existing || existing.status !== "completed")) {
      return setError({ field: "when", text: "That time has already passed. Pick a later one." });
    }
    const twin = reminders.find(
      (r) => r.id !== existing?.id && isActive(r) && sameName(r.name, who) && Math.abs(dueAt(r) - at.getTime()) < 60_000,
    );
    if (twin) return setError({ field: "when", text: `You already have a reminder to call ${who} at that time.` });

    const recurrence: Recurrence = repeat === "weekly" ? { kind: "weekly", weekday: at.getDay() } : { kind: repeat };
    const fields = {
      name: who,
      phone: phone.trim() || undefined,
      title: title.trim() || `Call ${who}`,
      notes: notes.trim(),
      at: at.getTime(),
      priority,
      recurrence,
      sound,
      repeatUntilAck: keep,
    };
    setSaving(true);
    try {
      const saved = existing
        ? await updateReminder(existing.id, {
            ...fields,
            snoozedUntil: undefined,
            status: existing.status === "completed" ? "completed" : "upcoming",
            sample: undefined,
          })
        : await addReminder(fields);
      const alerting = saved && saved.status !== "completed" ? await confirmAlert(saved.id) : true;
      toast.show({ message: alerting ? "Reminder saved" : "Saved, but alerts are off on this phone" });
      if (router.canGoBack()) router.back();
      else router.replace("/reminders");
    } catch {
      setError({ field: "when", text: "Couldn't save this on your phone. Please try again." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ ...readable, padding: 20, paddingBottom: insets.bottom + 32, gap: 32 }}
      >
        <View className="gap-stack">
          <Label>Who to call</Label>
          <Input
            className="bg-card"
            value={name}
            onChangeText={(v) => {
              setName(v);
              setError(null);
            }}
            placeholder="Name"
            autoCapitalize="words"
            textContentType="name"
            autoFocus={!existing && !params.name}
            accessibilityLabel="Name"
          />
          {error?.field === "name" ? <Text className="text-[15px] text-destructive">{error.text}</Text> : undefined}
          <Input
            className="bg-card"
            value={phone}
            onChangeText={setPhone}
            placeholder="Phone number (optional)"
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            accessibilityLabel="Phone number"
          />
          {prefs.contactsOn ? (
            <Button variant="ghost" className="self-start" onPress={() => router.push("/contacts")}>
              Choose from contacts
            </Button>
          ) : undefined}
        </View>

        <View className="gap-stack">
          <Label>When</Label>
          <View className="rounded-card bg-card px-inset py-stack">
            <DateField
              label="Date"
              value={when}
              onChange={(d) => {
                setWhen(d);
                setError(null);
              }}
            />
            <DateField
              label="Time"
              mode="time"
              value={when}
              onChange={(d) => {
                setWhen(d);
                setError(null);
              }}
            />
          </View>
          {error?.field === "when" ? <Text className="text-[15px] text-destructive">{error.text}</Text> : undefined}
        </View>

        <View className="gap-stack">
          <Label>About the call</Label>
          <Input className="bg-card" value={notes} onChangeText={setNotes} placeholder="Purpose or notes" accessibilityLabel="Purpose or notes" />
          <Input
            className="bg-card"
            value={title}
            onChangeText={setTitle}
            placeholder={`Title (${name.trim() ? `Call ${name.trim()}` : "Call …"})`}
            accessibilityLabel="Reminder title"
          />
        </View>

        <View className="gap-stack">
          <Label>Priority</Label>
          <SegmentedControl<Priority>
            options={[
              { label: "Low", value: "low" },
              { label: "Medium", value: "medium" },
              { label: "High", value: "high" },
            ]}
            value={priority}
            onChange={setPriority}
          />
        </View>

        <View className="gap-stack">
          <Label>Repeat</Label>
          <View className="flex-row flex-wrap gap-stack">
            {REPEATS.map((o) => {
              const selected = o.value === repeat;
              return (
                <Pressable
                  key={o.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setRepeat(o.value)}
                  className={cn("min-h-[44px] justify-center rounded-full px-inset", selected ? "bg-primary" : "bg-card active:bg-secondary")}
                >
                  <Text className={cn("text-[15px] font-medium", selected ? "text-primary-foreground" : "text-foreground")}>{o.label}</Text>
                </Pressable>
              );
            })}
          </View>
          {repeat === "weekly" ? <Text className="text-[15px] text-muted-foreground">Every {WEEKDAY_NAMES[when.getDay()]}</Text> : undefined}
        </View>

        <View className="gap-stack">
          <Label>Alert</Label>
          <SegmentedControl<AlertSound>
            options={[
              { label: "Voice", value: "voice" },
              { label: "Ringtone", value: "ringtone" },
              { label: "Silent", value: "silent" },
            ]}
            value={sound}
            onChange={setSound}
          />
          <Text className="text-[13px] leading-[18px] text-muted-foreground">{ALERT_NOTE[sound]}</Text>
        </View>

        <View className="gap-item rounded-card bg-card p-inset">
          <Toggle label="Keep reminding me" detail="Three more nudges, two minutes apart" value={keep} onChange={setKeep} />
        </View>

        <Button className="min-h-[52px] rounded-full" disabled={saving} onPress={save}>
          {existing ? "Save changes" : "Save reminder"}
        </Button>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
