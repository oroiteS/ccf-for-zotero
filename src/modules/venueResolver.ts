import { matchCandidates } from "./matcher";
import { CCFKind, MatchResult, VenueCandidate, VenueResolution } from "./types";

const inputFingerprintFields = [
  "title",
  "publicationTitle",
  "proceedingsTitle",
  "conferenceName",
  "journalAbbreviation",
  "seriesTitle",
  "DOI",
  "url",
  "extra",
  "archiveID",
  "repository",
  "libraryCatalog",
];

function getField(item: Zotero.Item, field: string): string {
  try {
    const value = item.getField(field);
    return typeof value === "string" ? value.trim() : "";
  } catch {
    return "";
  }
}

function addCandidate(
  candidates: VenueCandidate[],
  value: string,
  field: string,
  kindHint?: CCFKind,
  context?: string,
  yearHint?: string,
) {
  const trimmed = value.trim();
  if (!trimmed) return;
  if (
    candidates.some(
      (candidate) => candidate.value === trimmed && candidate.field === field,
    )
  ) {
    return;
  }
  candidates.push({ value: trimmed, field, kindHint, context, yearHint });
}

/**
 * 通用文本解析：venue 线索末尾的独立 4 位年份（如 "ICML 2026"、"AAAI 2026"）。
 * 这不是 per-venue 规则——目录里存的是 "AAAI"，带年份的文本按去掉年份的
 * venue 名匹配，年份作为独立信号透传到结果显示，绝不参与 venue 推断。
 */
function splitTrailingYear(value: string): { venue: string; year?: string } {
  const match = value.match(/^(.+?)\s+((?:19|20)\d{2})$/);
  if (!match) return { venue: value };
  return { venue: match[1].trim(), year: match[2] };
}

const NON_MAIN_CONFERENCE_PATTERN =
  "(?:cvpr|iccv|eccv|wacv|aaai|icml|neurips|nips|acl|emnlp|naacl|eacl|coling)";

function hasWorkshopMarker(value: string): boolean {
  return (
    /(?:^|[^A-Za-z0-9])(?:workshops?|findings|companion|extended\s+abstracts?|adjunct)(?=$|[^A-Za-z0-9])/i.test(value) ||
    new RegExp(
      `(?:^|[^A-Za-z0-9])(?:${NON_MAIN_CONFERENCE_PATTERN}(?:[-_]?\\d{4})?[-_]?w\\d*|${NON_MAIN_CONFERENCE_PATTERN}w[-_]?\\d{4})(?=$|[^A-Za-z0-9])`,
      "i",
    ).test(value)
  );
}

function extractBracketAbbr(value: string): string[] {
  const results = new Set<string>();
  for (const match of value.matchAll(/\(([^)]+)\)/g)) {
    const inner = match[1].trim();
    if (/^[A-Za-z][A-Za-z0-9+/-]{1,}$/.test(inner)) {
      results.add(inner);
      continue;
    }
    const yearMatch = inner.match(
      /^([A-Za-z][A-Za-z0-9+/-]{1,})\s*['’]?(?:19|20)?\d{2}$/,
    );
    if (yearMatch?.[1]) {
      results.add(yearMatch[1]);
      results.add(inner);
    }
  }
  return [...results];
}

function extractTrailingAbbr(value: string): string[] {
  const matches = [
    ...value.matchAll(/,\s*([A-Za-z][A-Za-z0-9+/-]{1,})\s*$/g),
  ];
  return matches.map((match) => match[1]);
}

function addVenueField(
  candidates: VenueCandidate[],
  value: string,
  field: string,
  kindHint?: CCFKind,
) {
  const trimmed = value.trim();
  if (!trimmed) return;
  const { venue: withoutYear, year } = splitTrailingYear(trimmed);

  if (!hasWorkshopMarker(trimmed)) {
    for (const abbr of [
      ...extractBracketAbbr(trimmed),
      ...extractTrailingAbbr(trimmed),
    ]) {
      addCandidate(candidates, abbr, `${field}:abbr`, kindHint, trimmed, year);
    }
  }

  // 原值候选在前（保持既有匹配行为），去年份候选兜底精确匹配；
  // 两个候选都携带年份信号，无论哪个命中，年份都跟随结果。
  addCandidate(candidates, trimmed, field, kindHint, undefined, year);
  if (year && withoutYear && withoutYear !== trimmed) {
    addCandidate(
      candidates,
      withoutYear,
      `${field}:year`,
      kindHint,
      trimmed,
      year,
    );
  }
}

function extractExtraVenues(extra: string): string[] {
  const venues: string[] = [];
  // "ccf venue" 是右键手动设置自动写入的持久化线索（见 extraVenue.ts）；
  // "ccf" 单独作前缀（如 "CCF: AAAI"）是用户手写的等价简写。
  const pattern =
    /^\s*(venue|conference|journal|booktitle|proceedings|publication|ccf\s+venue|ccf)\s*[:=]\s*(.+)$/i;
  for (const line of extra.split(/\r?\n/)) {
    const match = line.match(pattern);
    if (match?.[2]) venues.push(match[2]);
  }
  return venues;
}

// Zotero 的 arXiv translator 会把 arXiv 页面的 Comments 字段以 "Comments: ..."
// 行的形式存进 Extra。ML 领域论文常在这里写接收声明，
// 如 "Accepted as ICLR 2026 Oral"、"To appear in ICML 2025"。
const extraCommentsPattern = /^\s*comments?\s*[:=]\s*(.+)$/i;
const commentsExclusionPattern =
  /\bunder\s+review\b|\bsubmitted\b|\brejected\b|\bwithdrawn\b|\bin\s+submission\b|\bunder\s+consideration\b/i;
const commentsAcceptancePattern =
  /\b(?:accepted|published|to\s+appear|appearing|forthcoming)\b\s+(?:as\s+|to\s+|at\s+|in\s+|by\s+|for\s+)?(?:an?\s+)?(?:conference\s+|journal\s+|workshop\s+)?(?:papers?\s+)?(?:at\s+|in\s+|to\s+|by\s+|for\s+)?\s*([^,;.()[\]\n]+)/i;
const commentsPresentationSuffixPattern =
  /\s+(?:orals?|spotlights?|posters?|papers?|talks?|highlights?|presentations?|contributions?)\s*$/i;

/**
 * 从 Extra 的 "Comments:" 行中提取接收/发表声明里的出版物名称。
 * 只在存在明确接受措辞时产生候选，纯元信息（"17 pages, 3 figures"）
 * 与未发表声明（"Under review at ..."）不会产生候选。
 */
function extractExtraCommentsVenueHints(extra: string): string[] {
  if (!extra) return [];
  const hints: string[] = [];
  for (const line of extra.split(/\r?\n/)) {
    const commentMatch = line.match(extraCommentsPattern);
    if (!commentMatch?.[1]) continue;
    const comment = commentMatch[1];
    if (commentsExclusionPattern.test(comment)) continue;

    const acceptanceMatch = comment.match(commentsAcceptancePattern);
    if (!acceptanceMatch?.[1]) continue;

    const phrase = acceptanceMatch[1]
      .trim()
      .replace(/\s+/g, " ")
      .replace(commentsPresentationSuffixPattern, "")
      .trim();
    if (phrase) hints.push(phrase);
  }
  return hints;
}

const preprintPlatforms: Record<string, string> = {
  arxiv: "arXiv",
  biorxiv: "bioRxiv",
  medrxiv: "medRxiv",
  chemrxiv: "ChemRxiv",
  ssrn: "SSRN",
};

const formalVenueFields = new Set([
  "publicationTitle",
  "proceedingsTitle",
  "conferenceName",
  "journalAbbreviation",
  "seriesTitle",
  "extra",
]);

export function getPreprintPlatform(value: string): string | undefined {
  const name = value.trim().match(
    /^(arxiv|biorxiv|medrxiv|chemrxiv|ssrn)(?=$|\s+(?:preprints?|e-prints?|\d)|\s*[:.,(/\[])/i,
  )?.[1];
  return name && preprintPlatforms[name.toLowerCase()];
}

export function isFormalVenueCandidate(candidate: VenueCandidate): boolean {
  return formalVenueFields.has(candidate.field) && Boolean(candidate.value.trim()) &&
    !getPreprintPlatform(candidate.value);
}

function getPreprintSignal(value: string): string | undefined {
  const platform = value.match(/\b(arxiv|biorxiv|medrxiv|chemrxiv|ssrn)\b/i)?.[1];
  if (platform) return preprintPlatforms[platform.toLowerCase()];
  if (/\b10\.48550\//i.test(value)) return "arXiv";
  if (/\b10\.26434\//i.test(value)) return "ChemRxiv";
  if (/\b10\.2139\//i.test(value)) return "SSRN";
  if (/\b10\.1101\//i.test(value)) return "bioRxiv";
  return undefined;
}

function hasFormalIdentifier(item: Zotero.Item): boolean {
  const identifiers = [getField(item, "DOI"), getField(item, "url")];
  return identifiers.some((value) =>
    !getPreprintSignal(value) &&
    (/\b10\.\d{4,9}\/\S+/i.test(value) ||
      /^https?:\/\/(?:[^/]+\.)?(?:acm\.org|ieee\.org|springer\.com|nature\.com|sciencedirect\.com|wiley\.com|oup\.com|thecvf\.com|aclanthology\.org)\/\S/i.test(value)),
  );
}

// Extra 是万金油字段：arXiv 行、页数说明、链接、其他插件的标注混在一起。
// 裸行（无 key 的短行）允许用户直接写会议/期刊名（如 "AAAI"、"NAACL 2025"），
// 但只能作兜底候选，且匹配端只接受精确命中目录（见 matcher 的 bare-line 限制），
// 防止 "ICLR submission" 这类投稿/未录用文本被开头简称匹配误吃。
const bareLineExclusionPattern =
  /^\s*(venue|conference|journal|booktitle|proceedings|publication|ccf\s+venue|ccf|comments?|doi|issn|eissn|url|arxiv|isbn|pmid|citation\s+key|gs\s*rank|jcr|core)\s*[:=]/i;
const bareLineMaxChars = 150;

function isBareVenueLineCandidate(line: string): boolean {
  if (!line || line.length > bareLineMaxChars) return false;
  if (bareLineExclusionPattern.test(line)) return false;
  if (/https?:\/\//i.test(line)) return false;
  return true;
}

function extractBareExtraVenueLines(extra: string): string[] {
  const lines: string[] = [];
  for (const rawLine of extra.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (isBareVenueLineCandidate(line)) lines.push(line);
  }
  return lines;
}

function stableHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function getItemInputFingerprint(item: Zotero.Item): string {
  const payload = {
    itemType: item.itemType || "",
    fields: inputFingerprintFields.map((field) => [
      field,
      getField(item, field).replace(/\s+/g, " ").trim(),
    ]),
  };
  return `v1:${stableHash(JSON.stringify(payload))}`;
}

function extractDoiVenuePrefix(value: string): string[] {
  const matches = [
    ...value.matchAll(/\b10\.1109\/([A-Za-z][A-Za-z0-9+_-]*)/gi),
  ];
  return matches
    .map((match) => match[1].replace(/[0-9].*$/, "").toUpperCase())
    .filter((prefix) => prefix.length >= 3);
}

interface AclAnthologyHint {
  value: string;
  /** DOI/URL 中自带的届次年份（如 2025.naacl-long.392 的 2025）。 */
  year?: string;
}

function extractAclAnthologyHints(value: string): AclAnthologyHint[] {
  const hints: AclAnthologyHint[] = [];
  const seen = new Set<string>();
  const push = (hint: AclAnthologyHint) => {
    if (seen.has(hint.value)) return;
    seen.add(hint.value);
    hints.push(hint);
  };
  const matches = [
    ...value.matchAll(
      /\b(?:10\.18653\/v1\/)?(20\d{2})\.([a-z]+(?:-[a-z]+)*)\.\d+\b/gi,
    ),
  ];

  for (const match of matches) {
    const year = match[1];
    const code = match[2].toLowerCase();
    const findings = code.match(/^findings-(acl|emnlp|naacl|eacl|coling)$/);
    if (findings?.[1]) {
      push({
        value: `Findings of the Association for Computational Linguistics: ${findings[1].toUpperCase()} ${year}`,
        year,
      });
      continue;
    }

    const track = code.match(/^(acl|emnlp|naacl|coling|eacl)-(long|main|short|demos?|industry)$/);
    if (track) {
      const suffix: Record<string, string> = {
        short: " Short Paper", demo: " System Demonstrations",
        demos: " System Demonstrations", industry: " Industry Track",
      };
      push({ value: track[1].toUpperCase() + (suffix[track[2]] || ""), year });
    }
  }

  return hints;
}

/**
 * 从 DOI/URL/Extra 文本中提取 ACL Anthology 结构化年份。
 * 这些年份来自 anthology 的收录届次（2025.naacl-long.392 → 2025），
 * 比 proceedings 长名文本或条目 Date 更可靠。
 */
export function extractAclAnthologyYear(value: string): string | undefined {
  for (const hint of extractAclAnthologyHints(value.toLowerCase())) {
    if (hint.year) return hint.year;
  }
  return undefined;
}

function getVenueContext(item: Zotero.Item): string {
  return [
    "conferenceName",
    "proceedingsTitle",
    "publicationTitle",
    "journalAbbreviation",
    "seriesTitle",
    "extra",
  ]
    .map((field) => getField(item, field))
    .filter(Boolean)
    .join(" ");
}

function addIdentifierHints(
  candidates: VenueCandidate[],
  item: Zotero.Item,
  identifierText: string,
) {
  const normalizedIdentifierText = identifierText.toLowerCase();
  const venueContext = getVenueContext(item);

  for (const hint of extractAclAnthologyHints(normalizedIdentifierText)) {
    addCandidate(
      candidates,
      hint.value,
      "identifier:acl-anthology",
      "conference",
      undefined,
      hint.year,
    );
  }

  const cvprWorkshopPattern =
    /(?:^|[^a-z0-9])(?:cvpr\d{4}w\d*|cvprw\d*|cvpr[-_](?:\d{4}[-_])?w\d*)(?=$|[^a-z0-9])/i;
  const iccvWorkshopPattern =
    /(?:^|[^a-z0-9])(?:iccv\d{4}w\d*|iccvw\d*|iccv[-_](?:\d{4}[-_])?w\d*)(?=$|[^a-z0-9])/i;
  const eccvWorkshopPattern =
    /(?:^|[^a-z0-9])(?:eccv\d{4}w\d*|eccvw\d*|eccv[-_](?:\d{4}[-_])?w\d*)(?=$|[^a-z0-9])/i;
  const wacvWorkshopPattern =
    /(?:^|[^a-z0-9])(?:wacv\d{4}w\d*|wacvw\d*|wacv[-_](?:\d{4}[-_])?w\d*)(?=$|[^a-z0-9])/i;

  const hasCVPRWorkshopSignal =
    cvprWorkshopPattern.test(normalizedIdentifierText) ||
    hasWorkshopMarker(venueContext);
  if (cvprWorkshopPattern.test(normalizedIdentifierText)) {
    addCandidate(candidates, "CVPR Workshops", "identifier", "conference");
  } else if (
    !hasCVPRWorkshopSignal &&
    /(?:^|[^a-z0-9])(?:cvpr\d{4}\/html|_cvpr_\d{4}_paper)(?=$|[^a-z0-9])/i.test(normalizedIdentifierText)
  ) {
    addCandidate(candidates, "CVPR", "identifier", "conference", venueContext);
  }
  if (iccvWorkshopPattern.test(normalizedIdentifierText)) {
    addCandidate(candidates, "ICCV Workshops", "identifier", "conference");
  }
  if (eccvWorkshopPattern.test(normalizedIdentifierText)) {
    addCandidate(candidates, "ECCV Workshops", "identifier", "conference");
  }
  if (wacvWorkshopPattern.test(normalizedIdentifierText)) {
    addCandidate(candidates, "WACV Workshops", "identifier", "conference");
  }

  for (const prefix of extractDoiVenuePrefix(identifierText)) {
    addCandidate(candidates, prefix, "identifier:doi-prefix");
  }
}

/**
 * 从 Extra 的 venue 标注行（"CCF Venue: AAAI 2027"）提取条目级年份。
 * 年份是用户手动标注的信号，独立于"哪个候选命中"——条目可能同时有
 * publicationTitle 等更早命中的候选，年份不能依赖命中候选携带。
 */
export function extractAnnotatedVenueYear(
  extra: string,
): string | undefined {
  for (const venue of extractExtraVenues(extra)) {
    const { year } = splitTrailingYear(venue.trim());
    if (year) return year;
  }
  return undefined;
}

// ECML PKDD 2026 的 Research Track 卷 I–VIII。Springer 引用年份可能晚于会议届次。
// 卷号来源 https://ecmlpkdd.org/2026/proceedings/ ，只在已确认会议后用于补齐年份。
const ecmlResearchVolumes2026 = new Set([
  "9783032376541", "9783032376565", "9783032376640", "9783032376671",
  "9783032376701", "9783032376732", "9783032376763", "9783032376787",
]);

/** 匹配整卷或章节 DOI，避免把其他 Springer 图书的出版年份当作会议年份。 */
function getProceedingsYear(item: Zotero.Item, abbr?: string): string | undefined {
  if (abbr !== "ECML-PKDD") return undefined;
  for (const field of ["DOI", "url"]) {
    const isbn = getField(item, field).match(
      /(?:^|\/)10\.1007\/(978-?3-?032-?\d{5}-?\d)(?:_\d+)?\/?(?:[?#].*)?$/i,
    )?.[1];
    if (isbn && ecmlResearchVolumes2026.has(isbn.replace(/-/g, ""))) return "2026";
  }
  return undefined;
}

/**
 * 完整的条目匹配：venue 解析 → 目录匹配 → 合并条目级年份标注。
 * 列缓存重算与诊断实时计算都必须走这里，保证两者看到一致的结果。
 */
export function resolveItemMatch(item: Zotero.Item): MatchResult {
  const resolution = resolveVenueCandidates(item);
  const result = matchCandidates(resolution.candidates, resolution.isPreprint, resolution);
  // 手动标注年份（Extra venue 行）最权威，优先于命中候选自带的年份。
  const annotatedYear = extractAnnotatedVenueYear(getField(item, "extra"));
  if (annotatedYear) return { ...result, year: annotatedYear };
  if (result.status === "matched" && !result.year) {
    const year = getProceedingsYear(item, result.abbr);
    if (year) return { ...result, year, yearSource: "proceedings-doi" };
  }
  // ACL Anthology DOI/URL 的结构化年份（如 2025.naacl-long.392）：
  // 无论哪个候选命中（proceedings 长名模糊命中时候选不携带年份），
  // 该年份都成立；仅在产生 venue 判定（matched/none）时合并。
  if (
    resolution.anthologyYear &&
    (result.status === "matched" || result.status === "none")
  ) {
    return { ...result, year: resolution.anthologyYear };
  }
  return result;
}

export function resolveVenueCandidates(item: Zotero.Item): VenueResolution {
  const candidates: VenueCandidate[] = [];
  const itemType = item.itemType;

  if (itemType === "conferencePaper") {
    addVenueField(
      candidates,
      getField(item, "proceedingsTitle"),
      "proceedingsTitle",
      "conference",
    );
    addVenueField(
      candidates,
      getField(item, "conferenceName"),
      "conferenceName",
      "conference",
    );
    addVenueField(
      candidates,
      getField(item, "publicationTitle"),
      "publicationTitle",
      "conference",
    );
    addVenueField(
      candidates,
      getField(item, "seriesTitle"),
      "seriesTitle",
      "conference",
    );
  } else if (itemType === "journalArticle") {
    addVenueField(
      candidates,
      getField(item, "publicationTitle"),
      "publicationTitle",
      "journal",
    );
    addVenueField(
      candidates,
      getField(item, "journalAbbreviation"),
      "journalAbbreviation",
      "journal",
    );
    addVenueField(
      candidates,
      getField(item, "seriesTitle"),
      "seriesTitle",
      "journal",
    );
  } else {
    addVenueField(
      candidates,
      getField(item, "publicationTitle"),
      "publicationTitle",
    );
    addVenueField(
      candidates,
      getField(item, "journalAbbreviation"),
      "journalAbbreviation",
      "journal",
    );
    addVenueField(candidates, getField(item, "seriesTitle"), "seriesTitle");
  }

  if (itemType !== "conferencePaper") {
    for (const field of ["proceedingsTitle", "conferenceName"]) {
      addVenueField(candidates, getField(item, field), field, "conference");
    }
  }

  for (const venue of extractExtraVenues(getField(item, "extra"))) {
    addVenueField(candidates, venue, "extra");
  }

  if (
    ["conferencePaper", "bookSection"].includes(itemType) &&
    !candidates.some(isFormalVenueCandidate)
  ) {
    const suffix = getField(item, "title").match(/\(([A-Za-z][A-Za-z0-9+/-]{1,})\)$/);
    if (suffix) addCandidate(candidates, suffix[1], "title");
  }

  for (const hint of extractExtraCommentsVenueHints(getField(item, "extra"))) {
    addCandidate(candidates, hint, "extra:comments");
  }

  const identifierText = ["DOI", "url", "extra"]
    .map((field) => getField(item, field))
    .join(" ");
  addIdentifierHints(candidates, item, identifierText);

  // Extra 裸行兜底：排在所有结构化线索之后；matcher 端仅接受精确命中。
  for (const line of extractBareExtraVenueLines(getField(item, "extra"))) {
    addVenueField(candidates, line, "extra:bare");
  }

  const preprintPlatform =
    candidates.map((candidate) => getPreprintPlatform(candidate.value)).find(Boolean) ||
    ["archiveID", "repository", "libraryCatalog", "DOI", "url", "extra"]
      .map((field) => getPreprintSignal(getField(item, field)))
      .find(Boolean);
  return {
    candidates,
    anthologyYear: extractAclAnthologyYear(identifierText),
    itemType,
    preprintPlatform,
    isPreprint: itemType === "preprint" || Boolean(
      preprintPlatform &&
      !candidates.some(isFormalVenueCandidate) &&
      !hasFormalIdentifier(item),
    ),
  };
}
