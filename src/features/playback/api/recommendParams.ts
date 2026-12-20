// --------------------------------------------------------------------------
// /recommend query builder (pure, no dependencies).
//
// Single place shaping the GET /recommend query: getRecommendations sends
// exactly this. The node:test suite next to this file executes the EXACT
// builder the API runs. Contract: docs/contracts/playback.md.
// --------------------------------------------------------------------------

export interface RecommendQuery {
  limit?: number;
  seedSongId?: string;
}

export const DEFAULT_RECOMMEND_LIMIT = 20;

/**
 * Query params for GET /recommend: the limit (defaulted) plus the anchor
 * seed ONLY when set, so unanchored radio requests stay byte-identical to
 * before. A blank seed reads as unset.
 */
export function buildRecommendParams(params?: RecommendQuery): {
  limit: number;
  seedSongId?: string;
} {
  return {
    limit: params?.limit || DEFAULT_RECOMMEND_LIMIT,
    ...(params?.seedSongId ? { seedSongId: params.seedSongId } : {}),
  };
}
