import { router } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Avatar, RowDivider } from "@/components/callmate/ReminderRow";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { allContacts, askForContacts, contactsAvailable } from "@/lib/contacts";
import { readable } from "@/lib/layout";
import { setPrefs, usePrefs } from "@/lib/prefs";
import type { ContactMatch } from "@/lib/voice/assistant";

export default function ContactsScreen() {
  const insets = useSafeAreaInsets();
  const prefs = usePrefs();
  const [contacts, setContacts] = useState<ContactMatch[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");

  const load = () => {
    setFailed(false);
    allContacts()
      .then(setContacts)
      .catch(() => setFailed(true));
  };
  useEffect(load, [prefs.contactsOn]);

  const connect = async () => {
    const answer = await askForContacts();
    await setPrefs({ contactsOn: answer.granted });
  };

  const q = query.trim().toLowerCase();
  const shown = (contacts ?? []).filter((c) => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q));

  if (!contactsAvailable || !prefs.contactsOn) {
    return (
      <View className="flex-1 justify-center gap-item bg-background p-margin">
        <Text accessibilityRole="header" className="text-[22px] font-bold text-foreground">
          {contactsAvailable ? "Connect your contacts" : "Contacts aren't available here"}
        </Text>
        <Text className="text-[17px] leading-[22px] text-muted-foreground">
          {contactsAvailable
            ? "CallMate can look up the person you name so a reminder opens the dialer with their number. It reads names and numbers only, and they stay on this phone."
            : "Contacts can be connected in the app installed on your phone. You can still type a number on any reminder."}
        </Text>
        {contactsAvailable ? <Button onPress={connect}>Connect contacts</Button> : undefined}
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <FlatList
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ ...readable, paddingBottom: insets.bottom + 32 }}
        data={shown}
        keyExtractor={(c, i) => `${c.name}-${c.phone}-${i}`}
        ItemSeparatorComponent={RowDivider}
        ListHeaderComponent={
          <View className="gap-stack p-margin">
            <Input className="bg-card" value={query} onChangeText={setQuery} placeholder="Search contacts" accessibilityLabel="Search contacts" />
            <Text className="text-[15px] text-muted-foreground">Choose someone to set a call reminder for.</Text>
          </View>
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remind me to call ${item.name}`}
            onPress={() => router.replace({ pathname: "/edit", params: { name: item.name, phone: item.phone } })}
            className="min-h-[64px] flex-row items-center gap-item px-margin py-stack active:bg-secondary"
          >
            <Avatar name={item.name} />
            <View className="flex-1">
              <Text className="text-[17px] font-semibold text-foreground">{item.name}</Text>
              <Text className="text-[15px] text-muted-foreground">
                {item.label ? `${item.label} · ` : ""}
                {item.phone}
              </Text>
            </View>
          </Pressable>
        )}
        ListEmptyComponent={
          failed ? (
            <View className="items-start gap-item p-margin">
              <Text className="text-[15px] text-muted-foreground">Your contacts couldn't be read.</Text>
              <Button onPress={load}>Retry</Button>
            </View>
          ) : contacts ? (
            <Text className="p-margin text-[15px] text-muted-foreground">{q ? "No contact matches that." : "No contacts with a phone number yet."}</Text>
          ) : (
            <View className="gap-item p-margin">
              <View className="h-[44px] rounded-control bg-muted" />
              <View className="h-[44px] rounded-control bg-muted" />
              <View className="h-[44px] rounded-control bg-muted" />
            </View>
          )
        }
      />
    </KeyboardAvoidingView>
  );
}
