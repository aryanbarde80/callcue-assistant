import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { colorScheme, useColorScheme } from "nativewind";
import { type ColorValue, DynamicColorIOS, Platform, StyleSheet } from "react-native";

export { innerRadius, radius } from "./radius";

// Spacing steps in pt; the same names as the Tailwind spacing tokens.
export const space = { inline: 4, stack: 8, item: 12, inset: 16, margin: 20, group: 32, pause: 48, hero: 96 } as const;

// One device pixel: the width of every separator line (`border-hairline`, `h-hairline` in classes).
export const hairline = StyleSheet.hairlineWidth;

// Hex mirror of the RGB channels in global.css — change a token in both places.
export const palette = {
  light: {
    background: "#f6f8f7",
    foreground: "#0d1512",
    card: "#ffffff",
    cardForeground: "#0d1512",
    primary: "#0b6b43",
    primaryForeground: "#ffffff",
    secondary: "#e6eae8",
    secondaryForeground: "#0d1512",
    muted: "#e9ecea",
    mutedForeground: "#56605b",
    destructive: "#c81e1e",
    destructiveForeground: "#ffffff",
    border: "#e1e5e3",
    input: "#e9ecea",
  },
  dark: {
    background: "#0a0f0d",
    foreground: "#f2f6f4",
    card: "#151b18",
    cardForeground: "#f2f6f4",
    primary: "#3fd08d",
    primaryForeground: "#06130d",
    secondary: "#222a26",
    secondaryForeground: "#f2f6f4",
    muted: "#222a26",
    mutedForeground: "#9ba7a1",
    destructive: "#ff6b60",
    destructiveForeground: "#1a0503",
    border: "#29312d",
    input: "#222a26",
  },
} as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = (typeof palette)[ColorScheme];

// NativeWind's store is what `dark:` utilities read, so hook colors and utilities cannot disagree.
export function useAppColorScheme(): ColorScheme {
  return useColorScheme().colorScheme === "dark" ? "dark" : "light";
}

export function useThemeColors(): ThemeColors {
  return palette[useAppColorScheme()];
}

/**
 * A color with a light and a dark value, for style props on every platform (`DynamicColorIOS` throws on Android).
 *
 * iOS swaps it natively when the appearance changes. Android and web return the value for the scheme at the time
 * of the call, so call it while rendering a component that re-renders on a scheme change (one using `useThemeColors`).
 */
export function dynamicColor(light: string, dark: string): ColorValue {
  if (Platform.OS === "ios") return DynamicColorIOS({ light, dark });
  return colorScheme.get() === "dark" ? dark : light;
}

function navigationTheme(scheme: ColorScheme, base: Theme): Theme {
  const colors = palette[scheme];
  return {
    ...base,
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.card,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };
}

export const navigationThemes: Record<ColorScheme, Theme> = {
  light: navigationTheme("light", DefaultTheme),
  dark: navigationTheme("dark", DarkTheme),
};

// CallMate's idea: the phone's own call lamp. One green disc that rings outward when it listens; everything else stays quiet.
// The lamp's light, from its lit top to its deep base, and the amber of a flagged call.
export const lamp = {
  light: { top: "#1fa56b", base: "#0b6b43", glyph: "#ffffff", flag: "#a15c07" },
  dark: { top: "#6be8ae", base: "#27b377", glyph: "#06130d", flag: "#f2b24c" },
} as const;
