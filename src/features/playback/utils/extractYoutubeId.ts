// --------------------------------------------------------------------------
// extractYoutubeId: pull the 11-char video id out of a YouTube / YouTube
// Music URL (or a bare id) for the "Wrong song? Fix it" flow. Same rules as
// the backend matcher: strict host allowlist (lookalikes rejected), exact
// 11-char id shape, never throws. Dependency-free and unit-tested.
// --------------------------------------------------------------------------

const ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

// Exact hosts only — equality (not suffix) matching rejects lookalikes such
// as youtube.com.evil.com and notyoutube.com.
const WATCH_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
]);

const SHORT_HOST = "youtu.be";

// Path routes whose first segment is the video id.
const ID_PATH_PREFIXES = ["/shorts/", "/embed/", "/live/"];

/** First path segment: text up to the next /, ?, or #. */
function firstSegment(path: string): string {
  const end = path.search(/[/?#]/);
  return end === -1 ? path : path.slice(0, end);
}

/** Value of the first v= query param, or null when absent. */
function queryVideoParam(query: string): string | null {
  const params = query.split(/[?#&]/);
  for (const param of params) {
    if (param.startsWith("v=")) return param.slice(2);
  }
  return null;
}

/**
 * Extract the video id from `input`, or null when it is not a recognizable
 * YouTube / YouTube Music link or bare id. Never throws.
 */
export function extractYoutubeId(input: string): string | null {
  if (typeof input !== "string") return null;
  const text = input.trim();
  if (!text) return null;

  // Bare id.
  if (ID_PATTERN.test(text)) return text;

  // Strip an http(s) scheme; anything else (or a second ://) is rejected.
  let rest = text;
  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//.exec(text);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme !== "http" && scheme !== "https") return null;
    rest = text.slice(schemeMatch[0].length);
  }
  if (rest.includes("://")) return null;

  // Split host from path/query.
  const hostEnd = rest.search(/[/?#]/);
  const host = (hostEnd === -1 ? rest : rest.slice(0, hostEnd)).toLowerCase();
  const pathAndQuery = hostEnd === -1 ? "" : rest.slice(hostEnd);
  if (!host) return null;

  let candidate: string | null = null;
  if (host === SHORT_HOST) {
    if (!pathAndQuery.startsWith("/")) return null;
    candidate = firstSegment(pathAndQuery.slice(1));
  } else if (WATCH_HOSTS.has(host)) {
    const prefix = ID_PATH_PREFIXES.find((p) => pathAndQuery.startsWith(p));
    if (prefix) {
      candidate = firstSegment(pathAndQuery.slice(prefix.length));
    } else {
      candidate = queryVideoParam(pathAndQuery);
    }
  } else {
    return null;
  }

  if (!candidate) return null;
  return ID_PATTERN.test(candidate) ? candidate : null;
}
