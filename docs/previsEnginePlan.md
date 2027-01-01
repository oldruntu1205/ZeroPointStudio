# 白模预演引擎级升级方案（预演音轨、take、光学、口型）

> 状态更新：第一部分“预演音轨”的导出混流已落地（导出面板添加音轨 → 预演小样经宿主 FFmpeg 混流；编辑器内实时预览不播音轨，逐镜白模视频不混音）。第二部分“镜头 take”已落地：取景窗可给当前/备选 take 命名、存当前 take、切换备选（存回当前 take）、删除最后备选、并排对比当前与全部备选画面；Agent 的 worldCameras.takes 支持按镜号 save（可带 name）/switch/delete。第三部分已落地传感器画幅裁切（全画幅 / Super 35 / M4/3 改变视角）、预览级景深/光圈/对焦对象/手动对焦距离、径向镜头畸变、导出时按快门角度的子帧运动模糊，以及后处理异常/连续慢帧的自动降级与界面提示。第四部分已落地预演级口型/表情/眼神：骨骼人物面部网格、台词时间窗近似口型、六种表情、目标视线瞳孔跟随、Agent stageAct 字段与快照恢复。边界：实时预览不做运动模糊；口型不是音素/音频对齐；镜头表尚无口型/表情状态备注。

本方案用于承接已完成升级后遗留的引擎级项目。现状证据：`packages/nodes/trumanMap/src/previsVideo.ts` 只编码并封装视频轨；`cameraDocument.ts` 的 `shots` 为单版本镜头段；`sceneStudio.vue` 直接调用 Three.js 渲染，无后处理管线；`performanceDocument.ts` / `characterAnimations.ts` 无表情与 viseme 通道。以下每一项都需单独立项、实现、构建与真实浏览器验证，不能只改文档或伪造状态。

## 一、预演音轨与真实对白铺轨

### 目标
预演小样支持一条可混音的临时音轨（参考配音/旁白/配乐）或按台词时间窗铺入的外部配音，导出 MP4/WebM 带音频；与已导出的 SRT/VTT、镜头表同源。

### 数据与接口
- `sceneDocument.ts` 新增可选 `film.audio`：`{ source: string; volume?: number; offset?: number; enabled?: boolean }[]`（工作区相对路径），`sceneValidation.ts` 同步校验。
- `performanceDocument.ts` 的台词段保留 `speaker/text/start/end/target`（已有 note/字幕时间可复用；结构化台词在 manifest 中已输出）。
- `previsVideo.ts` 扩展 `PrevisRecorder`：`addAudio(samples, index)` + 在 `finish()` 中编码；MP4 路径用 WebCodecs `AudioEncoder`（优先 AAC `mp4a.40.2`，失败降级 Opus/WebM）并补全 MP4 音频轨（`mp4a`/`esds`/`stts`/`stsc`/`stsz`/`stco`）；WebM 路径补 Opus 音轨。音频轨与视频轨共享帧时间戳/时长。
- `exportRender.ts` 在 `renderProgramVideos` 渲染循环里按时间轴混入音轨（OfflineAudioContext/AudioBuffer 混音后送入编码器），导出 MP4/WebM 选择与音轨封装能力匹配。
- `sceneStudio.vue` 导出面板新增音轨选择（工作区音频/清空）、音量、静音开关；导出前验证音频可读取、长度与预演时长关系；导出后写回文件名。
- `readme.md` 与技能 `previsHandoff.md` 更新能力说明；`previsHandoff.md` 现有“无音轨”说明在实现后删除。

### 验收
- 480p/1080p、24/25/30fps 下导出的小样音画起点对齐（±1 帧），总时长误差 ≤ 50ms；无音频/音频解码失败时给明确错误或回退无声并提示；导出文件能被浏览器与 ffprobe 识别为含音频轨 MP4/WebM。
- SRT/VTT 与音轨时间同源；重导出不会覆盖旧文件（沿用现有命名/清理策略）。

### 风险与回退
WebCodecs 音频编码器支持差异大：先做能力检测（AudioEncoder.isConfigSupported），不支持时回退“无声预演 + 独立音轨文件”，不得让整个导出失败。

## 二、镜头 take 版本与并排对比

### 目标
同一镜头段可保存多套机位/轨迹/表演参数（take），在时间线里切换成片采用的 take，并可并排/分屏对比；导出镜头表、EDL、预演按当前采用的 take。

### 数据与接口
- `cameraDocument.ts`：`cameraShotSchema` 增加可选 `takes?: CameraTake[]`（或独立 `shotTakes` 表），`activeTake?: string`；校验 take id 唯一与至少一套有效 take；旧 scene.json 无字段时按主镜头字段当作默认 take，保持兼容。
- `sceneStudio.vue` + `performanceTimeline.vue`：选中镜头段时提供“保存为新 take / 切换采用 / 删除 take（需确认）/ 并排对比”；并排只做预览窗口，不改成片选择。
- `holodeckAgent.ts`：《剧》Agent 工具 `stageShots` 支持 `take` 参数（如 `take:"B"`），`worldRead` 返回 takes 摘要；不改变已有工具语义。
- `exportRender.ts`、`shotList.ts`、`sceneStudio.vue` 的导出读取 activeTake；镜头表增加 take 列/备注；EDL 的 clip 名带 take 标识。

### 验收
- 创建/切换/删除 take 后保存、刷新、撤销重做行为一致；旧场景文件可打开；导出镜头表/EDL/预演与所选 take 一致；未选 take 时行为与当前完全一致。

## 三、景深、光圈、对焦对象、传感器与镜头光学

### 目标
白模相机支持景深（DOF）、光圈/对焦对象、传感器尺寸、镜头畸变与快门/运动模糊的预览级模拟；机位表与导出预演继承这些参数。

### 数据与接口
- `cameraDocument.ts`：`cameraFramingSchema` 增加可选 `sensor?: "fullFrame"|"super35"|"m43"`、`aperture?: number`、`focusDistance?: number`、`focusObjectId?: string`、`distortion?: number`、`shutter?: number`（快门角度，1–360）；`film` 增加 `motionBlur?: boolean`。旧数据缺省 = 关闭景深/自动对焦/无畸变/无运动模糊。
- `sceneViewport.ts` 对实时取景、全屏预演与离屏截图统一接入 `BokehPass` + 畸变 Shader + `OutputPass`；运动模糊在 `exportRender.ts` 导出预演小样/白模视频时按镜头快门角度做多子帧累积，当前不做实时预览；性能阈值自动降级与界面提示仍待实现。
- `exportRender.ts` 的成片逐帧渲染与预览截图共用同一 `captureCanvas`/视口渲染，保证景深与畸变一致；四视图和场景微缩图保持全程清晰；`holodeckAgent` 的镜头参数支持上述字段。
- UI 取景窗/机位面板增加光圈、对焦对象、传感器、快门控件；机位表导出增加对应列。

### 验收
- 同一机位不同光圈下背景虚化程度可见差异；对焦对象随人物走位稳定跟踪或按固定距离生效；预览与预演导出截图焦点一致；不支持 WebGL2/后处理的浏览器给出降级提示而非黑屏。
- 性能基准：1080p 预演在目标机器上帧率不低于当前 60%（以实测为准，记录基准）。

### 已落地部分
- 相机取景的 `cameraFramingSchema` 新增可选 `sensor`，支持 `fullFrame`、`super35`、`m43`，缺省等价全画幅；裁切倍率通过 `getCameraCrop` 统一进入 `getCameraFov`。
- 实时取景、机位视锥、拖拽手势换算、景别计算、入画判断、镜头表 JSON/CSV/HTML、白模视频与预演小样均使用同一画幅口径；镜头表 JSON 输出 `sensor` 与 `equivalentFocalLength`。
- `cameraFramingSchema` 新增可选 `aperture`（f/1–22，缺省关闭景深）、`focusDistance`（0.2–500 米，手动覆盖）、`focusObjectId`（对焦人物/物体）；这些字段随 take 保存、切换、拆分、重采样、机位手势与镜头操作保留。
- `sceneViewport.ts` 对实时取景、全屏预演与离屏截图统一接入 `cameraOptics`（`BokehPass` + 可选畸变 + `OutputPass`）：手动距离优先，否则按 `focusObjectId` 逐帧取该对象位置，再否则对到注视点；没有景深也没有畸变时仍走原直接渲染。后处理异常时本视口永久降级为直接渲染，并在控制台警告一次。
- 取景窗“这段镜头”弹层新增景深开关、光圈输入、对焦人物下拉与手动距离输入；镜头表 JSON 输出 `aperture/focusDistance/focusObjectId/focusObject`，CSV/HTML 与提示词带光圈和对焦信息。
- 镜头畸变（`distortion`，-0.2–0.2，正值桶形、负值枕形）与景深共用 `cameraOptics.ts` 后处理链：可单独或叠加渲染，OutputPass 统一负责色调映射与 sRGB；桶形超出源画面的边缘为黑色。镜头表 JSON 输出 `distortion`，CSV/HTML 与提示词标注畸变方向和强度。
- 快门角度 `shutter`（1–360°）随 take 保存、切换、拆分、重采样与镜头操作保留；取景窗“这段镜头”可录入；导出面板“运动模糊”开关写入 `film.motionBlur`。开启后 `renderProgramVideos` 对白模视频与预演小样按镜头做子帧累积（2–5 帧，1080p 最多 4 帧、720p 最多 5 帧），曝光窗居中于帧时间，钳制在当前镜头段内并避开硬切，结束后恢复到精确帧时间；包含人物/物件/机位运动。镜头表 JSON 写顶层 `motionBlur` 与每镜 `shutter`。
- 后处理真实异常时通过视口 `onOpticsFallback` 通知编辑器弹出提示并永久降级为直接渲染；连续 10 个连续预览帧帧间隔超过 1/30 秒时只暂停预览的景深/畸变并提示，不影响正式导出，跳帧的空闲间隔不计入慢帧。2026-01-01 的合成场景基准（24 个盒子，RTX 5060 / Edge D3D11，每帧读回 1 像素同步）：1080p 直接约 0.44ms、景深约 1.17ms、景深+畸变约 1.34ms；720p 直接约 0.61ms、景深约 0.86ms、组合约 0.87ms；SwiftShader 1080p 景深约 428ms（会触发自动降级）。这是后处理管线微基准，不等于完整场景预演耗时。
- 已知边界：实时预览不做运动模糊；景深是薄透镜弥散圆的预览近似，不参与物理成像计算；桶形畸变的黑边是未做源画面 overscan 的结果。

## 四、口型、表情与眼神（表演层）

### 目标
预演人物可按台词时间窗开合口型（viseme）、有基础表情与视线目标；与外部 lip-sync 工具/配音轨对齐。当前系统无内置 lip-sync 提供方，先做预演层近似，并在技能中明确边界。

### 数据与接口
- `performanceDocument.ts` / `performanceClips.ts`：动作片段增加可选 `viseme?: string`、`expression?: string`、`gazeTarget?: string` 通道；台词片段已有时间窗可直接驱动口型。
- `characterAnimations.ts` / `riggedPerson.ts`：为骨骼人物加入口型 blend shape/下颌开合与基础表情参数；胶囊人保持简化（低头/点头）并注明不支持口型。
- `sceneViewport.ts` 在播放/预演渲染时按时间窗混合 viseme 与表情；取景窗显示口型预览。
- `holodeckAgent.ts` / `stageAct`：支持“说台词”自动挂口型时间窗；表情/视线可显式指定。导出镜头表时备注口型/表情状态。

### 验收
- 台词开始/结束时口型起止一致；非说话角色嘴唇静止；换角色/换镜身份与口型不串；无 viseme 数据的旧场景保持原样；明确标注哪些近似是预演级、不是成片级口型。

### 已落地部分
- `riggedPerson.ts` 在内置骨骼人物头部新增 `faceMouth`、双眼白、瞳孔、眉毛网格（作为头骨子物体，不参与蒙皮/静态合批）；`facialActing.ts` 只在面部局部变换上应用下颌开合、嘴宽/圆、眉眼、瞳孔偏移；没有面部网格的胶囊人/旧资产保持原动作。
- `performanceDocument.ts` / `performanceClips.ts` 的姿态事件与片段新增可选 `viseme`、`expression`、`gazeTarget` 字段并校验注视目标；`worldLife.ts` 在每帧身体/动作动画之后按当前片段给 `LifeVisual` 传面部提示，`lifeObjectVisual.ts` 快照/恢复携带面部状态；`gazeTarget` 取场景目标当前世界位置（人物目标抬高到眼位）后换算为头部局部瞳孔偏移。
- `withTalkClips` 生成的骨骼人物“台词·”片段与 `stageDirector` 的交谈步骤自动带 `viseme:"auto"`；`stageDirector` 的 pose 步骤/片段保留 `expression`（六种）与 `gazeTarget`；Agent `stageAct` 的 action 支持 `expression` 和 `gaze`（人名/物体名），并更新工具说明与字段规范化。
- 运行时函数验证：面部网格存在；`viseme:"auto"` 在时间窗内改变嘴形；angry 改变双眉倾斜与眼睑、surprised 抬眉并放大眼睛；gaze 使瞳孔移动；无提示时面部精确复位；`snapshot/restore` 还原面部；`withTalkClips` 生成 `viseme:"auto"`；片段物化保留三字段；Agent 规划生成 `{viseme:"auto", expression:"happy", gazeTarget}`。
- 硬件 WebGL 渲染验证：正面渲染骨骼人物，口型相对中性改变 1187 个像素、happy 2643、angry 1607、surprised+视线 2750；复位到无提示后与中性帧逐像素一致，`gl.getError()` 为 0。
- 尚未实现/边界：口型是台词时间窗的节奏近似，不做音素/音频对齐；胶囊人/旧资产不支持；没有 `viseme` 的旧片段不触发口型动画（内置人物显示新增中性五官）；导出镜头表尚未写口型/表情状态。

## 五、图形化多轨 NLE（后续独立项目）

当前视频节点的 JSON 时间线 + EDL/FCPXML/OTIO 基础导出已可用。图形化 NLE 需要新增画布节点类型/序列 store/时间线 UI/预览播放器与撤销，属于新的产品模块，不与上述四项混做；建议在上述引擎项稳定后单独立项。

## 六、建议推进顺序与验证

1. 预演音轨（先让对白节奏可核验）→ 2. 镜头 take 版本（配合音轨对比）→ 3. 光学/景深 → 4. 口型/表情；每项完成后：仓库类型检查/构建、真实浏览器导出、音画/镜头表/EDL 对账，并同步技能、readme 与本方案状态。
2. 所有实现沿用现有文件/工作区/插件边界，不引入破坏性删除；涉及旧场景数据时按缺省值兼容，不强制迁移旧文件。
