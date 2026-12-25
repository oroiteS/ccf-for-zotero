declare const __addonRef__: string;
declare const __addonInstance__: string;
declare const APP_SHUTDOWN: number;

interface nsIXPCComponents_Classes {
  "@mozilla.org/addons/addon-manager-startup;1": {
    getService(id: typeof Components.interfaces.amIAddonManagerStartup): amIAddonManagerStartup;
  };
}

let chromeHandle: nsIJSRAIIHelper | undefined;

/** 从 Zotero 上取得由主脚本注册的插件实例。 */
function getPlugin() {
  return (Zotero as unknown as Record<string, typeof addon>)[__addonInstance__];
}

/** 安装阶段无需写入数据。 */
function install() {}

/** 注册插件资源，并在独立上下文中加载 XPI 内的主脚本。 */
async function startup({ rootURI }: { rootURI: string }) {
  const manager = Components.classes[
    "@mozilla.org/addons/addon-manager-startup;1"
  ].getService(Components.interfaces.amIAddonManagerStartup);
  chromeHandle = manager.registerChrome(Services.io.newURI(rootURI + "manifest.json"), [
    ["content", __addonRef__, rootURI + "content/"],
  ]);

  const target = { rootURI, Services };
  Object.assign(target, { _globalThis: target });
  Services.scriptloader.loadSubScriptWithOptions(
    `${rootURI}content/scripts/${__addonRef__}.js`,
    { target, allowUnsafeURL: true },
  );
  await getPlugin().hooks.onStartup();
}

/** 为每个主窗口挂载菜单。 */
function onMainWindowLoad({ window }: { window: _ZoteroTypes.MainWindow }) {
  return getPlugin()?.hooks.onMainWindowLoad(window);
}

/** Zotero 11 在资料库视图就绪时调用此钩子。 */
function onLibraryViewLoad({ window }: { window: Window }) {
  getPlugin()?.hooks.onLibraryViewLoad(window);
}

/** 清理即将关闭的窗口。 */
function onMainWindowUnload({ window }: { window: Window }) {
  getPlugin()?.hooks.onMainWindowUnload(window);
}

/** 禁用或升级时注销插件和资源映射。 */
async function shutdown(_data: unknown, reason: number) {
  if (reason === APP_SHUTDOWN) return;
  try {
    await getPlugin()?.hooks.onShutdown();
  } finally {
    chromeHandle?.destruct();
    chromeHandle = undefined;
  }
}

/** 卸载时保留用户的分级设置。 */
function uninstall() {}
