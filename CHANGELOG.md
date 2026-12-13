# Changelog

## 0.6.1 — 2026-12-13（0.6.x 严苛审查：真链路修复 + 面板审计）

- **保存镜像归一**：`POST /config` 保存会触发宿主重载插件；旧实例随后把「未补 schema 默认值」的 `dsh/bots` 写回 `config.json`，覆盖新实例写好的镜像（实测镜像缺 `platform/enabled/bindings`，重启后路由结果变化）。现在保存补丁、运行态与镜像统一走 `src/host/config-normalize.js` 归一（平台名两侧空白一并 trim），三处同形。
- **部分提交**：`POST /config` 缺 `dsh`/`bots` 时沿用当前配置（不再 400 `invalid_bots`）；同一次保存「换资产目录 + 选新目录角色」按保存后的目录校验资产（旧实现误拒 `invalid_config`）。
- **远端脱敏补口**：`GET /resolve` 对非回环请求不再返回 `avatar`（可能是绝对路径/URL），与 `/personas` 脱敏同口径。
- **删除保护看全量引用**：`dsh.enabled=false` 或通道/主体关闭时，配置里仍指向该角色的引用也算引用；未 force 一律 409，避免删出「指向缺失资产」的坏配置。
- **空正文口径**：resolver 不再把 `text=''` 当命中（`persona_asset_missing`），hook 不注入空段、也不缓存；与 Python `persona_reader` 的 `if not text.strip()` 对齐。
- **service 版本**：`personaHub.version` 改为读 `package.json`（原写死 `0.5.2`），并加回归锁版本一致。
- **面板审计修复**（隔离实例 + headless Chromium 截图 16 张，`docs/images/persona-0.6.x-audit-2026-12-13/` + `facts.json`）：
  - 非选中页签曾出现黑框（`border` shorthand 与 `borderColor` 混用被 React 重置）→ 显式 `borderColor`；页签补 `aria-controls`/`tabpanel`/`aria-label`，窄屏单行可横向滑动。
  - 删除「assets 组需重挂插件」假提示（实际保存即生效）、设置卡「Effect: remount」→ `instant`。
  - 窄屏资产行不再逐字断行：名称省略号、字符数与操作组右对齐换行。
  - 有未保存草稿时刷新先确认；草稿态禁用路由解析并说明原因；参数变化清空旧解析结果。
  - 导入字数与上限改按 Unicode 码点（与 Host 一致）；资产目录输入框补 `aria-label`。
- 文档：README 中英测试数/构建说明/生效口径按实测更新；`lib/client.js` 明确为 `client-src` 构建产物。
- 测试：**171 tests / pass 171 / fail 0**（2026-12-13 实测）；新增 `test/audit-0.6.x-regressions.test.mjs`（host 真链路 6 例）与 `test/client/audit-0.6.x-ui.test.mjs`（面板 5 例）。

## 0.6.0 — 2026-12-05（用户视角首屏 + 首访引导 + 试装反馈入口）

- **README 双语首屏重排**：痛点三条 → 一句话 → 安装 → 60 秒上手 → 三页签表；版本流水账下沉。
- **面板首访引导**：三步卡（选默认角色 / 配主体通道 / 路由调试），按钮直达角色与主体页签；`localStorage` 记已读，不改配置、不新增字段。
- **页签叙事**：三个页签各一行用途说明。
- **试装反馈入口**：`install-report` / `bug` / `feature` issue 模板 + README 反馈段 + Discussions；模板不要求上传人设正文。
- 测试：新增 `test/client/guide.test.mjs`；全量 160 tests / pass 160 / fail 0（2026-12-05 实测）。

## 0.5.4 — 2026-11-28（远端读面收口 + 保存回读语义）

- **P1 远端读面收口**：`panel.allowRemote=true` 且请求非回环时，`GET /config`（含主体绑定目标号）与 `GET /persona`（人设正文）→ **403 `read_only_remote`**；`GET /personas` 仍 200 但**脱敏**为 `key/name/origin/bound` 四字段（无目标号、无绝对路径、无头像/描述/字数）；`GET /resolve` 保留结构，`include_text=1` 对远端失效（防绕过 `/persona` 403）。回环行为不变；`allowRemote=false` 的非回环仍是 `403 not_loopback`。脱敏判据单一实现 `src/host/remote-view.js`。
- **P2 保存回读语义**：`POST /config` 写盘成功后回读 `config.json` 并校验 `dsh`/`bots`；回读失败或字段不一致 → 仍 `ok:true`，另带 `readBackFailed:true` + 短码（`read_failed`/`parse_failed`/`mismatch_dsh`/`mismatch_bots`），面板提示「已保存·回读失败，重启后以文件为准」；只有写盘失败才 501 `ok:false`（不再把成功报成失败）。回读校验 `verifyConfigMirror` 集中在 `src/host/config-mirror.js`。
- 测试 **159（159 pass / 0 fail）**：新增 `test/remote-read.test.mjs` 6 例（非回环 403/脱敏/`include_text` 收口/回环不变/`allowRemote=false` 回退）、`test/config-save-readback.test.mjs` 5 例（写盘失败 501 且不落盘 / 回读抛错仍 ok:true 反证文件已落 / 字段不一致仍 ok:true / 一致不带字段 / 五种回读判据）、渲染 2 例（`readBackFailed` 文案与真失败反向）；既有 146 断言未改。

## 0.5.3 — 2026-11-25（内部重构，零用户可见行为变化）

- 内部重构：client 字节分片（14 片 + MANIFEST）与 `generated/locale.js` 生成块，build/compare/lint-size 门禁固化。
- 接口、配置项与面板行为不变；测试基线 146（146 pass / 0 fail），client 产物 sha `4ef4f2c0…` 不变，`npm pack` 42 项/93,416 B。

## 0.5.2 — 2026-11-24（未发布 · R11 性能与终审）

- `loadMeta` 增 mtime+size 缓存：hook 每轮读角色名/描述不再重复解析出厂 meta 与用户 meta；文件改写后按 mtime/size 自动失效，坏 JSON 仍整体忽略回退出厂值。
- 测试 145（145 pass / 0 fail）：新增 meta 缓存失效回归（改写/坏 JSON 两条路径）。

## 0.5.1 — 2026-11-24（未发布 · R10 安全与稳定性）

- 读接口也过 Host/Origin 闸：伪造 Host（DNS rebinding）返回 403 `bad_host`，不再能同源读走人设正文/配置。
- `panel.allowRemote` 只额外放行 `webServer.host` 绑定地址；其他外部 Host/Origin 仍拒绝。
- 配置保存保留 cosmokit Volatile Ref 引用身份（`assets.watch` 等宿主后续 volatile 更新不再静默失效）。
- 回归测试：伪造 Host/绑定地址白名单/Origin/IPv6 归一/Ref 保留。


## 0.5.0 — 2026-11-22

- 独立安装/共存加固：鲸忆 `whaleMemory` 服务全程可选（缺失/抛错 fail-open），identity hint 幂等重试；与鲸忆同时安装时 section/context、服务名、配置键无冲突。
- 资产安全：`assets.dir` 指向包内 `personas/`（含 symlink）时只读，导入/删除返回 409，避免改坏随包资产。
- 市场详情：`DETAIL.md`/`DETAIL.zh.md` 恢复功能说明 + 特性图双语版；测试 107、i18n 160 键。

- 面板三页签（角色与资产 / 主体与通道 / 调试与设置）+「设置」卡承载 15 个字段中的非 bot 5 项（`assets.dir/watch`、`panel.allowRemote/pollMs/tab`），每项显示场景/默认/生效；`panel.pollMs` 真用于轮询、`panel.tab` 作初始页签。
- 顶部「重新加载」入口：`POST /reload` 清缓存后再刷资产与预览（`assets.watch=false` 时的手工重读）。
- 导入/删除写盘异常兜成 JSON `{ok:false,error:'write_failed',detail}`；只读目录在面板禁用导入/删除并显示原因。
- `/resolve` 返回 `reason`/`layer`，面板把 11 条降级原因映射成中文诊断。
- 缺资产标红：配置指向不存在 key 时危险徽标 + 顶部提示。
- hook 读失败保留上次快照；空 `defaultPersona` 不再回退出厂 `bigfish`；subagent 判定改用真实 `agents.currentInitiator()` 会话元数据。
- 校验对齐：bot_id 放行 QQ 数字号（`^[A-Za-z0-9._:-]{1,128}$`）、platform 非空且≠`dsh`、bindings 值必须过 key 规则；`enabled` 缺省＝开启（与 Python 网关同口径）。
- 危险动作二次确认（设为 DSH 默认、删除主体）；预览显示描述与截断提示；`assets.dir` 空时显示真实默认路径。
- 说明文案达上架门槛：`docs/DETAIL.md` + `docs/preview.svg` + `locale.meta.detail`；locale 改为单一真源（`scripts/i18n-check.mjs` 生成 client 标记块，CI 校验）；README 重写为用户视角（安装/使用/15 字段/限制/卸载影响）。
- 删除 `scripts/migrate-assets.mjs`（本机已新布局，旧平铺迁移无使用场景）。
- 面板「导入人设/删除人设」：UTF-8 纯文本导入、meta 名称/头像/描述、出厂只读、引用检查与 force 删除；CLI 同步同一实现。

## 0.4.0 — 2026-11-22

- 极简手术：C 原子写 `$DSH_HOME/persona-hub/config.json` 供 Python 直读；key 收紧为 `[a-z][a-z0-9_-]{0,31}`；删除跨进程 HTTP 叙事。

## 0.3.0 — 2026-11-22

- S1.5：多主体（bots）配置与 resolvePersona 级联；资产拆为 prompts/*.txt + meta.json；fs.watch 热重载；跨进程查询口（B 包路由）。
- 移除 active.json（选择改由 Config.dsh.defaultPersona 承担）。

## 0.2.0 — 2026-11-21

- S1 拆分：角色资产（bigfish）、section 注入、切换/预览、身份提示。

## 0.1.0 — 2026-11-21

- S1 骨架。
