import { registerCASColumn } from "./modules/casColumn";
import { registerCCFColumn } from "./modules/column";
import { shutdownBackgroundWarmup, startBackgroundWarmup } from "./modules/backgroundWarmup";
import {
  queueInvalidationRecompute,
  shutdownInvalidationRecompute,
} from "./modules/invalidationRecompute";
import { shutdownInitialization } from "./modules/initialization";
import { invalidateCASItemStates } from "./modules/casStorage";
import { registerRightClickMenu, registerToolsMenu, stopMenuRefresh, unregisterMenus } from "./modules/menu";
import { clearRecognitionProjectObservers } from "./modules/projectPreferences";
import { invalidateItemStates } from "./modules/storage";
import { registerItemNotifier, unregisterItemNotifier } from "./modules/notifier";
import {
  attachInitializationPreferences,
  registerPreferencesPane,
  unregisterPreferencesPane,
} from "./modules/preferences";
import { getAutoClassifyNewItems } from "./modules/pluginPrefs";
import { setCASSortColumnKey, setCCFSortColumnKey, softRefreshItemsView } from "./modules/viewRefresh";

let columnRegistration: Promise<PromiseSettledResult<string | false>[]> | undefined;

async function onStartup() {
  await Promise.all([
    Zotero.initializationPromise,
    Zotero.unlockPromise,
    Zotero.uiReadyPromise,
  ]);
  if (!addon.data.alive) return;

  await registerPreferencesPane();
  if (!addon.data.alive) {
    unregisterPreferencesPane();
    return;
  }
  columnRegistration = Promise.allSettled([registerCCFColumn(), registerCASColumn()]);
  for (const result of await columnRegistration) {
    if (result.status === "rejected") {
      ztoolkit.log("Could not register a CCF/CAS column", result.reason);
    }
  }
  if (!addon.data.alive) return;
  // scaffold 的 bootstrap 不会把通知注册进 Zotero.Notifier，
  // 这里自行接线：Connector/同步新增或修改条目后自动补算 CCF/CAS
  // 缓存并刷新对应行，避免新条目一直显示 Unknown。
  registerItemNotifier(onItemNotification);

  await Promise.all(
    Zotero.getMainWindows().map((win) => onMainWindowLoad(win)),
  );

  addon.data.initialized = true;
  ztoolkit.log("CCF for Zotero initialized");
}

async function onMainWindowLoad(win: _ZoteroTypes.MainWindow): Promise<void> {
  if (!addon.data.alive) return;
  registerRightClickMenu(win);
  registerToolsMenu(win);
  // Zotero 11 可能先打开阅读器窗口，等资料库就绪再启动预热。
  if (win.ZoteroPane?.itemsView) startBackgroundWarmup(win);
}

/** 新建资料库标签时，主窗口可能早已加载。 */
function onLibraryViewLoad(win: Window): void {
  if (addon.data.alive) startBackgroundWarmup(win);
}

/** 关闭一个窗口时保留其他窗口共用的工具和通知。 */
function onMainWindowUnload(win: Window): void {
  unregisterMenus(win);
}

async function onShutdown(): Promise<void> {
  addon.data.alive = false;
  unregisterItemNotifier();
  shutdownInitialization();
  shutdownBackgroundWarmup();
  shutdownInvalidationRecompute();
  setCASSortColumnKey(undefined);
  setCCFSortColumnKey(undefined);
  unregisterPreferencesPane();
  for (const win of Zotero.getMainWindows()) onMainWindowUnload(win);
  clearRecognitionProjectObservers();
  await stopMenuRefresh();
  const registered = await columnRegistration;
  columnRegistration = undefined;
  const manager = Zotero.ItemTreeManager;
  for (const entry of registered || []) {
    if (entry.status !== "fulfilled" || !entry.value) continue;
    try {
      if (typeof manager?.unregisterColumns === "function") {
        await manager.unregisterColumns(entry.value);
      } else {
        manager?.unregisterColumn?.(entry.value);
      }
    } catch (error) {
      ztoolkit.log("Could not unregister a CCF/CAS column", error);
    }
  }
  ztoolkit.unregisterAll();
  // @ts-expect-error The add-on instance name is configured at build time.
  delete Zotero[addon.data.config.addonInstance];
}

async function onItemNotification(
  event: string,
  type: string,
  ids: Array<string | number>,
  extraData: { [key: string]: any },
) {
  if (Zotero.closing || type !== "item" || ids.length === 0) return;
  if (event !== "modify" && event !== "add") return;
  if (event === "modify") {
    invalidateItemStates(ids);
    invalidateCASItemStates(ids);
  }
  // 新增（add）与被修改（modify）的条目都进入防抖后台队列自动重算：
  // 列热路径只读缓存，新条目没有缓存就会一直显示 Unknown，
  // 直到重启触发新一轮预热；这里保证不重启也能自动补齐。
  if (getAutoClassifyNewItems()) queueInvalidationRecompute(ids);
  else if (event === "modify") softRefreshItemsView(ids);
}

async function onNotify(
  event: string,
  type: string,
  ids: Array<string | number>,
  extraData: { [key: string]: any },
) {
  // 保留 scaffold bootstrap 直接转发通知的兼容入口；与 notifier 模块
  // 的注册共存是安全的：队列按 id 去重并防抖合并。
  await onItemNotification(event, type, ids, extraData);
}

async function onPrefsEvent(
  type: string,
  data: { [key: string]: any },
): Promise<void> {
  if (type !== "load") return;
  const prefWindow = data?.window as Window | undefined;
  const root = prefWindow?.document?.getElementById("ccf-init-root");
  if (!prefWindow || !root) {
    ztoolkit.log("Could not find CCF/CAS preference pane root");
    return;
  }
  attachInitializationPreferences(prefWindow, root, addon.api);
}

export default {
  onStartup,
  onShutdown,
  onNotify,
  onMainWindowLoad,
  onMainWindowUnload,
  onLibraryViewLoad,
  onPrefsEvent,
};
