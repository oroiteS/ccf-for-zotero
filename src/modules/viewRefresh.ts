type RefreshTarget = Zotero.Item | string | number | undefined | null;

const MAX_DIRECT_ROW_LOOKUPS = 250;
const RESORT_DEBOUNCE_MS = 250;

let ccfSortColumnKey: string | undefined;
// Zotero 10 的其他窗口合并刷新，避免大批量更新时逐条枚举全部窗口。
const deferredRows = new Set<string>();
let resortTimer: ReturnType<typeof setTimeout> | undefined;
const sortingViews = new WeakMap<object, { pending: boolean }>();

/** 接收 registerColumns 返回的完整 key，而不是未加插件前缀的 dataKey。 */
export function setCCFSortColumnKey(key: string | undefined): void {
  const nextKey = key || undefined;
  if (ccfSortColumnKey !== nextKey && resortTimer !== undefined) {
    clearTimeout(resortTimer);
    resortTimer = undefined;
  }
  if (ccfSortColumnKey !== nextKey) deferredRows.clear();
  ccfSortColumnKey = nextKey;
}

/** 收集所有已加载的资料库标签，旧版 Zotero 每个窗口只有一个列表。 */
function getItemViews(preferred?: Window): Set<any> {
  const views = new Set<any>();
  for (const win of preferred ? [preferred] : Zotero.getMainWindows?.() || []) {
    if (win.closed) continue;
    const pane = getWindowZoteroPane(win);
    for (const library of pane?.libraryViews ?? [pane]) {
      if (library?.itemsView) views.add(library.itemsView);
    }
  }
  const activeView = !preferred && Zotero.getActiveZoteroPane?.()?.itemsView;
  if (activeView) views.add(activeView);
  return views;
}

/** 选择操作只取命令所在的窗口，避免借用其他窗口的选择。 */
export function getWindowZoteroPane(win: Window) {
  const main = win as _ZoteroTypes.MainWindow;
  return main.ZoteroPane ?? main.ZoteroPane_Local;
}

let casSortColumnKey: string | undefined;

/** 记录 Zotero 注册时返回的完整 CAS 列键。 */
export function setCASSortColumnKey(key: string | undefined) {
  casSortColumnKey = key;
  if (!key && !ccfSortColumnKey && resortTimer !== undefined) {
    clearTimeout(resortTimer);
    resortTimer = undefined;
    deferredRows.clear();
  }
}

function isRankingPrimarySort(view: any): boolean {
  if (typeof view?.getSortField !== "function") return false;
  try {
    const field = view.getSortField();
    return Boolean(field && (field === ccfSortColumnKey || field === casSortColumnKey));
  } catch (error) {
    ztoolkit.log("Could not determine Zotero item view sort field", error);
    return false;
  }
}

function invalidateItemTree(view: any): void {
  if (!callViewMethod(view?.tree || view?._tree, "invalidate")) {
    callViewMethod(view, "invalidate");
  }
}

/** 同一视图的异步排序串行化；排序期间的新变动合并为下一次排序。 */
function resortItemTree(view: any, cacheAlreadyCleared = false): boolean {
  if (!isRankingPrimarySort(view) || typeof view?.sort !== "function") return false;
  const current = sortingViews.get(view);
  if (current) {
    current.pending = true;
    return true;
  }
  const state = { pending: false };
  sortingViews.set(view, state);
  if (!cacheAlreadyCleared) clearItemTreeRowCache(view, true);
  let result: unknown;
  try {
    result = view.sort();
  } catch (error) {
    ztoolkit.log("Could not sort Zotero item view", error);
    sortingViews.delete(view);
    invalidateItemTree(view);
    return true;
  }
  void Promise.resolve(result)
    .catch((error) => ztoolkit.log("Could not sort Zotero item view", error))
    .then(() => {
      sortingViews.delete(view);
      invalidateItemTree(view);
      if (state.pending) resortItemTree(view);
    });
  return true;
}

/** 高频单条刷新仅排队一次，并在执行时检查各窗口当前的主排序列。 */
function scheduleRankingResort(): void {
  if (!ccfSortColumnKey && !casSortColumnKey) return;
  if (resortTimer !== undefined) clearTimeout(resortTimer);
  resortTimer = setTimeout(() => {
    resortTimer = undefined;
    try {
      const active = Zotero.getActiveZoteroPane?.()?.itemsView;
      for (const view of getItemViews()) {
        if (deferredRows.size && view !== active) invalidateRowsInView(view, deferredRows);
        resortItemTree(view);
      }
      deferredRows.clear();
    } catch (error) {
      ztoolkit.log("Could not schedule Zotero item view sorting", error);
    }
  }, RESORT_DEBOUNCE_MS);
}

function callViewMethod(target: any, method: string): boolean {
  if (typeof target?.[method] !== "function") return false;
  try {
    target[method]();
    return true;
  } catch (error) {
    ztoolkit.log(`Could not refresh Zotero item view via ${method}`, error);
    return false;
  }
}

function getTargetItemID(target: RefreshTarget): string | undefined {
  if (target === undefined || target === null) return undefined;
  if (typeof target === "string" || typeof target === "number") {
    return String(target);
  }
  if (typeof (target as Zotero.Item).id === "number") {
    return String((target as Zotero.Item).id);
  }
  return undefined;
}

function getRowIndexByItemID(itemsView: any, itemID: string): number | undefined {
  if (typeof itemsView?.getRowIndexByID !== "function") return undefined;
  for (const value of [itemID, Number(itemID)]) {
    if (value === "" || (typeof value === "number" && !Number.isFinite(value))) {
      continue;
    }
    try {
      const rowIndex = itemsView.getRowIndexByID(value);
      if (
        rowIndex !== false &&
        rowIndex !== undefined &&
        rowIndex !== null &&
        Number(rowIndex) >= 0
      ) {
        return Number(rowIndex);
      }
    } catch {
      // Zotero builds differ on whether item IDs are strings or numbers.
    }
  }
  return undefined;
}

function getRowItemID(row: any): string | undefined {
  const candidates = [
    row?.ref?.id,
    row?.item?.id,
    row?.data?.item?.id,
    row?.id,
    row?.itemID,
  ];
  for (const candidate of candidates) {
    if (candidate !== undefined && candidate !== null) {
      return String(candidate);
    }
  }
  return undefined;
}

function invalidateVisibleRowsByID(
  itemsView: any,
  tree: any,
  itemIDs: Set<string>,
): boolean {
  if (
    typeof tree?.getFirstVisibleRow !== "function" ||
    typeof tree?.getLastVisibleRow !== "function" ||
    typeof itemsView?.getRow !== "function"
  ) {
    return false;
  }

  try {
    const first = Math.max(0, Number(tree.getFirstVisibleRow()));
    const last = Math.max(first, Number(tree.getLastVisibleRow()));
    let refreshed = false;
    for (let rowIndex = first; rowIndex <= last; rowIndex++) {
      const rowItemID = getRowItemID(itemsView.getRow(rowIndex));
      if (!rowItemID || !itemIDs.has(rowItemID)) continue;
      if (typeof tree.invalidateRow === "function") {
        tree.invalidateRow(rowIndex);
      } else if (typeof itemsView.invalidateRow === "function") {
        itemsView.invalidateRow(rowIndex);
      } else {
        return false;
      }
      refreshed = true;
    }
    return refreshed;
  } catch (error) {
    ztoolkit.log("Could not invalidate visible Zotero item rows", error);
    return false;
  }
}

function collectTargetItemIDs(targets: RefreshTarget[]): Set<string> {
  const itemIDs = new Set<string>();
  for (const target of targets) {
    const itemID = getTargetItemID(target);
    if (itemID) itemIDs.add(itemID);
  }
  return itemIDs;
}

function toNumericItemIDs(itemIDs: Set<string>): number[] {
  const numericIDs: number[] = [];
  for (const id of itemIDs) {
    const numeric = Number(id);
    if (Number.isFinite(numeric) && numeric > 0) numericIDs.push(numeric);
  }
  return numericIDs;
}

/**
 * 清除 ItemTree 的行显示数据缓存。
 *
 * 行数据（包括自定义列 dataProvider 的返回值）被缓存在 itemsView._rowCache，
 * Zotero 只在收到 item modify/refresh 通知时才清除它。插件更新自己的私有
 * 缓存不会触发这些通知，因此必须主动清除；否则随后的 invalidateRow/
 * invalidate 只会用 _rowCache 里的旧数据重绘，CCF/CAS 列停留在 Unknown。
 *
 * Zotero 10 提供公开的 invalidateRowCache(ids|true)；Zotero 7 没有该方法，
 * 退化为手动清理 _rowCache（这正是 Zotero 7 内部通知处理的做法）。
 */
function clearItemTreeRowCache(itemsView: any, ids: number[] | true): void {
  if (!itemsView) return;
  try {
    if (typeof itemsView.invalidateRowCache === "function") {
      itemsView.invalidateRowCache(ids);
      return;
    }
    if (!itemsView._rowCache) return;
    if (ids === true) {
      itemsView._rowCache = {};
    } else {
      for (const id of ids) {
        delete itemsView._rowCache[id];
      }
    }
  } catch (error) {
    ztoolkit.log("Could not clear Zotero item tree row cache", error);
  }
}

export function invalidateItemRows(targets: RefreshTarget[], win?: Window): boolean {
  const ids = collectTargetItemIDs(targets);
  if (!ids.size) return false;
  const pane = !win && Zotero.getActiveZoteroPane?.();
  if (pane && !("libraryViews" in pane) && resortTimer !== undefined) {
    for (const id of ids) deferredRows.add(id);
    return invalidateRowsInView(pane.itemsView, ids);
  }
  let updated = false;
  for (const view of getItemViews(win)) {
    if (invalidateRowsInView(view, ids)) updated = true;
  }
  return updated;
}

/** 清除一个列表中目标条目的缓存，并重绘对应行。 */
function invalidateRowsInView(itemsView: any, itemIDs: Set<string>): boolean {
  try {
    const tree = itemsView?.tree || itemsView?._tree;

    // 重绘前先清行数据缓存，保证 dataProvider 被重新调用并读到新缓存。
    clearItemTreeRowCache(itemsView, toNumericItemIDs(itemIDs));

    if (itemIDs.size > MAX_DIRECT_ROW_LOOKUPS) {
      if (invalidateVisibleRowsByID(itemsView, tree, itemIDs)) return true;
      clearItemTreeRowCache(itemsView, true);
      return [
        callViewMethod(tree, "invalidate"),
        callViewMethod(itemsView, "invalidate"),
      ].some(Boolean);
    }

    let refreshed = false;

    for (const itemID of itemIDs) {
      const rowIndex = getRowIndexByItemID(itemsView, itemID);
      if (rowIndex === undefined) continue;

      if (typeof tree?.invalidateRow === "function") {
        tree.invalidateRow(rowIndex);
        refreshed = true;
      } else if (typeof itemsView?.invalidateRow === "function") {
        itemsView.invalidateRow(rowIndex);
        refreshed = true;
      }
    }

    return refreshed;
  } catch (error) {
    ztoolkit.log("Could not invalidate Zotero item rows", error);
    return false;
  }
}

/** 没有可定位的行时，清除整个列表的行缓存。 */
function invalidateActiveItemTree(win?: Window): boolean {
  let updated = false;
  for (const view of getItemViews(win)) {
    clearItemTreeRowCache(view, true);
    if (callViewMethod(view.tree || view._tree, "invalidate") || callViewMethod(view, "invalidate")) updated = true;
  }
  return updated;
}

/** 显示设置是全局的，清除所有已打开主窗口的行缓存并重绘。 */
export function refreshAllItemTrees(options: { resort?: boolean } = {}): void {
  try {
    for (const view of getItemViews()) {
      clearItemTreeRowCache(view, true);
      if (!options.resort || !resortItemTree(view, true)) invalidateItemTree(view);
    }
  } catch (error) {
    ztoolkit.log("Could not refresh all Zotero item views", error);
  }
}

export function softRefreshItemsView(targets: RefreshTarget[] = [], win?: Window): boolean {
  scheduleRankingResort();
  if (invalidateItemRows(targets, win)) return true;

  // 定向行失效失败（目标行不在当前视图、行 API 缺失等）时退化为
  // 整树轻量失效，确保缓存补算后可见行总能重绘，而不是停在 Unknown。
  return invalidateActiveItemTree(win);
}

export function refreshItemsViewAndMaintainSelection(
  targets: RefreshTarget[] = [],
): boolean {
  scheduleRankingResort();
  if (invalidateItemRows(targets)) return true;

  if (targets.length > 0) {
    return invalidateActiveItemTree();
  }

  try {
    const itemsView = Zotero.getActiveZoteroPane?.()?.itemsView as any;
    if (callViewMethod(itemsView, "refreshAndMaintainSelection")) return true;
    if (callViewMethod(itemsView, "refresh")) return true;
    return softRefreshItemsView();
  } catch (error) {
    ztoolkit.log("Could not refresh Zotero item view", error);
    return false;
  }
}

/** 用标签页和选中的分类树行识别当前视图，支持多选和同一分类的多个标签。 */
export function getActiveViewIdentity(): string {
  const pane = Zotero.getActiveZoteroPane?.() as any;
  if (pane?.getCollectionTreeRows) {
    const rows = pane.getCollectionTreeRows();
    return [pane.libraryView?.tabID, ...rows.map((row: { id: string }) => row.id)].join("|");
  }

  // 旧版仅能分别读取当前选中的文献库、分类、搜索和群组。
  let libraryID = "";
  let collectionID = "";
  let savedSearchID = "";
  let groupID = "";

  try {
    libraryID = String(pane?.getSelectedLibraryID?.() ?? "");
  } catch {
    // The pane can be between collection-tree transitions.
  }
  try {
    collectionID = String(pane?.getSelectedCollection?.(true) ?? "");
  } catch {
    // Saved searches and group roots may not expose a collection ID.
  }
  try {
    savedSearchID = String(pane?.getSelectedSavedSearch?.(true) ?? "");
  } catch {
    // Optional API on older Zotero builds.
  }
  try {
    groupID = String(pane?.getSelectedGroup?.(true) ?? "");
  } catch {
    // Optional API on older Zotero builds.
  }

  return [libraryID, collectionID, savedSearchID, groupID].join("|");
}
