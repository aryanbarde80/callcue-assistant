import { useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Icon } from "@/components/callmate/Icon";
import { MicOrb, type OrbState } from "@/components/callmate/MicOrb";
import { Input } from "@/components/ui/Input";
import { readable } from "@/lib/layout";
import { usePrefs } from "@/lib/prefs";
import { loadReminders } from "@/lib/reminders/store";
import { useThemeColors } from "@/lib/theme";
import { type Ctx, respond } from "@/lib/voice/assistant";
import { cloudInterpret, useCloudReady } from "@/lib/voice/cloud";
import { assistantDeps } from "@/lib/voice/deps";
import { speak, stopSpeaking } from "@/lib/voice/tts";
import { listenProblemText, useListening } from "@/lib/voice/useListening";

type Message = { id: number; from: "me" | "mate"; text: string };

const STARTERS = ["Remind me to call Rahul tomorrow at 10 AM", "What calls do I have today?", "Which calls did I miss?"];

export default function AssistantScreen() {
  const c = useThemeColors();
  const insets = useSafeAreaInsets();
  const prefs = usePrefs();
  const cloudReady = useCloudReady();
  const { listen } = useLocalSearchParams<{ listen?: string }>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [chips, setChips] = useState<string[]>(STARTERS);
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [typed, setTyped] = useState("");
  const ctx = useRef<Ctx>({});
  const nextId = useRef(1);
  const byVoice = useRef(false);
  const list = useRef<FlatList<Message>>(null);
  const startRef = useRef<() => void>(() => {});

  const send = useCallback(
    async (text: string, spoken: boolean) => {
      const said = text.trim();
      if (!said || busy) return;
      byVoice.current = spoken;
      stopSpeaking();
      setTyped("");
      setChips([]);
      setMessages((m) => [...m, { id: nextId.current++, from: "me", text: said }]);
      setBusy(true);
      await loadReminders();
      const useCloud = prefs.understanding === "cloud" && cloudReady;
      const reply = await respond(said, ctx.current, { ...assistantDeps, interpret: useCloud ? cloudInterpret : undefined }).catch(() => ({
        text: "Something went wrong and nothing was changed. Please try again.",
        ctx: ctx.current,
        chips: undefined,
        asking: false,
      }));
      ctx.current = reply.ctx;
      setBusy(false);
      setMessages((m) => [...m, { id: nextId.current++, from: "mate", text: reply.text }]);
      setChips(reply.chips ?? []);
      if (prefs.voiceReplies) {
        setSpeaking(true);
        speak(reply.text, () => {
          setSpeaking(false);
          // A question asked aloud is answered aloud: the microphone opens again by itself.
          if (reply.asking && byVoice.current) startRef.current();
        });
      }
    },
    [busy, prefs.understanding, prefs.voiceReplies, cloudReady],
  );

  const voice = useListening((text) => send(text, true));
  startRef.current = voice.start;

  useEffect(() => {
    if (listen === "1") voice.start();
    return () => {
      voice.cancel();
      stopSpeaking();
    };
    // Only on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const state: OrbState = voice.listening ? "listening" : busy ? "thinking" : speaking ? "speaking" : "idle";
  const status = voice.listening
    ? voice.partial || "Listening…"
    : busy
      ? "Working on it…"
      : voice.problem
        ? listenProblemText[voice.problem]
        : messages.length
          ? "Tap to speak again"
          : "Tap the microphone and speak";

  const toggleMic = () => {
    stopSpeaking();
    setSpeaking(false);
    if (voice.listening) voice.stop();
    else voice.start();
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}>
      <View className="flex-1 bg-background">
        <FlatList
          ref={list}
          className="flex-1"
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ ...readable, padding: 20, gap: 12, flexGrow: 1, justifyContent: "flex-end" }}
          data={messages}
          keyExtractor={(m) => String(m.id)}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
          renderItem={({ item }) =>
            item.from === "me" ? (
              <View className="max-w-[86%] self-end rounded-card bg-primary px-inset py-item">
                <Text className="text-[17px] leading-[22px] text-primary-foreground">{item.text}</Text>
              </View>
            ) : (
              <View className="max-w-[86%] self-start rounded-card bg-card px-inset py-item">
                <Text className="text-[17px] leading-[22px] text-foreground">{item.text}</Text>
              </View>
            )
          }
          ListEmptyComponent={
            <View className="gap-stack pb-inset">
              <Text accessibilityRole="header" className="text-[28px] font-bold leading-[34px] tracking-tight text-foreground">
                What should I remind you?
              </Text>
              <Text className="text-[17px] leading-[22px] text-muted-foreground">
                Say who to call and when. You can also move, cancel or ask about your calls.
              </Text>
            </View>
          }
        />

        <View style={{ ...readable, paddingBottom: insets.bottom + 12 }} className="gap-item px-margin pt-stack">
          {chips.length ? (
            <View className="flex-row flex-wrap gap-stack">
              {chips.map((chip) => (
                <Pressable
                  key={chip}
                  accessibilityRole="button"
                  onPress={() => send(chip, false)}
                  className="min-h-[44px] justify-center rounded-full bg-card px-inset active:bg-secondary"
                >
                  <Text className="text-[15px] font-medium text-foreground">{chip}</Text>
                </Pressable>
              ))}
            </View>
          ) : undefined}

          <View className="items-center gap-stack py-stack">
            <MicOrb size={104} state={state} onPress={toggleMic} label={voice.listening ? "Stop listening" : "Start listening"} />
            <Text
              accessibilityLiveRegion="polite"
              className={voice.listening && voice.partial ? "text-center text-[17px] leading-[22px] text-foreground" : "text-center text-[15px] text-muted-foreground"}
            >
              {status}
            </Text>
          </View>

          <View className="flex-row items-center gap-stack">
            <Input
              className="flex-1 bg-card"
              value={typed}
              onChangeText={setTyped}
              placeholder="Or type it here"
              returnKeyType="send"
              onSubmitEditing={() => send(typed, false)}
              accessibilityLabel="Type a command"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send"
              disabled={!typed.trim() || busy}
              onPress={() => send(typed, false)}
              className={`min-h-[44px] min-w-[44px] items-center justify-center rounded-full ${typed.trim() ? "bg-primary active:opacity-80" : "bg-muted"}`}
            >
              <Icon name="arrow.up" size={20} color={typed.trim() ? c.primaryForeground : c.mutedForeground} />
            </Pressable>
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
