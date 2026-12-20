import React from 'react';
import { View, Text } from 'react-native';
import { ChevronDown, MoreVertical } from 'lucide-react-native';
import { AnimatedPressable } from '@/components/AnimatedPressable';

interface PlayerHeaderProps {
    onBack: () => void;
    insetsTop: number;
    onMorePress?: () => void;
}

// Inner row height: the safe-area inset is ADDED on top of this, never
// subtracted from it (a fixed h-16 + paddingTop shrank the row by the
// inset and clipped the buttons on tall status bars).
const HEADER_ROW_HEIGHT = 56;

// 48px targets (AnimatedPressable drops className, so layout rides on style).
const HEADER_BUTTON_STYLE = {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
} as const;
const HEADER_BUTTON_PRESSABLE_STYLE = {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
} as const;

export const PlayerHeader = React.memo(function PlayerHeader({ onBack, insetsTop, onMorePress }: PlayerHeaderProps) {
    return (
        <View
            className="flex-row items-center justify-between px-5 w-full"
            style={{ paddingTop: insetsTop, height: insetsTop + HEADER_ROW_HEIGHT }}
        >
            <AnimatedPressable
                onPress={onBack}
                scaleTo={0.92}
                feedback="timing"
                accessibilityLabel="Back"
                style={HEADER_BUTTON_STYLE}
                pressableStyle={HEADER_BUTTON_PRESSABLE_STYLE}
            >
                <ChevronDown color="white" size={32} />
            </AnimatedPressable>

            <View className="flex-1 items-center">
                <Text className="text-[11px] font-display tracking-[2.5px] text-white/75 uppercase">
                    SONIC MUSIC
                </Text>
            </View>

            <AnimatedPressable
                onPress={onMorePress}
                scaleTo={0.92}
                feedback="timing"
                accessibilityLabel="More options"
                style={HEADER_BUTTON_STYLE}
                pressableStyle={HEADER_BUTTON_PRESSABLE_STYLE}
            >
                <MoreVertical color="white" size={24} />
            </AnimatedPressable>
        </View>
    );
});
