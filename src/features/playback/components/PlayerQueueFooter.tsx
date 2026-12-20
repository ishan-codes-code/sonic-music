import React from 'react';
import { Text } from 'react-native';

export const RNTPQueueFooter = React.memo(({
    visible,
}: {
    visible: boolean;
}) => {
    if (!visible) return null;

    return (
        <Text className="py-3 text-center text-xs text-white/40">
            Adding more songs…
        </Text>
    );
});
