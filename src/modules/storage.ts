import { config } from "../../package.json";
import { getCatalogVersion, getMatcherVersion } from "./matcher";
import { ITEM_STATE_VERSION, ItemRankState, MatchResult } from "./types";
import { getItemInputFingerprint } from "./venueResolver";
import { readJSONPreference, writeJSONPreference } from "./preferenceStore";
import { clearAutomaticStates, countCachedStates } from "./cacheStatistics";
import { notifyCacheChanged } from "./cacheEvents";

const STORE_KEY = `${config.prefsPrefix}.itemState`;
const STORE_VERSION = 1;

interface StateStore {
  version: number;
  items: Record<string, ItemRankState>;
}

let storeCache: StateStore | undefined;
const invalidatedItemIDs = new Set<string>();
const itemInvalidationEpochs = new Map<string, number>();
let nextInvalidationEpoch = 0;

const verifiedItemKeys = new Set<string>();

function readStoreFromPrefs(): StateStore {
  const parsed = readJSONPreference<Partial<StateStore>>(STORE_KEY, {});
  return {
    version: parsed.version || STORE_VERSION,
    items: parsed.items || {},
  };
}

function loadStore(): StateStore {
  if (!storeCache) {
    storeCache = readStoreFromPrefs();
  }
  return storeCache;
}

function saveStore(store: StateStore) {
  writeJSONPreference(STORE_KEY, store);
  storeCache = store;
  notifyCacheChanged();
}

export function getItemKey(item: Zotero.Item): string {
  return `${item.libraryID}:${item.id}`;
}

export function clearStorageMemoryCache() {
  storeCache = undefined;
  invalidatedItemIDs.clear();
  itemInvalidationEpochs.clear();
  verifiedItemKeys.clear();
}

export function getItemInvalidationEpoch(id: string | number): number {
  return itemInvalidationEpochs.get(String(id)) ?? 0;
}

export interface GetStoredStateOptions {
  validateInputFingerprint?: boolean;
  /**
   * 只读列展示路径允许在目录版本升级后暂时回退展示旧缓存，
   * 避免升级插件后整个文献库瞬间全部变为 Unknown；这些旧缓存条目仍由
   * needsRankRecompute() 识别，并在后台队列中自动迁移至新目录版本。
   */
  allowStaleCatalogVersion?: boolean;
}

export function invalidateItemStates(ids: Array<string | number>) {
  for (const id of ids) {
    if (id === undefined || id === null) continue;
    const key = String(id);
    invalidatedItemIDs.add(key);
    nextInvalidationEpoch += 1;
    itemInvalidationEpochs.set(key, nextInvalidationEpoch);
  }
}

export function getCachedRankState(item: Zotero.Item): ItemRankState | undefined {
  return loadStore().items[getItemKey(item)];
}

export function getStoredState(
  item: Zotero.Item,
  options: GetStoredStateOptions = {},
): ItemRankState | undefined {
  const state = loadStore().items[getItemKey(item)];
  if (!state) return undefined;
  if (state.source === "manual") return state;
  if (invalidatedItemIDs.has(String(item.id))) return undefined;

  const key = getItemKey(item);
  const validateInputFingerprint = options.validateInputFingerprint !== false || !verifiedItemKeys.has(key);
  const fingerprintMatches =
    !validateInputFingerprint ||
    !state.inputFingerprint ||
    state.inputFingerprint === getItemInputFingerprint(item);

  if (!fingerprintMatches) {
    verifiedItemKeys.delete(key);
    return undefined;
  }
  verifiedItemKeys.add(key);

  if (
    state.catalogVersion === getCatalogVersion() &&
    state.matcherVersion === getMatcherVersion()
  ) {
    return state;
  }

  // 只读列展示路径在目录版本升级时同样先平滑展示旧缓存，由后台重算队列异步迁移。
  if (options.allowStaleCatalogVersion && state.status) {
    return state;
  }
  return undefined;
}

export interface SaveMatchResultEntry {
  item: Zotero.Item;
  result: MatchResult;
  expectedInputFingerprint?: string;
  expectedInvalidationEpoch?: number;
}

export function saveMatchResult(
  item: Zotero.Item,
  result: MatchResult,
  options?: {
    expectedInputFingerprint?: string;
    expectedInvalidationEpoch?: number;
  },
) {
  saveMatchResults([
    {
      item,
      result,
      expectedInputFingerprint: options?.expectedInputFingerprint,
      expectedInvalidationEpoch: options?.expectedInvalidationEpoch,
    },
  ]);
}

export function saveMatchResults(entries: SaveMatchResultEntry[], preserveManual = true) {
  if (entries.length === 0) return;

  const store = loadStore();
  const updatedAt = new Date().toISOString();
  const catalogVersion = getCatalogVersion();
  const matcherVersion = getMatcherVersion();
  const committed: Zotero.Item[] = [];
  const items = { ...store.items };

  for (const {
    item,
    result,
    expectedInputFingerprint,
    expectedInvalidationEpoch,
  } of entries) {
    const itemKey = getItemKey(item);
    const currentFingerprint = getItemInputFingerprint(item);

    if (result.source !== "manual") {
      if (preserveManual && store.items[itemKey]?.source === "manual") {
        continue;
      }
      if (
        expectedInputFingerprint !== undefined &&
        currentFingerprint !== expectedInputFingerprint
      ) {
        continue;
      }
      if (
        expectedInvalidationEpoch !== undefined &&
        getItemInvalidationEpoch(item.id) !== expectedInvalidationEpoch
      ) {
        continue;
      }
    }

    const { year, ...fields } = result;
    items[itemKey] = {
      ...fields,
      itemKey,
      inputFingerprint: currentFingerprint,
      // 年份通道字段必须落盘：丢了它们，列显示会退化为 date 兜底年份，
      // 而诊断（实时计算）却是正确结果——两者不一致的根源就在这里。
      matchYear: year,
      stateVersion: ITEM_STATE_VERSION,
      catalogVersion,
      matcherVersion,
      updatedAt,
    };
    committed.push(item);
  }

  if (committed.length) {
    saveStore({ ...store, items });
    for (const item of committed) {
      invalidatedItemIDs.delete(String(item.id));
      verifiedItemKeys.add(getItemKey(item));
    }
  }
}

export function saveManualMatch(item: Zotero.Item, result: MatchResult) {
  saveManualMatches([item], result);
}

export function saveManualMatches(items: Zotero.Item[], result: MatchResult) {
  saveMatchResults(
    items.map((item) => ({
      item,
      result: { ...result, source: "manual" },
    })),
  );
}

export function ignoreItem(item: Zotero.Item) {
  ignoreItems([item]);
}

export function ignoreItems(items: Zotero.Item[]) {
  if (items.length === 0) return;
  const store = loadStore();
  const nextItems = { ...store.items };
  const updatedAt = new Date().toISOString();
  for (const item of items) {
    const itemKey = getItemKey(item);
    nextItems[itemKey] = {
      itemKey,
      status: "ignored",
      source: "manual",
      updatedAt,
    };
  }
  saveStore({ ...store, items: nextItems });
  for (const item of items) {
    invalidatedItemIDs.delete(String(item.id));
    verifiedItemKeys.delete(getItemKey(item));
  }
}

export function clearItemState(item: Zotero.Item) {
  clearItemStates([item]);
}

export function clearItemStates(items: Zotero.Item[]) {
  if (items.length === 0) return;
  const store = loadStore();
  const nextItems = { ...store.items };
  let changed = false;
  for (const item of items) {
    const itemKey = getItemKey(item);
    if (itemKey in nextItems) {
      delete nextItems[itemKey];
      changed = true;
    }
  }
  if (changed) saveStore({ ...store, items: nextItems });
  for (const item of items) {
    invalidatedItemIDs.delete(String(item.id));
    verifiedItemKeys.delete(getItemKey(item));
    itemInvalidationEpochs.set(String(item.id), ++nextInvalidationEpoch);
  }
}

export function getCCFCacheStatistics() {
  return countCachedStates(loadStore().items);
}

export function clearAutoItemStates(): number {
  const cleared = clearAutomaticStates(loadStore(), saveStore);
  if (cleared > 0) verifiedItemKeys.clear();
  return cleared;
}
