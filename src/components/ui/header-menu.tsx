import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { LogOut, MoreVertical, Settings, User } from 'lucide-react-native';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useAuth } from '@/features/auth';

/**
 * Shared far-right header button for Home, Search and Library: a vertical
 * ellipsis opening a dropdown anchored to the button with Account,
 * Settings and Sign out entries. Built on the styled dropdown-menu
 * wrapper (which renders through the app-wide PortalHost inside a
 * full-screen overlay, so an outside tap closes it). Sign out asks for
 * confirmation first, mirroring ProfileScreen.
 */
export function HeaderMenu() {
  const router = useRouter();
  const { logout } = useAuth();
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signOutPending, setSignOutPending] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  // The item press closes the dropdown (closeOnPress); the dialog opens
  // in its place.
  const handleSignOutPress = useCallback(() => {
    setSignOutError(null);
    setSignOutOpen(true);
  }, []);

  // The dialog stays open (pending-locked) while logout runs: success
  // closes it; a token-removal failure rejects with the session intact,
  // so the dialog swaps its description for the failure and Sign out can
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
    // Single root: hosts get exactly one flex child. (A fragment here
    // leaked the ConfirmDialog's portal placeholder as a second child,
    // which justify-between/gap hosts spaced against.) The dialog is
    // portal-rendered full-screen, so nesting it in the 28px wrapper
    // does not clip it. The whole menu shifts 12px right of the hosts'
    // 16px (px-4) content edge: the narrow centred trigger puts its dots
    // on that edge line while the touch box stays inside the screen.
    // alignOffset -12 pulls the dropdown's right edge back onto the same
    // line (the primitives add alignOffset to the end-aligned left
    // position, so negative moves content left).
    <View className="-mr-3">
    <DropdownMenu>
      <DropdownMenuTrigger
        accessibilityRole="button"
        accessibilityLabel="Open account and settings menu"
        hitSlop={{ top: 4, bottom: 4, left: 8, right: 4 }}
        className="h-10 w-7 items-center justify-center rounded-full"
      >
        <Icon as={MoreVertical} size={22} className="text-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" alignOffset={-12} sideOffset={6}>
        <DropdownMenuItem
          onPress={() =>
            router.push('/settings/account')
          }
        >
          <Icon as={User} size={17} className="text-foreground" />
          <Text className="text-sm font-heading-medium text-foreground">
            Account
          </Text>
        </DropdownMenuItem>
        <DropdownMenuItem
          onPress={() =>
            router.push('/settings')
          }
        >
          <Icon as={Settings} size={17} className="text-foreground" />
          <Text className="text-sm font-heading-medium text-foreground">
            Settings
          </Text>
        </DropdownMenuItem>
        <DropdownMenuItem onPress={handleSignOutPress}>
          <Icon as={LogOut} size={17} className="text-red-500" />
          <Text className="text-sm font-heading-medium text-red-500">
            Sign out
          </Text>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>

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
    </View>
  );
}
