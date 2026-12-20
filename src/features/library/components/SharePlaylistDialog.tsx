import React from 'react';
import * as Haptics from 'expo-haptics';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Playlist } from '../types';

interface SharePlaylistDialogProps {
  playlist: Playlist | null;
  onClose: () => void;
  onConfirm: () => void;
  isSharing: boolean;
}

export const SharePlaylistDialog = ({
  playlist,
  onClose,
  onConfirm,
  isSharing,
}: SharePlaylistDialogProps) => {
  const handleConfirm = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onConfirm();
  };
  return (
    <ConfirmDialog
      open={!!playlist}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Share playlist"
      description="Make this playlist public and share it?"
      confirmLabel="Make public & share"
      amber
      isPending={isSharing}
      onConfirm={handleConfirm}
    />
  );
};
