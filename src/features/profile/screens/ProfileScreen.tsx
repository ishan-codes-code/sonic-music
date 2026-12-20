import React, { useCallback, useState } from 'react';
import { ScrollView, View, TouchableOpacity } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LogOut, ArrowLeft } from 'lucide-react-native';
import { Text } from '@/components/ui/text';
import { useAuth } from '@/features/auth';
import { useRouter } from 'expo-router';
import { Icon } from '@/components/ui/icon';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import AnimatedPressable from '@/components/AnimatedPressable';

export function ProfileScreen() {
  const { user, logout } = useAuth();
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signOutPending, setSignOutPending] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  const router = useRouter();
  const insets = useSafeAreaInsets();

  const initial = (user?.name?.trim().charAt(0) || '?').toUpperCase();

  // The dialog stays open (pending-locked) while logout runs: success
  // closes it; a token-removal failure rejects with the session intact,
  // so the dialog swaps its description for the failure and Sign Out can
  // be retried in place.
  const handleSignOut = useCallback(async () => {
    setSignOutPending(true);
    setSignOutError(null);
    try {
      await logout();
      setSignOutOpen(false);
    } catch (err) {
      setSignOutError(
        err instanceof Error ? err.message : "Couldn't sign out. Please try again.",
      );
    } finally {
      setSignOutPending(false);
    }
  }, [logout]);

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-background">
      {/* Header */}
      <View className="flex-row items-center gap-4 px-5 pb-6 pt-3">
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Go back"
          activeOpacity={0.8}
          onPress={() => router.back()}
          className="h-11 w-11 items-center justify-center rounded-xl border border-white/5 bg-card"
        >
          <Icon as={ArrowLeft} size={24} className="text-foreground" />
        </TouchableOpacity>
        <Text className="text-xl font-display text-foreground">Account</Text>
      </View>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: Math.max(insets.bottom, 8) + 16, alignItems: 'center' }}
        showsVerticalScrollIndicator={false}
      >
        {/* Avatar initial */}
        <View className="mb-[18px] h-[120px] w-[120px] items-center justify-center rounded-full border border-muted bg-accent/20">
          <Text className="text-[44px] font-display text-amber-300">{initial}</Text>
        </View>

        {/* User info */}
        <Text className="mb-1 text-center text-[22px] font-display  text-foreground">
          {user?.name || 'Sonic User'}
        </Text>
        <Text className="mb-10 font-heading text-center text-[13px] text-muted-foreground">
          {user?.email || 'user@sonicjam.io'}
        </Text>

        {/* Sign out (confirmation first) */}
        <AnimatedPressable
          onPress={() => {
            setSignOutError(null);
            setSignOutOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Sign out"
          className="flex-row items-center gap-2.5"
          feedback="timing"
          pressedOpacity={0.75}
          scaleTo={0.98}
        >
          <Icon as={LogOut} className='text-red-600' size={16} strokeWidth={2} />
          <Text className="text-[14px] font-bold text-red-600">
            Sign Out
          </Text>
        </AnimatedPressable>
      </ScrollView>

      <ConfirmDialog
        open={signOutOpen}
        title="Sign out"
        description={
          signOutError ??
          "You'll be signed out on this device and need to sign in again."
        }
        confirmLabel="Sign out"
        destructive
        isPending={signOutPending}
        onOpenChange={(dialogOpen) => {
          if (!dialogOpen) {
            setSignOutOpen(false);
            setSignOutError(null);
          }
        }}
        onConfirm={handleSignOut}
      />
    </SafeAreaView>
  );
}
