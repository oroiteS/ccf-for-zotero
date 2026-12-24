import { defineConfig } from "zotero-plugin-scaffold";
import pkg from "./package.json";

export default defineConfig({
  source: ["src", "addon"],
  dist: ".scaffold/build",
  name: pkg.config.addonName,
  id: pkg.config.addonID,
  namespace: pkg.config.addonRef,
  updateURL:
    "https://github.com/oroiteS/ccf-for-zotero/releases/latest/download/update.json",
  xpiDownloadLink:
    "https://github.com/oroiteS/ccf-for-zotero/releases/download/v{{version}}/{{xpiName}}-{{version}}-zotero11.xpi",

  build: {
    assets: ["addon/**/*.*"],
    define: {
      ...pkg.config,
      author: pkg.author,
      description: pkg.description,
      homepage: pkg.homepage,
      buildVersion: pkg.version,
      buildTime: "{{buildTime}}",
    },
    prefs: {
      prefix: pkg.config.prefsPrefix,
    },
    esbuildOptions: [
      {
        // Zotero 从全局作用域调用生命周期函数，启动脚本不能包在 IIFE 内。
        entryPoints: ["src/bootstrap.ts"],
        target: "firefox115",
        define: {
          __addonRef__: JSON.stringify(pkg.config.addonRef),
          __addonInstance__: JSON.stringify(pkg.config.addonInstance),
        },
        outfile: ".scaffold/build/addon/bootstrap.js",
      },
      {
        entryPoints: ["src/index.ts"],
        define: {
          __env__: `"${process.env.NODE_ENV}"`,
        },
        bundle: true,
        target: "firefox115",
        outfile: `.scaffold/build/addon/content/scripts/${pkg.config.addonRef}.js`,
      },
      {
        entryPoints: ["src/modules/casCatalogData.ts"],
        bundle: true,
        target: "firefox115",
        outfile: `.scaffold/build/addon/content/scripts/${pkg.config.addonRef}-cas-catalog.js`,
      },
    ],
  },

  test: {
    waitForPlugin: `() => Zotero.${pkg.config.addonInstance}.data.initialized`,
  },
});
