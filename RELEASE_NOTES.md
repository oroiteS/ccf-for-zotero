# Release Notes

## v0.2.27

本次更新汇总了自 v0.2.22 以来的改动，移植上游 `352bb15`、`39832dd` 和 `3354ea4` 的改进，保留 Zotero 10/11 支持、更新渠道与离线目录。

### 刊会简称和年份

- 缩短 IJMLC 和 ICTIR 的列表标签，悬停可查看原名。部分目录外会议也会采用与全称相符的括号简称。
- 修复 ICTIR 缺少括号简称时被误判为 SIGIR 主会的问题。
- 识别 Springer 的 ECML-PKDD Research Track 论文集名称。已核对的 2026 年研究论文集按会议届次显示和排序，保留 Zotero 原始日期。

### CCF 列显示

- 非主会论文默认显示灰色类型标签，如 `Workshop|CVPR 2026`、`Findings|EMNLP 2026` 和 `Short|ACL 2026`。悬停可查看主会等级、个人参考等级和目录说明。
- 按等级升序时，非主会论文默认排在正式评级之后。自定义模式仍可按个人参考等级排序。
- CCF 列保留会议名和年份，空间不足时使用省略号。已有列宽、显示偏好和匹配缓存继续生效。

### 识别与缓存

- 修复 TMLR 误配 JMLR、期刊标题末尾的 ACL 被误认作会议、FSE 等重名简称无法消歧的问题。
- CAS 校验 ISSN 校验位，支持 TPAMI、TKDE 等常用简称。同名候选显示「待确认」，ISSN 与刊名冲突时提示核对。
- 分片缓存按代写入并校验完整性。读取兼容旧缓存，写入失败保留上次完整结果。普通刷新和清理自动缓存保留手动与忽略记录。

### 设置与后台任务

- 保留手动设置和忽略记录。启用自动识别时，可见条目的旧缓存会在后台更新，无需重新初始化文献库。
- 新增自动识别和启动预热开关、实时缓存统计、自动缓存清理与合并刷新菜单。
- 手动选择器支持搜索防抖和分区筛选。诊断展示缓存、当前列和即时重算结果。
- 新增匹配索引和有界缓存，统一批量任务互斥，保留多窗口和资料库标签页刷新。

## v0.2.22

- 支持 Zotero 11.x，保留 Zotero 10 支持。已安装旧版的用户可直接安装新版 XPI，沿用原有设置和分级缓存。
- 右键和工具菜单读取所在窗口的选中条目。更新分级后，同步刷新各窗口已加载的资料库标签页。
- 同时选中多个分类时，按当前合并列表初始化。后台预热在资料库就绪后启动。
- 更新主脚本与 CAS 离线目录的加载方式，适配 Zotero 11 的脚本加载限制。

## v0.2.21

- 新增目录外会议 COLM（Conference on Language Modeling）。从 OpenReview 导入的 `Second Conference on Language Modeling` 在简洁模式下显示为 `None|COLM 2025`，经典模式下显示为 `CCF None | COLM 2025`。诊断保留导入时的会议全称。
- 保留 arXiv 链接的条目也可通过 Extra 中单独一行 `COLM 2025` 或 `CCF Venue: COLM 2025` 识别会议和届次。

## v0.2.20

### 修复

- 当会议录字段已识别出会议但缺少届次年份时，CCF 徽章和识别诊断现在会从 Extra 中精确匹配同一会议的独立行补取年份。例如，加有 arXiv 标记的 RecSys 论文写有 `RecSys 2026` 时，会显示 `CCF B | RecSys 2026`。
- 升级匹配器版本，自动重新计算旧的识别缓存。

## v0.2.19

### 更新与修复

- **同步 CCF 第七版（2026）目录更名与拼写修正**：
  - 补齐 4 个官方更名后的新全称并保留原名称为别名：`TON`（`IEEE Transactions on Networking`）、`VR`（`IEEE Conference on Virtual Reality and 3D User Interfaces`）、`TASLP`（`IEEE Transactions on Audio, Speech and Language Processing`）、`WWW`（`The Web Conference`），同步更新 `ccfVenueAugmentations` 键与 ISO-4 缩写。
  - 修复连字符/斜杠差异导致的漏匹配：`TCBB` 补齐 `IEEE/ACM Transactions on Computational Biology and Bioinformatics` 与更名后的 `IEEE Transactions on Computational Biology and Bioinformatics`（保留历史 `IEEE-ACM` 写法）；`CSCW` 补齐 `ACM Conference on Computer-Supported Cooperative Work and Social Computing`。
  - 修正 `ICSOC` 简称（由 `CSOC` 改为 `ICSOC`），补充带连字符全称 `International Conference on Service-Oriented Computing`，并移除裸别名 `CSOC`，避免与独立的 Computer Science On-line Conference（`CSOC`）误匹配。
  - 修正目录中 15 处 PDF 提取造成的空格/大小写拼写问题（含 `NAACL`、`OOPSLA`、`RTAS`、`LCTES`、`SANER`、`VMCAI`、`EDBT`、`CIDR`、`I3D`、`ICASSP`、`ICME`、`UAI`、`RECOMB`、`CC` 及 `TOMM`），保持原有 682 条国际目录与 68 条中文高质量期刊（共 750 条）完整覆盖。
- **修复 `Proceedings of the IEEE` 识别失效**：在剥离会议论文集样板前缀 `Proceedings of (the)` 前增加窄范围期刊精确全称匹配，确保 `Proceedings of the IEEE` 正确识别为 CCF-A（`Proc. IEEE`），同时裸 `IEEE` 保持不误匹配。
- **升级目录版本号并平滑迁移旧缓存**：目录版本更新为 `CCF-2026-v7-pdf-audited-r2`。列渲染在目录/匹配器版本升级后先平滑保留旧缓存展示（不再瞬间把全库抹为 `Unknown`），同时自动将可见的旧版本与未缓存普通条目排入防抖后台队列异步迁移并刷新视图；手动标注条目不受影响。

### 校验

- 自动化测试：229 项全部通过（新增更名期刊/会议、连字符/斜杠变体、`Proceedings of the IEEE` 正反例、`ICSOC`/`CSOC` 正反例，以及目录升级平滑展示、列按需后台迁移、并发提交保护、被动定时器与过滤状态对齐回归测试）。
- TypeScript 类型检查及 Zotero 插件构建通过（版本 `0.2.19`）。

## v0.2.18

### 新增

- **CCF 列年份优先排序**：在插件设置的「CCF 排序模式」中切换为年份优先，再点击文献列表的 CCF 列，即可按年份从新到旧、同年按 A → B → C → T1 → T2 → T3 → preprint → None → Unknown 排序；默认仍为原有的等级优先模式，无需增加新列。
- 年份与 CCF 徽章使用相同的来源和兜底规则。缺少可靠年份的条目在正常方向下排在已有年份之后；已匹配 CCF 等级的 arXiv 条目按匹配等级排序。再次点击列标题会同时反转年份和等级顺序。
- 切换排序模式或插件缓存更新时，对正在按 CCF 列排序的窗口刷新排序；后台频繁更新会合并处理。

### 开发与验证

- CI、Release 和项目检查命令改用 pnpm，并在项目中固定 pnpm 版本；安装时跳过依赖的生命周期脚本。
- 自动化测试 205 项通过，TypeScript 类型检查及插件构建通过。尚未在 Zotero 中对本次排序功能进行实际界面验证。

## v0.2.16

### 新增

- **CCF 列显示格式可选**：在插件设置的「显示设置」中选择经典格式（`CCF A | AAAI 2027`）或简洁格式（`A|AAAI 2027`、`arXiv 2027`）；默认沿用经典格式，切换后无需重新识别。设置使用单选按钮，方便直接选择。
- **菜单随识别项目调整**：设置中取消勾选 CCF 或 CAS 后，对应的右键和工具子菜单不再显示；重新勾选即可恢复。选择会保存，并用于初始化。仅调整菜单及初始化选择，不删除已有数据，也不关闭后台识别或文献列表中的对应列。
- **预印本年份**：仅显示 arXiv 的条目可显示 Date 字段中的年份；已匹配会议的预印本不会将提交年份误当作会议届次。

### 校验

- 自动化测试：194 项通过，覆盖显示格式、设置保存和菜单联动。
- TypeScript 类型检查及 Zotero 插件构建通过。
- 用户已在 Zotero 实际界面确认 CAS 菜单随设置隐藏。

## v0.2.15

### 修复

- 修复 `AI Open` 等期刊名因开头包含 `AI` 而被误判为 CCF A 期刊 Artificial Intelligence 的问题。期刊不再仅凭名称开头的简称匹配，精确简称、全称及受限模糊匹配仍然可用；会议简称匹配不受影响。
- 更新匹配器版本，使旧的自动识别缓存失效并重新计算，手动设置不受影响。

### 校验

- 测试：185 项通过，包含 AI Open 条目及会议、期刊匹配回归测试。
- 插件构建通过。

## v0.2.14

这是一个手动标注体验版本：Extra 里不再必须写 `CCF Venue:` 前缀，直接写一行会议名（如 `AAAI`、`NAACL 2025`）即可；同时修复 ACL Anthology DOI 自带届次年份被丢弃的问题——很多 NLP 论文条目现在什么都不用写就能正确显示年份。

### 新增

- **Extra 裸行 venue 标注**：不带前缀直接在 Extra 写一行会议/期刊名（如 `AAAI`、`NAACL 2025`）即可参与识别，行尾年份照常生效。为避免把页数说明、链接、投稿备注等普通文本误识别成 venue，裸行仅在**精确命中目录**（与简称/别名/全称完全一致，置信度 ≥ 0.96）时生效：`AAAI` 会命中，`ICLR submission` 这类近似文本被正确拒绝。含 `arXiv:`、`DOI:`、`Comments:`、URL、`ISSN` 等已知前缀的行不参与裸行识别。
- **`CCF: AAAI` 简写前缀**：venue 标注行除 `CCF Venue:` 外，也接受 `CCF:` 单独作前缀（如 `CCF: AAAI 2026`）。

### 修复

- **ACL Anthology DOI 年份不再丢失**：`10.18653/v1/2025.naacl-long.392` 这类 DOI/URL 中的届次年份此前在解析时被丢弃——当 proceedings 长名先模糊命中（候选不携带年份）、条目又带 arXiv 信号（Date 被判定为提交日不可兜底）时，徽章只显示会议简称不带年份。现在 DOI 年份作为条目级结构化信号合并，无论哪个候选命中都生效。
- **年份优先级明确**：Extra 手动标注年份 > ACL Anthology DOI 年份 > 命中文本自带年份，手动标注始终最权威。

### 文档

- README 新增「手动补充会议/期刊信息（Extra 标注）」一节：写明推荐格式、支持的行前缀、裸行规则、自动年份来源与优先级，以及前缀拼写必须完整（`CCF venud:` 这类拼错的行会被整行忽略）。

### 效果

- arXiv 收录且带 ACL Anthology DOI 的条目（如 DOI `10.18653/v1/2025.naacl-long.392`）无需任何手动标注，直接显示 `CCF B | NAACL 2025`。
- 目录外会议/快速标注场景：在 Extra 写一行 `会议名 [届次年份]` 即可，无需记前缀格式。

### 校验

- 测试：184 tests passed（新增裸行通道 6 个用例、ACL Anthology 年份通道 4 个用例，更新 1 个受年份增强影响的既有断言）。

## v0.2.13

这是一个年份显示版本：CCF 列徽章与识别诊断现在会显示 venue 年份（如 `CCF A | AAAI 2026`），并修复了升级插件后「列表显示旧结果、诊断却是新结果」的缓存不一致问题。

### 新增

- **列徽章显示 venue 年份**：CCF 徽章按 `CCF 等级 | venue 年份` 展示（如 `CCF A | AAAI 2026`）；排序键不受年份影响，默认列宽调宽以容纳年份。CAS 列保持原样。
- **年份依据优先级（插件不做任何猜测）**：① Extra 的 venue 标注行中显式写出的年份（如 `CCF Venue: AAAI 2027`，也支持 `ICML 2026` 这类自带年份的 venue 文本，通用文本解析而非逐会议规则）→ ② 条目 Date 字段兜底（对期刊等 date 即出版年的条目可靠）→ ③ 都没有则不显示年份。
- **preprint 条目不使用提交年份**：arXiv 等预印本条目的 Date 是提交日期，与录取届次必然无关（如 2026 年上传、2027 年中稿），此类条目的 Date 不参与年份兜底，只认 Extra 显式标注，宁缺毋错。
- **诊断输出年份来源**：`CCF 识别诊断` 新增 `显示年份：<年份>（来源：venue 标注年份 / 条目 Date 字段）` 行，并在读取字段清单中加入 `date`，preprint 条目未标注年份时会给出补充标注的建议文案。

### 修复

- **缓存落盘字段透传**：修复 `saveMatchResults` 逐字段白名单拷贝导致 `matchYear`/`preprintSignal` 等新字段从未写入持久缓存的问题——该问题会使列表徽章一直使用旧的 date 兜底年份，而诊断（实时计算）却显示正确结果，两条路径互相矛盾。
- **缓存 schema 版本迁移**：缓存状态新增 `stateVersion`；启动预热与失效重算会把旧版本缓存视为需要重算并自动迁移，插件升级后不再出现列表停留在旧显示、诊断却是新结果的不一致。手动指定/忽略的条目不被自动重算覆盖。
- **标注年份独立于命中候选**：Extra venue 行中的年份作为条目级信号生效，不再依赖「哪个候选恰好命中」（修复 journalArticle 的 publicationTitle 候选先命中时标注年份丢失的问题）。

### 效果

- 期刊、正式会议论文条目自动显示出版年份；预印本中稿条目在 Extra 补一行 `CCF Venue: 会议 届次年份` 即可正确显示届次年份。
- 升级安装后可见条目的缓存自动迁移，列表与诊断结果恢复并保持一致，无需手动刷新。

### 校验

- 测试：174 tests passed（新增年份通道、preprint 提交年抑制、落盘往返、旧缓存迁移、跨候选年份生效等 15 个用例）。

## v0.2.12

这是一个无简称期刊显示修复版本：修复目录中没有官方简称的期刊（如 Neural Networks、Neural Computation）虽然已正确识别为 CCF B，但列表徽章却显示 `Unknown` 的问题。

### 修复

- **列徽章不再因缺简称误显示 Unknown**：CCF 国际目录里不少期刊没有官方简称（`abbr` 为空）。此前列渲染要求 `rank && abbr` 同时非空才显示等级，导致这类条目即使识别命中（置信度 100%）或已手动指定 venue，徽章也一直显示红色 `Unknown`——而「CCF 识别诊断」的实时计算却报告 `CCF B`，两条路径结果互相矛盾。现在显示名按 `简称 → 全称 → 来源文本` 依次回退，`Neural Networks` 等期刊正确显示为 `CCF B | Neural Networks`。
- **诊断输出同步修复**：`CCF 识别诊断` 不再出现 `结果：CCF B | `（竖线后为空）的情况，回退展示全称。
- **手动指定缓存修复**：右键手动指定无简称期刊时，写入缓存的 `venueText` 不再是空串（此前直接取 `venue.abbr`），改为回退全称。

### 效果

- 无简称期刊（Neural Networks、Neural Computation 等）的徽章从现有缓存直接恢复正确显示，**无需重新识别、无需手动刷新、无需重启**。
- 识别诊断、列表徽章、手动指定三条路径的结果恢复一致。

### 校验

- 测试：159 tests passed（新增无简称期刊列显示、遗留手动缓存兼容、诊断输出回归等 7 个用例）。
- 类型检查与构建：通过。

## v0.2.11

这是一个自动识别与显示修复版本：彻底修复新保存条目一直显示 `Unknown`、必须重启 Zotero 才能恢复，以及手动刷新后进度窗口报告了正确结果但列表仍显示 `Unknown` 的问题。

### 修复

- **接通 Zotero 条目通知**：`zotero-plugin-scaffold` 生成的 bootstrap 只转发启动/窗口钩子，并不会把插件的通知回调注册进 `Zotero.Notifier`。因此 v0.2.9 引入的「add 通知进入自动重算队列」从未被触发过——Connector 保存、同步、其它插件写入条目时插件收不到任何通知，新条目缓存永远无人补算，直到重启被后台预热偶然修复。现在插件会在启动时自行注册 item 通知观察者（幂等、可注销、不依赖 scaffold 版本），新增/修改条目后约 2 秒自动补算 CCF/CAS 缓存并刷新对应行。
- **清除 ItemTree 行数据缓存**：条目列表的行显示数据（包括自定义列的返回值）被 Zotero 缓存在 `itemsView._rowCache` 中，只有 Zotero 自己收到条目修改通知时才会清除。插件更新私有缓存不产生条目修改，因此此前 `invalidateRow`/整树 `invalidate` 重绘时读到的仍是旧数据——这就是「刷新结果是 1 个 Preprint、显示还是 Unknown」的原因。现在刷新任何行之前都会先清除对应条目的行数据缓存（Zotero 10 调用公开的 `invalidateRowCache`，旧版本退化为手动清理），随后重绘才会重新执行列数据回调并读到新缓存。
- **整树刷新兜底**：定向行失效失败（如目标行不在当前视图、行 API 不可用）时，退化为整树轻量失效并先行清空行缓存，不再直接放弃刷新。

### 效果

- 从 Connector/同步保存任何论文（arXiv、会议、期刊）后，徽章约 2 秒后自动出现，无需重启 Zotero、无需手动设置。
- 右键 `刷新所选条目`、`只刷新 Unknown / CCF None` 等操作完成后列表立即更新。

### 校验

- 测试：152 tests passed（新增通知接线端到端、行缓存清理、Zotero 7 手动清缓存兼容、整树兜底清缓存等用例）。
- 类型检查与构建：通过。

## v0.2.10

这是一个手动设置持久化增强版本：右键手动设置的 venue 现在会自动写入条目 Extra 字段，成为条目元数据的一部分，不再依赖可能丢失的插件私有缓存。

### 主要变更

- 右键 `搜索会议/期刊并设置...` 选择 venue 后，插件会自动在条目 Extra 末尾写入/更新一行 `CCF Venue: <简称>`（幂等更新，重复设置不会产生重复行）。这样即使私有缓存丢失（插件卸载重装、清空缓存、更换设备），识别器也会从该行重新命中相同结果，诊断的实时计算也能直接看到该线索。
- 右键 `恢复自动匹配` 时会同步清除条目 Extra 中的 `CCF Venue:` 行，避免恢复后又被持久化线索命中。
- `清除缓存并重新识别` 不清除该行：Extra 中的线索属于条目数据，重新识别会从它恢复相同结果。
- CAS 手动设置暂不写入 Extra，行为保持不变。

### 说明

- 之前版本的手动设置只存在插件私有缓存中，插件卸载重装（Zotero 会清除插件偏好）或清空缓存后会回到条目元数据推导的结果（如 arXiv 条目回到 `Preprint | arXiv`）。升级本版后，请对之前手动设置过的条目重新右键设置一次，让其写入 Extra，之后不再丢失。

### 校验

- 测试：144 tests passed（新增 Extra 写入幂等性、识别器回读、恢复清理等用例）。
- 类型检查与构建：通过。

## v0.2.9

这是一个新条目识别热修版本，修复通过 Connector/导入新添加的条目在列表中一直显示 `Unknown`、必须重启 Zotero 才能正常显示的问题。

### 修复

- 新条目触发的是 Zotero 的 `add` 通知，而此前只有 `modify` 通知会进入自动重算队列：新条目没有缓存，列热路径只读缓存，因此一直显示 `Unknown`，直到重启 Zotero 触发新一轮后台预热才补齐。
- 现在 `add` 通知也会把新条目送进 2 秒防抖后台重算队列，添加论文约 2 秒后徽章自动出现；批量导入会聚合为一次重算任务，超过 20 条时显示可取消的进度窗口。
- 附件、笔记等非普通条目仍被过滤；重算只写插件私有缓存，不修改条目，不会触发循环。

### 校验

- 测试：139 tests passed。
- 类型检查与构建：通过。

## v0.2.8

这是一个识别准确率与缓存自愈优化版本，重点解决 arXiv/预印本条目和 OpenReview 页眉式 venue 文本的识别问题，以及条目被修改后徽章停留在 Unknown 的问题。

### 主要变更

- 识别 OpenReview/论文页眉式 venue 前缀：`Published as a conference paper at ICLR 2023`、`Accepted as a conference paper at ACM MM 2023`、`Published in ...` 等写法现在会剥离样板前缀后命中目录。`Under review as a conference paper at ...` 仍视为未发表，不会误判。
- 新增 arXiv Comments 接收声明识别：Zotero 从 arXiv 抓取条目时会把页面 Comments 字段存进 Extra（如 `Comments: Accepted as ICLR 2026 Oral`），现在会自动提取其中的会议/期刊名称并给出分级。`Under review`、`Submitted`、纯页数图表等描述不会产生候选，识别失败仍回退 `Preprint | arXiv`。
- 新增失效缓存自动重算队列：条目被修改（用户编辑、同步、其它插件触碰）后，列表徽章此前会停留在 `Unknown` 直到手动刷新；现在失效条目进入 2 秒防抖后台队列自动重算并刷新对应行。≤20 条静默处理，更多条目显示可取消的进度窗口；初始化运行时自动让路。重算只写插件私有缓存，不修改条目，不会触发循环。
- matcher 版本升级至 0.1.18。目录版本未变，升级后会平滑保留既有缓存结果；无缓存或失效条目由后台重算队列与刷新/初始化任务补齐。

### 校验

- 测试：139 tests passed（新增 Comments 接收声明、页眉式前缀、失效重算队列、ICLR 跨类型回归防护等用例）。
- 类型检查与构建：通过。

## v0.2.5

这是一次首次使用流程和批量任务生命周期优化版本，继续保持 CCF/CAS 离线识别与插件私有缓存边界。

### 主要变更

- 新增 Zotero 10 `CCF/CAS 分级助手` Preference Pane：用户从 `编辑` -> `设置` 进入，不再自动弹出不稳定的独立初始化窗口。
- 设置页支持当前集合、我的文库全部文献和当前选中的文献三种范围，可只识别 CCF、只识别 CAS 或同时识别，也支持增量识别和强制重新识别自动结果。
- 设置页显示总体/阶段进度、当前条目、CCF/CAS 结果统计和取消按钮；取消后已保存批次保留，不覆盖手动设置和忽略状态。
- Tools/工具和条目右键菜单新增 `打开 CCF/CAS 设置`、`取消初始化`；关闭设置页只停止页面轮询，不会取消后台任务。
- 后台准备记录当前 library/collection/view 身份；切换 collection 后旧任务停止，不再对新列表执行旧任务的重绘。
- CCF/CAS 批量处理期间按约 750ms 节流行级列表重绘；完成时只尝试重绘已处理条目的可见行，不再做整表刷新或全量 item refresh。
- `只刷新 Unknown / CCF None` 和 `CAS：只刷新 Unknown / CAS None` 的筛选阶段改为只读有效缓存，缺缓存条目按 `Unknown` 进入刷新队列，避免筛选时同步跑完整 matcher。
- 设置页恢复“仅刷新待确认结果”模式；它处理无缓存、自动 `Unknown`、CCF `None` 和 CAS 未收录结果，但跳过手动结果、忽略状态和 CAS `N/A`。
- 移除设置页内部重复的 `CCF/CAS 分级助手` 标题，并将设置样式限制在插件面板根节点，避免影响其他插件的设置页。
- 新增 CCF/CAS 双徽章插件图标，并在 manifest 注册 48px 和 96px 资源。
- 修复工具菜单和条目右键菜单的 `CCF/CAS 分级助手` 入口缺少插件图标的问题。
- 修复初始化进度区长详情文本挤压阶段名称、导致中文文字逐字竖排的问题；阶段名称现在保持单行，详情过长时使用省略号。
- 普通刷新、后台准备和初始化任务互斥，避免多个任务同时写缓存或争抢进度窗口。

### 校验

- `npm test`：127 tests passed。
- `npm run check`：通过。
- `npm run audit:cas-catalog`：通过；仍会输出第三方 CAS 快照中的重复规范化标题 warning。
- 尚未替代真实 Zotero 10 副本库的人工验收；建议重点观察设置页控件、5000 条主库、切换 collection、取消和列表选择位置。

## v0.2.4

这是一个批量刷新兼容性热修版本。

- 修复批量 CCF/CAS 刷新完成时向 Zotero 广播全量 item refresh 的问题，避免触发 `Publication Tags` 等其他插件对数千条目重复联网请求并被服务器限流。
- CAS 刷新失败时保留并显示更具体的脚本加载或运行时错误信息。
- bootstrap 显式向插件脚本上下文传入 `Services`，提高 CAS 独立数据脚本在 Zotero 10 中按需加载的可靠性。

本版本只修复批量刷新联动问题，不会自动把结果写入 Zotero 标签字段。

## v0.2.3

这是一次面向大库性能和首次启动体验的优化版本，重点处理 5000+ 条目点击 CCF/CAS 表头卡顿，以及安装后首次打开主库时 Zotero 长时间无响应的问题。

### 主要变更

- CCF/CAS 自定义列只读取私有缓存和轻量状态，不在 `dataProvider` 或排序路径即时运行 matcher、建立 CAS 索引或计算期刊身份指纹。
- 首次启动增加后台准备：仅收集当前视图最多 80 个普通条目，分批保存、主动让出 UI，并显示可取消的非模态进度窗口。不会自动刷新整个 5000+ 主库。
- 后台准备完成后使用列表 invalidate/forceUpdate 更新列，减少因全局 item refresh 导致的滚动位置跳动。
- 增加后台任务代际检查，关闭 Zotero 或取消任务后，旧异步回调不会继续刷新列表。
- CAS 21772 本期刊快照从主脚本拆为独立经典脚本，仅在 CAS 刷新、手动搜索或诊断需要时载入，兼容 Zotero 10 的 bootstrap `loadSubScript` 机制。
- 批量刷新不再向 Zotero 全量广播 item refresh，避免触发 `Publication Tags` 等其他插件对每条文献重复联网请求并被服务器限流。
- CAS 加载失败时进度提示会尽量显示具体的脚本加载异常，不再统一显示为“请查看 Zotero 错误日志”。

### 校验

- `npm test`：90 tests passed。
- `npm run build`：通过。
- 构建后的主脚本约 0.5 MB，CAS 数据脚本独立约 14 MB；XPI 约 1.4 MB。
- 本版本尚未在真实 Zotero 10 主库上完成自动化 UI 压测，安装后仍建议先在副本库观察首次打开、滚动、排序和取消行为。

## v0.2.2

这是一次 CCF 列显示热修，针对“诊断结果正确，但 CCF 列仍大量显示 `Unknown`”的问题。

### 修复

- CCF 列现在对可见条目直接即时计算显示，不再只依赖缓存；这会让诊断窗口和列表列显示保持一致。
- 增加列级回归测试，模拟 Zotero `ItemTreeManager` 调用 `dataProvider`，确认无缓存 EMNLP 条目能直接显示 `CCF B | EMNLP`。

### 校验

- `npm run check` 通过。

## v0.2.1

这是一次显示刷新热修，针对 v0.2.0 安装后 CCF/CAS 列大量显示 `Unknown` 的问题。

### 修复

- 修复 CCF/CAS 刷新完成后 Zotero 列可能没有重新取值的问题：刷新现在会在 item tree 软刷新后继续触发 item refresh 通知，避免出现“弹窗显示匹配成功，但列仍是 Unknown”。
- CAS 列在无缓存时改为即时计算显示；CAS 匹配是本地 ISSN/题名索引查表，不再要求用户先手动刷新才看到分区。
- 增加 `Information Processing & Management` 回归测试，确认截图中的条目可识别为 `CCF B | IPM` 和 `CAS 1区`。

### 校验

- `npm run check` 通过。

## v0.2.0

这是第一个完整 CAS 中科院期刊分区版本。在现有 CCF 功能之外，本版新增独立 `CAS` 列、独立缓存、手动搜索、诊断和批量刷新，并内置 `hitfyd/ShowJCR` 的 2025 分区快照。

### 主要功能

- 新增 `CAS` 列，与现有 `CCF` 列独立显示、独立排序、独立 tooltip。
- 新增 CAS 期刊识别底座：优先 ISSN/eISSN 精确匹配，其次使用期刊全称、简称和别名；会议、图书、预印本等非期刊条目显示 `N/A`。
- 新增 `extensions.ccf-for-zotero.casState` 私有缓存，CAS 的自动结果、手动设置和忽略状态不会污染 CCF 缓存，也不会写入 Zotero 元数据。
- 新增 CAS 右键菜单和工具菜单：刷新所选条目、只刷新 Unknown/CAS None、清除缓存并重算、取消刷新、诊断、手动搜索期刊、标记 CAS None、忽略和恢复自动匹配。
- 内置 `CAS-2025-showjcr` 快照：`21772` 本期刊，包含大类/小类分区、Top、预警标注等字段。
- 新增 `npm run build:cas-catalog`，支持官方/授权导出和 ShowJCR CSV 结构转换为插件运行时 JSON。
- 新增 `npm run audit:cas-catalog` 和 `npm run audit:cas-public-release`，校验目录结构、来源哈希、分区字段和公开再分发边界。

### 数据说明

- CAS 快照来自 `hitfyd/ShowJCR` 的 `FQBJCR2025-UTF8.csv`，其项目说明数据来源于 `advanced.fenqubiao.com` 查询结果。
- 原始 CSV SHA-256：`481224dca2cacc1cce49afb44c968d734c834e498e5ff054f15efb5a548789fc`。
- 当前快照标记为 `third-party-snapshot` / `redistribution: unknown`；这不是官方授权再分发数据，主要面向个人/本地研究便利。

### 校验

- `npm run check` 通过。
- `npm run audit:cas-catalog` 通过：`21772` journals，`1789` Top，`5` warned，`status=third-party-snapshot`。
- `npm run audit:cas-public-release` 仍会拒绝第三方未知再分发授权数据；这是预期保护。

## v0.1.16

这是一次稳定性和可解释性小版本，重点修复大库点击 `CCF` 表头排序可能卡死的问题，并增强缓存失效、诊断来源和手动设置说明。仍然保持 CCF-only、离线和私有缓存边界，不加入联网 fallback、引用次数或用户反馈上传。

### 主要功能

- 修复 `CCF` 列表头排序在 5000+ 条主库中可能同步重算全库的问题：列排序现在使用轻量缓存排序键，未缓存条目按 `Unknown` 排序，避免排序路径触发完整 matcher。
- 自动缓存新增输入指纹：保存时记录 DOI、URL、会议名、期刊名、Extra 等识别输入的短 hash；本版会让旧自动缓存失效一次，之后关键字段变化也会让对应自动缓存失效；手动设置和忽略状态继续保留。
- 识别结果新增命中字段、命中线索和匹配规则；`显示识别诊断` 可直接看到例如 `identifier:acl-anthology`、`publicationTitle`、`DOI 前缀线索` 等原因。
- CCF 列 tooltip 保持简洁，但增加分类、目录来源、命中来源和更新时间。
- 手动设置弹窗增加等级说明和分组：`A/B/C` 属于国际会议/期刊目录，`T1/T2/T3` 属于高质量科技期刊目录。

### 校验

- `npm run check` 通过。
- matcher 测试 `70 passed`。
- 构建产物 manifest 版本为 `0.1.16`。

## v0.1.15

这是一次中文 CCF 分级支持版本，新增 CCF 计算领域高质量科技期刊目录的 T1/T2/T3 识别。它仍然只处理 CCF 相关目录，不加入 SCI/JCR/中科院分区。

### 主要功能

- 新增 `src/data/ccf-high-quality-journals-2025.json`，收录 CCF 2025 计算领域高质量科技期刊 T1/T2/T3 共 68 条。
- CCF 列现在可显示 `CCF T1 | ...`、`CCF T2 | ...`、`CCF T3 | ...`，与原有国际目录 `CCF A/B/C` 并列显示。
- 手动设置弹窗和按分类浏览支持 `CCF T1/T2/T3`，可搜索 `电子学报`、`计算机学报`、`计算机应用` 等中文期刊。
- 匹配器保留 CJK 字符并对中文别名使用精确匹配，避免 `计算机应用` 误吞 `计算机应用研究`。

### 识别增强

- `电子学报` -> `CCF T1 | 电子学报`
- `Chinese Journal of Electronics` -> `CCF T1 | Chinese Journal of Electronics`
- `计算机应用` -> `CCF T2 | 计算机应用`
- `计算机应用研究` -> `CCF T3 | 计算机应用研究`
- `显示识别诊断` 会说明 T1/T2/T3 结果来自 `CCF 2025 计算领域高质量科技期刊目录`。

### 口径说明

- `CCF A/B/C` 来自 CCF 2026 推荐国际学术会议和期刊目录。
- `CCF T1/T2/T3` 来自 CCF 2025 计算领域高质量科技期刊分级目录。
- 两套目录不具有等效关系，因此插件不会把 `T1` 当作 `A`，也不会把 `T2/T3` 映射成 `B/C`。

### 校验

- `npm run check` 通过。
- matcher 测试 `67 passed`。

## v0.1.14

这是一次手动设置弹窗热修，针对真实 Zotero 中 `设置 CCF 来源` 搜索界面文字错位、类型/等级/分类无法下拉的问题。

### 主要功能

- 将类型、等级、分类筛选从原生 `<select>` 改成自绘下拉菜单，避免 Zotero XUL/HTML 混合窗口吞掉点击事件。
- 将候选项从原生 `<button>` 改成普通 HTML 行，修复多行文字被系统按钮高度压扁导致的重叠。
- 候选行改为两行布局：第一行显示 `CCF 等级 / 简称 / 类型 / 分类`，第二行显示全称和别名，长文本自动截断。

### 校验

- `npm run check` 通过。
- matcher 测试 `65 passed`。
- 构建产物 manifest 版本为 `0.1.14`。

## v0.1.13

这是一次刷新失败热修，针对 V0.1.12 在真实 Zotero 中出现的“刷新失败，请查看 Zotero 错误日志”。

### 主要功能

- 将刷新结果保存后的列表重绘做成非致命步骤：`forceUpdate`、`invalidate`、`refreshAndMaintainSelection` 或 `Notifier.trigger` 失败时只记录日志，不再把整次刷新判定为失败。
- 将进度窗口更新做成非致命步骤：`changeLine` / `startCloseTimer` 失败时不影响已完成的分级结果。
- 真实核心刷新失败时，进度窗口会显示截断后的具体错误信息，不再只显示笼统的“请查看 Zotero 错误日志”。

### 校验

- `npm run check` 通过。
- matcher 测试 `65 passed`。
- 构建产物 manifest 版本为 `0.1.13`。

## v0.1.12

这是一次基于真实 Zotero UI 反馈的小修复。

### 主要功能

- 缩短右下角刷新进度窗口文案，移除过长取消说明，减少提示框横向撑开。
- 修复 `搜索 CCF 会议/期刊并设置...` 弹窗中搜索框和筛选器未正确显示/不可输入的问题：表单控件改为窗口加载后用 HTML DOM API 创建。
- 修复 `只刷新 Unknown / CCF None` 在大批量选中时先同步过滤导致卡顿的问题：筛选阶段现在也有进度、每 10 条让出 UI，并支持取消。

### 校验

- `npm run check` 通过。
- matcher 测试 `65 passed`。
- 构建产物 manifest 版本为 `0.1.12`。

## v0.1.11

这是一次批量刷新体验和手动设置搜索的小版本修复。

### 主要功能

- 新增 `取消当前 CCF 刷新`，可从右键菜单或顶部 `Tools/工具` 菜单停止任务；已完成的条目结果会保留。
- 批量刷新改为更细 chunk 让出 UI，并每 500 条分批保存，降低 5000 条刷新时的卡顿感。
- 批量刷新结束后优先触发 item tree 软重绘，必要时才按 item id 通知刷新，避免强制重建列表导致滚动位置回到顶部。
- 手动设置入口改为 `搜索 CCF 会议/期刊并设置...`，分类菜单改为 `按 CCF 分类浏览手动设置...`，降低理解成本。
- 搜索弹窗增加说明文字、候选别名预览，并支持 `theory`、`security`、`database` 等英文领域词模糊搜索。

### 校验

- `npm run check` 通过。
- matcher 测试 `64 passed`。
- 构建产物 manifest 版本为 `0.1.11`。

## v0.1.10

这是一次 CCF-only 识别准确性修复，不加入 SCI/JCR/中科院分区。

### 主要功能

- 新增右键菜单 `显示识别诊断`，可查看读取到的 Zotero 字段、候选 venue、最终判定和原因。
- 新增 `只刷新 Unknown / CCF None`，便于针对漏识别条目重算，不必每次刷新全部所选条目。
- 新增 `清除缓存并重新识别所选条目`，用于处理旧缓存或规则升级后的局部复算。
- 自动缓存增加 matcher 版本号；旧自动缓存会即时重算显示，手动设置和忽略状态继续保留。

### 识别增强

- 补全 ACM 常见缩写 venue：`TOIS`、`TOSEM`、`TIST`、`TOMM`、`TKDD`、`TWEB`、`TOCHI`、`PACMHCI`。
- 收紧误匹配保护：`ICMI`、`ICRAI`、`TSE`、`JBI`、`TOPS` 等相似 acronym/token 不再错误提升。
- `Companion Proceedings`、`Extended Abstracts`、`Workshop(s)` 默认不自动提升为主会；`HotSec` 这类 CCF Workshop 条目仍可正常匹配。
- `IEEE Access`、`Nature Communications`、`Scientific Reports`、`Information Fusion` 等高影响但非当前 CCF 目录期刊继续显示 `CCF None`。

### 校验

- `npm run check` 通过。
- matcher 测试 `62 passed`。
- 构建产物 manifest 版本为 `0.1.10`，Zotero 兼容范围保持 `6.999` 到 `10.0.*`。

## v0.1.9

这是 `CCF for Zotero` 的首个公开测试版本，主要面向 Zotero 10 用户。

### 主要功能

- 新增 Zotero 文献列表 `CCF` 列，显示 CCF A/B/C、CCF None、Preprint 和 Unknown。
- 本地离线匹配 CCF 2026 推荐会议/期刊目录。
- 支持右键刷新所选条目的 CCF 分级。
- 支持手动设置 CCF 来源，并可按会议/期刊、分类、A/B/C 等级浏览候选。
- 支持忽略条目和恢复自动匹配。

### 识别增强

- 支持 `INFOCOM`、`WWW`、`NAACL` 等长 proceedings 名称识别。
- 支持 ACL Anthology DOI/URL：
  - `10.18653/v1/2026.acl-long.293` -> `CCF A | ACL`
  - `10.18653/v1/2026.findings-acl.107` -> `CCF None | Findings ACL 2026`
- 支持 IEEE DOI 前缀：
  - `10.1109/INFOCOM...` -> `CCF A | INFOCOM`
  - `10.1109/ICMISI...` -> `CCF None | ICMISI`
- 对常见非 CCF venue 增加短名显示，例如 `KDD Explorations`、`AI Review`、`LNCS`、`Nat. Mach. Intell.`。

### 性能与安全

- 插件状态保存在私有 `Zotero.Prefs` 中。
- 一次 Zotero 会话只解析一次缓存，避免大库加载时反复解析大 JSON。
- 无缓存条目会即时计算显示，但不会立即写入缓存。
- 不修改 Zotero 文献字段，不写 `Extra`，不创建子笔记，默认不联网。

### 已知限制

- 这是早期测试版本，真实 Zotero 10 环境仍需要更多验证。
- `CCF None` 只表示不在当前 CCF 推荐目录，不代表会议或期刊质量判断。
- Zotero 元数据缺失或非常不规范时仍可能显示 `Unknown`。
- CCF 目录数据为人工/脚本整理结果，如发现错误请提交 issue。

### 安装

1. 下载本 release 附件中的 `.xpi` 文件。
2. Zotero -> `Tools` -> `Add-ons` -> 齿轮图标 -> `Install Add-on From File...`。
3. 选择 `.xpi` 文件并重启 Zotero。

建议普通用户下载 `ccf-for-zotero-0.1.9-zotero10.xpi`；`ccf-for-zotero.xpi` 主要供自动更新清单引用。

### 校验

本版本发布前本地验证：

- `npm run check` 通过。
- matcher 测试 `56 passed`。
- CCF PDF 数据审计通过。
