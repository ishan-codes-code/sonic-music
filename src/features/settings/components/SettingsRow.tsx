import React from 'react';
import { View } from 'react-native';
import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import AnimatedPressable from '@/components/AnimatedPressable';

export interface SettingsRowProps {
  icon: LucideIcon;
  label: string;
  description?: string;
  /** Omit for a static (non-pressable) row such as the app version. */
  onPress?: () => void;
  accessibilityLabel?: string;
  /** Count pill before the chevron; shown only when above 0. */
  badge?: number | null;
  /** Chevron affordance; defaults to shown on pressable rows only. */
  showChevron?: boolean;
}

/**
 * One row inside a SettingsSection card. Rows carry no border or divider
 * of their own — the section card groups them and spacing separates them.
 */
export function SettingsRow({
  icon,
  label,
  description,
  onPress,
  accessibilityLabel,
  badge = null,
  showChevron,
}: SettingsRowProps) {
  const chevronShown = showChevron ?? onPress !== undefined;

  const content = (
    <>
      <Icon
        as={icon}
        className="text-foreground"
        size={20}
        strokeWidth={1.8}
      />
      <View className="flex-1">
        <Text className="text-[14px] font-semibold text-foreground">
          {label}
        </Text>
        {description ? (
          <Text
            className="mt-0.5 text-[12px] text-muted-foreground"
            numberOfLines={1}
            ellipsizeMode="middle"
          >
            {description}
          </Text>
        ) : null}
      </View>
      {badge !== null && badge > 0 ? (
        <View className="min-w-6 items-center justify-center rounded-full bg-amber-300 px-1.5 py-0.5">
          <Text className="text-[11px] font-heading-medium text-secondary">
            {badge}
          </Text>
        </View>
      ) : null}
      {chevronShown ? (
        <Icon
          as={ChevronRight}
          className="text-muted-foreground"
          size={20}
          strokeWidth={1.8}
        />
      ) : null}
    </>
  );

  const rowClassName =
    'w-full flex-row items-center gap-3.5 rounded-xl px-3 py-3';

  if (!onPress) {
    return <View className={rowClassName}>{content}</View>;
  }

  return (
    <AnimatedPressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      className={rowClassName}
      feedback="timing"
      pressedOpacity={0.75}
      scaleTo={0.98}
    >
      {content}
    </AnimatedPressable>
  );
}
