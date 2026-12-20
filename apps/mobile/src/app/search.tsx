import { TourTarget } from "@wrack/react-native-tour-guide";

import { withScreenBoundary } from "@/components/screen-boundary";
import { ScreenHeading } from "@/components/tour/screen-heading";
import { FlashList } from "@shopify/flash-list";
import { EMPTY_CATALOG_FILTERS, type CatalogFilterSelection } from "@ironmacro/db";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { EmptyStateCard } from "@/components/empty-state";
import { DataListSkeleton } from "@/components/skeleton";
import { CatalogRow } from "@/components/search/catalog-row";
import { FoodBarcodeFlow } from "@/components/search/food-barcode-flow";
import { SearchFilters } from "@/components/search/filter-pills";
import { CustomRecipeList } from "@/components/recipes/custom-recipe-list";
import { ThemedText } from "@/components/themed-text";
import { BottomTabInset, Spacing } from "@/constants/theme";
import { useTheme } from "@/hooks/use-theme";
import { lightImpact } from "@/lib/haptics";
import { mergeCatalogHits, refreshCatalogCache, searchCatalog, searchFilteredCatalog } from "@/lib/catalog-cache/service";
import { CATALOG_CACHE_LIMIT, type CatalogHit, type CatalogScope } from "@/lib/catalog-cache/types";

const SCOPES: { id: CatalogScope; label: string }[] = [
  { id: "all", label: "All" },
  { id: "exercise", label: "Exercises" },
  { id: "ingredient", label: "Ingredients" },
];

function MasterSearchScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<CatalogScope>("all");
  const [filters, setFilters] = useState<CatalogFilterSelection>(EMPTY_CATALOG_FILTERS);
  const [hits, setHits] = useState<CatalogHit[]>([]);
  const [ready, setReady] = useState(false);
  const [refreshing, setRefreshing] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const generation = useRef(0);
  const queryRef = useRef(query);
  const scopeRef = useRef(scope);
  const filtersRef = useRef(filters);
  queryRef.current = query;
  scopeRef.current = scope;
  filtersRef.current = filters;
  const tabInset = BottomTabInset;

  const publish = useCallback((token: number, rows: CatalogHit[]) => {
    if (token === generation.current) setHits(rows);
  }, []);

  useEffect(() => {
    const token = ++generation.current;
    let cancelled = false;
    void searchCatalog(query, scope, filters)
      .then((rows) => {
        if (!cancelled) publish(token, rows);
      })
      .catch((error: unknown) => {
        if (!cancelled && token === generation.current) {
          setNotice(error instanceof Error ? error.message : "Could not read the on-device catalog.");
        }
      })
      .finally(() => {
        if (!cancelled && token === generation.current) setReady(true);
      });

    const timer = setTimeout(() => {
      void searchFilteredCatalog(query, scope, filters)
        .then(async (result) => {
          if (cancelled || token !== generation.current) return;
          if (result.notice) setNotice(result.notice);
          if (!result.remote) return;
          const local = await searchCatalog(query, scope, filters);
          if (cancelled || token !== generation.current) return;
          publish(token, mergeCatalogHits(local, result.remote, scope));
        })
        .catch((error: unknown) => {
          if (!cancelled && token === generation.current) {
            setNotice(error instanceof Error ? error.message : "The filtered catalog request failed.");
          }
        });
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [filters, publish, query, scope]);

  useEffect(() => {
    let cancelled = false;
    void refreshCatalogCache()
      .then(() => searchCatalog(queryRef.current, scopeRef.current, filtersRef.current))
      .then((rows) => {
        if (cancelled) return;
        publish(++generation.current, rows);
        setNotice(null);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setNotice(
            error instanceof Error
              ? `${error.message} Search is using the catalog already on this device.`
              : "Search is using the catalog already on this device.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setRefreshing(false);
          setReady(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [publish]);

  const renderItem = useCallback(({ item }: { item: CatalogHit }) => <CatalogRow hit={item} />, []);

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: theme.background, paddingTop: insets.top },
      ]}>
      <View style={styles.header}>
        <ScreenHeading>
          <ThemedText type="subtitle">Search</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {cacheSummary(hits.length, query, refreshing)}
          </ThemedText>
        </ScreenHeading>
      </View>

      <View style={styles.searchRow}>
        <TourTarget id="search-bar" style={styles.searchFrame}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search exercises and ingredients"
            accessibilityLabel="Search exercises and ingredients"
            testID="catalog-search"
            placeholderTextColor={theme.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
            style={[styles.search, { color: theme.text, backgroundColor: theme.backgroundElement }]}
          />
        </TourTarget>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Scan a food barcode"
          onPress={() => {
            lightImpact();
            setScanning(true);
          }}
          style={[styles.scan, { backgroundColor: theme.backgroundElement }]}
        >
          <ThemedText type="small">Scan</ThemedText>
        </Pressable>
      </View>
      <FoodBarcodeFlow open={scanning} onClose={() => setScanning(false)} />

      <View style={styles.scopes}>
        {SCOPES.map((item) => {
          const selected = item.id === scope;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => setScope(item.id)}
              style={[
                styles.scope,
                { backgroundColor: selected ? theme.backgroundSelected : theme.backgroundElement },
              ]}>
              <ThemedText type="small">{item.label}</ThemedText>
            </Pressable>
          );
        })}
      </View>

      <SearchFilters scope={scope} filters={filters} onChange={setFilters} />

      <CustomRecipeList />

      {notice ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.note}>
          {notice}
        </ThemedText>
      ) : null}

      <View style={styles.list}>
        {!ready ? (
          <DataListSkeleton />
        ) : (
          <FlashList
            data={hits}
            keyExtractor={(item) => `${item.kind}-${item.id}`}
            renderItem={renderItem}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={
              <EmptyStateCard
                scene="empty-search"
                headline="No matches"
                description={emptyLabel(query, scope, filters)}
                actionLabel="+ Try another search"
                entryLabel="Search"
                entryPlaceholder="Search exercises and ingredients"
                onSubmit={(value) => setQuery(value)}
                style={styles.empty}
              />
            }
          />
        )}
      </View>
      <View style={{ height: insets.bottom + tabInset }} />
    </View>
  );
}

function cacheSummary(count: number, query: string, refreshing: boolean): string {
  const window = `Up to ${CATALOG_CACHE_LIMIT.toLocaleString("en")} exercises and ${CATALOG_CACHE_LIMIT.toLocaleString("en")} raw ingredients stay on this device.`;
  if (refreshing && count === 0) return `Updating the on-device catalog. ${window}`;
  if (query.trim().length === 0) {
    return count === 0 ? window : `${count.toLocaleString("en")} saved here. ${window}`;
  }
  return count === 1 ? `1 match. ${window}` : `${count.toLocaleString("en")} matches. ${window}`;
}

function emptyLabel(query: string, scope: CatalogScope, filters: CatalogFilterSelection): string {
  const trimmed = query.trim();
  const noun =
    scope === "exercise" ? "exercises" : scope === "ingredient" ? "ingredients" : "results";
  const filtered = filters.muscles.length + filters.equipment.length + filters.foodTypes.length > 0;
  if (!trimmed && !filtered) {
    return `No ${noun} on this device yet. They download once, then search stays here.`;
  }
  if (!trimmed) return `No ${noun} match those filters.`;
  if (filtered) return `No ${noun} match “${trimmed}” with those filters.`;
  return `No ${noun} match “${trimmed}”.`;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.two,
    gap: Spacing.one,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: Spacing.two,
    marginHorizontal: Spacing.three,
    marginBottom: Spacing.two,
  },
  searchFrame: {
    flex: 1,
    borderRadius: Spacing.three,
  },
  scan: {
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    alignItems: "center",
    justifyContent: "center",
  },
  search: {
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    fontSize: 16,
  },
  scopes: {
    flexDirection: "row",
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two,
  },
  scope: {
    borderRadius: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  note: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.two,
  },
  list: {
    flex: 1,
    minHeight: 0,
  },
  empty: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
});

export default withScreenBoundary(MasterSearchScreen);
