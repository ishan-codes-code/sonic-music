import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, TouchableOpacity, View } from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react-native';
import { Text } from '@/components/ui/text';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { useBottomSheet } from '@/features/drawer';
import { useDrawerStore } from '@/features/drawer/store/drawerStore';
import { SongInfoDrawer } from './SongInfoDrawer';
import { usePlayer } from '../hooks/usePlayer';
import { correctSong } from '../api/playbackApi';
import { extractYoutubeId } from '../utils/extractYoutubeId';
import { isAudioFixRunning, startAudioFix } from '../services/songCorrectionService';
import { isJobPollingCancelled } from '../services/pollingResolver';
import { toastImperative } from '@/features/Toast/utils/toastSingleton';
import type { Song } from '../types';

// BottomSheetTextInput (gorhom's keyboard-safe input for bottom sheets) takes
// plain styles — no in-app drawer uses a text input, so there is no className
// input idiom to follow inside drawers. No Paste button: no clipboard module
// is installed, and this fix must not add a native dependency.
const styles = StyleSheet.create({
    input: {
        height: 48,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.12)',
        backgroundColor: 'rgba(255,255,255,0.04)',
        paddingHorizontal: 14,
        color: '#ffffff',
        fontSize: 16,
    },
    inputFocused: {
        borderColor: '#fcd34d',
    },
});

type FixSongDrawerProps = {
    song: Song;
};

type SubmitStatus =
    | { kind: 'idle' }
    | { kind: 'invalid'; message: string }
    | { kind: 'unchanged' }
    | { kind: 'conflict'; existingSongId: string }
    | { kind: 'notFound' }
    | { kind: 'error'; message: string };

export const FixSongDrawer = React.memo(function FixSongDrawer({ song }: FixSongDrawerProps) {
    const queryClient = useQueryClient();
    const { open, close } = useBottomSheet();
    const { play } = usePlayer();
    const [url, setUrl] = useState('');
    const [focused, setFocused] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [status, setStatus] = useState<SubmitStatus>({ kind: 'idle' });

    // Live validation: only a recognizable YouTube link enables submission.
    const videoId = useMemo(() => extractYoutubeId(url), [url]);
    const canSubmit = videoId !== null && !submitting;

    const handleChangeText = useCallback((text: string) => {
        setUrl(text);
        setStatus({ kind: 'idle' });
    }, []);

    const handleSubmit = useCallback(async () => {
        if (!videoId || submitting) return;
        // Refuse up front: the backend would accept a second job the worker
        // could never track (one fix per song at a time).
        if (isAudioFixRunning(song.id)) {
            setStatus({ kind: 'error', message: 'Already fixing this song' });
            return;
        }
        // The content we own: Back may swap it for the info drawer while the
        // POST is in flight, and success must not dismiss that replacement.
        const ownedContent = useDrawerStore.getState().content;
        setSubmitting(true);
        setStatus({ kind: 'idle' });
        try {
            const result = await correctSong(song.id, url.trim());
            if (result.kind === 'invalid') {
                setStatus({ kind: 'invalid', message: result.message });
            } else if (result.kind === 'unchanged') {
                setStatus({ kind: 'unchanged' });
            } else if (result.kind === 'notFound') {
                setStatus({ kind: 'notFound' });
            } else if (result.kind === 'conflict') {
                setStatus({ kind: 'conflict', existingSongId: result.existingSongId });
            } else {
                // Job accepted: the background worker owns polling + swapping
                // (dismissing this drawer does not cancel it).
                void startAudioFix({ songId: song.id, jobId: result.jobId, queryClient });
                useDrawerStore.getState().closeIfContent(ownedContent);
                toastImperative.show({
                    type: 'info',
                    text1: "Fixing audio… we'll switch you over when it's ready.",
                });
            }
        } catch (error) {
            // Stale session (server switch / logout mid-POST): silent, like
            // the play flow — there is no form state worth reporting into.
            if (isJobPollingCancelled(error)) return;
            setStatus({ kind: 'error', message: 'Something went wrong. Please try again.' });
        } finally {
            setSubmitting(false);
        }
    }, [videoId, submitting, song.id, url, queryClient]);

    const handlePlayExisting = useCallback(() => {
        if (status.kind !== 'conflict' || !status.existingSongId) return;
        close();
        void play({ songId: status.existingSongId });
    }, [status, close, play]);

    // Back to the info drawer: the store swaps content in place, and the
    // info drawer sizes itself dynamically (no snaps, like its open call).
    const handleBack = useCallback(() => {
        open(<SongInfoDrawer song={song} />);
    }, [open, song]);

    return (
        <View className="px-6 pt-6 pb-10">
            <View className="flex-row items-center mb-1 -ml-2">
                <TouchableOpacity
                    onPress={handleBack}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel="Back to song info"
                    className="h-10 w-10 items-center justify-center mr-1"
                >
                    <Icon as={ArrowLeft} size={22} className="text-foreground" />
                </TouchableOpacity>
                <Text className="text-xl font-display text-foreground">
                    Wrong song?
                </Text>
            </View>
            <Text className="text-sm text-muted-foreground mb-5">
                Paste the YouTube or YouTube Music link of the right version.
            </Text>

            <BottomSheetTextInput
                value={url}
                onChangeText={handleChangeText}
                placeholder="https://music.youtube.com/watch?v=…"
                placeholderTextColor="#9ca3af"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                returnKeyType="done"
                maxLength={300}
                autoFocus
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onSubmitEditing={handleSubmit}
                style={[styles.input, focused && styles.inputFocused]}
            />

            {status.kind === 'invalid' && (
                <Text className="text-destructive text-sm mt-2">{status.message}</Text>
            )}
            {status.kind === 'unchanged' && (
                <Text className="text-muted-foreground text-sm mt-2">
                    That&apos;s already the current version.
                </Text>
            )}
            {status.kind === 'conflict' && (
                <View className="mt-2">
                    <Text className="text-muted-foreground text-sm">
                        That video already exists as another song.
                    </Text>
                    {status.existingSongId !== '' && (
                        <TouchableOpacity
                            onPress={handlePlayExisting}
                            activeOpacity={0.7}
                            accessibilityRole="button"
                            accessibilityLabel="Play that song"
                            className="mt-1.5 self-start"
                        >
                            <Text className="text-amber-300 font-semibold text-sm">
                                Play that song
                            </Text>
                        </TouchableOpacity>
                    )}
                </View>
            )}
            {status.kind === 'notFound' && (
                <Text className="text-destructive text-sm mt-2">
                    This song no longer exists.
                </Text>
            )}
            {status.kind === 'error' && (
                <Text className="text-destructive text-sm mt-2">{status.message}</Text>
            )}

            <Button
                onPress={handleSubmit}
                disabled={!canSubmit}
                className="bg-amber-400 mt-5 h-12 rounded-xl"
            >
                {submitting ? (
                    <ActivityIndicator size="small" color="#000000" />
                ) : (
                    <Text className="text-black font-semibold text-base">
                        Replace audio
                    </Text>
                )}
            </Button>
        </View>
    );
});

FixSongDrawer.displayName = 'FixSongDrawer';
