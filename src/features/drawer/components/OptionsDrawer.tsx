import React, { ReactNode } from 'react';
import { View } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import AnimatedPressable from '../../../components/AnimatedPressable';
import { PlaylistArtwork } from '@/features/library/components/PlaylistArtwork';
import { getListArtworkUrl } from '@/features/search/utils/artwork';
import { Text } from '../../../components/ui/text';

export interface ActionItem {
  label: string;
  icon: ReactNode;
  onPress: () => void;
  rightElement?: ReactNode;
}

interface MusicOptionsDrawerProps {
  image?: string | string[];
  title: string;
  subtitle: string;
  actions: ActionItem[];
}

export function OptionsDrawer({ image, title, subtitle, actions }: MusicOptionsDrawerProps) {
  const renderAction = (item: ActionItem) => (
    <AnimatedPressable
      onPress={item.onPress}
      className='flex-row items-center py-[14px] px-4'
      // pressableStyle={styles.actionRow}
      scaleTo={0.98}
      feedback="timing"
      pressedOpacity={0.7}
    >
      <View className='items-center justify-center mr-4'>{item.icon}</View>
      <Text className='text-foreground text-base font-heading-medium flex-1'>{item.label}</Text>
      {item.rightElement && <View className='ml-2'>{item.rightElement}</View>}
    </AnimatedPressable>
  );

  return (
    <View className='pt-4 pb-12'>
      {/* Top Header */}
      <View className='flex-row items-center px-4 pb-4'>
        {Array.isArray(image) ? (
          <View className='w-14 h-14 rounded-sm mr-4'>
            <PlaylistArtwork thumbnailUrl={image} />
          </View>
        ) : (
          <ExpoImage
            source={{ uri: getListArtworkUrl(image) }}
            style={{ width: 56, height: 56, borderRadius: 2, marginRight: 16 }}
            contentFit="cover"
            transition={0}
          />
        )}
        <View className='flex-1 justify-center gap-1'>
          <Text className='text-[18px] font-display text-foreground' numberOfLines={1}>{title}</Text>
          <Text className='text-sm text-muted-foreground font-sans-medium' numberOfLines={1}>{subtitle}</Text>
        </View>
      </View>

      {/* Divider */}
      <View className='w-full border-b border-muted mb-2' />

      {/* Actions List — static rows, no virtualization needed */}
      <View style={{ paddingTop: 4 }}>
        {actions.map((item, index) => (
          <React.Fragment key={`${item.label}-${index}`}>
            {renderAction(item)}
          </React.Fragment>
        ))}
      </View>
    </View>
  );
}


