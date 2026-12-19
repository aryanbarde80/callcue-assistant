import { LinearGradient } from "expo-linear-gradient";
import { useEffect } from "react";
import { Platform, Pressable, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { tick } from "@/lib/haptics";
import { tempo, useReduceMotion } from "@/lib/motion";
import { lamp, useAppColorScheme } from "@/lib/theme";

import { Icon } from "./Icon";

export type OrbState = "idle" | "listening" | "thinking" | "speaking";

function Ring({ size, color, delay, period, on }: { size: number; color: string; delay: number; period: number; on: boolean }) {
  const t = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(t);
    t.value = 0;
    if (on) t.value = withDelay(delay, withRepeat(withTiming(1, { duration: period, easing: Easing.out(Easing.quad) }), -1, false));
    return () => cancelAnimation(t);
  }, [on, delay, period, t]);
  const style = useAnimatedStyle(() => ({ opacity: (1 - t.value) * 0.32, transform: [{ scale: 1 + t.value * 0.7 }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: "absolute", width: size, height: size, borderRadius: size / 2, backgroundColor: color }, style]}
    />
  );
}

/** The call lamp: CallMate's one committed color. It rings outward while it listens. */
export function MicOrb({ size = 168, state = "idle", onPress, label }: { size?: number; state?: OrbState; onPress: () => void; label: string }) {
  const light = lamp[useAppColorScheme()];
  const still = useReduceMotion();
  const press = useSharedValue(1);
  const glow = useSharedValue(1);

  useEffect(() => {
    cancelAnimation(glow);
    glow.value = 1;
    if (state === "thinking" && !still) {
      glow.value = withRepeat(withSequence(withTiming(0.55, { duration: 520 }), withTiming(1, { duration: 520 })), -1, false);
    }
    return () => cancelAnimation(glow);
  }, [state, still, glow]);

  const disc = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ scale: press.value }] }));
  const rings = state === "listening" ? 3 : state === "speaking" ? 2 : state === "idle" ? 1 : 0;
  const period = state === "listening" ? 1500 : state === "speaking" ? 2100 : 3200;
  const shadow =
    Platform.OS === "web"
      ? ({ boxShadow: `0 14px 34px ${light.base}55, 0 2px 6px ${light.base}40` } as object)
      : { shadowColor: light.base, shadowOpacity: 0.38, shadowRadius: 18, shadowOffset: { width: 0, height: 12 }, elevation: 10 };

  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      {[0, 1, 2].map((i) => (
        <Ring key={`${state}-${i}`} size={size} color={light.top} delay={(period / 3) * i} period={period} on={!still && i < rings} />
      ))}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPressIn={() => {
          press.value = withSpring(0.95, { dampingRatio: 1, duration: tempo.press });
        }}
        onPressOut={() => {
          press.value = withSpring(1, { dampingRatio: 1, duration: tempo.press });
        }}
        onPress={() => {
          tick();
          onPress();
        }}
        style={{ width: size, height: size, borderRadius: size / 2 }}
      >
        <Animated.View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: light.base }, shadow, disc]}>
          <LinearGradient
            colors={[light.top, light.base]}
            start={{ x: 0.2, y: 0 }}
            end={{ x: 0.8, y: 1 }}
            style={{ flex: 1, borderRadius: size / 2, alignItems: "center", justifyContent: "center" }}
          >
            <Icon name={state === "speaking" ? "waveform" : state === "thinking" ? "ellipsis" : "mic.fill"} size={size * 0.36} color={light.glyph} />
          </LinearGradient>
        </Animated.View>
      </Pressable>
    </View>
  );
}
