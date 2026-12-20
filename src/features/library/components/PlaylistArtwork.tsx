import React from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { Icon } from '@/components/ui/icon';
import { Disc3, Heart } from 'lucide-react-native';

interface PlaylistArtworkProps {
  thumbnailUrl?: string[] | null;
  size?: number;
  /** Identifies system-generated playlists (e.g. Liked Songs). Reserved for styling. */
  isSystem?: boolean;
  /** Favorites cover: a heart tile on a solid surface colour (thumbnails ignored). */
  isFavorite?: boolean;
}

export const PlaylistArtwork = ({ thumbnailUrl, size, isFavorite }: PlaylistArtworkProps) => {

  if (isFavorite) {
    return (
      <View className="w-full h-full items-center justify-center bg-secondary">
        <Icon as={Heart} size={size ? size * 0.5 : 24} className="fill-foreground text-foreground" />
      </View>
    );
  }

  const hasThumbnails = (thumbnailUrl?.length ?? 0) > 0;

  if (!hasThumbnails) {
    return (
      <View className="w-full h-full items-center justify-center bg-accent/50">
        <Icon as={Disc3} size={size ? size * 0.5 : 24} color="#6b7280" />
      </View>
    );
  }

  const count = thumbnailUrl!.length;

  if (count > 1) {
    const images = thumbnailUrl!.slice(0, 4);
    return (
      <View className="flex-1 flex-row flex-wrap">
        {images.map((uri, index) => (
          <View key={`${uri}-${index}`} className="w-1/2 h-1/2">
            <Image
              source={{ uri }}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
              cachePolicy="memory-disk"
              recyclingKey={uri}
            />
          </View>
        ))}
      </View>
    );
  }

  return (
    <Image
      source={{ uri: thumbnailUrl![0] }}
      style={{ width: '100%', height: '100%' }}
      contentFit="cover"
      cachePolicy="memory-disk"
      recyclingKey={thumbnailUrl![0]}
    />
  );
};
