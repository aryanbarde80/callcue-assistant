import { router } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { Linking, Platform, ScrollView, Text, View } from "react-native";

import { useTabInsets } from "@/components/callmate/useTabInsets";
import { SegmentedControl, Toggle } from "@/components/native";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { askForContacts, contactsAllowed, contactsAvailable, forgetContacts } from "@/lib/contacts";
import { readable } from "@/lib/layout";
import { useNotificationPermission } from "@/lib/os/notifications";
import { callNotifications } from "@/lib/notify";
import { type Appearance, setPrefs, usePrefs } from "@/lib/prefs";
import type { AlertSound } from "@/lib/reminders/types";
import { addSamples, clearSamples, useReminders } from "@/lib/reminders/store";
import { Speech } from "@/lib/speech";
import { canSpeak } from "@/lib/voice/tts";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-stack">
      <Text accessibilityRole="header" className="px-inset text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </Text>
      <View className="gap-item rounded-card bg-card p-inset">{children}</View>
    </View>
  );
}

function Note({ children }: { children: string }) {
  return <Text className="text-[13px] leading-[18px] text-muted-foreground">{children}</Text>;
}

export default function SettingsScreen() {
  const pad = useTabInsets();
  const toast = useToast();
  const prefs = usePrefs();
  const notifications = useNotificationPermission();
  const { reminders } = useReminders();
  const [contactsOk, setContactsOk] = useState(false);
  const examples = reminders.some((r) => r.sample);

  useEffect(() => {
    contactsAllowed().then(setContactsOk);
  }, [prefs.contactsOn]);

  const toggleContacts = async (on: boolean) => {
    if (!on) {
      forgetContacts();
      await setPrefs({ contactsOn: false });
      return;
    }
    const answer = await askForContacts();
    setContactsOk(answer.granted);
    await setPrefs({ contactsOn: answer.granted });
    if (!answer.granted) toast.show({ message: "Contacts weren't allowed, so nothing was read." });
  };

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ ...readable, paddingTop: pad.top, paddingBottom: pad.bottom + 32 }}
    >
      <View className="gap-group px-margin pt-inset">
        <Text accessibilityRole="header" className="text-[28px] font-bold leading-[34px] tracking-tight text-foreground">
          Settings
        </Text>

        <Section title="Voice">
          <Note>CallMate understands what you say on this phone. It needs no account, and your reminders and alerts keep working without a connection.</Note>
          <Toggle
            label="Speak replies"
            detail={canSpeak ? "CallMate answers out loud" : "Not available on this device"}
            value={prefs.voiceReplies && canSpeak}
            disabled={!canSpeak}
            onChange={(voiceReplies) => setPrefs({ voiceReplies })}
          />
          {Speech ? undefined : <Note>Voice input isn't available on this device, so the assistant takes typed commands.</Note>}
        </Section>

        <Section title="Notifications">
          <View className="gap-inline">
            <Text className="text-[17px] text-foreground">{notifications.allowed ? "Reminder alerts are on" : "Reminder alerts are off"}</Text>
            <Note>
              {notifications.allowed
                ? "When a call is due you'll see “Time to call…” with Call Now, Remind Me in 10 or 30 Minutes, and Mark as Done."
                : Platform.OS === "web"
                  ? "Alerts are delivered by the installed phone app. Reminders are still saved here."
                  : "Reminders are saved, but the phone won't alert you until notifications are allowed."}
            </Note>
          </View>
          {!notifications.allowed && Platform.OS !== "web" ? (
            <Button variant="tinted" onPress={() => (notifications.state === "denied" ? notifications.openSettings() : notifications.ask())}>
              {notifications.state === "denied" ? "Open phone settings" : "Turn on alerts"}
            </Button>
          ) : undefined}
          <Text className="text-[17px] text-foreground">Alert me with</Text>
          <SegmentedControl<AlertSound>
            options={[
              { label: "Voice", value: "voice" },
              { label: "Ringtone", value: "ringtone" },
              { label: "Silent", value: "silent" },
            ]}
            value={prefs.alertSound}
            onChange={(alertSound) => setPrefs({ alertSound })}
          />
          <Note>
            {prefs.alertSound === "voice"
              ? "A voice tells you it's time for your call. With CallMate open, it says the name too. Used for new reminders; each one can be changed."
              : prefs.alertSound === "ringtone"
                ? "The alert rings like an incoming call. Used for new reminders; each one can be changed."
                : "The alert shows without a sound. Used for new reminders; each one can be changed."}
          </Note>
          {notifications.allowed && Platform.OS !== "web" ? (
            <Button
              variant="tinted"
              onPress={() =>
                callNotifications
                  .sendTest(
                    prefs.alertSound === "voice" ? "callVoice" : prefs.alertSound === "ringtone" ? "callRing" : "callQuiet",
                    "Time to call Rahul!",
                    "This is a test alert from CallMate.",
                  )
                  .then(() => toast.show({ message: "Test alert in 8 seconds. Leave CallMate to hear it." }))
                  .catch(() => toast.show({ message: "Couldn't send the test alert. Try again." }))
              }
            >
              Send a test alert
            </Button>
          ) : undefined}
          <Toggle
            label="Keep reminding me"
            detail="New reminders nudge three more times, two minutes apart, until you answer"
            value={prefs.repeatByDefault}
            onChange={(repeatByDefault) => setPrefs({ repeatByDefault })}
          />
        </Section>

        <Section title="Contacts">
          <Toggle
            label="Use my contacts"
            detail={contactsAvailable ? "Finds the number when you name someone" : "Not available on this device"}
            value={prefs.contactsOn && contactsOk}
            disabled={!contactsAvailable}
            onChange={toggleContacts}
          />
          <Note>CallMate only reads names and numbers, only after you allow it, and they stay on this phone.</Note>
          {prefs.contactsOn && contactsOk ? (
            <Button variant="tinted" onPress={() => router.push("/contacts")}>
              Browse contacts
            </Button>
          ) : undefined}
          {contactsAvailable && !contactsOk && prefs.contactsOn ? (
            <Button variant="tinted" onPress={() => Linking.openSettings()}>
              Open phone settings
            </Button>
          ) : undefined}
        </Section>

        <Section title="Appearance">
          <SegmentedControl<Appearance>
            options={[
              { label: "Automatic", value: "system" },
              { label: "Light", value: "light" },
              { label: "Dark", value: "dark" },
            ]}
            value={prefs.appearance}
            onChange={(appearance) => setPrefs({ appearance })}
          />
        </Section>

        <Section title="Example calls">
          <Note>
            {examples
              ? "Some of the calls shown are examples. They never send an alert."
              : "Fill CallMate with a made-up week of calls to try it out. Examples never send an alert, and your own reminders stay as they are."}
          </Note>
          <Button
            variant="tinted"
            onPress={() =>
              addSamples()
                .then(() => toast.show({ message: "Example calls added" }))
                .catch(() => toast.show({ message: "Couldn't add the examples. Try again." }))
            }
          >
            {examples ? "Refresh example calls" : "Add example calls"}
          </Button>
          {examples ? (
            <Button
              variant="tinted"
              onPress={() =>
                clearSamples()
                  .then(() => toast.show({ message: "Example calls cleared" }))
                  .catch(() => toast.show({ message: "Couldn't clear the examples. Try again." }))
              }
            >
              Clear example calls
            </Button>
          ) : undefined}
        </Section>

        <View className="items-center gap-inline pt-inset">
          <Text className="text-[22px] font-bold tracking-tighter text-foreground">CallMate</Text>
          <Text className="text-[13px] text-muted-foreground">Never forget an important call.</Text>
        </View>
      </View>
    </ScrollView>
  );
}
