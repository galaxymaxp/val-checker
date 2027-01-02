import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';

import { SkinGrid } from '@/components/skin-grid';
import { ErrorState, Loading, Unavailable } from '@/components/states';
import { searchSkins, type SkinSummary } from '@/lib/catalog';

/** Find any skin by name, using the system search tab and search bar. */
interface SearchResult {
  readonly error: string | null;
  readonly results: readonly SkinSummary[];
  readonly term: string;
}

export default function Search() {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<SearchResult>({ error: null, results: [], term: '' });
  const [attempt, setAttempt] = useState(0);
  const term = query.trim();

  useEffect(() => {
    if (term.length < 2) return;

    let active = true;
    // Wait for a pause in typing before asking the database.
    const timer = setTimeout(() => {
      searchSkins(term)
        .then((results) => {
          if (active) setResult({ error: null, results, term });
        })
        .catch((reason: unknown) => {
          if (!active) return;
          setResult({
            error: reason instanceof Error ? reason.message : 'Search failed.',
            results: [],
            term,
          });
        });
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [term, attempt]);

  // Results for an older term stay up while the new term is fetched.
  const searching = result.term !== term;
  const { error, results } = result;

  let body;
  if (term.length < 2) {
    body = (
      <Unavailable
        description="Type a skin or bundle name, such as Prime or Reaver."
        systemImage="magnifyingglass"
        title="Search skins"
      />
    );
  } else if (error && !searching) {
    body = <ErrorState message={error} onRetry={() => {
          setResult({ error: null, results: [], term: '' });
          setAttempt((value) => value + 1);
        }} />;
  } else if (searching && results.length === 0) {
    body = <Loading />;
  } else if (results.length === 0) {
    body = (
      <Unavailable
        description={`No skin name contains "${term}".`}
        systemImage="magnifyingglass"
        title="No results"
      />
    );
  } else {
    body = (
      <SkinGrid
        hrefFor={(skin) => ({ params: { skinUuid: skin.skinUuid }, pathname: '/search/skin/[skinUuid]' })}
        skins={results}
      />
    );
  }

  return (
    <>
      {/* The search field lives in the navigation bar, so Search keeps it, with
          a small title in the bar itself instead of a large title and the
          empty row above it. */}
      <Stack.Screen options={{ headerLargeTitle: false, title: 'Search' }} />
      <Stack.SearchBar
        autoCapitalize="none"
        hideWhenScrolling={false}
        onChangeText={(event) => setQuery(event.nativeEvent.text)}
        onCancelButtonPress={() => setQuery('')}
        placeholder="Skins"
      />
      {body}
    </>
  );
}
