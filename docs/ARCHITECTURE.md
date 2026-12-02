# 架构说明

## 1. 数据模型与边界

```
Work（作品定义，编辑器唯一写入对象）
├─ character   角色：名字 / 人设 / 说话方式
├─ opening     开场旁白 + 第一条私信
├─ pages[]     页面：kind = chat | scene，theme + elements[]
│   └─ elements[]  元素：type / rect(百分比) / props{label, actionId, ...}
├─ actions[]   动作：id / effects[]（setFlag / addMessage / navigate / addVar / addItem）
├─ worldBook[] 世界书：keys / content / requireFlags / excludeFlags / priority
└─ settings    startPageId、模型提示
        │
        ├─ Version（不可变快照）：work 的深拷贝 + label + revision
        └─ Proposal（改动提案）：operations[] + changes[] + issues[] + status

Session（一次试玩，引用某个 Version，不读 Work 草稿）
├─ state   flags / vars / items / currentPageId
├─ messages[]  私信消息（含场景事件产生的系统消息）
└─ turns[]     每轮的 systemPrompt、命中的世界书、估算 token、实际模型
```

三个角色各自只碰一条边界：

| 角色 | 读 | 写 | 不碰 |
| --- | --- | --- | --- |
| 编辑器 | Work 草稿、Version 列表、Proposal | 通过 `apply` 接口写 Work（只能走 patch + 校验） | 不直接改 Session |
| AI 助手 | Work 快照 + 作者指令 | 只产出 `operations[]`（提案），不落库 | 不写 Work、不写 Session |
| 玩家运行时 | 指定 Version 的**快照** | 只写自己的 Session | 不读编辑器草稿，作品改动不影响正在进行的试玩 |

这条边界是「此前可玩的版本仍可使用」的根据：Version 是深拷贝，应用新改动只会新增 Version，旧 Version 的 `snapshot` 不会被修改。

## 2. 一次 AI 修改如何进入试玩

1. 作者在编辑器写指令，客户端带上 `baseRevision`（当前草稿版本号）请求 `POST /api/works/:id/propose`。
2. 服务端读一份 Work 快照；`revision` 不一致直接 409，避免基于旧草稿生成。
3. 组装提示词（作品 JSON + 可改路径 + 元素/效果 schema + 约束），调用模型；要求只输出 `{rationale, operations[]}`，并用 JSON 模式约束格式。
4. 服务端解析 operations，在 Work 副本上**试运行** `applyPatch`：路径解析、id 唯一、引用完整性、坐标范围都在这一步检查。
5. 生成 Proposal 落库，返回 `changes[]`（人话 diff）与 `issues[]`（若校验不过）。
6. 作者在右侧面板逐条看 diff，点「应用到草稿」或「放弃」。
7. 应用时再次校验 `revision`；通过则原子替换 Work 字段、`revision + 1`、追加一个 Version 快照，并把 Proposal 标记为 applied。
8. 玩家选择某个 Version 开始 Session，运行时只读该 Version 的 `snapshot`。

```mermaid
sequenceDiagram
  participant A as 作者
  participant E as 编辑器
  participant S as 服务端
  participant M as 模型
  participant V as 版本库
  participant P as 玩家运行时

  A->>E: 写指令（基于 revision r）
  E->>S: POST propose {instruction, baseRevision:r}
  S->>S: 读 Work 快照，校验 revision
  S->>M: system(可改路径+schema) + work JSON
  M-->>S: {rationale, operations[]}
  S->>S: applyPatch 试运行（引用/坐标/唯一性）
  S-->>E: Proposal {changes, issues}
  E-->>A: diff 审阅
  A->>E: 应用 / 放弃
  E->>S: POST apply {proposalId, baseRevision:r}
  S->>S: 再次校验 revision，冲突则 409
  S->>V: 写入 Version(r+1, snapshot)
  S-->>E: 新 Work + Version
  P->>V: 按 versionId 读取快照
  P->>P: 渲染页面 / 执行动作 / 跑对话轮
```

## 3. 校验与失败恢复

`lib/patch.ts` 做两段校验，任一失败整批不生效（原子性）：

- **结构**：路径必须指向已知集合；add 必须带合法 id 且不重复；remove 目标必须存在；禁止改 id；元素 rect 在 0–100 且不越界；文本长度上限。
- **一致性**：`props.actionId` 必须指向存在的动作；动作的 `navigate` 必须指向存在的页面；`startPageId` 必须存在；页面/动作/条目数量上限。

失败形态与恢复：

| 场景 | 返回 | 用户体验 |
| --- | --- | --- |
| 引用了不存在的动作 | 422 + issues | 提案卡片标红，应用按钮禁用，草稿不变 |
| 生成后草稿又被保存 | 409 stale_draft | 提示当前版本，刷新到最新草稿，旧提案作废 |
| 重复应用同一提案 | 409 already_applied | 提示已应用 |
| 模型输出不是合法 JSON | 502 | 显示错误摘要，可直接重试 |

失败不会破坏任何已有状态：Work 只在 apply 成功时被替换，Version 只追加不修改，Session 持有的是自己的快照副本。

## 4. 两个关键取舍

**取舍一：版本用不可变快照，而不是「增量历史 + 回放」。**
改动频率低、作品体积小（几 KB），整份深拷贝实现最简单、语义最稳：试玩端永远拿到一致的 Work，不需要理解历史补丁。代价是存储随版本数线性增长，且无法做字段级 blame；如果作品变大，可以换成「基线 + 反向补丁」。

**取舍二：让模型产出结构化 patch，而不是整份 Work JSON。**
整份 JSON 简单，但无法审阅「改了什么」，也容易在无关字段上产生漂移，还会把引用完整性交给模型。patch + 服务端校验把「提议」和「生效」分开：模型可以错，但错在提案阶段就被挡住；同时天然支持 UI diff、新旧版本对比和第二轮局部修改（复用已有 action id）。代价是需要维护一套路径协议和校验器，提示词也必须把 schema 讲清楚。

## 5. 新增一个场景需要扩展什么

以「阳台」为例：

1. **数据**：新增一个 `Page{kind:"scene", theme, elements[]}`；需要入口的话，在来源页加一个 `button`（`props.actionId` 指向新动作）。
2. **动作**：加一个 `Action`（`navigate → page_yaotai`，可选 `setFlag: "visited_balcony"`），返回入口再加一个 `navigate` 回私信。**不需要改代码**。
3. **渲染**：如果只由现有元素类型（image/text/button/hotspot/nav）拼，直接用；要新交互形态才需要加 `ElementType` 并补 `PageView` 的渲染分支和 `lib/patch.ts` 的类型白名单。
4. **世界书**：如需新设定，加 `WorldEntry`，用 `requireFlags: ["visited_balcony"]` 控制是否进入上下文。
5. **校验**：无需改动，引用完整性会自动覆盖新页面与新动作。

也就是说，绝大多数「加场景」的工作量落在数据（页面 + 元素 + 动作）上，代码只在出现新元素类型或新 effect 类型时才需要动。

## 6. 3D 场景的边界

3D 客厅是一个**可选渲染器实验**，不是新的数据层：`page.theme.stage === "3d:living"` 时，`PageView` 懒加载 `Room3D`（three.js 基础几何体 + 灯光）替换背景，页面里的 `hotspot` 元素仍然是唯一的行为来源——3D 只负责把「茶几」画出来并把点击事件交回 `props.actionId`。默认作品使用 2D 场景（`stage` 是 CSS 渐变），不加载 three.js。

好处：不用改 schema、不用资产管线，AI 仍然只编辑页面/元素/动作；代价：3D 物件目前写死在渲染器里，换房间要改代码。要做到「AI 也能摆家具」，下一步应该把 `stage` 扩展成场景对象数据（object[]: id/model/position/rotation/actionId），`Room3D` 改成按数据建场景，届时才需要真正的 3D 资产生成与编辑 UI。

WebGL 不可用（老设备、远程桌面、无 GPU 的 CI）时，`Room3D` 会回调 `onFail`，`PageView` 退回 2D 布局，保证作品仍然可玩、可编辑。
