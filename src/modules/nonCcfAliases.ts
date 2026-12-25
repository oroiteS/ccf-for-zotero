import type { MatchResult, VenueCandidate } from "./types";

function pickYear(value: string): string | undefined {
  return value.match(/\b(20\d{2})\b/)?.[1];
}

const knownNonCcfConferences = [
  { abbr: "COLM", fullName: "Conference on Language Modeling" },
  {
    abbr: "ICTIR",
    fullName: "International ACM SIGIR Conference on Innovative Concepts and Theories in Information Retrieval",
  },
];
const conferenceEditionPrefix =
  /^(?:\d+(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth) /;
const conferenceVenueFields = new Set([
  "conferenceName",
  "proceedingsTitle",
  "publicationTitle",
  "seriesTitle",
  "extra",
  "extra:bare",
  "extra:comments",
]);

function findKnownNonCcfConference(value: string) {
  const name = value
    .toLowerCase()
    .replace(/[(),]/g, " ")
    .replace(/\b(?:19|20)\d{2}\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^proceedings of /, "")
    .replace(/^the /, "")
    .replace(conferenceEditionPrefix, "")
    .replace(/^annual /, "");
  return knownNonCcfConferences.find(({ abbr, fullName }) => {
    const short = abbr.toLowerCase();
    const full = fullName.toLowerCase();
    return name === short || name === full || name === `${full} ${short}`;
  });
}

export function matchKnownNonCcfConference(
  candidate: VenueCandidate,
): MatchResult | undefined {
  // 只用完整 venue 线索确认会议，避免从论文标题或投稿备注的括号中认定录用。
  if (!conferenceVenueFields.has(candidate.field)) return undefined;
  const conference = findKnownNonCcfConference(candidate.value);
  if (!conference) return undefined;
  return {
    ...conference,
    status: "none",
    source: "auto",
    venueText: candidate.value,
    year: pickYear(candidate.value),
    confidence: 1,
    matchMethod: "内置非 CCF 会议精确匹配",
  };
}

function includesAny(value: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(value));
}

function findingsAlias(value: string): string | undefined {
  if (!/findings of (the )?association for computational linguistics/i.test(value)) {
    return undefined;
  }

  const year = pickYear(value);
  const normalized = value.toUpperCase();
  const events = ["ACL", "EMNLP", "NAACL", "EACL", "COLING"];
  const event = events.find((candidate) =>
    new RegExp(`\\b${candidate}\\b`, "i").test(normalized),
  );

  return event ? `Findings ${event}${year ? ` ${year}` : ""}` : "Findings ACL";
}

const aliasRules: Array<{ alias: string; patterns: RegExp[] }> = [
  {
    alias: "KDD Explorations",
    patterns: [/acm sigkdd explorations newsletter/i],
  },
  {
    alias: "AI Review",
    patterns: [/^artificial intelligence review$/i],
  },
  {
    alias: "EACL",
    patterns: [
      /^eacl\b/i,
      /european chapter of (the )?association for computational linguistics/i,
      /conf\.?\s+eur\.?\s+chapter.*comput\.?\s+linguist/i,
    ],
  },
  {
    alias: "FEVER",
    patterns: [/fact extraction verification workshop/i, /^fever\b/i],
  },
  {
    alias: "Frontiers AI",
    patterns: [/^frontiers in artificial intelligence$/i],
  },
  {
    alias: "IJMLC",
    patterns: [
      /^international journal of machine learning (?:and|&) cybernetics$/i,
      /^int\.? j\.? mach\.? learn\.? (?:(?:and|&) )?cyber(?:n)?\.?$/i,
    ],
  },
  {
    alias: "IJMIR",
    patterns: [/international journal of multimedia information retrieval/i],
  },
  {
    alias: "JMIR",
    patterns: [/^journal of medical internet research$/i],
  },
  {
    alias: "Lang. Linguist. Compass",
    patterns: [/language and linguistics compass/i],
  },
  {
    alias: "LNCS",
    patterns: [/lecture notes in computer science/i, /lect\.?\s+notes comput\.?\s+sci/i],
  },
  {
    alias: "NLP Research",
    patterns: [/^natural language processing research$/i],
  },
  {
    alias: "Nat. Mach. Intell.",
    patterns: [/^nature machine intelligence$/i],
  },
  {
    alias: "MM-AI Workshop",
    patterns: [/acm international workshop on multimedia ai/i],
  },
  {
    alias: "SNAM",
    patterns: [/^social network analysis and mining$/i],
  },
  {
    alias: "IEEE Access",
    patterns: [/^ieee access$/i],
  },
];

/** 仅在目录外长会议名末尾提取明确的括号简称，不把展示缩写送回匹配器。 */
function trailingConferenceAbbr(value: string): string | undefined {
  if (value.length < 35 || !/\b(?:conference|symposium|congress|meeting)\b/i.test(value)) {
    return undefined;
  }
  const match = value.match(/\(([A-Z]{3,14})\)\.?$/);
  if (!match) return undefined;
  // 仅接受与全称末尾各实词首字母一致的简称，排除城市、出版商和其他注释。
  const initials = value.slice(0, match.index)
    .replace(/\b(?:the|of|on|and|in|for|to|with|at)\b/gi, " ")
    .match(/\b[A-Za-z]/g)?.join("").toUpperCase();
  return initials?.endsWith(match[1]) ? match[1] : undefined;
}

export function formatNonCcfVenueText(value?: string): string {
  const original = value?.replace(/\s+/g, " ").trim();
  if (!original) return "Venue";

  const conference = findKnownNonCcfConference(original);
  if (conference) return conference.abbr;

  const findings = findingsAlias(original);
  if (findings) return findings;

  const matched = aliasRules.find((rule) => includesAny(original, rule.patterns));
  return matched?.alias || trailingConferenceAbbr(original) || original;
}
