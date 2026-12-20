import React, { useMemo } from 'react';
import { View, Text } from 'react-native';
import type { PlaybackTrack } from '../types';
import { RNTPQueueItem } from './PlayerQueueItem';
import { buildUpcomingRowModels } from '../utils/queueDrawerHelpers';

const NO_HEADERS = {
    showManualHeader: false,
    showRadioHeader: false,
    showUpNextHeader: false,
    manualCount: 0,
};

// Now-playing row is display-only: taps do nothing, like before.
const noopTrackPress = () => {};

export const RNTPQueueHeader = React.memo(({
    currentTrack,
}: {
    currentTrack: PlaybackTrack | null;
}) => {
    const model = useMemo(
        () => (currentTrack ? buildUpcomingRowModels([currentTrack], NO_HEADERS)[0] : null),
        [currentTrack],
    );

    if (!currentTrack || !model) {
        return <View className="pb-2" />;
    }

    return (
        <View className="pb-2">
            <Text className="mb-2 text-xs font-extrabold tracking-widest text-white/40">NOW PLAYING</Text>
            <RNTPQueueItem
                model={model}
                onPressTrack={noopTrackPress}
            />
        </View>
    );
});
