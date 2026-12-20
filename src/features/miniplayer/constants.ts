// Miniplayer layout metrics, shared by the miniplayer card and every tab
// list that must clear it. No imports by design: this is a leaf module, so
// importing it can never create a cycle.
//
// The card floats MINIPLAYER_TAB_BAR_OFFSET + max(insets.bottom, 8) above
// the screen bottom (the offset is the tab bar content height: the pt-14
// top pad plus the tab item row) and is MINIPLAYER_CARD_HEIGHT tall.
// The list padding adds 12px of breathing room over card top + the tab
// bar's own max(insets.bottom, 8) term. Screens whose SafeAreaView already
// applies the bottom edge use it as-is; screens without bottom safe-area
// handling add insets.bottom themselves.

export const MINIPLAYER_TAB_BAR_OFFSET = 56;

export const MINIPLAYER_CARD_HEIGHT = 62;

export const MINIPLAYER_LIST_BOTTOM_PADDING =
  MINIPLAYER_TAB_BAR_OFFSET + MINIPLAYER_CARD_HEIGHT + 12;
