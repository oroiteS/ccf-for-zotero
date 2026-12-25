import { config } from "../../package.json";
import { CCFDisplayStyle, getCCFDisplayStyle } from "./displayPreferences";
import { queueStaleRecompute } from "./invalidationRecompute";
import { formatNonCcfVenueText } from "./nonCcfAliases";
import { getColumnDisplayState, needsRankRecompute } from "./rankService";
import { getAutoClassifyNewItems, getNonMainDisplaySettings } from "./pluginPrefs";
import {
  CustomTrackPolicies,
  CustomTrackPolicy,
  ItemRankState,
  NonMainDisplaySettings,
  VenueTrackType,
} from "./types";
import { CCFSortMode, getCCFSortMode } from "./sortPreferences";
import { setCCFSortColumnKey } from "./viewRefresh";

const dataKey = "ccfForZoteroRank";
const sortDataSeparator = "\u001e";
const cellTitleSeparator = "\u001f";

type NonMainTrack = Exclude<VenueTrackType, "main" | "unknown">;

const rankSortOrder: Record<string, string> = {
  A: "010",
  B: "030",
  C: "050",
  T1: "110",
  T2: "120",
  T3: "130",
};

const trackLabels: Record<NonMainTrack, string> = {
  findings: "Findings",
  workshop: "Workshop",
  short: "Short",
  demo: "Demo",
  industry: "Industry",
  extended: "Extended Abstract",
};

const downgradeRankMap: Record<string, string | undefined> = {
  A: "B*",
  B: "C*",
};

function isNonMainTrack(trackType?: VenueTrackType): trackType is NonMainTrack {
  return Boolean(trackType && Object.prototype.hasOwnProperty.call(trackLabels, trackType));
}

function packColumnData(
  sortKey: string,
  display: string,
  title = display,
): string {
  const cellData =
    title === display ? display : `${display}${cellTitleSeparator}${title}`;
  return `${sortKey}${sortDataSeparator}${cellData}`;
}

export function unpackColumnData(data: string): {
  sortKey: string;
  display: string;
  title: string;
} {
  const [sortKey, cellData = ""] = data.includes(sortDataSeparator)
    ? data.split(sortDataSeparator)
    : ["900", data];
  const [display, title] = cellData.split(cellTitleSeparator);
  return {
    sortKey,
    display: display || "",
    title: title || display || "",
  };
}

function formatTimestamp(value?: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function getCatalogLabel(state: ItemRankState): string | undefined {
  if (state.status !== "matched") return undefined;
  return state.rank?.startsWith("T") ? "2025 高质量期刊" : "2026 国际目录";
}

function getCustomPolicyForTrack(
  track: NonMainTrack,
  policies: CustomTrackPolicies,
): CustomTrackPolicy {
  if (track === "findings" || track === "workshop" || track === "short" || track === "demo") {
    return policies[track];
  }
  return "tag-only";
}

interface NonMainRenderPlan {
  display: string;
  sortBucket: string;
  downgradedRank?: string;
}

/** 非主会只展示类型和关联会议。个人参考等级仅用于提示和用户选择的排序。 */
function resolveNonMainPlan(
  state: ItemRankState,
  track: NonMainTrack,
  settings: NonMainDisplaySettings,
): NonMainRenderPlan {
  const policy = settings.nonMainDisplayMode === "custom"
    ? getCustomPolicyForTrack(track, settings.customTrackPolicies)
    : "tag-only";
  const strict = !settings.distinguishNonMainInList ||
    settings.nonMainDisplayMode === "strict" || policy === "strict-none";
  const label = trackLabels[track];
  const venue = state.parentAbbr ? ` | ${state.parentAbbr}` : "";
  if (strict) {
    return { display: `None · ${label}${venue}`, sortBucket: "700" };
  }

  const downgradedRank = policy === "downgrade-1" && state.parentAbbr && state.parentRank
    ? downgradeRankMap[state.parentRank]
    : undefined;
  // 默认在所有正式分级之后单列。关闭单独排序时与其他未收录条目同组。
  let sortBucket = "700";
  if (settings.includeNonMainInSort) {
    sortBucket = downgradedRank === "B*" ? "032" : downgradedRank === "C*" ? "052" : "650";
  }
  return { display: label + venue, sortBucket, downgradedRank };
}

function getSortKey(
  state: ItemRankState,
  display: string,
  sortBucketOverride?: string,
): string {
  if (state.status === "ignored") return "990";
  if (state.status === "matched" && state.rank) {
    const name = state.abbr || state.fullName || state.venueText || display;
    return `${rankSortOrder[state.rank] || "190"}|${name}`;
  }
  if (sortBucketOverride) return `${sortBucketOverride}|${display}`;
  if (state.status === "none") return `700|${display}`;
  if (state.status === "preprint") return `800|${display}`;
  return `900|${display}`;
}

/** 升序时年份越新越靠前；没有可靠年份的条目排在所有已知年份之后。 */
function getYearSortKey(state: ItemRankState, display: string, year?: string, bucket?: string): string {
  const yearKey = year ? `0${String(9999 - Number(year)).padStart(4, "0")}` : "19999";
  let rankKey: string;
  if (state.status === "preprint") rankKey = "700";
  else if (state.status === "none") rankKey = bucket && bucket !== "700" ? bucket : "800";
  else if (state.status === "unknown" || (state.status === "matched" && !state.rank)) rankKey = "900";
  else if (state.status === "ignored") rankKey = "990";
  else rankKey = rankSortOrder[state.rank || ""] || "190";
  return `${yearKey}${rankKey}|${state.abbr || display}`;
}

function buildNonMainTooltip(
  state: ItemRankState,
  track: NonMainTrack,
  settings: NonMainDisplaySettings,
  downgradedRank?: string,
): string {
  const label = track === "short" ? "Short Paper" : trackLabels[track];
  const header = settings.showParentVenueInTooltip && state.parentAbbr ? `${state.parentAbbr} · ${label}` : label;
  const lines = [header];
  if (state.conflictReason === "parent-conflict") {
    lines.push(
      `冲突提示：主会线索不一致（${state.candidateNames?.join(" vs ") || ""}），已回退为仅标记类型`,
    );
  } else if (settings.showParentVenueInTooltip && state.parentAbbr) {
    const parentLabel =
      state.parentFullName && state.parentFullName !== state.parentAbbr
        ? `${state.parentAbbr}（${state.parentFullName}）`
        : state.parentAbbr;
    lines.push(`关联主会：${parentLabel}`);
    if (state.parentRank) lines.push(`主会等级：CCF ${state.parentRank}`);
  }
  lines.push(`论文类型：${label}`);
  if (downgradedRank) {
    lines.push(`参考等级：${downgradedRank}（自定义参考等级，非官方）`);
  }
  lines.push("目录状态：不计入 CCF 正式目录");
  const evidenceText = state.evidence?.length
    ? state.evidence.slice(0, 3).join("；")
    : state.matchedField
      ? `${state.matchedField}${state.matchedValue ? ` · ${state.matchedValue}` : ""}`
      : settings.showParentVenueInTooltip ? state.matchMethod : undefined;
  if (evidenceText) lines.push(`识别依据：${evidenceText}`);
  return lines.join("\n");
}

function buildTooltip(state: ItemRankState, display: string): string {
  if (!display) return "";
  const lines = [display];
  const catalog = getCatalogLabel(state);
  if (state.category || catalog) {
    lines.push([state.category, catalog].filter(Boolean).join(" · "));
  }
  if (state.secondaryCatalog) {
    lines.push(`另见：${state.secondaryCatalog}`);
  }
  const source = state.matchedField
    ? `${state.matchedField}${state.matchMethod ? ` · ${state.matchMethod}` : ""}`
    : state.matchMethod;
  if (source) lines.push(`来源：${source}`);
  const updatedAt = formatTimestamp(state.updatedAt);
  if (updatedAt) lines.push(`更新：${updatedAt}`);
  return lines.slice(0, 5).join("\n");
}

export interface FormatColumnOptions {
  /** 条目 Date 字段年份，仅作兜底；venue 标注年份（state.matchYear）优先。 */
  year?: string | number;
  style?: CCFDisplayStyle;
  sortMode?: CCFSortMode;
  nonMain?: NonMainDisplaySettings;
}

/**
 * 读取条目 Date 字段中的 4 位年份（会议论文即 proceedings 年份，通常等于
 * 录取年份）。只读单个字段，属于列渲染热路径可接受的开销；不写入缓存，
 * 因此修改日期后无需重建匹配缓存即可直接反映到列上。
 */
export function getItemPublicationYear(item: Zotero.Item): string | undefined {
  let raw = "";
  try {
    raw = String(item?.getField?.("date") ?? "").trim();
    if (!raw) return undefined;
    const parsed = (Zotero as any)?.Date?.strToDate?.(raw);
    const parsedYear = String(parsed?.year ?? "").trim();
    if (/^\d{4}$/.test(parsedYear)) return parsedYear;
  } catch (error) {
    // Zotero 全局不可用（单元测试）或字段读取失败时走正则兜底。
  }
  const match = raw.match(/\d{4}/);
  return match ? match[0] : undefined;
}

function normalizeYear(value?: string | number): string | undefined {
  const text = String(value ?? "").trim();
  return /^\d{4}$/.test(text) ? text : undefined;
}

function appendYearSuffix(text: string, year?: string): string {
  if (!year || !text) return text;
  // venueText 本身已含同年份（如 "AAAI 2026"）时避免重复追加。
  if (new RegExp(`(^|\\s)${year}$`).test(text)) return text;
  return `${text} ${year}`;
}

export function formatColumnDataForState(
  state: ItemRankState,
  options: FormatColumnOptions = {},
): string {
  // 年份依据优先级：venue 标注年份（extra/proceedings 自带，语义可靠）
  // 优先于条目 Date 字段（会议条目的 Date 可能是提交日/剪藏日，语义不可靠）。
  // 已匹配 venue 的 preprint 条目不能把提交日当作录取届次；
  // 仅显示 arXiv 时，Date 年份可用于表示预印本提交年份。
  const dateYear = normalizeYear(options.year);
  const year =
    normalizeYear(state.matchYear) ||
    (state.preprintSignal && state.status !== "preprint" ? undefined : dateYear);
  const compact = (options.style ?? "classic") === "compact";
  let display = "";
  let title = "";
  let bucket: string | undefined;

  if (state.status === "ignored") {
    const sortKey = options.sortMode === "year"
      ? getYearSortKey(state, display, year, bucket)
      : getSortKey(state, display, bucket);
    return packColumnData(sortKey, display, title);
  }
  if (state.status === "preprint") {
    const platform = state.venueText || (!state.matcherVersion || state.preprintSignal ? "arXiv" : undefined);
    display = platform ? (compact ? platform : `Preprint | ${platform}`) : "Preprint";
  } else if (state.status === "unknown") {
    display = "Unknown";
  } else if (state.status === "none" && isNonMainTrack(state.trackType)) {
    const settings = options.nonMain ?? getNonMainDisplaySettings();
    const plan = resolveNonMainPlan(state, state.trackType, settings);
    display = compact ? plan.display.replace(" | ", "|") : plan.display;
    bucket = plan.sortBucket;
    title = buildNonMainTooltip(state, state.trackType, settings, plan.downgradedRank);
    if (year) title = title.replace("\n", ` ${year}\n`);
  } else if (state.status === "none") {
    const originalVenue = state.venueText || "Venue";
    const displayVenue = formatNonCcfVenueText(originalVenue);
    const prefix = compact ? "None|" : "CCF None | ";
    display = `${prefix}${displayVenue}`;
    title = buildTooltip(
      state,
      appendYearSuffix(`${prefix}${originalVenue}`, year),
    );
  } else if (state.rank) {
    // 目录中不少期刊（如 Neural Networks、Neural Computation）没有官方简称，
    // abbr 为空不代表识别失败；依次回退全称/来源文本，避免把已命中的条目
    // 误显示为 Unknown（识别诊断与列渲染必须保持一致）。
    const venueName = state.abbr?.trim() || state.fullName?.trim() || state.venueText?.trim() || "来源待确认";
    const rankLabel = compact ? state.rank : `CCF ${state.rank}`;
    display = `${rankLabel}${compact ? "|" : " | "}${venueName}`;
  } else {
    display = "Unknown";
  }

  // 默认模式保留原有排序；年份模式使用与徽章相同的可靠年份。
  const displayWithYear = appendYearSuffix(display, year);
  if (!title) title = buildTooltip(state, displayWithYear);
  const sortKey = options.sortMode === "year"
    ? getYearSortKey(state, display, year, bucket)
    : getSortKey(state, display, bucket);
  return packColumnData(sortKey, displayWithYear, title);
}

interface BadgeStyle {
  background: string;
  color: string;
  border: string;
}

function getBadgeColors(text: string): BadgeStyle {
  text = text.replace(/^([ABC]|T[123]|None)\|/, "CCF $1 | ");
  if (/^(?:arXiv|bioRxiv|medRxiv|ChemRxiv|SSRN)\b/.test(text)) text = "Preprint | " + text;
  // Official main catalog ranks (solid background, solid border)
  if (text.startsWith("CCF A |") || text === "CCF A") {
    return { background: "#dff3e8", color: "#146c43", border: "#b7dfc8" };
  }
  if (text.startsWith("CCF B |") || text === "CCF B") {
    return { background: "#e8eefc", color: "#2f56a6", border: "#c8d5f6" };
  }
  if (text.startsWith("CCF C |") || text === "CCF C") {
    return { background: "#fff2cc", color: "#8a5a00", border: "#ead083" };
  }
  if (text.startsWith("CCF T1 |") || text === "CCF T1") {
    return { background: "#dcfce7", color: "#166534", border: "#bbf7d0" };
  }
  if (text.startsWith("CCF T2 |") || text === "CCF T2") {
    return { background: "#e0f2fe", color: "#075985", border: "#bae6fd" };
  }
  if (text.startsWith("CCF T3 |") || text === "CCF T3") {
    return { background: "#fef3c7", color: "#92400e", border: "#fde68a" };
  }

  // 类型、年份和主会线索冲突都不改变非主会徽章的中性色。
  if (text.startsWith("None · ") || Object.values(trackLabels).some(
    label => text === label || text.startsWith(label + "|") || text.startsWith(label + " "),
  )) {
    return { background: "#edf0f4", color: "#4b5563", border: "#cbd5e1" };
  }

  if (text === "Preprint" || text.startsWith("Preprint |")) {
    return { background: "#edf0f4", color: "#52616b", border: "#d4dae2" };
  }
  if (text.startsWith("CCF None |")) {
    return { background: "#f1e5f6", color: "#7a2c8f", border: "#e0c8e8" };
  }
  return { background: "#f4e8e8", color: "#9b2c2c", border: "#e8c9c9" };
}

export async function registerCCFColumn() {
  const registeredKeys = await Zotero.ItemTreeManager.registerColumns({
    pluginID: config.addonID,
    dataKey,
    label: "CCF",
    width: "190",
    zoteroPersist: ["width", "hidden", "sortDirection"],
    dataProvider: (item: Zotero.Item) => {
      if (!item || item.isRegularItem?.() === false || item.isAttachment?.() || item.isNote?.()) return "";
      try {
        const state = getColumnDisplayState(item);
        // 对可见条目中尚未缓存或缓存版本落后（目录/匹配器/结构升级）的普通条目，
        // 异步排入防抖后台队列自动迁移，避免受限于启动 80 条预热而长期停留旧状态或 Unknown。
        if (
          item.id !== undefined &&
          item.id !== null &&
          (typeof (item as any).isRegularItem !== "function" ||
            (item as any).isRegularItem()) &&
          typeof (Zotero as any)?.Items?.get === "function" &&
          needsRankRecompute(item) && getAutoClassifyNewItems()
        ) {
          queueStaleRecompute([item.id]);
        }
        return formatColumnDataForState(state, {
          year: getItemPublicationYear(item),
          style: getCCFDisplayStyle(),
          sortMode: getCCFSortMode(),
        });
      } catch (error) {
        ztoolkit.log("CCF column dataProvider failed", error);
        return formatColumnDataForState({
          itemKey: `${item.libraryID}:${item.id}`,
          status: "unknown",
          source: "auto",
          confidence: 0,
          updatedAt: new Date().toISOString(),
        }, { sortMode: getCCFSortMode() });
      }
    },
    renderCell: (
      index: number,
      data: string,
      column: any,
      isFirstColumn: boolean,
      doc: Document,
    ) => {
      const cellData = unpackColumnData(data);
      const cell = doc.createElement("span");
      cell.className = `cell ${column.className}`;
      cell.title = cellData.title || "";
      cell.style.overflow = "hidden";
      cell.style.textOverflow = "ellipsis";
      cell.style.whiteSpace = "nowrap";
      cell.style.minWidth = "0";

      if (!cellData.display) return cell;
      cell.setAttribute?.("aria-label", cellData.display);

      const colors = getBadgeColors(cellData.display);
      const badge = doc.createElement("span");
      badge.className = "ccf-badge";
      badge.textContent = cellData.display;
      badge.style.padding = "2px 6px";
      badge.style.display = "inline-block";
      badge.style.maxWidth = "100%";
      badge.style.minWidth = "0";
      badge.style.boxSizing = "border-box";
      badge.style.border = `1px solid ${colors.border}`;
      badge.style.borderRadius = "6px";
      badge.style.backgroundColor = colors.background;
      badge.style.color = colors.color;
      badge.style.fontWeight = "650";
      badge.style.lineHeight = "1.3";
      badge.style.whiteSpace = "nowrap";
      badge.style.overflow = "hidden";
      badge.style.textOverflow = "ellipsis";
      badge.style.verticalAlign = "middle";

      cell.appendChild(badge);
      return cell;
    },
  });
  const registeredKey = Array.isArray(registeredKeys) ? registeredKeys[0] : registeredKeys;
  setCCFSortColumnKey(typeof registeredKey === "string" ? registeredKey : undefined);
  return registeredKey;
}
