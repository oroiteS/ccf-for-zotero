import assert from "node:assert/strict";
import { describe, it, type TestContext } from "node:test";
import { config } from "../package.json";
import {
  formatColumnDataForState,
  registerCCFColumn,
  unpackColumnData,
} from "../src/modules/column";
import { formatItemDiagnostics } from "../src/modules/diagnostics";
import {
  findVenue,
  getCatalogVersion,
  getMatcherVersion,
  getVenueCount,
  matchCandidates,
} from "../src/modules/matcher";
import {
  openManualVenueSelector,
  searchVenueOptions,
  venueToManualResult,
} from "../src/modules/manualSelector";
import { formatNonCcfVenueText } from "../src/modules/nonCcfAliases";
import {
  filterItemsByDisplayStatus,
  getColumnDisplayState,
  getDisplayState,
  ITEM_STATE_VERSION,
  needsRankRecompute,
  refreshItemsRank,
  resolveItemRank,
} from "../src/modules/rankService";
import {
  clearStorageMemoryCache,
  getStoredState,
  ignoreItems,
  saveManualMatch,
} from "../src/modules/storage";
import {
  getItemInputFingerprint,
  resolveItemMatch,
  resolveVenueCandidates,
} from "../src/modules/venueResolver";
import { testManualSelectorDialog } from "./manualSelectorDialogMock";

const STORE_KEY = `${config.prefsPrefix}.itemState`;

function makeItem(
  fields: Record<string, string>,
  itemType = "conferencePaper",
  id = 100,
): Zotero.Item {
  return {
    libraryID: 1,
    id,
    itemType,
    getField(field: string) {
      return fields[field] || "";
    },
  } as unknown as Zotero.Item;
}

describe("local CCF matcher", () => {
  it("loads the CCF catalog", () => {
    assert.equal(getVenueCount(), 750);
    assert.match(getMatcherVersion(), /^0\.2\.27/);
  });

  const cases: Array<[string, string, string]> = [
    ["ACL", "A", "ACL"],
    ["Annual Meeting of the Association for Computational Linguistics", "A", "ACL"],
    ["NeurIPS", "A", "NeurIPS"],
    ["Conference on Neural Information Processing Systems", "A", "NeurIPS"],
    ["International Conference on Learning Representations", "A", "ICLR"],
    ["EMNLP", "B", "EMNLP"],
    ["COLING", "B", "COLING"],
    ["AAAI", "A", "AAAI"],
    ["IJCAI", "B", "IJCAI"],
    ["SIGIR", "A", "SIGIR"],
    ["WWW", "A", "WWW"],
    ["KDD", "A", "SIGKDD"],
    ["CVPR", "A", "CVPR"],
    ["ICCV", "A", "ICCV"],
    ["ECCV", "B", "ECCV"],
    ["ICML", "A", "ICML"],
    ["SIGMOD", "A", "SIGMOD"],
    ["VLDB", "A", "VLDB"],
    ["IEEE Transactions on Knowledge and Data Engineering", "A", "TKDE"],
    ["ACM Transactions on Information Systems", "A", "TOIS"],
    ["HotSec", "C", "HotSec"],
    ["USENIX Workshop on Hot Topics in Security", "C", "HotSec"],
    ["ICVRV", "C", "ICVRV"],
    ["International Conference on Virtual Reality and Visualization", "C", "ICVRV"],
    ["USENIX ATC", "A", "ACM SIGOPS ATC"],
    ["SoCC", "B", "SoCC"],
    ["SOCC", "B", "SoCC"],
    ["SIG-METRICS", "B", "SIGMETRICS"],
    ["RTA", "C", "FSCD"],
    ["INTER-SPEECH", "B", "INTERSPEECH"],
    ["IEEE International Conference on Peer-to-Peer Computing", "C", "P2P"],
    ["USENIX Symposium on Operating Systems Design and Implementation", "A", "OSDI"],
    ["ICSOC", "B", "ICSOC"],
    ["International Conference on Service-Oriented Computing", "B", "ICSOC"],
    ["International Conference on Service-Oriented Computing (ICSOC)", "B", "ICSOC"],
    ["Proceedings of the IEEE", "A", "Proc. IEEE"],
    ["IEEE Transactions on Networking", "A", "TON"],
    ["IEEE/ACM Transactions on Networking", "A", "TON"],
    ["IEEE Conference on Virtual Reality and 3D User Interfaces", "A", "VR"],
    ["IEEE Virtual Reality", "A", "VR"],
    ["IEEE Transactions on Audio, Speech and Language Processing", "B", "TASLP"],
    ["IEEE/ACM Transactions on Audio, Speech and Language Processing", "B", "TASLP"],
    ["The Web Conference", "A", "WWW"],
    ["International World Wide Web Conference", "A", "WWW"],
    ["IEEE/ACM Transactions on Computational Biology and Bioinformatics", "B", "TCBB"],
    ["IEEE Transactions on Computational Biology and Bioinformatics", "B", "TCBB"],
    ["IEEE-ACM Transactions on Computational Biology and Bioinformatics", "B", "TCBB"],
    ["ACM Conference on Computer-Supported Cooperative Work and Social Computing", "A", "CSCW"],
    ["ACM Conference on Computer Supported Cooperative Work and Social Computing", "A", "CSCW"],
    ["North American Chapter of the Association for Computational Linguistics", "B", "NAACL"],
    [
      "International Conference on Computer-Aided Design and Computer Graphics Processing",
      "C",
      "CAD/Graphics",
    ],
  ];

  for (const [input, rank, abbr] of cases) {
    it(`matches ${input}`, () => {
      const result = findVenue(input);
      assert.equal(result?.status, "matched");
      assert.equal(result?.rank, rank);
      assert.equal(result?.abbr, abbr);
    });
  }

  it("matches Proceedings of the IEEE through resolveItemMatch without matching bare IEEE", () => {
    const procIeee = resolveItemMatch(
      makeItem({ publicationTitle: "Proceedings of the IEEE" }, "journalArticle"),
    );
    assert.equal(procIeee.status, "matched");
    assert.equal(procIeee.rank, "A");
    assert.equal(procIeee.abbr, "Proc. IEEE");

    const bareIeee = resolveItemMatch(
      makeItem({ publicationTitle: "IEEE" }, "journalArticle"),
    );
    assert.equal(bareIeee.status, "none");
  });

  it("matches hyphenated ICSOC and continuation TCBB titles while rejecting CSOC", () => {
    const icsoc = resolveItemMatch(
      makeItem(
        {
          proceedingsTitle:
            "International Conference on Service-Oriented Computing (ICSOC)",
        },
        "conferencePaper",
      ),
    );
    assert.equal(icsoc.status, "matched");
    assert.equal(icsoc.rank, "B");
    assert.equal(icsoc.abbr, "ICSOC");

    const csocYear = resolveItemMatch(
      makeItem({ proceedingsTitle: "CSOC 2024" }, "conferencePaper"),
    );
    assert.equal(csocYear.status, "none");

    const csocFull = resolveItemMatch(
      makeItem(
        { proceedingsTitle: "Computer Science On-line Conference (CSOC)" },
        "conferencePaper",
      ),
    );
    assert.equal(csocFull.status, "none");

    const tcbbContinuation = resolveItemMatch(
      makeItem(
        {
          publicationTitle:
            "IEEE Transactions on Computational Biology and Bioinformatics",
        },
        "journalArticle",
      ),
    );
    assert.equal(tcbbContinuation.status, "matched");
    assert.equal(tcbbContinuation.rank, "B");
    assert.equal(tcbbContinuation.abbr, "TCBB");
  });

  it("strips published/accepted-as conference paper boilerplate prefixes", () => {
    const cases: Array<[string, string]> = [
      ["Published as a conference paper at ICLR 2023", "ICLR"],
      ["published as a conference paper at International Conference on Learning Representations", "ICLR"],
      ["Accepted as a conference paper at ACM MM 2023", "ACM MM"],
      [
        "Published in 2021 IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR)",
        "CVPR",
      ],
    ];

    for (const [input, abbr] of cases) {
      const result = findVenue(input, "conference");
      assert.equal(result?.status, "matched");
      assert.equal(result?.abbr, abbr);
    }
  });

  it("does not strip under-review boilerplate into a main-conference match", () => {
    const result = findVenue(
      "Under review as a conference paper at ICLR 2023",
      "conference",
    );
    assert.equal(result, undefined);
  });

  it("matches boilerplate-prefixed ICLR strings even for journal-kind items", () => {
    // 回归防护：v0.2.6 的 isShortCandidate kindMismatch 拒绝曾让
    // journalArticle 类型条目里的短缩写 "ICLR" 匹配失败。
    const result = matchCandidates(
      [
        {
          value: "Published as a conference paper at ICLR 2023",
          field: "publicationTitle",
          kindHint: "journal",
        },
      ],
      false,
    );
    assert.equal(result.status, "matched");
    assert.equal(result.rank, "A");
    assert.equal(result.abbr, "ICLR");
  });

  it("extracts acceptance statements from arXiv Comments lines in Extra", () => {
    const cases: Array<[string, string]> = [
      ["Comments: Accepted as ICLR 2026 Oral", "ICLR"],
      ["Comments: Accepted as ICLR 2026 (Oral), 10 pages", "ICLR"],
      ["Comments: Published as a conference paper at ICLR 2023", "ICLR"],
      ["Comments: To appear in ICML 2025", "ICML"],
      [
        "Comments: Accepted by IEEE Transactions on Knowledge and Data Engineering",
        "TKDE",
      ],
    ];

    for (const [extra, abbr] of cases) {
      const item = makeItem(
        { extra, DOI: "10.48550/arXiv.2602.12116" },
        "preprint",
      );
      const resolution = resolveVenueCandidates(item);
      assert.ok(
        resolution.candidates.some(
          (candidate) => candidate.field === "extra:comments",
        ),
        `should extract a comments hint from: ${extra}`,
      );
      const result = matchCandidates(
        resolution.candidates,
        resolution.isPreprint,
      );
      assert.equal(result.status, "matched");
      assert.equal(result.abbr, abbr);
    }
  });

  it("does not treat descriptive or under-review Comments as venue hints", () => {
    const cases = [
      "Comments: 17 pages, 3 figures",
      "Comments: Under review at ICLR 2026",
      "Comments: Submitted to NeurIPS 2025",
      "Comments: Dataset of 12k user sessions",
    ];

    for (const extra of cases) {
      const item = makeItem(
        { extra, DOI: "10.48550/arXiv.2602.12116" },
        "preprint",
      );
      const resolution = resolveVenueCandidates(item);
      assert.ok(
        !resolution.candidates.some(
          (candidate) => candidate.field === "extra:comments",
        ),
        `should not extract a comments hint from: ${extra}`,
      );
      const result = matchCandidates(
        resolution.candidates,
        resolution.isPreprint,
      );
      assert.equal(result.status, "preprint");
    }
  });

  it("matches CCF high-quality Chinese journals without prefix false positives", () => {
    const dzxb = findVenue("电子学报", "journal");
    assert.equal(dzxb?.status, "matched");
    assert.equal(dzxb?.rank, "T1");
    assert.equal(dzxb?.abbr, "电子学报");

    const cje = findVenue("Chinese Journal of Electronics", "journal");
    assert.equal(cje?.status, "matched");
    assert.equal(cje?.rank, "T1");
    assert.equal(cje?.abbr, "Chinese Journal of Electronics");

    const jsjyy = findVenue("计算机应用", "journal");
    assert.equal(jsjyy?.status, "matched");
    assert.equal(jsjyy?.rank, "T2");
    assert.equal(jsjyy?.abbr, "计算机应用");

    const jsjyyyj = findVenue("计算机应用研究", "journal");
    assert.equal(jsjyyyj?.status, "matched");
    assert.equal(jsjyyyj?.rank, "T3");
    assert.equal(jsjyyyj?.abbr, "计算机应用研究");

    const candidateResult = matchCandidates(
      [{ value: "电子学报", field: "publicationTitle", kindHint: "journal" }],
      false,
    );
    assert.equal(candidateResult.status, "matched");
    assert.equal(candidateResult.rank, "T1");
    assert.equal(candidateResult.abbr, "电子学报");
  });

  it("returns preprint when no venue candidates exist and arXiv is detected", () => {
    const result = matchCandidates([], true);
    assert.equal(result.status, "preprint");
  });

  it("rejects conflicting explicit abbreviations and journal title types", () => {
    for (const publicationTitle of [
      "Transactions on Machine Learning Research (TMLR)",
      "Transactions on Machine Learning Research",
      "Transactions on Machine Learning Research (2024)",
      "Journal of Machine Learning Research (TMLR)",
      "Annals of Machine Learning Research",
      "Machine Learning Research Letters",
    ]) {
      const result = resolveItemRank(makeItem({ publicationTitle }, "journalArticle"));
      assert.equal(result.status, "none", publicationTitle);
      assert.equal(result.venueText, publicationTitle);
    }
    assert.equal(findVenue("Journal of Machine Learning Research (2024)", "journal")?.abbr, "JMLR");
    assert.equal(findVenue("Journal of Machine Learning Research (JMLR)", "journal")?.abbr, "JMLR");
  });

  it("preserves the formal venue when published articles still carry arXiv metadata", () => {
    const arXivMetadata = {
      extra: "arXiv:2409.00123\nPublication: arXiv preprint arXiv:2409.00123",
      repository: "arXiv",
      url: "https://arxiv.org/abs/2409.00123",
    };
    const publicationTitle = "IACR Communications in Cryptology";
    const journal = makeItem({ ...arXivMetadata, publicationTitle }, "journalArticle");
    const conference = makeItem({
      ...arXivMetadata,
      conferenceName: "Conference on Extremely Local Experiments",
    });
    assert.equal(resolveItemRank(journal).status, "none");
    assert.equal(resolveItemRank(journal).venueText, publicationTitle);
    assert.equal(resolveItemRank(conference).status, "none");
    assert.equal(resolveItemRank(conference).matchedField, "conferenceName");
    assert.equal(resolveItemRank(makeItem({
      ...arXivMetadata, DOI: "10.5555/example",
    })).status, "unknown");
  });

  it("recognizes preprint types and platforms without mistaking a paper-title suffix for a venue", () => {
    for (const [type, fields, expected] of [
      ["preprint", {}, undefined],
      ["journalArticle", { publicationTitle: "arXiv preprint arXiv:2409.00123" }, "arXiv"],
      ["journalArticle", { publicationTitle: "bioRxiv" }, "bioRxiv"],
      ["journalArticle", { repository: "medRxiv" }, "medRxiv"],
      ["preprint", { url: "https://chemrxiv.org/engage/chemrxiv/article-details/1234" }, "ChemRxiv"],
      ["journalArticle", { publicationTitle: "SSRN" }, "SSRN"],
    ] as Array<[string, Record<string, string>, string | undefined]>) {
      const result = resolveItemRank(makeItem({ title: "A paper (ICML)", ...fields }, type));
      assert.equal(result.status, "preprint", expected || type);
      assert.equal(result.venueText, expected);
    }
  });

  it("only extracts trailing title abbreviations for publication item types", () => {
    for (const type of ["report", "webpage", "book"]) {
      assert.equal(resolveItemRank(makeItem({ title: "A paper (ICML)" }, type)).status, "unknown");
    }
    assert.equal(resolveItemRank(makeItem({ title: "A paper (ICML) with more text" })).status, "unknown");
    assert.equal(resolveItemRank(makeItem({ title: "A paper (ICML)" })).abbr, "ICML");
  });

  it("returns unknown when there is no venue or preprint signal", () => {
    const result = matchCandidates([], false);
    assert.equal(result.status, "unknown");
  });

  it("returns CCF none when a venue is present but not in CCF", () => {
    const result = matchCandidates(
      [{ value: "Journal of Extremely Local Experiments", field: "publicationTitle" }],
      false,
    );
    assert.equal(result.status, "none");
  });

  it("matches CVPR proceedings text even when word order differs from CCF full name", () => {
    const result = findVenue(
      "IEEE/CVF Conference on Computer Vision and Pattern Recognition",
      "conference",
    );
    assert.equal(result?.status, "matched");
    assert.equal(result?.rank, "A");
    assert.equal(result?.abbr, "CVPR");
  });

  it("does not classify CVPR Workshops as the PR journal", () => {
    const result = matchCandidates(
      [
        {
          value:
            "IEEE/CVF Conference on Computer Vision and Pattern Recognition (CVPR) Workshops",
          field: "proceedingsTitle",
          kindHint: "conference",
        },
      ],
      false,
    );
    assert.equal(result.status, "none");
    assert.equal(result.abbr, undefined);
  });

  it("does not promote Findings of ACL to ACL main conference", () => {
    const result = matchCandidates(
      [{ value: "Findings of ACL", field: "identifier", kindHint: "conference" }],
      false,
    );
    assert.equal(result.status, "none");
  });

  it("matches Scopus/IEEE abbreviated conference venue strings", () => {
    const cases: Array<[string, string]> = [
      ["Proc. - IEEE Int. Conf. Big Data, BigData", "IEEE BigData"],
      ["Proc. - IEEE Int. Conf. Bioinform. Biomed., BIBM", "BIBM"],
      ["Conf. Proc. IEEE Int. Conf. Syst. Man Cybern.", "SMC"],
    ];

    for (const [input, abbr] of cases) {
      const result = findVenue(input, "conference");
      assert.equal(result?.status, "matched");
      assert.equal(result?.abbr, abbr);
    }

    const coling = matchCandidates(
      [
        {
          value: "COLING",
          field: "proceedingsTitle:abbr",
          kindHint: "conference",
          context: "Proc. Main Conf. Int. Conf. Comput. Linguist., COLING",
        },
        {
          value: "Proc. Main Conf. Int. Conf. Comput. Linguist., COLING",
          field: "proceedingsTitle",
          kindHint: "conference",
        },
      ],
      false,
    );
    assert.equal(coling.status, "matched");
    assert.equal(coling.abbr, "COLING");
  });

  it("matches main conference proceedings names visible in Zotero metadata", () => {
    const cases: Array<[string, string, string]> = [
      ["Proc IEEE INFOCOM", "A", "INFOCOM"],
      ["PROCEEDINGS OF THE ACM WEB CONFERENCE 2025, WWW 2025", "A", "WWW"],
      ["Proceedings of the ACM Web Conference 2026", "A", "WWW"],
      [
        "Proceedings of the 2024 Conference of the North American Chapter of the Association for Computational Linguistics",
        "B",
        "NAACL",
      ],
      [
        "Proceedings of the 2025 Conference of the Nations of the Americas Chapter of the Association for Computational Linguistics",
        "B",
        "NAACL",
      ],
    ];

    for (const [input, rank, abbr] of cases) {
      const result = findVenue(input, "conference");
      assert.equal(result?.status, "matched");
      assert.equal(result?.rank, rank);
      assert.equal(result?.abbr, abbr);
      assert.notEqual(result?.venueText, abbr);
    }
  });

  it("keeps ACL Anthology Findings proceedings as non-CCF display aliases", () => {
    const acl = matchCandidates(
      [
        {
          value: "Findings of the Association for Computational Linguistics: ACL 2024",
          field: "proceedingsTitle",
          kindHint: "conference",
        },
      ],
      false,
    );
    assert.equal(acl.status, "none");
    assert.equal(
      formatNonCcfVenueText(acl.venueText),
      "Findings ACL 2024",
    );

    const emnlp = matchCandidates(
      [
        {
          value:
            "Findings of the Association for Computational Linguistics: EMNLP 2023",
          field: "proceedingsTitle",
          kindHint: "conference",
        },
      ],
      false,
    );
    assert.equal(emnlp.status, "none");
    assert.equal(
      formatNonCcfVenueText(emnlp.venueText),
      "Findings EMNLP 2023",
    );
  });

  it("uses ACL Anthology DOI and URL patterns as venue evidence", () => {
    const acl = resolveVenueCandidates(
      makeItem({
        DOI: "10.18653/v1/2026.acl-long.293",
        title:
          "What's Left Unsaid? Detecting and Correcting Misleading Omissions in Multimodal News Previews",
      }),
    );
    const aclResult = matchCandidates(acl.candidates, acl.isPreprint);
    assert.equal(aclResult.status, "matched");
    assert.equal(aclResult.rank, "A");
    assert.equal(aclResult.abbr, "ACL");

    const naacl = resolveVenueCandidates(
      makeItem({ url: "https://aclanthology.org/2024.naacl-long.464/" }),
    );
    const naaclResult = matchCandidates(naacl.candidates, naacl.isPreprint);
    assert.equal(naaclResult.status, "matched");
    assert.equal(naaclResult.rank, "B");
    assert.equal(naaclResult.abbr, "NAACL");

    const findings = resolveVenueCandidates(
      makeItem({ DOI: "10.18653/v1/2026.findings-acl.107" }),
    );
    const findingsResult = matchCandidates(
      findings.candidates,
      findings.isPreprint,
    );
    assert.equal(findingsResult.status, "none");
    assert.equal(
      formatNonCcfVenueText(findingsResult.venueText),
      "Findings ACL 2026",
    );
  });

  it("uses IEEE DOI prefixes as venue evidence without forcing CCF matches", () => {
    const infocom = resolveVenueCandidates(
      makeItem({ DOI: "10.1109/INFOCOM52122.2026.1234567" }),
    );
    const infocomResult = matchCandidates(
      infocom.candidates,
      infocom.isPreprint,
    );
    assert.equal(infocomResult.status, "matched");
    assert.equal(infocomResult.rank, "A");
    assert.equal(infocomResult.abbr, "INFOCOM");

    const icmisi = resolveVenueCandidates(
      makeItem({ DOI: "10.1109/icmisi69868.2026.11584229" }),
    );
    const icmisiResult = matchCandidates(icmisi.candidates, icmisi.isPreprint);
    assert.equal(icmisiResult.status, "none");
    assert.equal(icmisiResult.venueText, "ICMISI");
  });

  it("shows the COLM abbreviation in the column and diagnostics for an OpenReview import", () => {
    const conferenceName = "Second Conference on Language Modeling";
    const item = makeItem({
      conferenceName,
      date: "2025/08/26",
      url: "https://openreview.net/forum?id=6ox8XZGOqP#discussion",
    });
    const result = resolveItemMatch(item);
    assert.equal(result.status, "none");
    assert.equal(result.rank, undefined);
    assert.equal(result.matchedField, "conferenceName");
    assert.equal(result.venueText, conferenceName);
    const state = { ...result, itemKey: "1:100", updatedAt: "", matchYear: result.year };
    const cell = unpackColumnData(formatColumnDataForState(state, { year: "2025", style: "compact" }));
    assert.equal(cell.display, "None|COLM 2025");
    assert.ok(cell.title.includes(conferenceName));
    assert.ok(formatItemDiagnostics(item).includes("结果：CCF None | COLM 2025\n"));
  });

  it("uses the COLM edition year on arXiv items with explicit conference evidence", () => {
    for (const extra of ["COLM 2025", "CCF Venue: COLM 2025", "Comments: Accepted at COLM 2025"]) {
      const item = makeItem({
        url: "https://arxiv.org/abs/2504.14225v2",
        date: "2024/12/15",
        extra,
      }, "webpage");
      const result = resolveItemMatch(item);
      assert.equal(result.status, "none", extra);
      assert.equal(result.abbr, "COLM");
      assert.equal(result.year, "2025");
      assert.equal(result.preprintSignal, true);
      assert.ok(formatItemDiagnostics(item).includes("结果：CCF None | COLM 2025\n"));
    }
  });

  it("keeps arXiv for a COLM submission, workshop or mention in a title", () => {
    for (const extra of ["", "Under review at COLM 2025", "Submission (COLM)", "COLM 2025 Workshop"]) {
      const item = makeItem({
        title: "Our method (COLM)",
        url: "https://arxiv.org/abs/2504.14225v2",
        extra,
      }, "webpage");
      assert.equal(resolveItemMatch(item).status, "preprint", extra);
    }
  });

  it("keeps an existing CCF match when another field mentions COLM", () => {
    const item = makeItem({ conferenceName: "COLM", extra: "CCF Venue: COLING 2025" });
    const result = resolveItemMatch(item);
    assert.equal(result.status, "matched");
    assert.equal(result.abbr, "COLING");
  });

  it("shortens common non-CCF venue labels without changing rank state", () => {
    const cases: Array<[string, string]> = [
      ["International Journal of Machine Learning and Cybernetics", "IJMLC"],
      ["Int. J. Mach. Learn. & Cyber.", "IJMLC"],
      ["Int. J. Mach. Learn. Cybern.", "IJMLC"],
      ["Proceedings of the International Conference on Example Methods (ICEM)", "ICEM"],
      ["Conference on Language Modeling", "COLM"],
      ["First Conference on Language Modeling", "COLM"],
      ["Proceedings of the 3rd Conference on Language Modeling (COLM)", "COLM"],
      ["ACM SIGKDD Explorations Newsletter", "KDD Explorations"],
      ["Artificial Intelligence Review", "AI Review"],
      [
        "EACL - Conf. Eur. Chapter Assoc. Comput. Linguist., Proc. Conf., Vol. 1 - Long Pap.",
        "EACL",
      ],
      ["FEVER - Fact Extraction VERification Workshop, Proc. Workshop", "FEVER"],
      ["FRONTIERS IN ARTIFICIAL INTELLIGENCE", "Frontiers AI"],
      ["International Journal of Multimedia Information Retrieval", "IJMIR"],
      ["Journal of Medical Internet Research", "JMIR"],
      ["Language and Linguistics Compass", "Lang. Linguist. Compass"],
      ["Lect. Notes Comput. Sci.", "LNCS"],
      ["Natural Language Processing Research", "NLP Research"],
      ["NATURE MACHINE INTELLIGENCE", "Nat. Mach. Intell."],
      [
        "Proceedings of the 5th ACM International Workshop on Multimedia AI against Disinformation",
        "MM-AI Workshop",
      ],
      ["Social Network Analysis and Mining", "SNAM"],
      ["IEEE Access", "IEEE Access"],
    ];

    for (const [input, alias] of cases) {
      assert.equal(formatNonCcfVenueText(input), alias);
    }
    for (const name of [
      "Proceedings of the International Conference on Example Methods (IEEE)",
      "Proceedings of the International Conference on Example Methods (2026)",
      "International Journal of Machine Learning and Computing",
    ]) {
      assert.equal(formatNonCcfVenueText(name), name);
    }
  });

  it("keeps long IJMLC and ICTIR names in tooltips and diagnostics without assigning a rank", () => {
    const journal = "International Journal of Machine Learning and Cybernetics";
    const conference = "Proceedings of the 2025 International ACM SIGIR Conference on Innovative Concepts and Theories in Information Retrieval";
    for (const [item, original, expected] of [
      [makeItem({
        publicationTitle: journal, journalAbbreviation: "Int. J. Mach. Learn. & Cyber.",
        date: "2024-09-01", DOI: "10.1007/s13042-024-02123-5",
      }, "journalArticle"), journal, "IJMLC 2024"],
      ...[conference, conference + " (ICTIR)"].map(name => [
        makeItem({ proceedingsTitle: name, date: "七月 18, 2025", DOI: "10.1145/3731120.3744595" }),
        name, "ICTIR 2025",
      ] as const),
    ] as const) {
      const state = getDisplayState(item);
      assert.equal(state.status, "none", original);
      assert.equal(state.rank, undefined);
      const data = formatColumnDataForState(state, { style: "compact", year: expected.slice(-4) });
      const badge = unpackColumnData(data);
      assert.equal(badge.display, "None|" + expected);
      assert.ok(badge.title.includes(original));
      const report = formatItemDiagnostics(item);
      assert.ok(report.includes("结果：CCF None | " + expected + "\n"), report);
      assert.ok(report.includes("来源文本：" + original));
    }
  });

  it("matches abbreviated IEEE journal titles", () => {
    const cases: Array<[string, string]> = [
      ["IEEE/ACM Trans. Audio, Speech and Lang. Proc.", "TASLP"],
      ["IEEE Trans. Pattern Anal. Mach. Intell.", "TPAMI"],
    ];

    for (const [input, abbr] of cases) {
      const result = findVenue(input, "journal");
      assert.equal(result?.status, "matched");
      assert.equal(result?.abbr, abbr);
    }
  });

  it("matches ACM abbreviated journal titles", () => {
    const cases: Array<[string, string, string]> = [
      ["ACM Trans. Inf. Syst.", "A", "TOIS"],
      ["ACM Trans. Softw. Eng. Methodol.", "A", "TOSEM"],
      ["ACM Trans. Intell. Syst. Technol.", "C", "TIST"],
      ["ACM Trans. Multimedia Comput. Commun. Appl.", "B", "TOMM"],
      ["ACM Trans. Knowl. Discov. Data", "B", "TKDD"],
      ["ACM Trans. Web", "B", "TWEB"],
      ["ACM Trans. Comput.-Hum. Interact.", "A", "TOCHI"],
      ["Proc. ACM Hum.-Comput. Interact.", "C", "PACMHCI"],
    ];

    for (const [input, rank, abbr] of cases) {
      const result = findVenue(input, "journal");
      assert.equal(result?.status, "matched");
      assert.equal(result?.rank, rank);
      assert.equal(result?.abbr, abbr);
    }
  });

  it("does not match unrelated venues with similar acronyms or tokens", () => {
    const cases = [
      {
        value:
          "2026 IEEE 5th International Conference on Computing and Machine Intelligence (ICMI)",
        kindHint: "conference" as const,
      },
      {
        value: "Int. Conf. Robot. Autom. Ind., ICRAI",
        kindHint: "conference" as const,
      },
      {
        value: "VFAST Transactions on Software Engineering",
        kindHint: "journal" as const,
      },
      {
        value: "Journal of Computing and Biomedical Informatics",
        kindHint: "journal" as const,
      },
      {
        value: "IEEE Security & Privacy",
        kindHint: "journal" as const,
      },
    ];

    for (const { value, kindHint } of cases) {
      const result = matchCandidates(
        [{ value, field: "publicationTitle", kindHint }],
        false,
      );
      assert.equal(result.status, "none");
      assert.equal(result.abbr, undefined);
    }
  });

  it("keeps companion and workshop proceedings strict", () => {
    const strictCases = [
      "Companion Proceedings of the ACM Web Conference 2025",
      "Proceedings of the Extended Abstracts of the CHI Conference on Human Factors in Computing Systems",
      "IEEE/CVF Conference on Computer Vision and Pattern Recognition Workshops",
    ];

    for (const value of strictCases) {
      const result = matchCandidates(
        [{ value, field: "proceedingsTitle", kindHint: "conference" }],
        false,
      );
      assert.equal(result.status, "none");
      assert.equal(result.abbr, undefined);
    }

    const hotSec = matchCandidates(
      [
        {
          value: "USENIX Workshop on Hot Topics in Security",
          field: "proceedingsTitle",
          kindHint: "conference",
        },
      ],
      false,
    );
    assert.equal(hotSec.status, "matched");
    assert.equal(hotSec.abbr, "HotSec");
  });

  it("keeps high-impact non-CCF journals as CCF None", () => {
    const cases = [
      "IEEE Access",
      "Nature Communications",
      "Scientific Reports",
      "Information Fusion",
    ];

    for (const value of cases) {
      const result = matchCandidates(
        [{ value, field: "publicationTitle", kindHint: "journal" }],
        false,
      );
      assert.equal(result.status, "none");
      assert.equal(result.abbr, undefined);
    }
  });

  it("does not match short journal names embedded in longer IEEE journal titles", () => {
    const result = matchCandidates(
      [
        {
          value: "IEEE Transactions on Emerging Topics in Computational Intelligence",
          field: "publicationTitle",
          kindHint: "journal",
        },
      ],
      false,
    );
    assert.equal(result.status, "none");
  });

  it("uses context before trusting ambiguous venue abbreviations", () => {
    const falsePositive = matchCandidates(
      [
        {
          value: "ICMI",
          field: "proceedingsTitle:abbr",
          kindHint: "conference",
          context:
            "2026 IEEE 5th International Conference on Computing and Machine Intelligence (ICMI)",
        },
        {
          value:
            "2026 IEEE 5th International Conference on Computing and Machine Intelligence (ICMI)",
          field: "proceedingsTitle",
          kindHint: "conference",
        },
      ],
      false,
    );
    assert.equal(falsePositive.status, "none");

    const validAlias = matchCandidates(
      [
        {
          value: "BigData",
          field: "proceedingsTitle:abbr",
          kindHint: "conference",
          context: "2024 IEEE International Conference on Big Data (BigData)",
        },
      ],
      false,
    );
    assert.equal(validAlias.status, "matched");
    assert.equal(validAlias.abbr, "IEEE BigData");
  });

  it("does not collapse longer explicit IEEE acronyms into shorter CCF acronyms", () => {
    const result = matchCandidates(
      [
        {
          value: "ICRAI",
          field: "proceedingsTitle:abbr",
          kindHint: "conference",
          context: "Int. Conf. Robot. Autom. Ind., ICRAI",
        },
        {
          value: "Int. Conf. Robot. Autom. Ind., ICRAI",
          field: "proceedingsTitle",
          kindHint: "conference",
        },
      ],
      false,
    );
    assert.equal(result.status, "none");
  });

  it("does not mistake journal-name prefixes for journal abbreviations", () => {
    for (const value of ["AI Open", "AI Review"]) {
      assert.equal(findVenue(value, "journal"), undefined, value);
      assert.equal(findVenue(value), undefined, value);
    }

    const item = makeItem(
      {
        title: "A survey on generative recommendation: Data, model, and tasks",
        publicationTitle: "AI Open",
        journalAbbreviation: "AI Open",
        date: "2026-01-01",
        DOI: "10.1016/j.aiopen.2026.05.002",
        url: "https://www.sciencedirect.com/science/article/pii/S2666651026000100",
      },
      "journalArticle",
    );
    const resolved = resolveVenueCandidates(item);
    const result = matchCandidates(resolved.candidates, resolved.isPreprint);
    assert.equal(result.status, "none");
    assert.equal(result.abbr, undefined);
    assert.equal(result.venueText, "AI Open");

    assert.equal(findVenue("AI", "journal")?.fullName, "Artificial Intelligence");
    assert.equal(findVenue("Artificial Intelligence", "journal")?.rank, "A");
    assert.equal(findVenue("ICLR 2026 Oral", "conference")?.abbr, "ICLR");
  });

  it("does not match bare AI as the Artificial Intelligence journal outside journal context", () => {
    assert.equal(findVenue("AI", "conference"), undefined);
    assert.equal(findVenue("AI", "journal")?.abbr, "AI");

    const titleOnly = matchCandidates(
      [{ value: "AI", field: "title" }],
      false,
    );
    assert.equal(titleOnly.status, "none");

    const journalField = matchCandidates(
      [
        {
          value: "AI",
          field: "journalAbbreviation",
          kindHint: "journal",
        },
      ],
      false,
    );
    assert.equal(journalField.status, "matched");
    assert.equal(journalField.abbr, "AI");
  });

  it("searches manual selection candidates by abbreviation, full name, type, and category", () => {
    const acmMM = searchVenueOptions("ACM MM")[0]?.venue;
    assert.equal(acmMM?.abbr, "ACM MM");
    assert.equal(acmMM?.kind, "conference");

    const aiJournal = searchVenueOptions("artificial intelligence", {
      kind: "journal",
    })[0]?.venue;
    assert.equal(aiJournal?.abbr, "AI");
    assert.equal(aiJournal?.kind, "journal");

    const multimediaConference = searchVenueOptions(
      "",
      { kind: "conference", category: "计算机图形学与多媒体", rank: "A" },
      10,
    ).some((option) => option.venue.abbr === "ACM MM");
    assert.equal(multimediaConference, true);

    const chineseJournal = searchVenueOptions("电子学报", { kind: "journal" })[0]
      ?.venue;
    assert.equal(chineseJournal?.abbr, "电子学报");
    assert.equal(chineseJournal?.rank, "T1");

    const t1HighQualityJournal = searchVenueOptions(
      "",
      { kind: "journal", category: "计算领域高质量科技期刊", rank: "T1" },
      50,
    ).some((option) => option.venue.abbr === "电子学报");
    assert.equal(t1HighQualityJournal, true);

    assert.equal(venueToManualResult(acmMM!).source, "manual");
  });

  it("searches manual selection candidates with fuzzy field keywords", () => {
    const tosem = searchVenueOptions("softw methodol", { kind: "journal" })[0]
      ?.venue;
    assert.equal(tosem?.abbr, "TOSEM");
    assert.equal(
      searchVenueOptions("multimedia", { kind: "conference" })[0]?.venue.abbr,
      "ACM MM",
    );
    assert.equal(
      searchVenueOptions("Chinese Journal", { kind: "journal" })[0]?.venue.abbr,
      "Chinese Journal of Electronics",
    );
    assert.equal(searchVenueOptions("ACL")[0]?.venue.abbr, "ACL");

    const theoryOptions = searchVenueOptions("theory", { kind: "conference" }, 20);
    assert.equal(
      theoryOptions.some((option) => option.venue.category === "计算机科学理论"),
      true,
    );
  });

  it("returns no CCF candidates without title, abbreviation, or category evidence", () => {
    for (const query of [
      "Transactions on Machine Learning Research",
      "TMLR",
      "IACR Communications in Cryptology",
      "definitely-nonexistent-venue",
      "no-such-venue-xyz",
    ]) {
      assert.deepEqual(searchVenueOptions(query), [], query);
    }
  });

  testManualSelectorDialog({
    prefix: "ccf",
    open: openManualVenueSelector,
    missingQuery: "TMLR",
    broadQuery: "multimedia",
    exactQuery: "ACL",
    exactTitle: "Annual Meeting of the Association for Computational Linguistics",
    title: (venue) => venue.fullName,
    filterCount: 3,
  });

  it("parses the Zotero prefs state store once per session", () => {
    let getCalls = 0;
    const rawStore = JSON.stringify({
      version: 1,
      items: {
        "1:100": {
          itemKey: "1:100",
          status: "matched",
          source: "auto",
          rank: "A",
          abbr: "ACL",
          catalogVersion: getCatalogVersion(),
          matcherVersion: getMatcherVersion(),
          updatedAt: "2026-08-23T00:00:00.000Z",
        },
      },
    });

    const originalZotero = (globalThis as any).Zotero;
    (globalThis as any).Zotero = {
      Prefs: {
        get(key: string) {
          getCalls += 1;
          return key === STORE_KEY ? rawStore : undefined;
        },
        set() {},
      },
    };

    try {
      clearStorageMemoryCache();
      const item = { libraryID: 1, id: 100 } as Zotero.Item;
      assert.equal(getStoredState(item)?.abbr, "ACL");
      assert.equal(getStoredState(item)?.abbr, "ACL");
      assert.equal(getCalls, 2);
    } finally {
      clearStorageMemoryCache();
      (globalThis as any).Zotero = originalZotero;
    }
  });

  it("ignores stale automatic cache but keeps manual cache", () => {
    let getCalls = 0;
    let setCalls = 0;
    const rawStore = JSON.stringify({
      version: 1,
      items: {
        "1:101": {
          itemKey: "1:101",
          status: "none",
          source: "auto",
          venueText: "Old cached venue",
          catalogVersion: "old-catalog",
          matcherVersion: "old-matcher",
          updatedAt: "2026-08-23T00:00:00.000Z",
        },
        "1:102": {
          itemKey: "1:102",
          status: "matched",
          source: "manual",
          rank: "B",
          abbr: "NAACL",
          catalogVersion: "old-catalog",
          matcherVersion: "old-matcher",
          updatedAt: "2026-08-23T00:00:00.000Z",
        },
      },
    });

    const originalZotero = (globalThis as any).Zotero;
    (globalThis as any).Zotero = {
      Prefs: {
        get(key: string) {
          getCalls += 1;
          return key === STORE_KEY ? rawStore : undefined;
        },
        set() {
          setCalls += 1;
        },
      },
    };

    try {
      clearStorageMemoryCache();
      assert.equal(
        getStoredState({ libraryID: 1, id: 101 } as Zotero.Item),
        undefined,
      );

      const recomputed = getDisplayState(
        makeItem(
          { DOI: "10.18653/v1/2026.acl-long.293" },
          "conferencePaper",
          101,
        ),
      );
      assert.equal(recomputed.status, "matched");
      assert.equal(recomputed.abbr, "ACL");

      const manual = getStoredState({ libraryID: 1, id: 102 } as Zotero.Item);
      assert.equal(manual?.source, "manual");
      assert.equal(manual?.abbr, "NAACL");
      assert.equal(getCalls, 2);
      assert.equal(setCalls, 0);
    } finally {
      clearStorageMemoryCache();
      (globalThis as any).Zotero = originalZotero;
    }
  });

  it("computes display state for uncached items without saving prefs", () => {
    let getCalls = 0;
    let setCalls = 0;
    const originalZotero = (globalThis as any).Zotero;
    (globalThis as any).Zotero = {
      Prefs: {
        get(key: string) {
          getCalls += 1;
          return key === STORE_KEY ? "" : undefined;
        },
        set() {
          setCalls += 1;
        },
      },
    };

    try {
      clearStorageMemoryCache();
      const state = getDisplayState(
        makeItem({ DOI: "10.18653/v1/2026.acl-long.293" }, "conferencePaper", 101),
      );
      assert.equal(state.status, "matched");
      assert.equal(state.rank, "A");
      assert.equal(state.abbr, "ACL");
      assert.equal(getCalls, 2);
      assert.equal(setCalls, 0);
    } finally {
      clearStorageMemoryCache();
      (globalThis as any).Zotero = originalZotero;
    }
  });

  it("uses a cheap display path for uncached column values", () => {
    let getCalls = 0;
    let setCalls = 0;
    const originalZotero = (globalThis as any).Zotero;
    (globalThis as any).Zotero = {
      Prefs: {
        get(key: string) {
          getCalls += 1;
          return key === STORE_KEY ? "" : undefined;
        },
        set() {
          setCalls += 1;
        },
      },
    };

    try {
      clearStorageMemoryCache();
      const item = makeItem(
        { DOI: "10.18653/v1/2026.acl-long.293" },
        "conferencePaper",
        110,
      );
      const state = getDisplayState(item, { computeIfMissing: false });
      assert.equal(state.status, "unknown");
      assert.equal(state.matchMethod, "无有效缓存；未在列排序路径即时计算");
      assert.equal(getCalls, 2);
      assert.equal(setCalls, 0);
    } finally {
      clearStorageMemoryCache();
      (globalThis as any).Zotero = originalZotero;
    }
  });

  it("uses refreshed CCF cache on the cheap column path", async () => {
    let rawStore = "";
    const originalZotero = (globalThis as any).Zotero;
    (globalThis as any).Zotero = {
      Prefs: {
        get() {
          return rawStore;
        },
        set(_key: string, value: string) {
          rawStore = value;
        },
      },
    };

    try {
      clearStorageMemoryCache();
      const item = makeItem(
        { publicationTitle: "Information Processing & Management" },
        "journalArticle",
        113,
      );
      const result = await refreshItemsRank([item]);
      assert.equal(result.entries[0]?.result.status, "matched");

      clearStorageMemoryCache();
      const state = getDisplayState(item, { computeIfMissing: false });
      assert.equal(state.status, "matched");
      assert.equal(state.rank, "B");
      assert.equal(state.abbr, "IPM");
    } finally {
      clearStorageMemoryCache();
      (globalThis as any).Zotero = originalZotero;
    }
  });

  it("writes the current state version and re-computes legacy cache entries", async () => {
    // 升级场景回归：旧版插件写入的缓存没有 stateVersion（也没有 matchYear
    // 等新年份通道字段）。重算路径必须把这种条目视为需要重算，否则升级后
    // 列表一直读旧缓存（date 兜底年份），而诊断实时计算却是新结果。
    const legacyItem = makeItem({}, "conferencePaper", 121);
    const freshItem = makeItem({}, "conferencePaper", 122);
    const rawStore = JSON.stringify({
      version: 1,
      items: {
        "1:121": {
          itemKey: "1:121",
          status: "matched",
          source: "auto",
          rank: "A",
          abbr: "AAAI",
          catalogVersion: getCatalogVersion(),
          matcherVersion: getMatcherVersion(),
          inputFingerprint: getItemInputFingerprint(legacyItem),
          updatedAt: "2026-08-24T00:00:00.000Z",
          // 无 stateVersion —— 旧版插件写入的缓存。
        },
        "1:122": {
          itemKey: "1:122",
          status: "matched",
          source: "auto",
          rank: "A",
          abbr: "AAAI",
          stateVersion: ITEM_STATE_VERSION,
          catalogVersion: getCatalogVersion(),
          matcherVersion: getMatcherVersion(),
          inputFingerprint: getItemInputFingerprint(freshItem),
          updatedAt: "2026-08-24T00:00:00.000Z",
        },
      },
    });

    const originalZotero = (globalThis as any).Zotero;
    (globalThis as any).Zotero = {
      Prefs: {
        get() {
          return rawStore;
        },
        set() {},
      },
    };

    try {
      clearStorageMemoryCache();
      assert.equal(needsRankRecompute(legacyItem), true);
      assert.equal(needsRankRecompute(freshItem), false);

      // 新写入的缓存必须携带当前版本号，否则下次升级还会被误判为待迁移。
      let savedStore = "";
      (globalThis as any).Zotero = {
        Prefs: {
          get() {
            return "";
          },
          set(_key: string, value: string) {
            savedStore = value;
          },
        },
      };
      clearStorageMemoryCache();
      const item = makeItem(
        {
          publicationTitle: "Information Processing & Management",
          extra: "CCF Venue: IPM 2026",
        },
        "journalArticle",
        123,
      );
      await refreshItemsRank([item]);
      const saved = JSON.parse(savedStore).items["1:123"];
      assert.equal(saved.stateVersion, ITEM_STATE_VERSION);
      // 年份通道字段必须真实落盘，否则列显示退化为 date 兜底。
      assert.equal(saved.matchYear, "2026");
    } finally {
      clearStorageMemoryCache();
      (globalThis as any).Zotero = originalZotero;
    }
  });

  it("invalidates automatic cache when item venue inputs change", () => {
    const originalItem = makeItem({}, "conferencePaper", 111);
    const updatedItem = makeItem(
      { DOI: "10.18653/v1/2026.acl-long.293" },
      "conferencePaper",
      111,
    );
    const manualItem = makeItem(
      { DOI: "10.18653/v1/2026.acl-long.293" },
      "conferencePaper",
      112,
    );
    const rawStore = JSON.stringify({
      version: 1,
      items: {
        "1:111": {
          itemKey: "1:111",
          status: "unknown",
          source: "auto",
          catalogVersion: getCatalogVersion(),
          matcherVersion: getMatcherVersion(),
          inputFingerprint: getItemInputFingerprint(originalItem),
          updatedAt: "2026-08-24T00:00:00.000Z",
        },
        "1:112": {
          itemKey: "1:112",
          status: "matched",
          source: "manual",
          rank: "B",
          abbr: "NAACL",
          catalogVersion: getCatalogVersion(),
          matcherVersion: getMatcherVersion(),
          inputFingerprint: getItemInputFingerprint(originalItem),
          updatedAt: "2026-08-24T00:00:00.000Z",
        },
      },
    });

    const originalZotero = (globalThis as any).Zotero;
    (globalThis as any).Zotero = {
      Prefs: {
        get() {
          return rawStore;
        },
        set() {},
      },
    };

    try {
      clearStorageMemoryCache();
      assert.equal(getStoredState(updatedItem), undefined);
      assert.equal(getDisplayState(updatedItem).abbr, "ACL");
      assert.equal(getStoredState(manualItem)?.abbr, "NAACL");
    } finally {
      clearStorageMemoryCache();
      (globalThis as any).Zotero = originalZotero;
    }
  });

  it("formats CCF column data with stable sort keys and concise tooltips", () => {
    const a = unpackColumnData(
      formatColumnDataForState({
        itemKey: "1:1",
        status: "matched",
        source: "auto",
        rank: "A",
        abbr: "ACL",
        fullName: "Annual Meeting of the Association for Computational Linguistics",
        category: "人工智能",
        confidence: 1,
        matchedField: "identifier:acl-anthology",
        matchMethod: "ACL Anthology DOI/URL 线索 + 精确简称/别名匹配",
        updatedAt: "2026-08-24T12:00:00.000Z",
      }),
    );
    const none = unpackColumnData(
      formatColumnDataForState({
        itemKey: "1:2",
        status: "none",
        source: "auto",
        venueText: "Journal of Extremely Local Experiments",
        confidence: 0.5,
        matchedField: "publicationTitle",
        matchMethod: "有明确 venue，但未命中 CCF 目录",
        updatedAt: "2026-08-24T12:00:00.000Z",
      }),
    );
    const unknown = unpackColumnData(
      formatColumnDataForState({
        itemKey: "1:3",
        status: "unknown",
        source: "auto",
        confidence: 0,
        updatedAt: "2026-08-24T12:00:00.000Z",
      }),
    );

    assert.equal(a.display, "CCF A | ACL");
    assert.match(a.title, /2026 国际目录/);
    assert.match(a.title, /identifier:acl-anthology/);
    assert.equal(none.display, "CCF None | Journal of Extremely Local Experiments");
    assert.equal(unknown.display, "Unknown");
    assert.equal(a.sortKey < none.sortKey, true);
    assert.equal(none.sortKey < unknown.sortKey, true);
  });

  it("keeps CCF column reads cheap and uses the cache after refresh", async () => {
    let registeredColumn: any;
    let displayStyle = "classic";
    const originalZotero = (globalThis as any).Zotero;
    (globalThis as any).Zotero = {
      Prefs: {
        get(key: string) {
          return key.endsWith(".ccfDisplayStyle") ? displayStyle : "";
        },
        set() {},
      },
      ItemTreeManager: {
        async registerColumns(column: any) {
          registeredColumn = column;
        },
      },
    };

    try {
      clearStorageMemoryCache();
      await registerCCFColumn();
      const item = {
        ...makeItem(
          {
            proceedingsTitle:
              "Proceedings of the 2025 Conference on Empirical Methods in Natural Language Processing",
            conferenceName: "EMNLP 2025",
            DOI: "10.18653/v1/2025.emnlp-main.1171",
            url: "https://aclanthology.org/2025.emnlp-main.1171/",
          },
          "conferencePaper",
          401,
        ),
        isAttachment() {
          return false;
        },
        isNote() {
          return false;
        },
      } as unknown as Zotero.Item;

      const data = unpackColumnData(registeredColumn.dataProvider(item));
      assert.equal(getColumnDisplayState(item).status, "unknown");
      assert.equal(data.display, "Unknown");
      assert.match(data.title, /未在列排序路径即时计算/);

      await refreshItemsRank([item]);
      const refreshed = unpackColumnData(registeredColumn.dataProvider(item));
      // ACL Anthology DOI（2025.emnlp-main.1171）自带届次年份，随结果显示。
      assert.equal(refreshed.display, "CCF B | EMNLP 2025");
      displayStyle = "compact";
      assert.equal(unpackColumnData(registeredColumn.dataProvider(item)).display, "B|EMNLP 2025");
      displayStyle = "classic";
      assert.equal(unpackColumnData(registeredColumn.dataProvider(item)).display, "CCF B | EMNLP 2025");
    } finally {
      clearStorageMemoryCache();
      (globalThis as any).Zotero = originalZotero;
    }
  });

  it("protects manual matches and ignored items during batch refresh and before a pending save", async (t) => {
    const prefs = new Map<string, string>();
    const set = t.mock.fn((key: string, value: string) => prefs.set(key, value));
    const originalZotero = (globalThis as any).Zotero;
    (globalThis as any).Zotero = {
      Prefs: { get: (key: string) => prefs.get(key), set },
    };
    clearStorageMemoryCache();
    try {
      const manual = makeItem({ proceedingsTitle: "ACL" }, "conferencePaper", 210);
      const ignored = makeItem({ proceedingsTitle: "ACL" }, "conferencePaper", 211);
      const pending = makeItem({ proceedingsTitle: "ACL" }, "conferencePaper", 212);
      saveManualMatch(manual, { status: "matched", source: "manual", abbr: "EMNLP" });
      ignoreItems([ignored]);
      const writes = set.mock.callCount();
      const protectedResult = await refreshItemsRank([manual, ignored]);
      assert.equal(protectedResult.cancelled, false);
      assert.deepEqual(protectedResult.entries, []);
      assert.equal(set.mock.callCount(), writes);

      await refreshItemsRank([pending], {
        saveBatchSize: 50,
        onProgress: () => ignoreItems([pending]),
      });
      assert.equal(set.mock.callCount(), writes + 1);
      assert.equal(getStoredState(manual)?.abbr, "EMNLP");
      assert.equal(getStoredState(ignored)?.status, "ignored");
      assert.equal(getStoredState(pending)?.status, "ignored");

      await refreshItemsRank([manual, ignored], { preserveManual: false });
      assert.equal(getStoredState(manual)?.abbr, "ACL");
      assert.equal(getStoredState(ignored)?.source, "auto");
    } finally {
      clearStorageMemoryCache();
      (globalThis as any).Zotero = originalZotero;
    }
  });

  it("cancels batch refresh after saving completed entries", async () => {
    let cancelled = false;
    let rawStore = "";
    let setCalls = 0;
    const originalZotero = (globalThis as any).Zotero;
    (globalThis as any).Zotero = {
      Prefs: {
        get() {
          return rawStore;
        },
        set(_key: string, value: string) {
          setCalls += 1;
          rawStore = value;
        },
      },
    };

    try {
      clearStorageMemoryCache();
      const result = await refreshItemsRank(
        [
          makeItem({ proceedingsTitle: "ACL" }, "conferencePaper", 201),
          makeItem({ proceedingsTitle: "EMNLP" }, "conferencePaper", 202),
          makeItem({ proceedingsTitle: "COLING" }, "conferencePaper", 203),
        ],
        {
          saveBatchSize: 1,
          shouldCancel: () => cancelled,
          onProgress() {
            cancelled = true;
          },
        },
      );

      assert.equal(result.cancelled, true);
      assert.equal(result.processed, 1);
      assert.equal(result.entries[0]?.result.abbr, "ACL");
      assert.equal(setCalls, 1);

      clearStorageMemoryCache();
      assert.equal(
        getStoredState(makeItem({ proceedingsTitle: "ACL" }, "conferencePaper", 201))?.abbr,
        "ACL",
      );
      assert.equal(
        getStoredState(makeItem({ proceedingsTitle: "EMNLP" }, "conferencePaper", 202)),
        undefined,
      );
    } finally {
      clearStorageMemoryCache();
      (globalThis as any).Zotero = originalZotero;
    }
  });

  it("filters cached CCF None and uncached Unknown items without computing matches", async () => {
    let cancelled = false;
    let progressCalls = 0;
    const originalZotero = (globalThis as any).Zotero;
    (globalThis as any).Zotero = {
      Prefs: {
        get() {
          return "";
        },
        set() {
          throw new Error("filtering should not save prefs");
        },
      },
    };

    try {
      clearStorageMemoryCache();
      const result = await filterItemsByDisplayStatus(
        [
          makeItem({ proceedingsTitle: "ACL" }, "conferencePaper", 301),
          makeItem(
            { publicationTitle: "Journal of Extremely Local Experiments" },
            "journalArticle",
            302,
          ),
          makeItem({}, "conferencePaper", 303),
          makeItem({ proceedingsTitle: "EMNLP" }, "conferencePaper", 304),
        ],
        ["unknown", "none"],
        {
          shouldCancel: () => cancelled,
          onProgress(done) {
            progressCalls += 1;
            if (done === 3) cancelled = true;
          },
        },
      );

      assert.equal(result.cancelled, true);
      assert.equal(result.processed, 3);
      assert.deepEqual(
        result.items.map((item) => item.id),
        [301, 302, 303],
      );
      assert.equal(progressCalls, 3);
    } finally {
      clearStorageMemoryCache();
      (globalThis as any).Zotero = originalZotero;
    }
  });

  it("aligns filterItemsByDisplayStatus with column badges for stale-catalog matched items", async () => {
    const staleMatchedItem = makeItem(
      { proceedingsTitle: "ACL 2026" },
      "conferencePaper",
      311,
    );
    const staleNoneItem = makeItem(
      { publicationTitle: "Journal of Extremely Local Experiments" },
      "journalArticle",
      312,
    );
    const uncachedItem = makeItem(
      { proceedingsTitle: "EMNLP 2025" },
      "conferencePaper",
      313,
    );
    const editedItem = makeItem(
      { proceedingsTitle: "NeurIPS 2025" },
      "conferencePaper",
      314,
    );

    const rawStore = JSON.stringify({
      version: 1,
      items: {
        "1:311": {
          itemKey: "1:311",
          status: "matched",
          source: "auto",
          rank: "A",
          abbr: "ACL",
          inputFingerprint: getItemInputFingerprint(staleMatchedItem),
          stateVersion: ITEM_STATE_VERSION,
          catalogVersion: "CCF-2026-v7-pdf-audited+old",
          matcherVersion: getMatcherVersion(),
          updatedAt: "2026-11-16T00:00:00.000Z",
        },
        "1:312": {
          itemKey: "1:312",
          status: "none",
          source: "auto",
          venueText: "Journal of Extremely Local Experiments",
          inputFingerprint: getItemInputFingerprint(staleNoneItem),
          stateVersion: ITEM_STATE_VERSION,
          catalogVersion: "CCF-2026-v7-pdf-audited+old",
          matcherVersion: getMatcherVersion(),
          updatedAt: "2026-11-16T00:00:00.000Z",
        },
        "1:314": {
          itemKey: "1:314",
          status: "matched",
          source: "auto",
          rank: "B",
          abbr: "EMNLP",
          inputFingerprint: getItemInputFingerprint(
            makeItem({ proceedingsTitle: "EMNLP 2025" }, "conferencePaper", 314),
          ),
          stateVersion: ITEM_STATE_VERSION,
          catalogVersion: getCatalogVersion(),
          matcherVersion: getMatcherVersion(),
          updatedAt: "2026-11-16T00:00:00.000Z",
        },
      },
    });

    const originalZotero = (globalThis as any).Zotero;
    (globalThis as any).Zotero = {
      Prefs: {
        get: () => rawStore,
        set() {
          throw new Error("filtering should not save prefs");
        },
      },
    };

    try {
      clearStorageMemoryCache();
      assert.equal(getColumnDisplayState(staleMatchedItem).status, "matched");
      assert.equal(getColumnDisplayState(staleNoneItem).status, "none");

      const result = await filterItemsByDisplayStatus(
        [staleMatchedItem, staleNoneItem, uncachedItem, editedItem],
        ["unknown", "none"],
      );

      assert.equal(result.cancelled, false);
      assert.deepEqual(
        result.items.map((item) => item.id),
        [312, 313, 314],
      );
    } finally {
      clearStorageMemoryCache();
      (globalThis as any).Zotero = originalZotero;
    }
  });

  function mockDiagnosticPrefs(t: TestContext) {
    const originalZotero = (globalThis as any).Zotero;
    const prefs = new Map<string, string>();
    const set = t.mock.fn((key: string, value: string) => prefs.set(key, value));
    (globalThis as any).Zotero = { Prefs: { get: (key: string) => prefs.get(key), set } };
    clearStorageMemoryCache();
    t.after(() => {
      clearStorageMemoryCache();
      (globalThis as any).Zotero = originalZotero;
    });
    return set;
  }

  it("renders diagnostics without writing Zotero metadata", (t) => {
    const set = mockDiagnosticPrefs(t);
    const output = formatItemDiagnostics(
      makeItem({
        DOI: "10.18653/v1/2026.acl-long.293",
        title:
          "What's Left Unsaid? Detecting and Correcting Misleading Omissions in Multimodal News Previews",
      }),
    );

    assert.match(output, /CCF 识别诊断/);
    assert.match(output, /identifier:acl-anthology/);
    assert.match(output, /结果：CCF A \| ACL/);
    assert.match(output, /命中字段：identifier:acl-anthology/);
    assert.match(output, /匹配规则：ACL Anthology DOI\/URL 线索/);
    assert.match(output, /候选 venue/);
    assert.match(output, /当前缓存状态：无缓存/);
    assert.match(output, /当前列显示：Unknown（unknown，来源 auto，目录版本 /);
    assert.match(output, /当前列显示与即时重算结果不一致/);
    assert.equal(set.mock.callCount(), 0);
  });

  it("renders diagnostics for CCF high-quality Chinese journal matches", (t) => {
    mockDiagnosticPrefs(t);
    const output = formatItemDiagnostics(
      makeItem({ publicationTitle: "电子学报" }, "journalArticle"),
    );

    assert.match(output, /结果：CCF T1 \| 电子学报/);
    assert.match(output, /命中字段：publicationTitle/);
    assert.match(output, /匹配规则：publicationTitle 字段/);
    assert.match(output, /2025 计算领域高质量科技期刊目录/);
  });

  it("accurately matches all forms of NeurIPS and avoids false positive TOIS classification", () => {
    const directNeuripsCases = [
      "Advances in Neural Information Processing Systems",
      "Advances in Neural Information Processing Systems 36",
      "Advances in Neural Information Processing Systems 35 (NeurIPS 2022)",
      "Adv Neural Inf Process Syst",
      "Adv. Neural Inf. Process. Syst.",
      "Neural Information Processing Systems",
      "NIPS",
      "NIPS 2017",
      "NeurIPS 2023",
      "Proceedings of the 35th International Conference on Neural Information Processing Systems",
      "35th Conference on Neural Information Processing Systems",
    ];

    for (const input of directNeuripsCases) {
      const match = findVenue(input);
      assert.equal(
        match?.abbr,
        "NeurIPS",
        `Expected ${input} to match NeurIPS, got ${match?.abbr}`,
      );
      assert.equal(match?.rank, "A");
    }

    // Critical test: When itemType is journalArticle (common across crawlers like Google Scholar/CrossRef),
    // NeurIPS proceedings must NOT be misclassified as TOIS!
    const journalNeuripsItem = makeItem(
      { publicationTitle: "Advances in Neural Information Processing Systems 35" },
      "journalArticle",
    );
    const resolved = resolveVenueCandidates(journalNeuripsItem);
    const candidateResult = matchCandidates(resolved.candidates, resolved.isPreprint);
    assert.equal(
      candidateResult.abbr,
      "NeurIPS",
      `Expected journalArticle NeurIPS to match NeurIPS, got ${candidateResult.abbr}`,
    );
    assert.equal(candidateResult.rank, "A");

    // True TOIS papers must still match TOIS
    const trueToisCases = [
      "ACM Transactions on Information Systems",
      "ACM Trans. Inf. Syst.",
      "TOIS",
    ];
    for (const input of trueToisCases) {
      const match = findVenue(input, "journal");
      assert.equal(match?.abbr, "TOIS", `Expected ${input} to match TOIS, got ${match?.abbr}`);
      assert.equal(match?.rank, "A");
    }

    // Other high-profile conference proceedings and journals
    const extraCases: Array<[string, string]> = [
      ["Proceedings of the VLDB Endowment", "VLDB"],
      ["PVLDB", "VLDB"],
      ["Proceedings of Machine Learning Research", "ICML"],
      ["PMLR", "ICML"],
      ["Proceedings of the ACM on Interactive, Mobile, Wearable and Ubiquitous Technologies", "UbiComp"],
      ["IMWUT", "UbiComp"],
      ["The Web Conference", "WWW"],
      ["ACM SIGKDD International Conference on Knowledge Discovery and Data Mining", "SIGKDD"],
      ["IEEE Symposium on Security and Privacy", "S&P"],
      ["IEEE/ACM International Conference on Software Engineering", "ICSE"],
    ];

    for (const [input, expectedAbbr] of extraCases) {
      const match = findVenue(input);
      assert.equal(
        match?.abbr,
        expectedAbbr,
        `Expected ${input} to match ${expectedAbbr}, got ${match?.abbr}`,
      );
      assert.equal(match?.rank, "A");
    }
  });

  it("renders the current CCF manual assignment beside a fresh automatic result", (t) => {
    const set = mockDiagnosticPrefs(t);
    const item = makeItem({ proceedingsTitle: "ICML" });
    const venue = searchVenueOptions("ACL")[0].venue;
    saveManualMatch(item, venueToManualResult(venue));
    const writes = set.mock.callCount();
    const output = formatItemDiagnostics(item);
    assert.match(output, /当前缓存状态：CCF A \| ACL（matched，来源 manual，目录版本 /);
    assert.match(output, /当前列显示：CCF A \| ACL/);
    assert.match(output, /即时重算（来源 auto，目录版本 /);
    assert.match(output, /结果：CCF A \| ICML/);
    assert.match(output, /当前列显示与即时重算结果不一致/);
    assert.equal(set.mock.callCount(), writes);
  });
});
