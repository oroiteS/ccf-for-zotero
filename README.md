# CCF for Zotero

<p align="center">
  <img src="addon/content/icons/ccf-cas-96.png" alt="CCF for Zotero" width="96">
</p>

<p align="center">
  <strong>在 Zotero 中查看 CCF 与 CAS 分级</strong><br>
  面向中国用户的离线分级助手，支持 Zotero 10 和 11。
</p>

<p align="center">
  <a href="https://github.com/oroiteS/ccf-for-zotero/releases/latest"><img src="https://img.shields.io/github/v/release/oroiteS/ccf-for-zotero?style=flat-square&label=release" alt="Latest release"></a>
  <a href="https://github.com/oroiteS/ccf-for-zotero/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/oroiteS/ccf-for-zotero/ci.yml?branch=main&style=flat-square&label=CI" alt="CI status"></a>
  <img src="https://img.shields.io/badge/Zotero-10.x%20%7C%2011.x-CC2936?style=flat-square&logo=zotero&logoColor=white" alt="Zotero 10 和 11">
  <img src="https://img.shields.io/github/license/oroiteS/ccf-for-zotero?style=flat-square" alt="License">
</p>

当前源码版本为 `0.2.27`。

## 界面预览

<p align="center">
  <img src="assets/readme/item-list.png" alt="Zotero 文献列表中的 CCF 和 CAS 分级列" width="49%"><img src="assets/readme/context-menu.png" alt="条目右键菜单中的 CCF/CAS 分级助手子菜单" width="49%">
</p>

<p align="center"><em>左：文献列表中的 CCF / CAS 分级徽章；右：条目右键菜单中的分级助手</em></p>

<p align="center">
  <img src="assets/readme/initialization-settings.png" alt="CCF/CAS 分级助手设置页与初始化任务" width="82%">
</p>

<p align="center"><em>设置页：选择范围与识别项目，控制初始化与后台任务</em></p>

## 功能

| 模块 | 支持内容 |
| --- | --- |
| CCF | 国际目录 A/B/C；CCF 计算领域高质量科技期刊 T1/T2/T3 |
| CAS | 中科院期刊 1 区、2 区、3 区、4 区 |
| 识别线索 | DOI、ISSN/eISSN、期刊/会议全称、简称、别名、长 proceedings 名称 |
| 操作 | 批量刷新、仅刷新待确认结果、取消、手动设置、忽略、恢复自动匹配、诊断 |
| 大库体验 | 缓存优先、轻量排序、分批处理、进度显示，不在排序时重算整库 |

## 安装

1. 前往 [Releases](https://github.com/oroiteS/ccf-for-zotero/releases) 下载所需版本的 `.xpi` 文件。
2. 打开 Zotero，进入 `工具` -> `插件`。
3. 点击右上角齿轮，选择 `Install Add-on From File...`。
4. 选择下载的 `.xpi` 文件，安装后重启 Zotero。

## 快速开始

1. 在 Zotero 文献列表表头右键，勾选 `CCF` 和 `CAS` 列。
2. 选中文献后右键，在 `CCF/CAS 分级助手` 中选择刷新、诊断或手动设置。
3. 第一次使用时，打开 `编辑` -> `设置` -> `CCF/CAS 分级助手`，选择处理范围和识别项目，点击 `开始初始化`。

初始化支持当前集合、我的文库全部文献和当前选中条目。默认采用增量识别，已经有有效缓存的条目会跳过；任务带进度和取消操作，已完成的批次会保留。插件不会因为打开主库就自动刷新全部文献。

「识别项目」的勾选会保存，并同时控制初始化项目及插件的右键、工具菜单：取消勾选后对应菜单隐藏，重新勾选即可恢复。这个设置不删除数据，也不关闭后台识别或文献列表中的对应列。

在同一设置页的「显示设置」中可切换 CCF 列的经典或简洁格式：默认经典格式（如 `CCF A | AAAI 2027`），简洁格式如 `A|AAAI 2027`、`arXiv 2027`。此设置不影响 CAS 列或识别结果。

「CCF 排序模式」默认保留原有的等级优先排序，也可选择年份优先，再点击文献列表的 CCF 列：年份从新到旧，同年按 A、B、C、T1、T2、T3、非主会、preprint、None、Unknown 顺序排列。年份沿用 CCF 徽章的显示规则，没有可靠年份的条目排在已知年份之后；带 arXiv 信号但已匹配 CCF 的条目仍按其匹配等级排序。如果当前排序方向相反，再点击一次 CCF 列；反向时年份和等级顺序都会反转。

### 非主会论文

非主会论文默认用灰色标签显示类型、关联主会简称和年份。例如，经典格式显示 `Findings | EMNLP 2026`，简洁格式显示 `Findings|EMNLP 2026`。悬停可查看关联主会等级和识别依据。主会线索冲突时，列表只保留类型和可用年份，悬停可查看候选。

非主会论文在统计中单列，正式等级留空，按等级升序时默认排在正式分级之后。独立入选目录的 Workshop 仍按自己的等级显示。严格目录模式会加上 `None ·` 前缀。自定义模式可以为 Findings、Workshop、Short Paper 和 Demo 设置个人参考等级。参考等级（如 `B*`）只在悬停提示中显示，可用于个人排序。

CCF 列变窄时，放不下的文字会用省略号截断。拉宽列或悬停即可查看完整信息。

目录外的刊会可显示内置简称，如 `None|IJMLC 2024`、`None|ICTIR 2025`。部分长会议名也会采用与全称相符的括号简称。悬停可查看原名。

### 自动识别与缓存

可以分别控制新增或修改时的自动识别、启动时的后台预热。两个项目都启用时，右键和工具菜单可以一次刷新 CCF 和 CAS。设置页可查看缓存数量、内置目录版本，也可以清理自动结果。自动识别开启时，列表中的未缓存条目会在后台重新识别。

## 识别结果

以下 CCF 示例为简洁格式；经典格式保留 `CCF` 和 `Preprint` 前缀。

| 显示 | 含义 |
| --- | --- |
| `A\|AAAI 2027`（A/B/C） | 命中 CCF 国际推荐目录，显示等级、来源和年份 |
| `T1\|期刊名`（T1/T2/T3） | 命中 CCF 计算领域高质量科技期刊目录 |
| `Workshop\|CVPR 2026` | 关联 CVPR 的研讨会论文 |
| `Findings\|EMNLP 2026` | EMNLP Findings 论文 |
| `Short\|ACL 2026` | ACL 短文 |
| `None\|来源` | 已识别出出版物，但不在当前 CCF 目录中 |
| `arXiv 2027` | 只有预印本线索时，显示 arXiv 和可用的条目日期年份 |
| `CAS 1区/2区/3区/4区` | 命中内置 CAS 期刊分区快照 |
| `CAS 待确认` | 有多个候选期刊，可在诊断中核对刊名和 ISSN |
| `CAS None` | 已识别为期刊，但当前快照中没有对应记录 |
| `N/A` | 条目不是期刊，CAS 不适用 |
| `Unknown` | 当前元数据不足以确定出版物身份 |

`CCF A/B/C` 与 `CCF T1/T2/T3` 属于两套不同目录，插件不会将它们互相换算。

## 手动设置

自动识别不准确时，可以使用右键菜单中的搜索功能：

- CCF：搜索会议/期刊简称、全称、中文分类或英文领域词。
- CAS：搜索 ISSN、期刊简称、全称、大类或小类。

刷新和清理自动缓存都会保留手动设置与忽略状态。选择「恢复自动匹配」会移除所选项目的手动设置和忽略状态，并重新识别。恢复 CCF 自动匹配时也会移除 Extra 中的 `CCF Venue:` 行，其他行保留。

## 手动补充会议/期刊信息（Extra 标注）

离线目录没有收录、或者识别不准时，你可以把 venue 信息直接写进条目的 `Extra` 字段（条目详情右侧），识别器会读取它。推荐写法：

```
CCF Venue: AAAI 2027
```

规则：

- **行前缀**支持 `CCF Venue` / `Venue` / `Conference` / `Journal` / `Booktitle` / `Proceedings` / `Publication`，也接受简写 `CCF: AAAI`。大小写不敏感，`:` 或 `=` 分隔。前缀拼写必须完整——写成 `CCF venud:` 这样的行会被整行忽略。
- **行尾年份**（如 `NAACL 2025`）会作为届次年份显示。arXiv/preprint 条目的 Date 是提交日期，不代表录取届次；手动标注是唯一可控的年份来源。
- 右键菜单里的手动设置也会自动把所选结果写成 `CCF Venue: <简称>` 行，与手写格式一致。
- 插件也识别内置的目录外会议。例如，arXiv 条目标注 `CCF Venue: COLM 2025` 后，简洁格式显示 `None|COLM 2025`。

### 裸行写法

不带任何前缀、直接在 Extra 里写一行会议/期刊名也可以：

```
arXiv:2503.22005 [cs.IR]
NAACL 2025
```

裸行精确匹配 CCF 目录或内置的目录外会议。`AAAI`、`NAACL 2025` 和 `COLM 2025` 都可以单独写一行。投稿备注（如 `ICLR submission`）、链接以及带 `arXiv:`、`DOI:`、`Comments:`、`ISSN:` 等前缀的行会在裸行匹配时跳过。

### 自动年份

ECML-PKDD 研究论文集的引用年份可能晚于会议届次。没有明确标注年份时，插件会从已核对的 2026 年 Research Track 论文集 DOI 补充会议年份，用于显示和排序，保留条目的原始日期。

ACL Anthology DOI/URL（如 `10.18653/v1/2025.naacl-long.392`）自带届次年份，插件会自动识别会议与年份，无需手写。年份优先级：Extra 手动标注 > ACL Anthology DOI > 命中文本自带年份。

## 数据来源

- CCF 国际会议/期刊 A/B/C：根据 [CCF 推荐国际学术会议和期刊目录](https://www.ccf.org.cn/Academic_Evaluation/By_category/) 整理。
- CCF 中文/国内高质量科技期刊 T1/T2/T3：根据 CCF 2025 计算领域高质量科技期刊分级目录整理。
- CAS：内置 [hitfyd/ShowJCR](https://github.com/hitfyd/ShowJCR) 的 `FQBJCR2025-UTF8.csv` 转换快照，共 21,772 本期刊。

CAS 快照的版本、来源哈希和字段说明记录在仓库代码与 [发布说明](RELEASE_NOTES.md) 中。它是第三方数据快照，不等同于中科院官方发布表。

## 隐私与性能

- 默认离线运行，不调用 Semantic Scholar、DBLP 或其他联网 API。
- 自动识别只写插件私有缓存。手动设置 CCF 时会在可写条目的 `Extra` 中更新 `CCF Venue:` 行。
- 不创建子笔记，不向外部上传文献数据。
- 自定义列读取缓存，批量任务分批让出界面并支持取消。

## 开发

```powershell
pnpm install --frozen-lockfile --ignore-scripts
pnpm run check
pnpm run audit:cas-catalog
```

构建产物位于 `.scaffold/build/`。

欢迎通过 [Issues](https://github.com/oroiteS/ccf-for-zotero/issues) 报告识别问题或提交改进建议。

## 致谢

本项目从 [nyaru177/ccf-for-zotero](https://github.com/nyaru177/ccf-for-zotero) 分叉，已移植上游截至 `3354ea4` 的识别、缓存与界面改进。另参考以下项目。

- [CCF-Rank](https://github.com/GroundbreakerLhy/CCF-Rank)
- [Zotero CCF Plus](https://github.com/Fangziyang0910/zotero-ccf-plus)
- [Zotero Plugin Scaffold](https://github.com/windingwind/zotero-plugin-template)

## 许可证

本项目以 [AGPL-3.0-or-later](LICENSE) 协议开源。
