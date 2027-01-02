# ZeroPointStudio

**简体中文** · [English](./README.en.md)

**面向 AI 影视创作的导演、摄影与后期制作工具**

[下载最新 Windows RC（rc-1.4.0-7）](https://github.com/oldruntu1205/ZeroPointStudio/releases/tag/rc-1.4.0-7) · [查看稳定版](https://github.com/oldruntu1205/ZeroPointStudio/releases/latest) · [反馈问题](https://github.com/oldruntu1205/ZeroPointStudio/issues) · [Toonflow 原项目](https://github.com/HBAI-Ltd/Toonflow-app)

ZeroPointStudio 是基于 [HBAI-Ltd/Toonflow-app](https://github.com/HBAI-Ltd/Toonflow-app) 开源项目独立维护的二次开发版本。我们沿用 Toonflow 的无限画布、AI Agent、资产管理和生成工作流，把开发重点放在导演如何设计镜头、摄影机如何运动，以及成片能否保留原本的构图和节奏上。

想象一场戏。一个人推门走进空旷的车站，停下脚步，发现站台尽头还有一个人。

如果第一个镜头就切到人物近景，观众能看清表情，却很难感受到车站有多空、两人隔得有多远。ZeroPointStudio 希望让创作者在生成之前就能决定，**从哪里看、先让观众看见什么、什么时候再靠近人物。**

## 两个项目，不同的产品方向

**Toonflow 官方重点发展团队协作、商业化平台、自动化创作和三维场景能力。**

**ZeroPointStudio 重点发展电影级导演、摄影机控制、生成一致性及专业后期制作。**

两者共享许多基础能力。下表从创作者的使用场景出发，概括我们对两个项目发展侧重的理解。Toonflow 的具体功能与后续规划以[官方仓库](https://github.com/HBAI-Ltd/Toonflow-app)和[版本说明](https://github.com/HBAI-Ltd/Toonflow-app/releases)为准。

| 创作环节 | Toonflow 官方版 | ZeroPointStudio 二开版 |
| --- | --- | --- |
| 组织制作 | 侧重团队协作、平台服务与商业化运营 | 侧重个人创作、本地项目和自选模型，支持本机多窗口同步 |
| 剧本与分镜 | 通过 Agent 和可视化工作流自动推进剧本、分镜与生成 | 结合台词、表演和人物关系，安排定场、正反打、俯仰角和切镜时机 |
| 三维场景 | 侧重场景搭建、资产布置与空间预演 | 在场景中排练演员走位，比较不同焦段、机位、灯光与遮挡关系 |
| 图像与视频生成 | 侧重模型接入、参考素材和生成流程编排 | 用白模、深度图和参考素材传达构图意图，生成后检查偏差 |
| 后期与审片 | 通过画布和扩展工具衔接素材与创作任务 | 侧重逐镜审片、运镜与视差分析、音画拼接和字幕时间调整 |

## 用三个镜头拍出一座空车站

### 01　先交代空间

在三维白模里摆好站台、立柱和两位演员。先试一个广角远景，让走进车站的人只占画面高度的四分之一，留出足够的空间展示空站台和远处的人影。

自动定场会根据人物高度、画幅与焦段计算拍摄距离。你也可以保留多个候选镜头（Take），比较哪个机位更能表现两人之间的距离。

### 02　让摄影机揭示信息

让立柱暂时挡住远处的人。摄影机缓慢横移，近处的立柱先滑出画面，远处的人影逐渐露出。观众和主角在同一刻发现对方。

白模预演支持横移揭示、推拉、环绕和跟拍。你可以先观察前后景视差、调整运动路径，再导出分镜图、深度图或预演视频，作为生成参考。

### 03　最后才切到表情

主角停步，切近景。把生成结果与预演镜头对照，检查第一个远景有没有被模型擅自推近，第二个镜头有没有变成整幅画面的平移，最后一次切镜有没有落在演员反应的瞬间。

首帧质检可辅助判断缩放与位置偏移，人物高度可通过框选测量。成片质检提供视差、运动方向和镜头节奏提示，支持逐镜审核、退回和导出报告。最终取舍由创作者决定。

## 试用 1.4.0 RC1

当前最新为 `rc-1.4.0-7`。本次预发布提供 **短剧工作室、视频复刻、电商工作室** 三个工作台，并改进了白模灯光、剧本调度、本机多窗口协作和视频合成。

1. 从 [GitHub Releases](https://github.com/oldruntu1205/ZeroPointStudio/releases/tag/rc-1.4.0-7) 下载 Windows x64 安装包。建议先备份已有项目，用项目副本试用。
2. 新建项目并打开画布，选择 **白模预演**，放置角色与场景物体。仅做机位预演时，可以先不调用生成模型。
3. 配置自己的图像或视频模型，先用一个短镜头验证构图，再决定是否批量生成。第三方模型服务可能收费。

> [!WARNING]
> RC1 是未签名的 Windows 测试版，系统可能提示未知发布者。请核对下载来源和文件摘要。需要稳定版的用户可前往[最新正式发布页](https://github.com/oldruntu1205/ZeroPointStudio/releases/latest)。

**ZeroPointStudio-1.4.0-Setup.exe · SHA256**

```text
A6BF4AC415CF5FC6E80C3B0E446CA5C428F10926C51D66A5DC1892D2E72EAEA3
```

### 各 RC 版本下载（Windows x64）

RC-1.4.0 系列均为预发布、未签名测试版；每个 Release 页面还提供源代码压缩包。下表「下载」列直接指向该版本的 Windows 安装包：

| 版本 | 下载 | 主要更新 |
| --- | --- | --- |
| [rc-1.4.0-7](https://github.com/oldruntu1205/ZeroPointStudio/releases/tag/rc-1.4.0-7) | [ZeroPointStudio-1.4.0-Setup.exe](https://github.com/oldruntu1205/ZeroPointStudio/releases/download/rc-1.4.0-7/ZeroPointStudio-1.4.0-Setup.exe) | 视频复刻上传 404 与参考视频 200MB 上限修复（当前最新） |
| [rc-1.4.0-6](https://github.com/oldruntu1205/ZeroPointStudio/releases/tag/rc-1.4.0-6) | [ZeroPointStudio-1.4.0-Setup.exe](https://github.com/oldruntu1205/ZeroPointStudio/releases/download/rc-1.4.0-6/ZeroPointStudio-1.4.0-Setup.exe) | 短剧新建支持选择风格；三个工作台返回首页 |
| [rc-1.4.0-5](https://github.com/oldruntu1205/ZeroPointStudio/releases/tag/rc-1.4.0-5) | [ZeroPointStudio-1.4.0-Setup.exe](https://github.com/oldruntu1205/ZeroPointStudio/releases/download/rc-1.4.0-5/ZeroPointStudio-1.4.0-Setup.exe) | 首页版本更新入口修复 |
| [rc-1.4.0-4](https://github.com/oldruntu1205/ZeroPointStudio/releases/tag/rc-1.4.0-4) | [ZeroPointStudio-1.4.0-Setup.exe](https://github.com/oldruntu1205/ZeroPointStudio/releases/download/rc-1.4.0-4/ZeroPointStudio-1.4.0-Setup.exe) | 电商工作台对话修复 |
| [rc-1.4.0-3](https://github.com/oldruntu1205/ZeroPointStudio/releases/tag/rc-1.4.0-3) | [ZeroPointStudio-1.4.0-Setup.exe](https://github.com/oldruntu1205/ZeroPointStudio/releases/download/rc-1.4.0-3/ZeroPointStudio-1.4.0-Setup.exe) | 画布恢复修复 |
| [rc-1.4.0-2](https://github.com/oldruntu1205/ZeroPointStudio/releases/tag/rc-1.4.0-2) | [ZeroPointStudio-1.4.0-Setup.exe](https://github.com/oldruntu1205/ZeroPointStudio/releases/download/rc-1.4.0-2/ZeroPointStudio-1.4.0-Setup.exe) | 1.4.0 RC1 早期预发布 |
| [rc-1.4.0-1](https://github.com/oldruntu1205/ZeroPointStudio/releases/tag/rc-1.4.0-1) | [toonflow-1.4.0-Setup.exe](https://github.com/oldruntu1205/ZeroPointStudio/releases/download/rc-1.4.0-1/toonflow-1.4.0-Setup.exe) | 首个 1.4.0 RC1 预发布（安装包沿用历史名称 toonflow） |

## 当前能力与限制

- **生成一致性**　白模中的摄影机轨迹可以精确预演。生成模型对参考素材和运镜指令的支持各异，成片仍可能改变构图或运动路径。
- **深度控制**　深度生图需另行配置本地 ComfyUI 和匹配的 Depth ControlNet 模型。普通参考图接口无法提供同等的深度约束。
- **后期制作**　当前提供视频拼接、音频处理、字幕时序调整和逐镜质检。复杂调色、混音与精细剪辑可继续在专业后期软件中完成。
- **协作范围**　RC1 支持同一台电脑、同一服务进程内的多窗口同步。跨设备多人协作与多租户成员权限隔离尚未开放。

## 参与反馈

欢迎通过 [Issues](https://github.com/oldruntu1205/ZeroPointStudio/issues) 分享遇到的问题。反馈镜头效果时，建议附上脱敏后的白模截图、生成结果、画幅、焦段和预期效果。同一机位的前后对照最有助于定位偏差。

## 致谢与许可

感谢 **HBAI-Ltd** 和所有 [Toonflow 贡献者](https://github.com/HBAI-Ltd/Toonflow-app/graphs/contributors) 为开源 AI 视频创作提供的基础。

ZeroPointStudio 由本项目独立维护，与 Toonflow 官方分别发布。项目采用 [MIT License](https://github.com/oldruntu1205/ZeroPointStudio/blob/main/LICENSE)，保留上游版权声明。
