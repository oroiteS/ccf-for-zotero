import { CCF_SORT_MODE_KEY } from "../src/modules/sortPreferences";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  attachInitializationPreferences,
  getInitializationScopeLabel,
  normalizeInitializationScope,
  resolveInitializationPreferencesAPI,
  getPreferencePaneOptions,
  PREFERENCE_PANE_ID,
  type InitializationPreferencesAPI,
} from "../src/modules/preferences";
import { emptyInitializationProgress, type InitializationScope } from "../src/modules/initialization";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

class Control extends EventTarget {
  readonly attributes = new Map<string, string>();
  value = "";
  checked = true;
  writes = 0;
  private text = "";

  get textContent() { return this.text; }
  set textContent(text: string) { this.text = text; this.writes++; }
  getAttribute(name: string) { return this.attributes.get(name) ?? null; }
  setAttribute(name: string, value: string) { this.attributes.set(name, value); this.writes++; }
  removeAttribute(name: string) { this.attributes.delete(name); this.writes++; }
}

function makePane(lastScope?: InitializationScope) {
  const controls = new Map<string, Control>();
  const control = (id: string) => {
    let element = controls.get(id);
    if (!element) {
      element = new Control();
      controls.set(id, element);
    }
    return element;
  };
  const pane = new EventTarget();
  const state = { hidden: false, selected: 0, progress: emptyInitializationProgress() };
  const root = Object.assign(new EventTarget(), {
    closest: (selector: string) => selector === ".pane-container" || state.hidden ? pane : null,
    querySelector: (selector: string) => control(selector.slice(1)),
  });
  let timerID = 0;
  const timers = new Map<number, { tick: () => void; ms: number }>();
  const win = Object.assign(new EventTarget(), {
    setInterval(tick: () => void, ms: number) {
      timers.set(++timerID, { tick, ms });
      return timerID;
    },
    clearInterval: (id: number) => timers.delete(id),
  });
  const calls = { start: 0, cancel: 0, clear: 0, stats: 0 };
  let settings = {
    autoClassifyNewItems: false,
    startupWarmupEnabled: true,
    nonMainDisplayMode: "enhanced" as const,
    customTrackPolicies: {
      findings: "downgrade-1" as const,
      workshop: "downgrade-1" as const,
      short: "downgrade-1" as const,
      demo: "tag-only" as const,
    },
    distinguishNonMainInList: true,
    showParentVenueInTooltip: true,
    includeNonMainInSort: true,
  };
  const api: InitializationPreferencesAPI = {
    getInitializationState: () => ({ version: 1, hasSeenWizard: false, lastScope }),
    getInitializationProgress: () => state.progress,
    isInitializationRunning: () => ["running", "cancelling"].includes(state.progress.status),
    async startInitialization() { calls.start++; return "completed"; },
    cancelInitialization() { calls.cancel++; return true; },
    getSelectedInitializationItemCount: () => state.selected,
    getPluginSettings: () => settings,
    updatePluginSettings: (patch) =>
      (settings = {
        ...settings,
        ...patch,
        customTrackPolicies: {
          ...settings.customTrackPolicies,
          ...patch.customTrackPolicies,
        },
      } as typeof settings),
    getCacheStatistics() {
      calls.stats++;
      return { ccf: { total: 1, manual: 1, auto: 0 }, cas: { total: 2, manual: 1, auto: 1 } };
    },
    clearAutoCaches() { calls.clear++; return { ccfCleared: 0, casCleared: 1 }; },
    getCatalogInfo: () => ({
      ccf: { version: "ccf-fixture", venueCount: 10 },
      cas: { version: "cas-fixture", statusText: "快照" },
    }),
    openPreferences: () => null,
  };
  control("ccf-init-scope").value = "current-collection";
  control("ccf-init-mode").value = "incremental";
  const cleanup = attachInitializationPreferences(
    win as unknown as Window,
    root as unknown as Element,
    api,
  );
  return {
    root, pane, control, state, calls, api, cleanup, timers,
    poll: () => { for (const timer of [...timers.values()]) timer.tick(); },
    writes: () => Array.from(controls.values()).reduce((sum, element) => sum + element.writes, 0),
  };
}

describe("CCF/CAS initialization preference pane", () => {
  it("builds a stable Zotero 10 preference pane option", () => {
    const options = getPreferencePaneOptions();
    assert.equal(options.id, PREFERENCE_PANE_ID);
    assert.equal(options.pluginID, "ccf-for-zotero@nyaru177.github.io");
    assert.equal(options.src, "chrome://ccf-for-zotero/content/preferences.xhtml");
    assert.deepEqual(options.stylesheets, [
      "chrome://ccf-for-zotero/content/preferences.css",
    ]);
    assert.equal(options.defaultXUL, true);
  });

  it("contains stable HTML controls for initialization", () => {
    const markup = readFileSync(
      resolve(projectRoot, "addon/content/preferences.xhtml"),
      "utf8",
    );
    assert.match(markup, /ccf-init-scope/);
    assert.match(markup, /ccf-init-ccf/);
    assert.match(markup, /ccf-init-cas/);
    assert.match(markup, /ccf-init-mode/);
    assert.match(markup, /value="pending-only"/);
    assert.match(markup, /ccf-init-start/);
    assert.match(markup, /ccf-init-cancel/);
    assert.match(markup, /onPrefsEvent\('load'/);
    assert.match(markup, /html:input/);
    assert.match(markup, /html:select/);
  });

  it("presents both display styles as an accessible radio group", () => {
    const markup = readFileSync(resolve(projectRoot, "addon/content/preferences.xhtml"), "utf8");
    assert.match(markup, /role="radiogroup" aria-labelledby="ccf-display-style-label"/);
    assert.match(markup, /id="ccf-display-classic"[^>]*type="radio"[^>]*name="ccf-display-style"[^>]*value="classic"/);
    assert.match(markup, /id="ccf-display-compact"[^>]*type="radio"[^>]*name="ccf-display-style"[^>]*value="compact"/);
    assert.doesNotMatch(markup, /<html:select id="ccf-display-style"/);
  });

  it("presents the sort modes and explains how to use them", () => {
    const markup = readFileSync(resolve(projectRoot, "addon/content/preferences.xhtml"), "utf8");
    assert.match(markup, /role="radiogroup" aria-labelledby="ccf-sort-mode-label" aria-describedby="ccf-sort-hint"/);
    assert.match(markup, /id="ccf-sort-rank"[^>]*type="radio"[^>]*name="ccf-sort-mode"[^>]*value="rank"[^>]*checked="checked"/);
    assert.match(markup, /id="ccf-sort-year"[^>]*type="radio"[^>]*name="ccf-sort-mode"[^>]*value="year"/);
    assert.match(markup, /等级优先（原有排序）/);
    assert.match(markup, /年份优先（新到旧，同年按等级）/);
    assert.match(markup, /点击文献列表的 CCF 列进行排序/);
    assert.match(markup, /年份与 CCF 列展示规则一致/);
    assert.match(markup, /反向排序会同时反转年份与等级/);
  });

  it("restores, persists and cleans up sort mode controls, including failed writes", () => {
    const oldZotero = (globalThis as any).Zotero;
    const oldToolkit = (globalThis as any).ztoolkit;
    const prefs = new Map<string, string>();
    let failWrite = false;
    let writes = 0;
    (globalThis as any).ztoolkit = { log() {} };
    (globalThis as any).Zotero = {
      Prefs: {
        get(key: string, global: boolean) {
          assert.equal(global, true);
          return prefs.get(key);
        },
        set(key: string, value: string, global: boolean) {
          assert.equal(global, true);
          if (key === CCF_SORT_MODE_KEY) {
            writes++;
            if (failWrite) throw new Error("write failed");
          }
          prefs.set(key, value);
        },
      },
      getMainWindows() { return []; },
    };
    function makeRadio(value: string) {
      const listeners = new Map<string, (event: any) => void>();
      return {
        value, checked: false, listeners,
        addEventListener(type: string, fn: (event: any) => void) { listeners.set(type, fn); },
        removeEventListener(type: string, fn: (event: any) => void) {
          if (listeners.get(type) === fn) listeners.delete(type);
        },
        change() { listeners.get("change")?.({ currentTarget: this }); },
      };
    }
    const rank = makeRadio("rank");
    const year = makeRadio("year");
    const validation = { textContent: "" };
    const root = { querySelector(selector: string) {
      return ({ "#ccf-sort-rank": rank, "#ccf-sort-year": year, "#ccf-sort-validation": validation } as Record<string, any>)[selector] || null;
    } };
    const windowListeners = new Map<string, () => void>();
    const win = {
      addEventListener(type: string, fn: () => void) { windowListeners.set(type, fn); },
      removeEventListener(type: string, fn: () => void) {
        if (windowListeners.get(type) === fn) windowListeners.delete(type);
      },
    };
    let cleanup: (() => void) | undefined;
    try {
      cleanup = attachInitializationPreferences(win as any, root as any);
      assert.equal(rank.checked, true, "unset mode defaults to rank");
      assert.equal(year.checked, false);
      rank.checked = false;
      year.checked = true;
      year.change();
      assert.equal(prefs.get(CCF_SORT_MODE_KEY), "year");
      assert.equal(validation.textContent, "");

      cleanup();
      rank.checked = false;
      year.checked = false;
      cleanup = attachInitializationPreferences(win as any, root as any);
      assert.equal(rank.checked, false);
      assert.equal(year.checked, true, "saved mode is restored on reopen");
      failWrite = true;
      rank.checked = true;
      year.checked = false;
      rank.change();
      assert.equal(prefs.get(CCF_SORT_MODE_KEY), "year");
      assert.equal(rank.checked, false);
      assert.equal(year.checked, true);
      assert.match(validation.textContent, /保存排序设置失败/);

      failWrite = false;
      rank.checked = true;
      year.checked = false;
      rank.change();
      assert.equal(prefs.get(CCF_SORT_MODE_KEY), "rank");
      assert.equal(validation.textContent, "");
      assert.ok(windowListeners.has("unload"), "unload is registered even when initialization API is unavailable");
      windowListeners.get("unload")?.();
      assert.equal(windowListeners.has("unload"), false);
      assert.equal(rank.listeners.has("change"), false);
      assert.equal(year.listeners.has("change"), false);
      const writesAfterUnload = writes;
      year.checked = true;
      year.change();
      assert.equal(writes, writesAfterUnload);
      assert.equal(prefs.get(CCF_SORT_MODE_KEY), "rank");
    } finally {
      cleanup?.();
      (globalThis as any).Zotero = oldZotero;
      (globalThis as any).ztoolkit = oldToolkit;
    }
  });

  it("uses the Zotero-generated pane heading without duplicating it in the document", () => {
    const markup = readFileSync(
      resolve(projectRoot, "addon/content/preferences.xhtml"),
      "utf8",
    );
    assert.doesNotMatch(markup, /class="ccf-title"/);
    assert.equal((markup.match(/CCF\/CAS 分级助手/g) || []).length, 0);
  });

  it("registers plugin icons in the add-on manifest", () => {
    const manifest = readFileSync(
      resolve(projectRoot, "addon/manifest.json"),
      "utf8",
    );
    assert.match(manifest, /"icons"/);
    assert.match(manifest, /content\/icons\/ccf-cas-48\.png/);
    assert.match(manifest, /content\/icons\/ccf-cas-96\.png/);
  });

  it("keeps a compact settings pane root without a duplicate title style", () => {
    const stylesheet = readFileSync(
      resolve(projectRoot, "addon/content/preferences.css"),
      "utf8",
    );
    assert.doesNotMatch(stylesheet, /\.ccf-title/);
    assert.match(stylesheet, /#ccf-init-root\.ccf-preferences/);
  });

  it("keeps the stage label readable when detail text is long", () => {
    const stylesheet = readFileSync(
      resolve(projectRoot, "addon/content/preferences.css"),
      "utf8",
    );
    assert.match(
      stylesheet,
      /#ccf-init-root #ccf-init-stage\s*\{[\s\S]*min-width:\s*max-content/,
    );
    assert.match(
      stylesheet,
      /#ccf-init-root \.ccf-detail\s*\{[\s\S]*min-width:\s*0[\s\S]*overflow:\s*hidden[\s\S]*text-overflow:\s*ellipsis/,
    );
  });

  it("does not add a missing localization resource to the shared preferences document", () => {
    const markup = readFileSync(
      resolve(projectRoot, "addon/content/preferences.xhtml"),
      "utf8",
    );
    assert.doesNotMatch(markup, /<linkset>/);
    assert.doesNotMatch(markup, /__addonRef__-preferences\.ftl/);
  });

  it("scopes preference styles to the plugin pane root", () => {
    const stylesheet = readFileSync(
      resolve(projectRoot, "addon/content/preferences.css"),
      "utf8",
    );
    for (const selector of [
      ".ccf-section",
      ".ccf-field",
      ".ccf-select",
      ".ccf-check",
      ".ccf-button",
      ".ccf-progress",
    ]) {
      assert.match(
        stylesheet,
        new RegExp(`#ccf-init-root(?:\\.ccf-preferences)?[^{}]*${selector.replace(".", "\\.")}`),
        `expected ${selector} to be scoped to #ccf-init-root`,
      );
    }
  });

  it("registers a Zotero preference pane", () => {
    const source = readFileSync(
      resolve(projectRoot, "src/modules/preferences.ts"),
      "utf8",
    );
    assert.match(source, /Zotero\.PreferencePanes\.register/);
    assert.match(source, /defaultXUL: true/);
    assert.match(source, /preferences\.xhtml/);
    assert.match(source, /preferences\.css/);
    assert.match(source, /attachInitializationPreferences/);
    assert.match(source, /openPreferencesPane/);
  });

  it("keeps the settings controller on the addon API boundary", () => {
    const source = readFileSync(
      resolve(projectRoot, "src/modules/preferences.ts"),
      "utf8",
    );
    assert.match(source, /api\.getInitializationProgress/);
    assert.match(source, /api\s*\.\s*startInitialization/);
    assert.match(source, /api\.cancelInitialization/);
    assert.match(source, /setInterval/);
    assert.match(source, /clearInterval/);
    assert.match(source, /unload/);
  });

  it("opens the settings pane instead of the old wizard", () => {
    const source = readFileSync(
      resolve(projectRoot, "src/modules/menu.ts"),
      "utf8",
    );
    assert.match(source, /openPreferencesPane/);
    assert.doesNotMatch(source, /openInitializationWizard/);
  });

  it("does not auto-open a startup initialization dialog", () => {
    const source = readFileSync(resolve(projectRoot, "src/hooks.ts"), "utf8");
    assert.match(source, /registerPreferencesPane/);
    assert.doesNotMatch(source, /maybeOpenInitializationWizard/);
  });

  it("passes the running plugin API into the preference pane controller", () => {
    const source = readFileSync(resolve(projectRoot, "src/hooks.ts"), "utf8");
    assert.match(
      source,
      /attachInitializationPreferences\(prefWindow, root, addon\.api\)/,
    );
  });

  it("exposes the initialization API from the addon instance", () => {
    const source = readFileSync(resolve(projectRoot, "src/addon.ts"), "utf8");
    assert.match(source, /getInitializationState/);
    assert.match(source, /getInitializationProgress/);
    assert.match(source, /isInitializationRunning/);
    assert.match(source, /startInitialization/);
    assert.match(source, /cancelInitialization/);
    assert.match(source, /openPreferences/);
    assert.match(source, /getSelectedInitializationItemCount/);
  });

  it("resolves the API from the Zotero addon instance when the pane sandbox has no addon global", () => {
    const api = { getInitializationProgress() { return undefined; } };
    const scope = {
      Zotero: { CCFForZotero: { api } },
    };
    assert.equal(resolveInitializationPreferencesAPI(scope), api);
  });

  it("labels and normalizes the selected-items scope using the live selection count", () => {
    assert.equal(getInitializationScopeLabel(3), "主窗口当前选中的文献（3）");
    assert.equal(getInitializationScopeLabel(0), "主窗口当前选中的文献（0）");
    assert.equal(normalizeInitializationScope("selected-items", 3), "selected-items");
    assert.equal(normalizeInitializationScope("selected-items", 0), "current-collection");
  });

  it("keeps a stable id for the selected-items option", () => {
    const markup = readFileSync(
      resolve(projectRoot, "addon/content/preferences.xhtml"),
      "utf8",
    );
    assert.match(markup, /id="ccf-init-selected-items-option"/);
  });

  it("renders determinate progress when idle or finished with zero items", () => {
    const pane = makePane();
    const overall = pane.control("ccf-init-overall-progress");
    const stage = pane.control("ccf-init-stage-progress");
    assert.equal(pane.control("ccf-init-status").textContent, "尚未运行批量任务");
    assert.equal(pane.control("ccf-init-overall-value").textContent, "空闲");
    for (const progress of [overall, stage]) {
      assert.equal(progress.getAttribute("hidden"), "hidden");
      assert.equal(progress.getAttribute("value"), "0");
    }
    pane.state.progress.status = "running";
    pane.poll();
    assert.equal(overall.getAttribute("hidden"), null);
    assert.equal(overall.getAttribute("value"), null);
    assert.equal(stage.getAttribute("value"), null);
    assert.equal([...pane.timers.values()][0]?.ms, 250);

    pane.state.progress.status = "completed";
    pane.poll();
    assert.equal(overall.getAttribute("value"), "1");
    assert.equal(overall.getAttribute("max"), "1");
    assert.equal(pane.control("ccf-init-overall-value").textContent, "0/0 (100%)");
    assert.ok([...pane.timers.values()][0].ms > 250);
    pane.cleanup();
  });

  it("only falls back from a remembered empty selection on first show and validates the current choice", async () => {
    const pane = makePane("selected-items");
    const scope = pane.control("ccf-init-scope");
    const start = pane.control("ccf-init-start");
    assert.equal(scope.value, "current-collection");
    scope.value = "selected-items";
    pane.poll();
    pane.root.dispatchEvent(new Event("showing"));
    assert.equal(scope.value, "selected-items");
    start.dispatchEvent(new Event("click"));
    assert.equal(pane.calls.start, 0);
    assert.match(pane.control("ccf-init-validation").textContent, /未选中普通条目/);

    pane.state.selected = 2;
    pane.poll();
    assert.equal(pane.control("ccf-init-selected-items-option").textContent, "主窗口当前选中的文献（2）");
    start.dispatchEvent(new Event("command"));
    start.dispatchEvent(new Event("click"));
    const cancel = pane.control("ccf-init-cancel");
    cancel.dispatchEvent(new Event("command"));
    cancel.dispatchEvent(new Event("click"));
    assert.equal(pane.calls.start, 1);
    assert.equal(pane.calls.cancel, 1);
    pane.cleanup();
    await Promise.resolve();
  });

  it("pauses when hidden, avoids unchanged DOM writes, and syncs on showing", () => {
    const pane = makePane();
    const writes = pane.writes();
    pane.poll();
    assert.equal(pane.writes(), writes);
    pane.state.hidden = true;
    pane.state.selected = 6;
    pane.poll();
    assert.equal(pane.writes(), writes);
    assert.equal(pane.timers.size, 0);

    pane.state.hidden = false;
    pane.pane.dispatchEvent(new Event("showing"));
    assert.match(pane.control("ccf-init-selected-items-option").textContent, /（6）/);
    assert.equal(pane.timers.size, 1);
    pane.root.dispatchEvent(new Event("unload"));
    assert.equal(pane.timers.size, 0);
    pane.pane.dispatchEvent(new Event("showing"));
    assert.equal(pane.timers.size, 0);
  });

  it("reads and saves checkboxes and refreshes cache information on click", () => {
    const pane = makePane();
    const auto = pane.control("ccf-pref-auto-classify");
    assert.equal(auto.checked, false);
    auto.checked = true;
    auto.dispatchEvent(new Event("change"));
    assert.equal(pane.api.getPluginSettings().autoClassifyNewItems, true);
    assert.match(pane.control("ccf-cache-stats").textContent, /CAS 共 2 条/);
    assert.match(pane.control("ccf-catalog-info").textContent, /cas-fixture/);
    const refresh = pane.control("ccf-cache-refresh");
    const clear = pane.control("ccf-cache-clear-auto");
    refresh.dispatchEvent(new Event("command"));
    clear.dispatchEvent(new Event("command"));
    assert.equal(pane.calls.stats, 1);
    assert.equal(pane.calls.clear, 0);
    refresh.dispatchEvent(new Event("click"));
    clear.dispatchEvent(new Event("click"));
    assert.equal(pane.calls.stats, 3);
    assert.equal(pane.calls.clear, 1);
    assert.match(pane.control("ccf-cache-action-status").textContent, /CAS 1 条/);
    pane.cleanup();
  });

  it("shows checked-count completion text and refreshes cache stats when a running job finishes", () => {
    const pane = makePane();
    assert.equal(pane.calls.stats, 1);

    // Steady idle poll must not spam cache stats refreshes.
    pane.poll();
    assert.equal(pane.calls.stats, 1);

    pane.state.progress.status = "running";
    pane.poll();
    assert.equal(pane.calls.stats, 1);

    pane.state.progress.status = "completed";
    pane.state.progress.overallTotal = 0;
    pane.state.progress.checkedCount = 18;
    pane.poll();
    assert.equal(pane.calls.stats, 2);
    assert.equal(pane.control("ccf-init-overall-value").textContent, "已检查 18 篇 · 无需更新");
    pane.cleanup();
  });

  it("contains non-main display policy controls and column-enablement tip", () => {
    const markup = readFileSync(
      resolve(projectRoot, "addon/content/preferences.xhtml"),
      "utf8",
    );
    for (const id of [
      "ccf-pref-non-main-mode-strict",
      "ccf-pref-non-main-mode-enhanced",
      "ccf-pref-non-main-mode-custom",
      "ccf-pref-custom-panel",
      "ccf-pref-custom-findings",
      "ccf-pref-custom-workshop",
      "ccf-pref-custom-short",
      "ccf-pref-custom-demo",
      "ccf-pref-distinguish-non-main",
      "ccf-pref-show-parent-tooltip",
      "ccf-pref-include-non-main-sort",
    ]) {
      assert.match(markup, new RegExp(`id="${id}"`), `expected ${id}`);
    }
    assert.match(markup, /列表表头右键勾选/);
    assert.match(markup, /Findings\|EMNLP、Workshop\|CVPR/);
    assert.doesNotMatch(markup, /[ABC]-(?:F|W|S|D)\b/);
  });

  it("refreshes cache stats via cache subscription and shows clear empty/all-manual completion labels", async () => {
    let listener: (() => void) | undefined;
    const pane = makePane();
    pane.api.subscribeCacheChanges = (cb) => {
      listener = cb;
      return () => { listener = undefined; };
    };
    pane.cleanup();
    // Re-attach with subscribeCacheChanges wired
    const win = Object.assign(new EventTarget(), {
      setInterval: () => 1,
      clearInterval: () => {},
      setTimeout: (fn: () => void) => { fn(); return 2; },
      clearTimeout: () => {},
    });
    const cleanup = attachInitializationPreferences(
      win as unknown as Window,
      pane.root as unknown as Element,
      pane.api,
    );
    const statsAfterAttach = pane.calls.stats;
    assert.ok(listener);
    listener!();
    assert.equal(pane.calls.stats, statsAfterAttach + 1);

    pane.state.progress.status = "completed";
    pane.state.progress.overallTotal = 0;
    pane.state.progress.checkedCount = 0;
    pane.state.progress.stage = "无可处理条目";
    pane.root.dispatchEvent(new Event("showing"));
    assert.equal(pane.control("ccf-init-overall-value").textContent, "0 篇文献");

    pane.state.progress.checkedCount = 47;
    pane.state.progress.manualSkippedCount = 47;
    pane.state.progress.stage = "全部为手动或忽略";
    pane.root.dispatchEvent(new Event("showing"));
    assert.equal(pane.control("ccf-init-overall-value").textContent, "已检查 47 篇 · 保留手动 47 项");

    cleanup();
    assert.equal(listener, undefined);
  });
});
