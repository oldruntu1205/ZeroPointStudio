# ZeroPointStudio

[简体中文](./README.md) · **English**

**Directing, cinematography, and post-production tools for AI filmmaking**

[Download the latest Windows RC (rc-1.4.0-7)](https://github.com/oldruntu1205/ZeroPointStudio/releases/tag/rc-1.4.0-7) · [Stable release](https://github.com/oldruntu1205/ZeroPointStudio/releases/latest) · [Report an issue](https://github.com/oldruntu1205/ZeroPointStudio/issues) · [Toonflow upstream](https://github.com/HBAI-Ltd/Toonflow-app)

ZeroPointStudio is an independently maintained fork of the open-source project [HBAI-Ltd/Toonflow-app](https://github.com/HBAI-Ltd/Toonflow-app). We build on Toonflow’s infinite canvas, AI agents, asset management, and generation workflows. Our focus is on how directors compose shots, how the camera moves, and how closely the finished footage follows the intended framing and rhythm.

Picture a scene. Someone pushes open a door and steps into a vast, quiet train station. They stop. At the far end of the platform stands another person.

Open on a close-up and the audience can read the character’s expression, but they may miss how empty the station feels or how far apart the two people are. ZeroPointStudio lets you make those choices before you generate a shot. **Where should the camera be? What should the audience see first? When should we move closer?**

## Two projects, different priorities

**Toonflow focuses on team collaboration, commercial platform services, creative automation, and 3D scene tools.**

**ZeroPointStudio focuses on cinematic direction, camera control, consistency between previsualization and generated footage, and professional post-production.**

The projects share many capabilities. This comparison reflects our understanding of their priorities from a filmmaker’s perspective. For Toonflow’s features and roadmap, see the [official repository](https://github.com/HBAI-Ltd/Toonflow-app) and [release notes](https://github.com/HBAI-Ltd/Toonflow-app/releases).

| Production stage | Toonflow (upstream) | ZeroPointStudio (fork) |
| --- | --- | --- |
| Production workflow | Team collaboration, platform services, and commercial operations | Individual creators, local projects, model choice, and synchronization across windows on one computer |
| Scripts and storyboards | Agents and visual workflows automate scripting, storyboarding, and generation | Dialogue, performance, and character relationships guide establishing shots, shot/reverse shot, camera angles, and cut timing |
| 3D scenes | Scene construction, asset placement, and spatial previsualization | Rehearse actor blocking and compare focal lengths, camera positions, lighting, and what each angle reveals or hides |
| Image and video generation | Model integration, reference media, and generation workflows | Use 3D blockouts, depth maps, and reference media to convey framing, then check the results for deviations |
| Post-production and review | Canvas and extensions connect assets with production tasks | Shot-by-shot review, camera movement and parallax analysis, audio and video assembly, and subtitle timing |

## An empty station in three shots

### 01 Establish the space

Build a simple 3D blockout with the platform, a column, and two actors. Try a wide-angle long shot. Let the figure entering the station fill just a quarter of the frame height, leaving room for the empty platform and the distant figure.

Automatic establishing shots use character height, aspect ratio, and focal length to calculate camera distance. Save several takes and compare which camera position best conveys the distance between the two people.

### 02 Let the camera reveal the second figure

Start with the column hiding the person at the far end of the platform. As the camera tracks slowly sideways, the nearby column slides out of frame, gradually revealing the distant figure. The audience and the protagonist spot the other person at the same moment.

In 3D previsualization (previs), you can try lateral reveals, dolly moves, orbits, and follow shots. Watch how the foreground moves relative to the background, adjust the camera path, then export storyboard frames, depth maps, or a previs video as generation references.

### 03 Save the close-up for the reaction

As the protagonist stops, cut to a close-up. Compare the generated footage with the previs. Did the model tighten the opening wide shot? Did the second shot slide the entire image sideways? Does the final cut land on the actor’s reaction?

First-frame checks help detect changes in scale and position. Draw a bounding box around a character to measure their height in the frame. Footage analysis flags possible issues with parallax, movement direction, and pacing. Review each shot, send it back for revision, or export a report. The final call is yours.

## Try 1.4.0 RC1

The latest RC is `rc-1.4.0-7`. This prerelease includes three workspaces — **Short Drama Studio, Video Remake, and E-commerce Studio** — and improves lighting in 3D previs, script-driven blocking, multi-window collaboration on one computer, and video assembly.

1. Download the Windows x64 installer from [GitHub Releases](https://github.com/oldruntu1205/ZeroPointStudio/releases/tag/rc-1.4.0-7). Back up existing projects and test with a copy.
2. Create a project, open the canvas, and select **3D Previs (白模预演)**. Place your characters and scene objects. You can rehearse camera positions without calling a generative model.
3. Configure your preferred image or video model. Generate one short shot to check the framing before starting a batch. Third-party model providers may charge for generation.

> [!WARNING]
> RC1 is an unsigned Windows test build. Windows may display an unknown publisher warning. Verify the download source and checksum. For the stable version, see the [latest stable release](https://github.com/oldruntu1205/ZeroPointStudio/releases/latest).

**ZeroPointStudio-1.4.0-Setup.exe · SHA256**

```text
A6BF4AC415CF5FC6E80C3B0E446CA5C428F10926C51D66A5DC1892D2E72EAEA3
```

### All RC downloads (Windows x64)

All 1.4.0 RC builds are unsigned test prereleases. Each release page also includes source archives; the download links below go directly to the Windows installer:

| Release | Installer | Changes |
| --- | --- | --- |
| [rc-1.4.0-7](https://github.com/oldruntu1205/ZeroPointStudio/releases/tag/rc-1.4.0-7) | [ZeroPointStudio-1.4.0-Setup.exe](https://github.com/oldruntu1205/ZeroPointStudio/releases/download/rc-1.4.0-7/ZeroPointStudio-1.4.0-Setup.exe) | Video Remake upload 404 and 200MB reference-video limit fixes (latest RC) |
| [rc-1.4.0-6](https://github.com/oldruntu1205/ZeroPointStudio/releases/tag/rc-1.4.0-6) | [ZeroPointStudio-1.4.0-Setup.exe](https://github.com/oldruntu1205/ZeroPointStudio/releases/download/rc-1.4.0-6/ZeroPointStudio-1.4.0-Setup.exe) | Short Drama style selection; return-home button in all three workspaces |
| [rc-1.4.0-5](https://github.com/oldruntu1205/ZeroPointStudio/releases/tag/rc-1.4.0-5) | [ZeroPointStudio-1.4.0-Setup.exe](https://github.com/oldruntu1205/ZeroPointStudio/releases/download/rc-1.4.0-5/ZeroPointStudio-1.4.0-Setup.exe) | Home-page update entry fix |
| [rc-1.4.0-4](https://github.com/oldruntu1205/ZeroPointStudio/releases/tag/rc-1.4.0-4) | [ZeroPointStudio-1.4.0-Setup.exe](https://github.com/oldruntu1205/ZeroPointStudio/releases/download/rc-1.4.0-4/ZeroPointStudio-1.4.0-Setup.exe) | E-commerce workbench conversation fix |
| [rc-1.4.0-3](https://github.com/oldruntu1205/ZeroPointStudio/releases/tag/rc-1.4.0-3) | [ZeroPointStudio-1.4.0-Setup.exe](https://github.com/oldruntu1205/ZeroPointStudio/releases/download/rc-1.4.0-3/ZeroPointStudio-1.4.0-Setup.exe) | Canvas restore fix |
| [rc-1.4.0-2](https://github.com/oldruntu1205/ZeroPointStudio/releases/tag/rc-1.4.0-2) | [ZeroPointStudio-1.4.0-Setup.exe](https://github.com/oldruntu1205/ZeroPointStudio/releases/download/rc-1.4.0-2/ZeroPointStudio-1.4.0-Setup.exe) | Early 1.4.0 RC1 prerelease |
| [rc-1.4.0-1](https://github.com/oldruntu1205/ZeroPointStudio/releases/tag/rc-1.4.0-1) | [toonflow-1.4.0-Setup.exe](https://github.com/oldruntu1205/ZeroPointStudio/releases/download/rc-1.4.0-1/toonflow-1.4.0-Setup.exe) | First 1.4.0 RC1 prerelease (installer kept the historical toonflow name) |

## Current capabilities and limitations

- **Generation consistency** — You can rehearse precise camera paths in previs. Models vary in how they interpret reference media and camera instructions, so the generated framing and motion may differ.
- **Depth control** — Depth-guided image generation requires a local ComfyUI installation and a compatible Depth ControlNet model. Standard reference-image inputs do not provide the same depth constraints.
- **Post-production** — Current tools cover video assembly, audio processing, subtitle timing, and shot-by-shot quality checks. You can finish complex color grading, mixing, and fine editing in dedicated post-production software.
- **Collaboration** — RC1 synchronizes windows connected to the same server process on one computer. Cross-device collaboration and member-level access controls for multi-tenant deployments are not yet available.

## Feedback

Please report problems through [Issues](https://github.com/oldruntu1205/ZeroPointStudio/issues). For framing or camera movement issues, remove sensitive details and include a previs screenshot, the generated result, the aspect ratio, the focal length, and what you expected to see. A side-by-side comparison from the same camera position is especially helpful.

## Credits and license

Thank you to **HBAI-Ltd** and all [Toonflow contributors](https://github.com/HBAI-Ltd/Toonflow-app/graphs/contributors) for laying the groundwork for open-source AI video creation.

ZeroPointStudio is maintained independently and released separately from Toonflow. It uses the [MIT License](https://github.com/oldruntu1205/ZeroPointStudio/blob/main/LICENSE) and retains the upstream copyright notice.
