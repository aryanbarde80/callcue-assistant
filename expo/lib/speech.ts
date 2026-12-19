import { requireOptionalNativeModule } from "expo";
import type * as SpeechModule from "expo-speech-recognition";
import { Platform } from "react-native";

// Speech to text is not in every build of the app: without it the microphone says so and typing still works.
export const Speech: typeof SpeechModule | null = Platform.OS === "web" || requireOptionalNativeModule("ExpoSpeechRecognition") ? require("expo-speech-recognition") : null;

export const useSpeechRecognitionEvent: typeof SpeechModule.useSpeechRecognitionEvent = Speech?.useSpeechRecognitionEvent ?? (() => {});
