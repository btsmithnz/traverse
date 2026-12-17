import { TabList, Tabs, TabSlot, TabTrigger, TabTriggerSlotProps } from 'expo-router/ui';
import { ComponentRef, Ref } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Feather, haptic, IconName } from '@/components/ui';
import { useRecorder } from '@/recording/recorder';
import { font, useTheme } from '@/theme';

type TabButtonProps = Omit<TabTriggerSlotProps, 'ref'> & { ref?: Ref<ComponentRef<typeof Pressable>>; icon: IconName; label: string; badge?: boolean };

function TabButton({ icon, label, badge, isFocused, onPress, ...props }: TabButtonProps) {
  const c = useTheme();
  const color = isFocused ? c.text : c.textFaint;
  return (
    <Pressable
      {...props}
      onPress={(e) => {
        if (!isFocused) haptic('tap');
        onPress?.(e);
      }}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      accessibilityLabel={label}
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 10, paddingBottom: 6, gap: 4 }}>
      <View>
        <Feather name={icon} size={22} color={color} />
        {badge ? (
          <View style={{ position: 'absolute', right: -5, top: -3, width: 9, height: 9, borderRadius: 5, backgroundColor: c.rec, borderWidth: 2, borderColor: c.bg }} />
        ) : null}
      </View>
      <Text style={{ fontFamily: isFocused ? font.semibold : font.medium, fontSize: 12, color }}>{label}</Text>
      <View style={{ height: 3, width: 18, borderRadius: 2, backgroundColor: isFocused ? c.accent : 'transparent', marginTop: 1 }} />
    </Pressable>
  );
}

export default function TabsLayout() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const recording = useRecorder((s) => s.status !== 'idle');
  return (
    <Tabs>
      <TabSlot />
      <TabList
        style={{
          flexDirection: 'row',
          backgroundColor: c.bg,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: c.line,
          paddingBottom: Math.max(insets.bottom - 6, 6),
        }}>
        <TabTrigger name="drive" href="/" asChild>
          <TabButton icon="navigation" label="Drive" badge={recording} />
        </TabTrigger>
        <TabTrigger name="routes" href="/routes" asChild>
          <TabButton icon="layers" label="Routes" />
        </TabTrigger>
        <TabTrigger name="settings" href="/settings" asChild>
          <TabButton icon="sliders" label="Settings" />
        </TabTrigger>
      </TabList>
    </Tabs>
  );
}
