import { requireOptionalNativeModule } from "expo";
import type * as TtsModule from "expo-speech";
import { Platform } from "react-native";

const Tts: typeof TtsModule | null = Platform.OS === "web" || requireOptionalNativeModule("ExpoSpeech") ? require("expo-speech") : null;

export const canSpeak = !!Tts;

/** Says the reply aloud. `onDone` always runs, also when the phone cannot speak. */
export function speak(text: string, onDone?: () => void) {
  if (!Tts) {
    onDone?.();
    return;
  }
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    onDone?.();
  };
  try {
    Tts.stop();
    Tts.speak(text.replace(/[“”"]/g, ""), { rate: 1, onDone: finish, onStopped: finish, onError: finish });
    // Some browsers never report the end of speech.
    setTimeout(finish, 2500 + text.length * 90);
  } catch {
    finish();
  }
}

export function stopSpeaking() {
  try {
    Tts?.stop();
  } catch {}
}
