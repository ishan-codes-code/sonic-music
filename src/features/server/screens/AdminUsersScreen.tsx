import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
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
import { ArrowLeft } from 'lucide-react-native';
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
import type { AdminUserEntry } from '../api/adminUsersApi';
import { useAdminUsers } from '../hooks/useAdminUsers';
import { cn } from '@/lib/utils';

/**
 * Small row action button. Text-only, no conditionally applied shadow classes
 * (see the SectionTabs styling rule — the same crash applies anywhere a
 * conditionally gained shadow meets a throwing context).
 */
function RowAction({
  label,
  onPress,
  disabled,
  tone,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  disabled: boolean;
  tone: 'primary' | 'danger' | 'neutral';
  accessibilityLabel: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      className={cn(
        'h-9 items-center justify-center rounded-lg border px-3',
        tone === 'primary' && 'border-amber-300 bg-amber-300',
        tone === 'danger' && 'border-red-500/30 bg-transparent',
        tone === 'neutral' && 'border-border bg-transparent',
      )}
      style={{ opacity: disabled ? 0.4 : 1 }}
    >
      <Text
        className={cn(
          'text-[13px] font-heading-medium',
          tone === 'primary' && 'text-secondary',
          tone === 'danger' && 'text-red-400',
          tone === 'neutral' && 'text-foreground',
        )}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export const AdminUsersScreen = () => {
  const admin = useAdminUsers();
  const insets = useSafeAreaInsets();
  // Same clearance as the songs screen: safe-area inset + spacing only
  // (no tab bar/miniplayer on root-stack screens).
  const endClearance = Math.max(insets.bottom, 8) + 16;

  const acting = admin.actingId !== null;
  const listLocked = acting || admin.refreshing;

  const confirmUser = admin.pendingAction?.user ?? null;
  const confirmName = confirmUser
    ? `${confirmUser.name} (${confirmUser.email})`
    : '';
  const confirmCopy =
    admin.pendingAction?.action === 'reject'
      ? {
          title: 'Reject user?',
          description: `Reject ${confirmName}? This deletes their account and cannot be undone.`,
          confirm: 'Reject',
        }
      : admin.pendingAction?.action === 'make-admin'
        ? {
            title: 'Make admin?',
            description: `Make ${confirmName} an admin? They will be able to manage the server, including other admins.`,
            confirm: 'Make admin',
          }
        : {
            title: 'Remove admin?',
            description: `Remove admin access from ${confirmName}? They keep their account as a regular member.`,
            confirm: 'Remove',
          };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-[#0a0a0a]">
      {/* Header — Back is always enabled; leaving mid-action is allowed. */}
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
        <Text className="text-xl font-display text-foreground">Users</Text>
      </View>

      {admin.loadPhase === 'loading' && !admin.refreshing ? (
        <View className="items-center py-16">
          <ActivityIndicator size="large" color="#FFD54F" />
          <Text className="mt-4 text-[13px] text-muted-foreground">
            Loading users…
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
              accessibilityLabel="Retry loading users"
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
      ) : admin.users !== null ? (
        <View className="flex-1 px-4">
          {/* Counts pass only when above 0: a 0 count would disable the tab. */}
          <SectionTabs
            options={[
              {
                key: 'pending',
                label: 'Pending',
                count:
                  admin.pendingCount > 0 ? admin.pendingCount : undefined,
              },
              {
                key: 'members',
                label: 'Members',
                count: admin.memberCount > 0 ? admin.memberCount : undefined,
              },
            ]}
            selected={admin.tab}
            onSelect={admin.setTab}
            className="mx-0 mb-3"
          />

          {/* Action feedback: one inline note per action, success or error. */}
          {admin.feedback ? (
            <View
              className={cn(
                'mb-3 rounded-md border px-4 py-3',
                admin.feedback.kind === 'error'
                  ? 'border-red-500/20 bg-red-500/[0.08]'
                  : 'border-amber-300/20 bg-amber-300/[0.06]',
              )}
            >
              <Text
                className={cn(
                  'text-[13px]',
                  admin.feedback.kind === 'error'
                    ? 'text-red-400'
                    : 'text-amber-200/90',
                )}
              >
                {admin.feedback.message}
              </Text>
            </View>
          ) : null}

          <FlatList
            data={admin.visibleUsers}
            keyExtractor={(item) => item.id}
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
              admin.tab === 'pending' ? (
                <View className="items-center py-16">
                  <Text className="text-[15px] font-display text-foreground">
                    No pending requests
                  </Text>
                  <Text className="mt-2 text-center text-[13px] text-muted-foreground">
                    New signup requests will appear here.
                  </Text>
                </View>
              ) : (
                <View className="items-center py-16">
                  <Text className="text-[15px] font-display text-foreground">
                    No members yet
                  </Text>
                  <Text className="mt-2 text-center text-[13px] text-muted-foreground">
                    Approved users will appear here.
                  </Text>
                </View>
              )
            }
            renderItem={({ item }: { item: AdminUserEntry }) => {
              const isActingThis = admin.actingId === item.id;
              const isSelf = admin.currentUserId === item.id;
              const isAdmin = item.role === 'admin';
              const showApprove = !item.approved;
              const showRoleAction =
                admin.tab === 'members' && !(isAdmin && isSelf);
              return (
                <View className="w-full flex-row items-center py-2.5">
                  {/* Name / email + admin badge */}
                  <View className="mr-2 flex-1 justify-center py-0.5">
                    <View className="flex-row items-center gap-2">
                      <Text
                        numberOfLines={1}
                        className="max-w-[75%] text-[15px] font-display leading-5 text-foreground"
                      >
                        {item.name}
                      </Text>
                      {isAdmin ? (
                        <View className="items-center justify-center rounded-full border border-amber-300/20 bg-amber-300/[0.07] px-2 py-0.5">
                          <Text className="text-[10px] font-heading-medium text-amber-300">
                            Admin
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text
                      numberOfLines={1}
                      className="mt-0.5 text-[13px] text-muted-foreground"
                    >
                      {item.email}
                    </Text>
                  </View>

                  {/* Actions — progress on this row, others blocked. */}
                  {isActingThis ? (
                    <View className="h-9 w-16 items-center justify-center">
                      <ActivityIndicator size="small" color="#FFD54F" />
                    </View>
                  ) : (
                    <View className="flex-row items-center gap-2">
                      {showApprove ? (
                        <RowAction
                          label="Approve"
                          tone="primary"
                          disabled={listLocked}
                          onPress={() => admin.requestAction(item, 'approve')}
                          accessibilityLabel={`Approve ${item.name}`}
                        />
                      ) : null}
                      {admin.tab === 'pending' ? (
                        <RowAction
                          label="Reject"
                          tone="danger"
                          disabled={listLocked}
                          onPress={() => admin.requestAction(item, 'reject')}
                          accessibilityLabel={`Reject ${item.name}`}
                        />
                      ) : showRoleAction ? (
                        <RowAction
                          label={isAdmin ? 'Remove admin' : 'Make admin'}
                          tone={isAdmin ? 'danger' : 'neutral'}
                          disabled={listLocked}
                          onPress={() =>
                            admin.requestAction(
                              item,
                              isAdmin ? 'remove-admin' : 'make-admin',
                            )
                          }
                          accessibilityLabel={`${isAdmin ? 'Remove admin from' : 'Make admin'} ${item.name}`}
                        />
                      ) : null}
                    </View>
                  )}
                </View>
              );
            }}
          />
        </View>
      ) : null}

      {/* Rejection / role-change confirmation — always shown, one at a time. */}
      <AlertDialog
        open={admin.pendingAction !== null}
        onOpenChange={(open) => {
          if (!open) admin.cancelAction();
        }}
      >
        <AlertDialogContent className="max-w-[85%] rounded-2xl border-border bg-card p-6">
          <AlertDialogHeader className="items-center">
            <AlertDialogTitle className="text-center text-xl font-display text-foreground">
              {confirmCopy.title}
            </AlertDialogTitle>
            <AlertDialogDescription className="mt-2 text-center font-heading text-sm leading-relaxed text-muted-foreground">
              {confirmCopy.description}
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
              onPress={admin.confirmAction}
              variant={
                admin.pendingAction?.action === 'make-admin'
                  ? 'default'
                  : 'destructive'
              }
              className="h-12 flex-1 rounded-xl"
            >
              <Text
                className={cn(
                  'font-sans-bold text-sm',
                  // The default variant is near-white in forced dark mode, so
                  // only make-admin (default) uses the theme foreground;
                  // destructive confirms keep white.
                  admin.pendingAction?.action === 'make-admin'
                    ? 'text-primary-foreground'
                    : 'text-white',
                )}
              >
                {confirmCopy.confirm}
              </Text>
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SafeAreaView>
  );
};
