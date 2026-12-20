// Website host for share links (neutral home: both song and playlist links
// build on it, so neither feature owns it). Incoming links deep-link into
// the app through the Android intent filter (this host + pathPrefix "/") and
// the expo-router routes underneath: song links carry /song/<externalId>,
// playlist links /p/<shareId>.

export const SHARE_LINK_BASE = 'https://music-sonic.vercel.app';
