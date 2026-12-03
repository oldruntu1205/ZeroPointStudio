<template>
  <section class="manualPage" aria-labelledby="manualTitle">
    <header class="manualHeader">
      <h2 id="manualTitle">用户手册</h2>
      <p class="manualHint">内容来自仓库 <code>docs/ZeroPoint用户手册.md</code>，改文件后重新构建即可更新。</p>
    </header>
    <div class="manualBody">
      <messageMarkdown :content="manualText" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { defineAsyncComponent } from "vue";
// 单一来源：直接读取仓库 docs 下的手册原文，避免复制出第二份会漂移的内容。
import manualText from "../../../../../../../docs/ZeroPoint用户手册.md?raw";

const messageMarkdown = defineAsyncComponent(() => import("@/components/messageMarkdown.vue"));
</script>

<style lang="scss" scoped>
.manualPage {
  max-width: 980px;
  margin: 0 auto;
  padding: 8px 4px 48px;
}

.manualHeader {
  margin-bottom: 8px;

  > h2 {
    margin: 0 0 6px;
    color: var(--el-text-color-primary);
    font-size: 20px;
    font-weight: 600;
  }
}

.manualHint {
  margin: 0;
  color: var(--el-text-color-secondary);
  font-size: 12px;

  > code {
    padding: 1px 5px;
    border-radius: 4px;
    background: var(--el-fill-color-light);
    font-family: var(--el-font-family-mono, monospace);
  }
}

.manualBody {
  color: var(--el-text-color-regular);
  font-size: 14px;
  line-height: 1.7;

  :deep(table) {
    display: block;
    overflow-x: auto;
  }
}
</style>
