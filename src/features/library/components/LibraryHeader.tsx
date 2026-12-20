import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AnimatedPressable from '@/components/AnimatedPressable';

import { Text } from '@/components/ui/text';
import { HeaderMenu } from '@/components/ui/header-menu';

interface LibraryHeaderProps {
  onAddPress: () => void;
}

export const LibraryHeader = ({ onAddPress }: LibraryHeaderProps) => {
  return (
    <View className="flex-row items-center justify-between px-4 py-2 mb-4">
      <Text className="text-2xl font-display text-foreground">Library</Text>
      <View className="flex-row items-center gap-2">
        <AnimatedPressable
          onPress={onAddPress}
          feedback="snappy"
          scaleTo={0.9}
          className="rounded-full"
        >
          <Ionicons name="add" size={28} color="#fff" />
        </AnimatedPressable>
        <HeaderMenu />
      </View>
    </View>
  );
};
