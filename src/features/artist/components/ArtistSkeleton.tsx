import React from 'react';
import { View, StyleSheet } from 'react-native';

// Static loading skeleton for the Artist page: portrait block + song rows +
// release cards. No animation (matches SearchResultsSkeleton).
const styles = StyleSheet.create({
    hero: {
        height: 300,
        backgroundColor: '#161616',
    },
    metaBlock: {
        position: 'absolute',
        left: 16,
        bottom: 16,
        right: 120,
    },
    metaSmall: {
        width: '40%',
        height: 12,
        borderRadius: 6,
        backgroundColor: '#282828',
        marginBottom: 8,
    },
    metaLarge: {
        width: '80%',
        height: 28,
        borderRadius: 8,
        backgroundColor: '#282828',
    },
    sectionTitle: {
        width: 120,
        height: 20,
        borderRadius: 6,
        backgroundColor: '#282828',
        marginLeft: 16,
        marginTop: 20,
        marginBottom: 12,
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
    cardsRow: {
        flexDirection: 'row',
        paddingHorizontal: 16,
        marginTop: 4,
    },
    cardBlock: {
        width: 160,
        height: 160,
        borderRadius: 12,
        backgroundColor: '#282828',
        marginRight: 16,
    },
});

const ROWS = [0, 1, 2, 3];
const CARDS = [0, 1];

function ArtistSkeleton() {
    return (
        <View>
            <View style={styles.hero}>
                <View style={styles.metaBlock}>
                    <View style={styles.metaSmall} />
                    <View style={styles.metaLarge} />
                </View>
            </View>
            <View style={styles.sectionTitle} />
            {ROWS.map((i) => (
                <View key={i} style={styles.row}>
                    <View style={styles.artBlock} />
                    <View style={styles.textBlock}>
                        <View style={styles.titleBar} />
                        <View style={styles.subtitleBar} />
                    </View>
                </View>
            ))}
            <View style={styles.sectionTitle} />
            <View style={styles.cardsRow}>
                {CARDS.map((i) => (
                    <View key={i} style={styles.cardBlock} />
                ))}
            </View>
        </View>
    );
}

export default React.memo(ArtistSkeleton);
