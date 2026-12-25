import type { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { color, font, toneColor } from './theme';

export const tabOptions = (active: string, bottomInset: number): ComponentProps<typeof Tabs>['screenOptions'] => ({
  headerShown: false,
  tabBarActiveTintColor: active,
  tabBarInactiveTintColor: color.muted,
  tabBarLabelStyle: { fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  tabBarStyle: { backgroundColor: color.surface, borderTopColor: color.line, height: 58 + bottomInset },
  tabBarBadgeStyle: { backgroundColor: toneColor.bad.fg, color: color.white, fontFamily: font.semibold, fontSize: 11 },
  tabBarHideOnKeyboard: true,
});
