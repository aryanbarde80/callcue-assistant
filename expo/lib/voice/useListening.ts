import { useCallback, useRef, useState } from "react";

import { Speech, useSpeechRecognitionEvent } from "../speech";

export type ListenProblem = "unavailable" | "denied" | "nothing" | "failed";

export const listenProblemText: Record<ListenProblem, string> = {
  unavailable: "Voice input isn't available on this device. You can type instead.",
  denied: "CallMate can't use the microphone. Allow it in Settings, or type instead.",
  nothing: "I didn't hear anything. Tap the microphone to try again.",
  failed: "I couldn't hear that properly. Try again, or type instead.",
};

/** The phone's own speech recognition: live words while the person talks, then the finished sentence once. */
export function useListening(onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState("");
  const [problem, setProblem] = useState<ListenProblem | null>(null);
  const heard = useRef("");
  const latest = useRef(onFinal);
  latest.current = onFinal;

  useSpeechRecognitionEvent("start", () => setListening(true));
  useSpeechRecognitionEvent("result", (e) => {
    const text = e.results[0]?.transcript ?? "";
    heard.current = text;
    setPartial(text);
  });
  useSpeechRecognitionEvent("end", () => {
    setListening(false);
    const text = heard.current.trim();
    heard.current = "";
    setPartial("");
    if (text) latest.current(text);
  });
  useSpeechRecognitionEvent("error", (e) => {
    setListening(false);
    if (e.error === "aborted") return;
    setProblem(e.error === "not-allowed" || e.error === "service-not-allowed" ? "denied" : e.error === "no-speech" ? "nothing" : "failed");
  });

  const start = useCallback(async () => {
    setProblem(null);
    heard.current = "";
    setPartial("");
    const recognizer = Speech?.ExpoSpeechRecognitionModule;
    if (!recognizer) {
      setProblem("unavailable");
      return;
    }
    try {
      const permission = await recognizer.requestPermissionsAsync();
      if (!permission.granted) {
        setProblem("denied");
        return;
      }
      recognizer.start({ lang: "en-US", interimResults: true, continuous: false });
    } catch {
      setProblem("unavailable");
    }
  }, []);

  const stop = useCallback(() => {
    try {
      Speech?.ExpoSpeechRecognitionModule.stop();
    } catch {}
  }, []);

  const cancel = useCallback(() => {
    heard.current = "";
    try {
      Speech?.ExpoSpeechRecognitionModule.abort();
    } catch {}
    setListening(false);
    setPartial("");
  }, []);

  return { listening, partial, problem, start, stop, cancel, available: !!Speech };
}
