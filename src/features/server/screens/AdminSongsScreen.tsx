import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Input } from '@/components/ui/input';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Image } from 'expo-image';
import {
  ArrowLeft,
  Cloud,
  HardDrive,
  Music2,
  Search,
  Trash2,
} from 'lucide-react-native';
import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import SectionTabs from '@/components/SectionTabs';
import {
  adminSongDisplaySubtitle,
  adminSongDisplayTitle,
  formatBytes,
  formatLastPlayed,
  type AdminSongEntry,
} from '../api/adminSongsApi';
import { adminStorageModeLabel } from '../api/adminStorageApi';
import { useAdminSongs } from '../hooks/useAdminSongs';
import { cn } from '@/lib/utils';

export const AdminSongsScreen = () => {
  const admin = useAdminSongs();
  const insets = useSafeAreaInsets();
  // Same clearance as the storage screen: safe-area inset + spacing only
  // (no tab bar/miniplayer on root-stack screens).
  const endClearance = Math.max(insets.bottom, 8) + 16;

  const deleting = admin.deletingId !== null;
  const listLocked = deleting || admin.refreshing;

  const confirmTitle = admin.pendingDelete
    ? adminSongDisplayTitle(admin.pendingDelete)
    : '';
  const confirmName =
    admin.pendingDelete?.title === null && admin.pendingDelete
      ? `"${confirmTitle}" (${admin.pendingDelete.youtubeId})`
      : `"${confirmTitle}"`;
  const confirmMode = admin.list
    ? adminStorageModeLabel(admin.list.mode)
    : '';
  const confirmSize = admin.pendingDelete
    ? formatBytes(admin.pendingDelete.sizeBytes)
    : '';

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-[#0a0a0a]">
      {/* Header — Back is always enabled; leaving mid-delete is allowed. */}
      <View className="flex-row items-center gap-4 px-5 pb-6 pt-3">
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Go back"
          activeOpacity={0.8}
          onPress={admin.leave}
          className="h-11 w-11 items-center justify-center rounded-xl border border-white/5 bg-card"
        >
          <Icon as={ArrowLeft} size={24} className="text-foreground" />
        </TouchableOpacity>
        <Text className="text-xl font-display text-foreground">
          Manage Songs
        </Text>
      </View>

      {admin.loadPhase === 'loading' && !admin.refreshing ? (
        <View className="items-center py-16">
          <ActivityIndicator size="large" color="#FFD54F" />
          <Text className="mt-4 text-[13px] text-muted-foreground">
            Loading songs…
          </Text>
        </View>
      ) : admin.loadPhase === 'load-error' ? (
        <View className="px-6">
          <View className="mb-4 rounded-md border border-red-500/20 bg-red-500/[0.08] px-4 py-3">
            <Text className="text-[13px] text-red-400">
              {admin.loadError?.message ?? 'Something went wrong. Try again.'}
            </Text>
          </View>
          {admin.loadError?.retryable ? (
            <Pressable
              onPress={admin.retry}
              accessibilityRole="button"
              accessibilityLabel="Retry loading songs"
              className="mt-2 h-[52px] w-full items-center justify-center rounded-md bg-amber-300"
              style={({ pressed }) => ({
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Text className="text-[15px] font-display text-secondary">
                Try again
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={admin.leave}
            accessibilityRole="button"
            accessibilityLabel="Back to Settings"
            className="mt-3 h-[52px] w-full items-center justify-center rounded-md border border-border bg-card"
            style={({ pressed }) => ({
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Text className="text-[15px] font-display text-foreground">
              Back to Settings
            </Text>
          </Pressable>
        </View>
      ) : admin.list !== null ? (
        <View className="flex-1 px-4">
          {/* Storage header: mode + totals over ALL songs, not the filter. */}
          <View className="mb-4 w-full flex-row items-center gap-3.5 rounded-2xl border border-muted bg-card px-[18px] py-4">
            <View className="h-9 w-9 items-center justify-center rounded-[10px] border border-amber-300/15 bg-amber-300/[0.07]">
              <Icon
                as={admin.list.mode === 'local' ? HardDrive : Cloud}
                className="text-amber-300"
                size={16}
                strokeWidth={1.8}
              />
            </View>
            <View className="flex-1">
              <Text
                className="text-[14px] font-semibold text-foreground"
                numberOfLines={1}
                ellipsizeMode="middle"
              >
                {adminStorageModeLabel(admin.list.mode)}
              </Text>
              <Text className="mt-0.5 text-[12px] text-muted-foreground">
                {`${admin.list.totalCount} ${admin.list.totalCount === 1 ? 'song' : 'songs'} • ${formatBytes(admin.list.totalBytes)}`}
              </Text>
            </View>
          </View>

          {/* Local search — filters the loaded list, never a request. */}
          <View className="mb-3 flex-row items-center gap-2 rounded-xl border border-white/5 bg-card px-3">
            <Icon
              as={Search}
              size={16}
              className="shrink-0 text-muted-foreground"
            />
            <Input
              value={admin.query}
              onChangeText={admin.setQuery}
              placeholder="Search title, artist, or YouTube ID"
              returnKeyType="search"
              accessibilityLabel="Search songs"
              className="h-11 flex-1 border-0 bg-transparent px-0 shadow-none"
            />
          </View>

          {/* Sort toggle: Largest (default) or Least recently played. */}
          <SectionTabs
            options={[
              { key: 'largest', label: 'Largest' },
              { key: 'least-recent', label: 'Least recent' },
            ]}
            selected={admin.sort}
            onSelect={admin.setSort}
            className="mx-0 mb-3"
          />

          {/* Delete feedback: errors keep the row; unknown reloads inform. */}
          {admin.deleteFeedback ? (
            <View
              className={cn(
                'mb-3 rounded-md border px-4 py-3',
                admin.deleteFeedback.kind === 'error'
                  ? 'border-red-500/20 bg-red-500/[0.08]'
                  : 'border-amber-300/20 bg-amber-300/[0.06]',
              )}
            >
              <Text
                className={cn(
                  'text-[13px]',
                  admin.deleteFeedback.kind === 'error'
                    ? 'text-red-400'
                    : 'text-amber-200/90',
                )}
              >
                {admin.deleteFeedback.message}
              </Text>
            </View>
          ) : null}

          <FlatList
            data={admin.visibleSongs}
            keyExtractor={(item) => item.youtubeId}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingBottom: endClearance,
              flexGrow: 1,
            }}
            refreshControl={
              <RefreshControl
                refreshing={admin.refreshing}
                onRefresh={admin.refresh}
                tintColor="#FFD54F"
              />
            }
            ListEmptyComponent={
              admin.list.songs.length === 0 ? (
                <View className="items-center py-16">
                  <Text className="text-[15px] font-display text-foreground">
                    No song files stored yet
                  </Text>
                  <Text className="mt-2 text-center text-[13px] text-muted-foreground">
                    Songs appear here once they download for playback.
                  </Text>
                </View>
              ) : (
                <View className="items-center py-16">
                  <Text className="text-[15px] font-display text-foreground">
                    No songs match your search
                  </Text>
                  <Text className="mt-2 text-center text-[13px] text-muted-foreground">
                    Try a different title, artist, or YouTube ID.
                  </Text>
                </View>
              )
            }
            renderItem={({ item }: { item: AdminSongEntry }) => {
              const isDeletingThis = admin.deletingId === item.youtubeId;
              return (
                <View className="w-full flex-row items-center py-2.5">
                  {/* Artwork */}
                  <View className="mr-3 h-12 w-12 overflow-hidden rounded-md bg-secondary/50">
                    {item.image ? (
                      <Image
                        source={{ uri: item.image }}
                        style={{ width: '100%', height: '100%' }}
                        contentFit="cover"
                        transition={0}
                        cachePolicy="memory-disk"
                      />
                    ) : (
                      <View className="flex-1 items-center justify-center">
                        <Icon
                          as={Music2}
                          size={20}
                          className="text-muted-foreground"
                        />
                      </View>
                    )}
                  </View>

                  {/* Title / artists / size + last played */}
                  <View className="mr-2 flex-1 justify-center py-0.5">
                    <Text
                      numberOfLines={1}
                      className="text-[15px] font-display leading-5 text-foreground"
                    >
                      {adminSongDisplayTitle(item)}
                    </Text>
                    <Text
                      numberOfLines={1}
                      className="mt-0.5 text-[13px] text-muted-foreground"
                    >
                      {adminSongDisplaySubtitle(item)}
                    </Text>
                    <Text
                      numberOfLines={1}
                      className="mt-0.5 text-[12px] text-muted-foreground/80"
                    >
                      {`${formatBytes(item.sizeBytes)} • ${formatLastPlayed(item.lastPlayedAt)}`}
                    </Text>
                  </View>

                  {/* Delete — progress on this row, others blocked. */}
                  <TouchableOpacity
                    onPress={() => admin.requestDelete(item)}
                    disabled={listLocked}
                    accessibilityRole="button"
                    accessibilityLabel={`Delete ${adminSongDisplayTitle(item)}`}
                    accessibilityState={{ disabled: listLocked }}
                    className="h-10 w-10 items-center justify-center rounded-full"
                    style={{ opacity: listLocked && !isDeletingThis ? 0.4 : 1 }}
                  >
                    {isDeletingThis ? (
                      <ActivityIndicator size="small" color="#FFD54F" />
                    ) : (
                      <Icon
                        as={Trash2}
                        size={20}
                        className="text-red-400"
                      />
                    )}
                  </TouchableOpacity>
                </View>
              );
            }}
          />
        </View>
      ) : null}

      {/* Delete confirmation — always shown, one at a time. */}
      <AlertDialog
        open={admin.pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) admin.cancelDelete();
        }}
      >
        <AlertDialogContent className="max-w-[85%] rounded-2xl border-border bg-card p-6">
          <AlertDialogHeader className="items-center">
            <AlertDialogTitle className="text-center text-xl font-display text-foreground">
              Delete song?
            </AlertDialogTitle>
            <AlertDialogDescription className="mt-2 text-center font-heading text-sm leading-relaxed text-muted-foreground">
              {`Delete ${confirmName} from ${confirmMode}? Frees ${confirmSize}. It will download again if someone plays it. If it's playing now, playback may stop.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-8 flex-row items-center justify-between gap-3">
            <AlertDialogCancel asChild>
              <Button
                variant="outline"
                className="h-12 flex-1 rounded-xl border-border/20"
              >
                <Text className="font-sans-bold text-sm text-foreground">
                  Cancel
                </Text>
              </Button>
            </AlertDialogCancel>
            <Button
              onPress={admin.confirmDelete}
              variant="destructive"
              className="h-12 flex-1 rounded-xl"
            >
              <Text className="font-sans-bold text-sm text-white">
                Delete
              </Text>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SafeAreaView>
  );
};
