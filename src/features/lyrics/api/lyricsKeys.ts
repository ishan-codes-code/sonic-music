// Query keys owned by the lyrics slice. Other features invalidate through
// THIS leaf file — never through the lyrics barrel and never via string
// copies — so playback cache maintenance cannot pull in lyrics components.

export const lyricsKeys = {
  all: ['lyrics'] as string[],
  song: (songId: string): string[] => ['lyrics', songId],
};
