export type CCFKind = "conference" | "journal";
export type CCFRank = "A" | "B" | "C" | "T1" | "T2" | "T3";

/**
 * 条目缓存状态的 schema 版本。显示逻辑新增字段（matchYear、preprintSignal
 * 等）时递增；storage 落盘与重算过滤都依赖它做旧缓存迁移。
 */
export const ITEM_STATE_VERSION = 2;
export type VenueTrackType =
  | "main"
  | "findings"
  | "workshop"
  | "short"
  | "demo"
  | "industry"
  | "extended"
  | "unknown";

export type NonMainDisplayMode = "strict" | "enhanced" | "custom";
export type CustomTrackPolicy = "downgrade-1" | "tag-only" | "strict-none";

export interface CustomTrackPolicies {
  findings: CustomTrackPolicy;
  workshop: CustomTrackPolicy;
  short: CustomTrackPolicy;
  demo: CustomTrackPolicy;
}

export interface NonMainDisplaySettings {
  nonMainDisplayMode: NonMainDisplayMode;
  customTrackPolicies: CustomTrackPolicies;
  distinguishNonMainInList: boolean;
  showParentVenueInTooltip: boolean;
  includeNonMainInSort: boolean;
}

export interface CCFVenue {
  kind: CCFKind;
  abbr: string;
  fullName: string;
  rank: CCFRank;
  category: string;
  aliases?: string[];
  language?: string;
  cn?: string;
  sponsor?: string;
  sourceIndex?: number;
}

export interface CCFDataFile {
  version: string;
  updateDate: string;
  source: string;
  venues: CCFVenue[];
}

export type RankStatus =
  | "matched"
  | "none"
  | "unknown"
  | "preprint"
  | "ignored";

export interface ItemRankState {
  itemKey: string;
  status: RankStatus;
  source: "auto" | "manual";
  rank?: CCFRank;
  officialRank?: CCFRank;
  parentRank?: CCFRank;
  parentAbbr?: string;
  parentFullName?: string;
  parentCategory?: string;
  trackType?: VenueTrackType;
  conflictReason?: "ambiguous" | "parent-conflict";
  candidateNames?: string[];
  evidence?: string[];
  secondaryCatalog?: string;
  abbr?: string;
  fullName?: string;
  category?: string;
  venueText?: string;
  confidence?: number;
  inputFingerprint?: string;
  matchedField?: string;
  matchedValue?: string;
  matchMethod?: string;
  /** venue 标注年份（extra/proceedings 文本自带），优先于条目 Date 字段。 */
  matchYear?: string;
  /** 条目带 arXiv/preprint 信号；Date 字段为提交日，不用于年份显示兜底。 */
  preprintSignal?: boolean;
  /** 缓存结构的 schema 版本（见 rankService.ITEM_STATE_VERSION）。 */
  stateVersion?: number;
  catalogVersion?: string;
  matcherVersion?: string;
  updatedAt: string;
}

export interface VenueCandidate {
  value: string;
  field: string;
  kindHint?: CCFKind;
  context?: string;
  /** venue 文本末尾自带的独立年份（如 "ICML 2026" 中的 2026）。 */
  yearHint?: string;
}

export interface VenueResolution {
  candidates: VenueCandidate[];
  isPreprint: boolean;
  /**
   * ACL Anthology DOI/URL 自带的届次年份（如 2025.naacl-long.392 的 2025）。
   * 结构化标识符中的年份比命中候选文本更可靠：无论哪个候选命中，
   * 都可以作为条目级年份合并（优先级低于 Extra 手动标注年份）。
   */
  anthologyYear?: string;
  itemType: string;
  preprintPlatform?: string;
}

export interface MatchResult {
  status: "matched" | "none" | "unknown" | "preprint";
  source: "auto" | "manual";
  venueText?: string;
  rank?: CCFRank;
  officialRank?: CCFRank;
  parentRank?: CCFRank;
  parentAbbr?: string;
  parentFullName?: string;
  parentCategory?: string;
  trackType?: VenueTrackType;
  conflictReason?: "ambiguous" | "parent-conflict";
  candidateNames?: string[];
  evidence?: string[];
  secondaryCatalog?: string;
  abbr?: string;
  fullName?: string;
  category?: string;
  confidence?: number;
  matchedField?: string;
  matchedValue?: string;
  matchMethod?: string;
  /** 命中候选自带的年份标注；与条目 Date 字段无关。 */
  year?: string;
  yearSource?: "proceedings-doi";
  /** 条目带 arXiv/preprint 信号且产生了 venue 判定；此时 Date 是提交日，不代表录取届次。 */
  preprintSignal?: boolean;
}
