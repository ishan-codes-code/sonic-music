import React from 'react';
import { TouchableOpacity } from 'react-native';
import { MicVocal } from 'lucide-react-native';
import { useLyricsViewStore } from '../store/useLyricsViewStore';

/**
 * Full-player footer toggle for the lyrics view. Same 48px target as its
 * footer siblings; when on, the accent color, a heavier stroke, and
 * selected accessibility state carry the active cue.
 */
export function LyricsToggleButton({ accentColor }: { accentColor: string }) {
  const visible = useLyricsViewStore((s) => s.visible);
  const toggle = useLyricsViewStore((s) => s.toggle);

  return (
    <TouchableOpacity
      className="h-12 w-12 items-center justify-center"
      activeOpacity={0.6}
      onPress={toggle}
      accessibilityRole="button"
      accessibilityLabel="Lyrics"
      accessibilityState={{ selected: visible }}
    >
      <MicVocal
        size={22}
        strokeWidth={visible ? 2.25 : 1.75}
        color={visible ? accentColor : 'white'}
        opacity={visible ? 1 : 0.6}
      />
    </TouchableOpacity>
  );
}
