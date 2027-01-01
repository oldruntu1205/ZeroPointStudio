# 白模预演TrumanMap

在画布中搭建三维白模场景：用 AI、整套影视景或素材库布景，安排人物走位与对白，自动分镜运镜，并导出预演小样、镜头表和分镜图，适合拍摄前的白模预演。

## 输入与输出

- 输入支持剧本或说明文字；连接后 AI 和按对白分镜以它为准，场景为空时可“按剧本一键预演”。
- 右上角“导出”可勾选导出预演小样（MP4，720p 或 1080p）、镜头表（含每镜截图的网页，可打印或另存 PDF）和分镜到画布。
- 分镜到画布会在节点右侧逐镜创建图片节点，可继续连接图生图、图生视频；需要启用图片节点插件。

## 使用方法

1. 点击节点封面打开场景编辑器。
2. 搭景：空场景可选一键布景中的常见影视景、粘贴剧本，或在对话框描述要求让 AI 搭建；也可从素材库拖入建筑、家具和人物，用画笔铺地形、地貌、道路和河流。
3. 演绎：拖动人物脚底的蓝圈画出走位路线，点击锚点调整到达时间、速度和停靠；也可让 AI 安排表演和动作。
4. 分镜：在时间轴点击“分镜”自动排机位并剪辑，或按对白分镜；在取景窗中调整景别、焦段、传感器画幅、景深对焦、畸变和运镜；台词动作会为骨骼人物自动挂预演级口型。
5. 光照：在“世界 → 光照”一键切换日戏、黄昏、夜戏、阴天或雨夜，再按需细调。
6. 按 Ctrl+S 保存，关闭场景时自动保存；完成后从右上角导出。

## 操作

- 滚轮朝鼠标所指位置推近或拉远；按住右键环视，WASD 飞行，此时滚轮调整移动速度。
- 按住物体可直接拖动；框选多件后可整批拖动，滚轮或 R 旋转，Shift 抬高，Ctrl+D 复制。
- 场景编辑支持撤销和重做。

## AI

- 对话使用 ZeroPoint AI Studio Agent 中配置的文本模型，模型需要支持工具调用；每次最多附 4 张参考图。
- 新建造型时使用内置的“白模预演TrumanMap”建模工具；首次使用需联网下载建模引擎，服务端需要 Node.js 22.2 及以上。

场景保存在工作区的 `assets/<节点ID>/scene.json`，生成的模型也保存在该目录；插件不会自动删除作品或缓存。

## 当前导出与能力边界

- 导出项：分镜图、四视图、白模视频、场景微缩图、分镜脚本、预演小样、镜头表 HTML（可打印/下 CSV）、CMX3600 EDL、字幕 SRT/VTT、结构化镜头表 JSON（含 schemaVersion、帧率、时长、镜号、景别/机位/焦段/运镜/入画人物/台词与结构化 dialogue）。
- 预演小样默认 24fps，导出面板可在 24/25/30fps 间切换（同时写入镜头表 JSON 与 EDL）；720p/1080p（长边 1280/1920）。台词烧录为字幕。导出面板可“添加音轨”（最多 8 条，存于 `film.audio`，含 `path/volume/offset`），导出预演小样时由宿主 FFmpeg 把音轨混入视频（视频流复制、音频重编码 AAC/Opus）；编辑器内实时预览不播放音轨，白模逐镜片段不混入音轨。对白节奏仍以台词表与 SRT/VTT 为准，音轨是临时参考铺轨。
- 镜头 take：取景窗“这段镜头”弹层里可填写 take 名、“存当前”（把当前机位/轨迹/关键点/跟踪/手持/front 与 take 名存为备选 take）、“T2/T3…”或名称切换备选（当前 take 存回备选，备注不随 take 切换）、“删”删除最后一个备选、“对比”按当前播放位置并排渲染当前 take 与全部备选 take 的画面（只读，不改场景）；每个镜头段最多 16 个备选。导出、EDL、镜头表按当前采用的 take 生效。Agent 可通过 `worldCameras.takes` 按成片镜号执行 save（可带 name）/switch/delete，返回每个镜头的 takeName 与备选 `{ id, name? }`。
- 传感器画幅：取景窗“这段镜头”弹层可选全画幅（1×）、Super 35（1.5×）、M4/3（2×）。同焦段下按裁切倍率收窄视角，实时取景、视锥、白模视频、分镜图、预演小样、景别与入画判断、镜头表（JSON 的 `sensor` 与 `equivalentFocalLength`、CSV 列、HTML 标签）统一生效；镜头表按当前 take 的传感器生成。
- 景深与对焦：取景窗“这段镜头”弹层可开启景深并设光圈（f/1–f/22，越小越浅）；对焦可选“注视点（自动）”、某个人物（焦点跟随人物位置）或填手动距离（米，覆盖对象对焦）。开启后实时取景、全屏预演、白模视频、预演小样和逐镜分镜图使用同一套 Bokeh 景深；关闭时保持原直接渲染。镜头表 JSON 输出 `aperture/focusDistance/focusObjectId/focusObject`，CSV/HTML 与提示词显示光圈和对焦。景深为预览近似；后处理真实异常时在控制台警告、弹出提示并将该视口降级为普通渲染（影响导出）；连续 10 个连续预览帧帧间隔超过 1/30 秒时只自动关闭预览的景深/畸变并提示，正式导出仍保留后处理。
- 镜头畸变：取景窗“这段镜头”弹层可设径向畸变（-0.2–0.2，正值桶形、负值枕形，0/不设关闭）。实时取景、全屏预演、白模视频、分镜图与预演小样统一应用，可与景深叠加；桶形超出源画面的边缘显示黑色。镜头表 JSON 输出 `distortion`，CSV/HTML 与提示词标注畸变方向和强度。后处理异常时畸变与景深一起降级为普通渲染。
- 快门与运动模糊：取景窗“这段镜头”弹层可设快门角度（1–360°，默认 180°）。导出面板“运动模糊”开关（存于 `film.motionBlur`，默认关）开启后，导出的白模视频与预演小样按各镜头快门角度在曝光窗内做 2–5 个子帧累积（1080p 最多 4 帧、720p 最多 5 帧），包含人物、物件与机位运动；采样限制在当前镜头段内，不跨硬切，首尾曝光窗被范围钳制。镜头表 JSON 写顶层 `motionBlur` 与每镜 `shutter`，CSV/HTML/提示词在设置快门时显示。编辑器实时预览、取景窗和镜头表静帧不做运动模糊；开启会明显增加导出耗时。
- 口型、表情与眼神：内置骨骼人物新增嘴、眼白、瞳孔和眉毛网格（中性状态可见，不影响骨骼与动作）。姿态片段支持可选 `viseme`（auto/open/wide/round/closed/rest）、`expression`（neutral/happy/sad/angry/surprised/thinking）、`gazeTarget`（场景物体 id）；Agent `stageAct` 的 actions 支持 `expression` 和内联 `gaze`（人名/物体名），交谈/看向/等待动作会带上。`withTalkClips` 生成的“台词·”骨骼人物片段和 Agent 交谈动作自动带 `viseme:"auto"`；无字段或非说话时嘴闭合不动。`gazeTarget` 逐帧取目标世界位置驱动瞳孔，表情改变眉眼与嘴形；快照/撤销恢复面部状态。口型是台词时间窗内的预演级近似，不是音素/音频对齐的成片 lip-sync；胶囊人与旧资产不支持口型表情（保持原动作）；没有 `viseme` 的旧片段不触发说话口型（人物仍显示新增的中性五官）。
- 当前**没有**实时预览运动模糊、镜头表备注口型/表情状态；EDL 只切预演小样（视频轨），不是正式成片的完整工程；也没有 FCPXML/AAF/OTIO。需要这些能力时使用外部剪辑/三维工具，或在 Agent 侧使用视频节点的多轨时间线工具并复核导入结果。

## 许可

本地素材为原创程序化几何。AI 部分派生自 Holodeck（MIT），其 examples 数据为 CC0，范围见 https://github.com/instruktlabs/holodeck/blob/96eb3121e62f15aa7e761d75cbbfa3efcdbafda2/LICENSING.md 。

人形动作来自 Quaternius 的 Universal Animation Library（https://quaternius.com/packs/universalanimationlibrary.html 及 https://quaternius.com/packs/universalanimationlibrary2.html ），采用 CC0 1.0 Universal，已重定向到插件人物骨架。

以下 MIT 条款适用于 Holodeck 派生内容和加载解压器 fzstd 0.1.1：

MIT License

Holodeck: Copyright (c) 2026 Matthew Kissinger
fzstd: Copyright (c) 2020 Arjun Barrett

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

SunCalc 2.1.1（BSD-2-Clause），来源 https://github.com/mourner/suncalc/tree/v2.1.1 。

Copyright (c) 2026, Volodymyr Agafonkin
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are
permitted provided that the following conditions are met:

   1. Redistributions of source code must retain the above copyright notice, this list of
      conditions and the following disclaimer.

   2. Redistributions in binary form must reproduce the above copyright notice, this list
      of conditions and the following disclaimer in the documentation and/or other materials
      provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY
EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE
COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION)
HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR
TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
