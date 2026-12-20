import { useQuery } from '@tanstack/react-query';
import { searchItunes, searchItunesAlbums, searchItunesArtists } from '../api/itunes.api';
import { searchDeezerArtists } from '../api/deezerSearch.api';
import { searchYtm } from '../api/ytmSearch.api';
import { searchWithFallback } from '../utils/searchWithFallback';
import { getActiveQuery } from '../utils/activeQuery';
import { useState, useEffect } from 'react';
import type { SearchEntity } from '../types';

export const useSearchQuery = (
    query: string,
    source: 'itunes' | 'ytm' = 'itunes',
    entity: SearchEntity = 'song',
) => {
    const [debouncedQuery, setDebouncedQuery] = useState(query);

    useEffect(() => {
        const handler = setTimeout(() => {
            setDebouncedQuery(query);
        }, 300);

        return () => {
            clearTimeout(handler);
        };
    }, [query]);

    const activeQuery = getActiveQuery(query, debouncedQuery);

    // Entity is the primary selector: albums are strictly iTunes and artists
    // start from Deezer (the source toggle only exists under Songs), so the
    // cache namespace derives from the entity first.
    const effectiveSource: 'itunes' | 'ytm' | 'deezer' =
        entity === 'artist' ? 'deezer' : entity === 'album' ? 'itunes' : source;

    return useQuery({
        queryKey: ['search', effectiveSource, entity, activeQuery],
        queryFn: ({ signal }) => {
            // Artists try Deezer (portraits) first, falling back to iTunes
            // when Deezer misses or fails.
            if (entity === 'artist') {
                return searchWithFallback(activeQuery, signal, searchDeezerArtists, searchItunesArtists);
            }
            // Albums come straight from iTunes: YTM returns songs only, so
            // there is nothing to fall back to.
            if (entity === 'album') {
                return searchItunesAlbums(activeQuery, signal);
            }
            if (source === 'ytm') {
                return searchYtm(activeQuery, signal);
            }
            return searchWithFallback(activeQuery, signal, searchItunes, searchYtm);
        },
        enabled: activeQuery.trim().length > 0,
        staleTime: 1000 * 60 * 5, // 5 minutes
    });
};
