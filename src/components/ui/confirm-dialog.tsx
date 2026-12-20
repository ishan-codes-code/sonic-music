import React from 'react';
import { ActivityIndicator } from 'react-native';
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
import { Text } from '@/components/ui/text';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  /** Destructive styling for irreversible confirms (default: primary). */
  destructive?: boolean;
  /** Amber confirm button for publish/create-style actions. */
  amber?: boolean;
  /** Async confirm in flight: spinner, no double submits, Cancel locked. */
  isPending?: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

/**
 * Centered confirmation dialog in the app's alert-dialog style (mirrors
 * DeletePlaylistDialog): Cancel (outline) left, confirm right.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  destructive = false,
  amber = false,
  isPending = false,
  onOpenChange,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        // Android Back / outside dismissal must not close the dialog while
        // the confirm action is in flight — the caller owns closing once
        // the async work settles (Cancel is disabled the same way).
        if (isPending && !next) return;
        onOpenChange(next);
      }}
    >
      <AlertDialogContent className="bg-card border-border max-w-[85%] rounded-2xl p-6">
        <AlertDialogHeader className="items-center">
          <AlertDialogTitle className="text-xl font-display text-foreground text-center">
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground font-heading text-sm text-center leading-relaxed mt-2">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="mt-8 gap-3 flex-row items-center justify-between">
          <AlertDialogCancel asChild disabled={isPending}>
            <Button variant="outline" className="flex-1 h-12 rounded-xl border-border/20">
              <Text className="text-foreground font-sans-bold text-sm">Cancel</Text>
            </Button>
          </AlertDialogCancel>
          <Button
            onPress={onConfirm}
            disabled={isPending}
            variant={destructive ? 'destructive' : 'default'}
            className={`flex-1 h-12 rounded-xl${amber && !destructive ? ' bg-amber-500 shadow-lg shadow-amber-500/20' : ''}`}
          >
            {isPending ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text className="text-white font-sans-bold text-sm">{confirmLabel}</Text>
            )}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
