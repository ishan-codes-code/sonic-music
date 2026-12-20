import React from 'react';
import { View, StyleSheet } from 'react-native';

const ROW_COUNT = 8;

// ─── Static styles — never re-created on render ───────────────────────────────
const styles = StyleSheet.create({
    row: {
        height: 64,
        flexDirection: 'row',
        alignItems: 'center',
    },
    block: {
        width: 48,
        height: 48,
        borderRadius: 6,
        backgroundColor: '#282828',
        marginLeft: 16,
        marginRight: 12,
    },
    textBlock: { flex: 1 },
    titleBar: {
        width: '55%',
        height: 14,
        borderRadius: 6,
        backgroundColor: '#282828',
        marginBottom: 8,
    },
    subtitleBar: {
        width: '35%',
        height: 12,
        borderRadius: 6,
        backgroundColor: '#282828',
    },
});

const ROWS = Array.from({ length: ROW_COUNT }, (_, i) => i);

function SearchResultsSkeleton() {
    return (
        <View>
            {ROWS.map((i) => (
                <View key={i} style={styles.row}>
                    <View style={styles.block} />
                    <View style={styles.textBlock}>
                        <View style={styles.titleBar} />
                        <View style={styles.subtitleBar} />
                    </View>
                </View>
            ))}
        </View>
    );
}

export default React.memo(SearchResultsSkeleton);
