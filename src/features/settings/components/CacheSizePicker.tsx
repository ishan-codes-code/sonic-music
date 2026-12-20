import React from 'react';
import { View } from 'react-native';
import { Check } from 'lucide-react-native';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import AnimatedPressable from '@/components/AnimatedPressable';
import { cn } from '@/lib/utils';
import {
  CACHE_SIZE_OPTIONS,
  formatCacheSize,
  type CacheSizeBytes,
} from '@/features/playback/utils/cacheSize';

interface CacheSizePickerProps {
  value: CacheSizeBytes;
  onSelect: (bytes: CacheSizeBytes) => void;
}

/**
 * Cache-size choices shown in the app bottom sheet (the global drawer).
 * Rows follow the OptionsDrawer pattern: label left, trailing affordance
 * right — a check on the currently saved size.
 */
export function CacheSizePicker({ value, onSelect }: CacheSizePickerProps) {
  return (
    <View className="pb-10 pt-2">
      <View className="px-5 pb-3 pt-1">
        <Text className="text-lg font-display text-foreground">Cache size</Text>
        <Text className="mt-0.5 text-[12px] text-muted-foreground">
          Streamed audio kept on this device
        </Text>
      </View>
      {CACHE_SIZE_OPTIONS.map((option) => {
        const selected = option === value;
        return (
          <AnimatedPressable
            key={option}
            onPress={() => onSelect(option)}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={formatCacheSize(option)}
            className="flex-row items-center px-5 py-[14px]"
            feedback="timing"
            pressedOpacity={0.7}
            scaleTo={0.98}
          >
            <Text
              className={cn(
                'flex-1 text-base font-heading-medium',
                selected ? 'text-amber-300' : 'text-foreground',
              )}
            >
              {formatCacheSize(option)}
            </Text>
            {selected ? (
              <Icon as={Check} size={18} className="text-amber-300" />
            ) : null}
          </AnimatedPressable>
        );
      })}
    </View>
  );
}
