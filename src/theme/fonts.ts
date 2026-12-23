/**
 * Font faces, loaded at runtime by the root layout.
 *
 * The keys are the family names the style layer refers to — they must stay in
 * sync with the `--font-*` variables in theme/typography.css.
 *
 * Loading at runtime rather than embedding through the expo-font config plugin
 * keeps the app working in Expo Go, where plugin-registered fonts don't exist.
 * The cost is a short load before first paint, which the splash screen covers.
 */
export const appFonts = {
  'AnekLatin-Regular': require('@/assets/fonts/AnekLatin-Regular.ttf'),
  'AnekLatin-Medium': require('@/assets/fonts/AnekLatin-Medium.ttf'),
  'AnekLatin-SemiBold': require('@/assets/fonts/AnekLatin-SemiBold.ttf'),
  'AnekLatin-Bold': require('@/assets/fonts/AnekLatin-Bold.ttf'),
  'AnekLatinFigure-Bold': require('@/assets/fonts/AnekLatinFigure-Bold.ttf'),
  'AnekLatinTitle-Bold': require('@/assets/fonts/AnekLatinTitle-Bold.ttf'),
};
