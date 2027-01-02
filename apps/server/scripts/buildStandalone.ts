import { $ } from "bun";
import { existsSync, readdir, rm } from "@toonflow/file";
import { resolve } from "node:path";

const projectDir = resolve(import.meta.dirname, "../../..");

// ACT: Bun 1.3.14 在 Linux 的 --filter 会误读小驼峰目录；修复后可复用根目录的批量构建命令。
for (const group of ["nodes", "tools", "ext", "panel"]) {
  const groupDirectory = resolve(projectDir, "packages", group);
  await rm(resolve(projectDir, "build", group), { recursive: true, force: true });
  for (const entry of await readdir(groupDirectory, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    await $`${process.execPath} run build`
      .cwd(resolve(groupDirectory, entry.name))
      .env({ ...process.env, NODE_ENV: "production" });
  }
}

// ACT: 独立服务必须包含三个工作台；构建产物缺失直接报错，避免部署后面板缺失。
const missingPanels = ["ecommerceStudio.panel.js", "shortDramaStudio.panel.js", "videoRemake.panel.js"]
  .filter(name => !existsSync(resolve(projectDir, "build/panel", name)));
if (missingPanels.length) throw new Error(`面板构建产物缺失：${missingPanels.join("、")}；请检查 packages/panel 的构建。`);

await $`${process.execPath} run build`.cwd(resolve(projectDir, "apps/web"));
await $`${process.execPath} run build`.cwd(resolve(projectDir, "apps/server"));
