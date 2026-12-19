import React from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';

// Static loading skeleton for the Collection page: hero cover + meta +
// action placeholders + song rows. No animation (matches ArtistSkeleton).

const { width } = Dimensions.get('window');
const COVER_SIZE = Math.min(Math.round(width * 0.62), 280);

const styles = StyleSheet.create({
    container: {
        paddingHorizontal: 20,
    },
    cover: {
        width: COVER_SIZE,
        height: COVER_SIZE,
        borderRadius: 16,
        backgroundColor: '#161616',
        alignSelf: 'center',
        marginTop: 8,
    },
    eyebrowBar: {
        width: 72,
        height: 12,
        borderRadius: 6,
        backgroundColor: '#282828',
        marginTop: 24,
    },
    titleBar: {
        width: '62%',
        height: 28,
        borderRadius: 8,
        backgroundColor: '#282828',
        marginTop: 10,
    },
    metaBar: {
        width: '42%',
        height: 12,
        borderRadius: 6,
        backgroundColor: '#282828',
        marginTop: 12,
    },
    actionsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 20,
        gap: 12,
    },
    pillBlock: {
        width: 136,
        height: 44,
        borderRadius: 22,
        backgroundColor: '#282828',
    },
    circleBlock: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: '#282828',
    },
    rows: {
        marginTop: 28,
        marginHorizontal: -20,
    },
    row: {
        height: 64,
        flexDirection: 'row',
        alignItems: 'center',
    },
    artBlock: {
        width: 48,
        height: 48,
        borderRadius: 6,
        backgroundColor: '#282828',
        marginLeft: 16,
        marginRight: 12,
    },
    textBlock: { flex: 1 },
    rowTitleBar: {
        width: '55%',
        height: 14,
        borderRadius: 6,
        backgroundColor: '#282828',
        marginBottom: 8,
    },
    rowSubtitleBar: {
        width: '35%',
        height: 12,
        borderRadius: 6,
        backgroundColor: '#282828',
    },
});

const ROWS = [0, 1, 2, 3, 4, 5];

function CollectionSkeleton() {
    return (
        <View style={styles.container}>
            <View style={styles.cover} />
            <View style={styles.eyebrowBar} />
            <View style={styles.titleBar} />
            <View style={styles.metaBar} />
            <View style={styles.actionsRow}>
                <View style={styles.pillBlock} />
                <View style={styles.circleBlock} />
                <View style={styles.circleBlock} />
            </View>
            <View style={styles.rows}>
                {ROWS.map((i) => (
                    <View key={i} style={styles.row}>
                        <View style={styles.artBlock} />
                        <View style={styles.textBlock}>
                            <View style={styles.rowTitleBar} />
                            <View style={styles.rowSubtitleBar} />
                        </View>
                    </View>
                ))}
            </View>
        </View>
    );
}

const MemoizedCollectionSkeleton = React.memo(CollectionSkeleton);
MemoizedCollectionSkeleton.displayName = 'CollectionSkeleton';

export default MemoizedCollectionSkeleton;
