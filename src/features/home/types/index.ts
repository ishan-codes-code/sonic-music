import { CleanedSearchResult } from '@/features/search';

export { CleanedSearchResult } from '@/features/search/types';

// ─── Apple Music API V2 (New) ───────────────────────────────────────────────

export interface ItunesV2Genre {
    genreId: string;
    name: string;
    url: string;
}

export interface ItunesV2ItemResult {
    artistName: string;
    id: string;
    name: string;
    releaseDate: string;
    kind: string;
    artworkUrl100: string;
    genres: ItunesV2Genre[];
    url: string;
}

export interface ItunesV2Feed {
    feed: {
        title: string;
        id: string;
        author: { name: string; url: string };
        links: Array<{ self: string } | { alternate: string }>;
        copyright: string;
        country: string;
        icon: string;
        updated: string;
        results: ItunesV2ItemResult[];
    };
}

// ─── Home Feed Section ────────────────────────────────────────────────────────

export type FeedSectionId = 'top-songs' | 'top-albums';

export interface FeedSection {
    id: FeedSectionId;
    title: string;
    subtitle: string;
    songs: CleanedSearchResult[];
}

// ─── Backend home sections (GET /home/<section>) ──────────────────────────────

/** Personalised sections served by the backend; also the mix route param. */
export type HomeSectionId = 'on-repeat' | 'rediscover' | 'artist-mix' | 'because-you-played';

/** The three sections rendered as Made-for-you mix cards. */
export const MIX_SECTION_IDS: HomeSectionId[] = ['on-repeat', 'artist-mix', 'rediscover'];

export interface HomeSectionItem {
    songId: string | null;
    youtubeId: string | null;
    trackKey: string | null;
    trackName: string;
    artistName: string;
    image: string | null;
    /** Seconds when known. */
    duration: number | null;
}

export interface HomeSectionResponse {
    title: string;
    items: HomeSectionItem[];
}
