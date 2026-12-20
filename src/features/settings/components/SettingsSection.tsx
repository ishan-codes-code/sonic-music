import React, { type ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';

interface SettingsSectionProps {
  label: string;
  children: ReactNode;
}

/**
 * One labelled group card on Settings/Account-style screens: a small
 * uppercase label above a single rounded card. Rows inside are separated
 * by spacing only — no divider lines anywhere.
 */
export function SettingsSection({ label, children }: SettingsSectionProps) {
  return (
    <View className="mb-6 w-full">
      <Text className="mb-2 px-1 text-[10px] font-heading-medium uppercase tracking-[1.5px] text-muted-foreground">
        {label}
      </Text>
      <View className="gap-1 rounded-2xl bg-popover p-2">
        {children}
      </View>
    </View>
  );
}
