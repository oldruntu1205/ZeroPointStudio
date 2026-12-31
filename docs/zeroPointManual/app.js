/* ZeroPoint AI Studio 交互式操作手册 —— 交互脚本，无外部依赖 */
(() => {
  "use strict";

  const root = document.documentElement;
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const chapters = $$(".chapter");
  if (!chapters.length) return;
  const byId = new Map(chapters.map((chapter) => [chapter.id, chapter]));
  const storePrefix = "zeroPointManualV1:";
  const readStore = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(storePrefix + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      try { localStorage.setItem(storePrefix + key, JSON.stringify(value)); } catch { /* 隐私模式或存储关闭时静默降级 */ }
    },
  };
  const readIds = new Set(readStore.get("readChapters", []));
  const checkedIds = new Set(readStore.get("checks", []));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let currentId = "";

  const checkSvg = '<svg class="icon sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg>';
  const copySvg = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
  const sunSvg = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const moonSvg = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.3 8.3 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>';

  function make(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }
  function cleanText(value) {
    return value.replace(/\s+/g, " ").trim();
  }
  function escapeHtml(value) {
    return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  }
  function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  /* ── 主题 ───────────────────────────────────────────── */
  const themeButton = $("#themeToggle");
  function applyTheme(theme) {
    root.dataset.theme = theme;
    if (!themeButton) return;
    const isDark = theme === "dark";
    themeButton.innerHTML = isDark ? sunSvg : moonSvg;
    const label = isDark ? "切换到浅色主题" : "切换到深色主题";
    themeButton.title = label;
    themeButton.setAttribute("aria-label", label);
  }
  let theme = root.dataset.theme || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  applyTheme(theme);
  themeButton?.addEventListener("click", () => {
    theme = theme === "dark" ? "light" : "dark";
    applyTheme(theme);
    try { localStorage.setItem("zeroPointManualTheme", theme); } catch { /* noop */ }
  });

  /* ── 侧栏导航、章节页脚与翻页 ─────────────────────── */
  const sideNav = $("#sideNav");
  let groupBlock = null;
  chapters.forEach((chapter, index) => {
    const group = chapter.dataset.group || "手册";
    if (!groupBlock || groupBlock.dataset.group !== group) {
      groupBlock = make("div", "navGroup");
      groupBlock.dataset.group = group;
      groupBlock.appendChild(make("p", "navGroupLabel", group));
      sideNav.appendChild(groupBlock);
    }
    const link = make("a", "navItem");
    link.href = "#" + chapter.id;
    link.dataset.navId = chapter.id;
    link.title = chapter.dataset.title || chapter.id;
    link.append(make("span", "navNum", chapter.dataset.num || String(index + 1).padStart(2, "0")));
    link.append(make("span", "navLabel", chapter.dataset.nav || chapter.dataset.title || chapter.id));
    const check = make("span", "navCheck");
    check.innerHTML = checkSvg;
    check.setAttribute("aria-hidden", "true");
    link.append(check);
    groupBlock.appendChild(link);

    const footer = make("footer", "chapterFooter");
    const readButton = make("button", "markReadBtn");
    readButton.type = "button";
    readButton.dataset.markRead = chapter.id;
    footer.append(readButton);
    const pager = make("nav", "pager");
    pager.setAttribute("aria-label", "章节翻页");
    const previous = chapters[index - 1];
    const next = chapters[index + 1];
    if (previous) {
      const prevLink = make("a", "pagerLink prev");
      prevLink.href = "#" + previous.id;
      prevLink.append(make("span", "pagerLabel", "← 上一章"));
      prevLink.append(make("span", "pagerTitle", previous.dataset.title || previous.id));
      pager.append(prevLink);
    } else {
      pager.append(make("span", "pagerLink empty"));
    }
    if (next) {
      const nextLink = make("a", "pagerLink next");
      nextLink.href = "#" + next.id;
      nextLink.append(make("span", "pagerLabel", "下一章 →"));
      nextLink.append(make("span", "pagerTitle", next.dataset.title || next.id));
      pager.append(nextLink);
    }
    footer.append(pager);
    chapter.append(footer);
  });
  const chapterTotal = chapters.length;
  const readCount = $("#readCount");
  const chapterTotalNode = $("#chapterTotal");
  if (chapterTotalNode) chapterTotalNode.textContent = String(chapterTotal);

  function renderReadState() {
    const count = chapters.filter((chapter) => readIds.has(chapter.id)).length;
    if (readCount) readCount.textContent = String(count);
    const fill = $(".readBarFill");
    if (fill) fill.style.width = `${chapterTotal ? Math.round((count / chapterTotal) * 100) : 0}%`;
    $$(".navItem").forEach((link) => link.classList.toggle("read", readIds.has(link.dataset.navId)));
    const chapter = byId.get(currentId);
    if (!chapter) return;
    const readButton = $(".markReadBtn", chapter);
    if (!readButton) return;
    const isRead = readIds.has(chapter.id);
    readButton.classList.toggle("isRead", isRead);
    readButton.innerHTML = checkSvg + `<span>${isRead ? "已读 · 取消标记" : "标记本章已读"}</span>`;
    readButton.setAttribute("aria-pressed", String(isRead));
  }

  document.addEventListener("click", (event) => {
    const readButton = event.target.closest("[data-mark-read]");
    if (readButton) {
      const id = readButton.dataset.markRead;
      if (readIds.has(id)) readIds.delete(id);
      else readIds.add(id);
      readStore.set("readChapters", Array.from(readIds));
      renderReadState();
      return;
    }
    const anchor = event.target.closest('a[href^="#"]');
    if (anchor && byId.has(anchor.getAttribute("href").slice(1))) {
      event.preventDefault();
      showChapter(anchor.getAttribute("href").slice(1));
    }
  });

  /* ── 目录、章节切换、进度与阅读位置 ───────────────── */
  const pageToc = $("#pageToc");
  function buildToc(chapter) {
    if (!pageToc) return;
    pageToc.innerHTML = "";
    const headings = $$("h2", chapter).filter((heading) => !heading.closest("[data-no-toc]"));
    if (!headings.length) return;
    const title = make("p", "tocTitle", "本页目录");
    pageToc.append(title);
    headings.forEach((heading, index) => {
      if (!heading.id) heading.id = `${chapter.id}-section-${index + 1}`;
      const link = make("button", "tocLink", cleanText(heading.textContent));
      link.type = "button";
      link.dataset.tocTarget = heading.id;
      pageToc.append(link);
    });
  }
  function revealTarget(target) {
    if (!target || !target.isConnected) return;
    target.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
    target.classList.remove("flash");
    void target.offsetWidth;
    target.classList.add("flash");
    window.setTimeout(() => target.classList.remove("flash"), 1900);
  }
  function ensureTargetVisible(target) {
    const pane = target.closest("[data-pane]");
    if (pane && pane.hidden) {
      const tabs = pane.closest(".tabs");
      const tab = tabs && $(`[data-tab="${pane.dataset.pane}"]`, tabs);
      tab?.click();
    }
    const stepPanel = target.closest("[data-step-panel]");
    if (stepPanel && stepPanel.hidden) {
      const stepper = stepPanel.closest(".workflowStepper");
      const step = stepper && $(`[data-step="${stepPanel.dataset.stepPanel}"]`, stepper);
      step?.click();
    }
    const details = target.closest("details");
    if (details && !details.open) details.open = true;
  }
  function showChapter(id, options = {}) {
    const chapter = byId.get(id) || chapters[0];
    if (!byId.has(id) && options.fromUrl) {
      history.replaceState(null, "", "#" + chapter.id);
    }
    const changed = chapter.id !== currentId;
    currentId = chapter.id;
    chapters.forEach((item) => { item.hidden = item !== chapter; });
    $$(".navItem").forEach((link) => {
      const active = link.dataset.navId === currentId;
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    const crumb = $("#crumbTitle");
    if (crumb) crumb.textContent = chapter.dataset.nav || chapter.dataset.title || chapter.id;
    document.title = `${chapter.dataset.title || chapter.dataset.nav || chapter.id} · ZeroPoint AI Studio 操作手册`;
    buildToc(chapter);
    renderReadState();
    document.body.classList.remove("navOpen");
    $("#menuToggle")?.setAttribute("aria-expanded", "false");
    if (options.push !== false && location.hash !== "#" + chapter.id) history.pushState({ chapter: chapter.id }, "", "#" + chapter.id);
    if (options.target) {
      window.scrollTo({ top: 0, behavior: "auto" });
      requestAnimationFrame(() => requestAnimationFrame(() => {
        ensureTargetVisible(options.target);
        requestAnimationFrame(() => revealTarget(options.target));
      }));
    } else if (changed || options.scroll !== false) {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
    updateScrollUi();
  }

  const progressFill = $("#progressFill");
  const toTop = $("#toTop");
  let scrollQueued = false;
  function updateScrollUi() {
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    if (progressFill) progressFill.style.width = `${(progress * 100).toFixed(2)}%`;
    toTop?.classList.toggle("show", window.scrollY > 480);
    const chapter = byId.get(currentId);
    if (!chapter) return;
    const links = $$(".tocLink", pageToc || document);
    if (!links.length) return;
    const headings = $$("h2", chapter);
    let activeHeading = headings[0]?.id || "";
    headings.forEach((heading) => {
      if (heading.getBoundingClientRect().top <= 135) activeHeading = heading.id;
    });
    links.forEach((link) => link.classList.toggle("active", link.dataset.tocTarget === activeHeading));
  }
  function queueScrollUi() {
    if (scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => { scrollQueued = false; updateScrollUi(); });
  }
  window.addEventListener("scroll", queueScrollUi, { passive: true });
  window.addEventListener("resize", queueScrollUi);
  pageToc?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-toc-target]");
    if (!button) return;
    const target = document.getElementById(button.dataset.tocTarget);
    if (target) target.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
  });
  toTop?.addEventListener("click", () => window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }));
  window.addEventListener("hashchange", () => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (byId.has(id) && id !== currentId) showChapter(id, { push: false });
  });
  window.addEventListener("popstate", () => {
    const id = decodeURIComponent(location.hash.slice(1));
    showChapter(byId.has(id) ? id : chapters[0].id, { push: false });
  });

  /* ── 移动端侧栏 ───────────────────────────────────── */
  const menuToggle = $("#menuToggle");
  const scrim = $("#scrim");
  menuToggle?.addEventListener("click", () => {
    document.body.classList.toggle("navOpen");
    menuToggle.setAttribute("aria-expanded", String(document.body.classList.contains("navOpen")));
  });
  scrim?.addEventListener("click", () => {
    document.body.classList.remove("navOpen");
    menuToggle?.setAttribute("aria-expanded", "false");
  });

  /* ── 标签页 ───────────────────────────────────────── */
  document.addEventListener("click", (event) => {
    const tab = event.target.closest("[data-tab]");
    if (!tab) return;
    const scope = tab.closest(".tabs");
    if (!scope) return;
    const key = tab.dataset.tab;
    $$("[data-tab]", scope).forEach((button) => {
      const selected = button === tab;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    $$("[data-pane]", scope).forEach((pane) => { pane.hidden = pane.dataset.pane !== key; });
    if (scope.classList.contains("tabsSearchable")) buildSearchIndex();
  });
  $$(".tabNav").forEach((nav) => {
    nav.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      const buttons = $$('[role="tab"]', nav);
      const current = buttons.indexOf(document.activeElement);
      if (current < 0) return;
      event.preventDefault();
      let target = current;
      if (event.key === "ArrowRight") target = (current + 1) % buttons.length;
      if (event.key === "ArrowLeft") target = (current - 1 + buttons.length) % buttons.length;
      if (event.key === "Home") target = 0;
      if (event.key === "End") target = buttons.length - 1;
      buttons[target].focus();
      buttons[target].click();
    });
  });

  /* ── 工作流步进器 ─────────────────────────────────── */
  $$(".workflowStepper").forEach((stepper) => {
    stepper.addEventListener("click", (event) => {
      const button = event.target.closest("[data-step]");
      if (!button) return;
      const key = button.dataset.step;
      $$("[data-step]", stepper).forEach((item) => {
        const active = item === button;
        item.classList.toggle("active", active);
        item.setAttribute("aria-pressed", String(active));
      });
      $$("[data-step-panel]", stepper).forEach((panel) => { panel.hidden = panel.dataset.stepPanel !== key; });
    });
  });

  /* ── 界面地图热点 ─────────────────────────────────── */
  const hotspotData = {
    top: {
      kicker: "A · 顶部",
      title: "项目名、画布切换与面板切换",
      desc: "工作区左上角显示项目名和当前画布名称。点击画布名称会展开画布列表，可以搜索、创建新画布和画布文件夹。顶部中间的「画布 / 文档」开关决定你现在是在排节点，还是在读稿、改文件。",
      tip: "手册示例：点画布名 → 「＋ 新增画布」→ 输入「第01集 · 出片」→ Enter 保存。",
    },
    tree: {
      kicker: "B · 文件树",
      title: "文档面板里的工作区文件",
      desc: "把顶部面板切到「文档」后，左侧是工作区的真实文件树：工作稿、画布、节点正文都在这里。新建文件、新建文件夹、重命名都会直接作用于工作目录；画布节点可展开后打开正文，不要把画布 JSON 当普通文本修改。",
      tip: "找 Agent 写的文件：切到「文档」→ 在文件树搜索，或 Ctrl+P 快速打开；文档编辑区 Ctrl+S 立即保存。",
    },
    canvas: {
      kicker: "C · 画布",
      title: "节点是生产现场，不是聊天截图",
      desc: "在画布上双击空白、按 Tab 或点底部「＋ 添加节点」。把上游右侧的源句柄拖到下游左侧的输入句柄，节点之间才真正传数据。每次生成都发生在一个具体节点里，结果也是该节点的输出。",
      tip: "节点改动会自动保存，不需要给画布按 Ctrl+S；按 Ctrl+F 打开的是「查找已有节点」。",
    },
    agent: {
      kicker: "D · Agent",
      title: "可悬浮、可停靠的创作搭档",
      desc: "Agent 默认是可拖动浮窗，也可以一键停靠到右侧。它负责读文件、写工作稿、排节点、调用已启用的工具。顶部的模型按钮决定由哪个模型来思考；点书本图标或输入 / 可以选择技能。",
      tip: "生成期间只收纯文字：Enter 是排队，Ctrl+Enter 是引导当前任务；当前轮结束后再补附件和 @。",
    },
  };
  const mapInfo = $(".mapInfo");
  function selectHotspot(key) {
    const info = hotspotData[key] || hotspotData.top;
    $$(".mapHotspot").forEach((button) => button.classList.toggle("active", button.dataset.hotspot === key));
    if (!mapInfo) return;
    mapInfo.innerHTML = '<span class="mapInfoKicker">' + escapeHtml(info.kicker) + '</span><h3>' + escapeHtml(info.title) + '</h3><p>' + escapeHtml(info.desc) + '</p><p class="mapTip">' + escapeHtml(info.tip) + '</p>';
  }
  $$(".mapHotspot").forEach((button) => button.addEventListener("click", () => selectHotspot(button.dataset.hotspot)));
  if (mapInfo) selectHotspot("top");

  /* ── 复制按钮 ─────────────────────────────────────── */
  async function copyText(value) {
    if (navigator.clipboard && window.isSecureContext) {
      try { await navigator.clipboard.writeText(value); return true; } catch { /* 继续尝试兼容方案 */ }
    }
    const input = make("textarea");
    input.value = value;
    input.setAttribute("readonly", "");
    input.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
    document.body.appendChild(input);
    input.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    input.remove();
    return ok;
  }
  document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-copy]");
    if (!button) return;
    const block = button.closest(".copyBlock");
    const textNode = block?.querySelector(".copyText");
    if (!textNode) return;
    const label = button.querySelector(".copyTextLabel") || button;
    const original = label.textContent;
    const copied = await copyText(textNode.textContent.replace(/\s+$/, ""));
    button.classList.toggle("copied", copied);
    label.textContent = copied ? "已复制" : "复制失败";
    window.setTimeout(() => {
      button.classList.remove("copied");
      label.textContent = original;
    }, 1700);
  });

  /* ── 检查清单 ─────────────────────────────────────── */
  function saveChecks() { readStore.set("checks", Array.from(checkedIds)); }
  $$("input[data-check]").forEach((input) => {
    input.checked = checkedIds.has(input.dataset.check);
    input.addEventListener("change", () => {
      if (input.checked) checkedIds.add(input.dataset.check);
      else checkedIds.delete(input.dataset.check);
      saveChecks();
    });
  });
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-reset-checks]");
    if (!button) return;
    const scope = button.closest(".checklist");
    if (!scope) return;
    $$("input[data-check]", scope).forEach((input) => {
      input.checked = false;
      checkedIds.delete(input.dataset.check);
    });
    saveChecks();
  });

  /* ── 时长估算小工具 ───────────────────────────────── */
  const dialogueInput = $("#dialogueText");
  const dialogueSeconds = $("#dialogueSeconds");
  const dialogueResult = $("#dialogueResult");
  $("#calcDialogue")?.addEventListener("click", () => {
    if (!dialogueInput || !dialogueSeconds || !dialogueResult) return;
    const text = dialogueInput.value || "";
    const chars = (text.match(/[\p{L}\p{N}]/gu) || []).length;
    const seconds = Number.parseFloat(dialogueSeconds.value);
    if (!chars) {
      dialogueResult.className = "calcOut bad";
      dialogueResult.textContent = "没有可计数的字词：输入一句中文台词后再算。";
      return;
    }
    if (!Number.isFinite(seconds) || seconds <= 0) {
      dialogueResult.className = "calcOut bad";
      dialogueResult.textContent = "镜头时长需要是大于 0 的数字，例如 3.0。";
      return;
    }
    const estimate = chars / 4.1;
    const budget = seconds * 0.6;
    const pass = estimate <= budget + 1e-6;
    dialogueResult.className = "calcOut " + (pass ? "ok" : "bad");
    dialogueResult.innerHTML = `<b>${chars} 字</b>（不含标点、空格）按 4.1 字/秒估算约 <b>${estimate.toFixed(2)} 秒</b>；本镜 ${seconds.toFixed(2)} 秒，可容纳约 <b>${budget.toFixed(2)} 秒</b> 台词（0.6 × 镜头时长）。 ` + (pass ? "估算在预算内。" : `超出约 ${(estimate - budget).toFixed(2)} 秒：缩短台词或延长本镜。`);
  });
  const shotDurations = $("#shotDurations");
  const targetSeconds = $("#targetSeconds");
  const durationResult = $("#durationResult");
  $("#calcDuration")?.addEventListener("click", () => {
    if (!shotDurations || !targetSeconds || !durationResult) return;
    const target = Number.parseFloat(targetSeconds.value);
    const values = (shotDurations.value || "").split(/[\s,，、;；]+/).filter(Boolean).map((item) => Number.parseFloat(item));
    if (!Number.isFinite(target) || target <= 0) {
      durationResult.className = "calcOut bad";
      durationResult.textContent = "目标总时长需要是大于 0 的数字。";
      return;
    }
    if (!values.length || values.some((value) => !Number.isFinite(value) || value <= 0)) {
      durationResult.className = "calcOut bad";
      durationResult.textContent = "请用逗号或空格分隔每个镜头的秒数，例如 2.0, 3.0, 3.0。";
      return;
    }
    const sum = values.reduce((total, value) => total + value, 0);
    const diff = sum - target;
    const pass = Math.abs(diff) <= 0.05;
    durationResult.className = "calcOut " + (pass ? "ok" : "bad");
    durationResult.innerHTML = `共 <b>${values.length} 镜</b>，合计 <b>${sum.toFixed(2)} 秒</b>；目标 ${target.toFixed(2)} 秒，${pass ? "时长账对得上。" : `相差 <b>${diff > 0 ? "+" : ""}${diff.toFixed(2)} 秒</b>，先调镜头时长或改目标。`}`;
  });

  /* ── 搜索 ─────────────────────────────────────────── */
  const overlay = $("#searchOverlay");
  const searchInput = $("#searchInput");
  const searchResults = $("#searchResults");
  const searchMeta = $("#searchMeta");
  const searchFoot = $("#searchFoot");
  let searchIndex = [];
  let currentResults = [];
  let activeResult = -1;
  let searchOpener = null;
  const headerTextCache = new WeakMap();
  const QUICK_IDS = ["basics", "script", "shots", "boards", "assets", "gallery", "canvasVideo", "trumanMap", "faq"];

  function buildSearchIndex() {
    searchIndex = [];
    chapters.forEach((chapter) => {
      const headings = $$("h2, h3", chapter);
      headings.forEach((heading) => headerTextCache.set(heading, cleanText(heading.textContent)));
      const blocks = $$(".chapterHero .chapterLede, h2, h3, p, li, summary, tr, pre, figcaption", chapter);
      blocks.forEach((block) => {
        if (block.closest("[data-no-search], .chapterFooter, .mapInfo, .toc")) return;
        if (block.matches("li") && block.closest("tr")) return;
        const text = cleanText(block.textContent || "");
        if (text.length < 3) return;
        let heading = "";
        for (const candidate of headings) {
          if (candidate === block || (candidate.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING)) heading = headerTextCache.get(candidate) || "";
          else break;
        }
        searchIndex.push({
          el: block,
          chapter,
          chapterTitle: chapter.dataset.title || chapter.id,
          chapterNav: chapter.dataset.nav || chapter.dataset.title || chapter.id,
          heading,
          text,
          lower: text.toLowerCase(),
        });
      });
    });
  }
  function searchSnippet(entry, tokens) {
    const lower = entry.text.toLowerCase();
    let position = -1;
    for (const token of tokens) {
      const found = lower.indexOf(token);
      if (found >= 0 && (position < 0 || found < position)) position = found;
    }
    if (position < 0) position = 0;
    const start = Math.max(0, position - 28);
    const end = Math.min(entry.text.length, position + 120);
    const raw = (start > 0 ? "…" : "") + entry.text.slice(start, end) + (end < entry.text.length ? "…" : "");
    if (!tokens.length) return escapeHtml(raw);
    const pattern = new RegExp("(" + tokens.map(escapeRegExp).join("|") + ")", "gi");
    return raw.split(pattern).map((part, index) => (index % 2 ? `<mark>${escapeHtml(part)}</mark>` : escapeHtml(part))).join("");
  }
  function renderSearchHome() {
    if (searchMeta) searchMeta.textContent = "搜索标题、正文、表格与可复制示例";
    if (searchFoot) searchFoot.hidden = false;
    if (!searchResults) return;
    const home = make("div", "searchHome");
    const intro = make("p", "", "输入关键词，例如「白模」「素材库」「拼接视频」「/skill:workflow」。多个词用空格分隔，会一起匹配。");
    home.append(intro);
    const suggestions = make("div", "searchSuggestions");
    ["资产库", "分镜稿", "白模", "拼接视频", "/plan"].forEach((word) => {
      const button = make("button", "searchSuggestion", word);
      button.type = "button";
      button.dataset.suggestion = word;
      suggestions.append(button);
    });
    home.append(suggestions);
    const quickTitle = make("p", "", "直接前往");
    quickTitle.style.marginBottom = "8px";
    home.append(quickTitle);
    const quickLinks = make("div", "searchQuickLinks");
    QUICK_IDS.forEach((id) => {
      const chapter = byId.get(id);
      if (!chapter) return;
      const button = make("button", "searchQuickLink");
      button.type = "button";
      button.dataset.quick = id;
      button.append(make("span", "", chapter.dataset.title || id));
      button.append(make("small", "", chapter.dataset.num || ""));
      quickLinks.append(button);
    });
    home.append(quickLinks);
    searchResults.replaceChildren(home);
  }
  function setActiveResult(index) {
    const buttons = $$(".searchResult", searchResults);
    if (!buttons.length) { activeResult = -1; return; }
    activeResult = index < 0 ? buttons.length - 1 : index % buttons.length;
    buttons.forEach((button, buttonIndex) => {
      const active = buttonIndex === activeResult;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", String(active));
      if (active) button.scrollIntoView({ block: "nearest" });
    });
  }
  function runSearch(query) {
    if (!searchResults) return;
    const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!tokens.length) { currentResults = []; activeResult = -1; renderSearchHome(); return; }
    if (searchFoot) searchFoot.hidden = true;
    const ranked = [];
    searchIndex.forEach((entry) => {
      let score = 0;
      for (const token of tokens) {
        const position = entry.lower.indexOf(token);
        if (position < 0) return;
        score += 1;
        if (position === 0) score += 2;
        if (entry.heading.toLowerCase().includes(token)) score += 5;
        if (entry.chapterTitle.toLowerCase().includes(token)) score += 7;
        if (entry.el.matches("h2, h3")) score += 3;
        if (entry.el.matches("pre")) score += 1;
      }
      ranked.push({ entry, score });
    });
    ranked.sort((a, b) => b.score - a.score || searchIndex.indexOf(a.entry) - searchIndex.indexOf(b.entry));
    currentResults = ranked.slice(0, 28).map((item) => item.entry);
    activeResult = -1;
    if (searchMeta) searchMeta.textContent = currentResults.length ? `找到 ${ranked.length} 条相关结果，显示前 ${currentResults.length} 条` : "没有找到匹配内容";
    if (!currentResults.length) {
      const empty = make("div", "searchEmpty");
      empty.innerHTML = `没有找到包含「${tokens.map(escapeHtml).join(" ")}」的内容。<br>试试更短的关键词，或换成界面原词，例如「白模预演」「资产库」「拼接视频」。`;
      searchResults.replaceChildren(empty);
      return;
    }
    const fragment = document.createDocumentFragment();
    currentResults.forEach((entry, index) => {
      const button = make("button", "searchResult");
      button.type = "button";
      button.setAttribute("role", "option");
      button.dataset.searchIndex = String(index);
      button.setAttribute("aria-selected", "false");
      const title = make("span", "searchResultTitle");
      title.append(make("span", "searchResultChapter", entry.chapterNav));
      title.append(document.createTextNode(entry.heading || entry.chapterTitle));
      const snippet = make("span", "searchResultSnippet");
      snippet.innerHTML = searchSnippet(entry, tokens);
      button.append(title, snippet);
      fragment.append(button);
    });
    searchResults.replaceChildren(fragment);
  }
  function openSearch(prefill = "") {
    if (!overlay || !searchInput) return;
    searchOpener = document.activeElement;
    overlay.hidden = false;
    document.body.style.overflow = "hidden";
    searchInput.value = prefill;
    runSearch(prefill);
    window.setTimeout(() => {
      searchInput.focus();
      searchInput.select();
    }, 20);
  }
  function closeSearch() {
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true;
    document.body.style.overflow = "";
    if (searchOpener && typeof searchOpener.focus === "function") searchOpener.focus();
  }
  function openResult(index) {
    const entry = currentResults[index];
    if (!entry) return;
    closeSearch();
    showChapter(entry.chapter.id, { target: entry.el });
  }
  buildSearchIndex();
  renderSearchHome();
  $("#searchTrigger")?.addEventListener("click", () => openSearch());
  $("#sideSearch")?.addEventListener("click", () => openSearch());
  searchInput?.addEventListener("input", () => runSearch(searchInput.value));
  searchInput?.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "ArrowDown") { event.preventDefault(); setActiveResult(activeResult < 0 ? 0 : activeResult + 1); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setActiveResult(activeResult < 0 ? -1 : activeResult - 1); }
    else if (event.key === "Enter") { event.preventDefault(); if (activeResult >= 0) openResult(activeResult); else if (currentResults.length) openResult(0); }
    else if (event.key === "Escape") { event.preventDefault(); closeSearch(); }
  });
  searchResults?.addEventListener("click", (event) => {
    const result = event.target.closest(".searchResult");
    if (result) { openResult(Number(result.dataset.searchIndex)); return; }
    const suggestion = event.target.closest("[data-suggestion]");
    if (suggestion) { if (searchInput) { searchInput.value = suggestion.dataset.suggestion; runSearch(searchInput.value); searchInput.focus(); } return; }
    const quick = event.target.closest("[data-quick]");
    if (quick && byId.has(quick.dataset.quick)) { closeSearch(); showChapter(quick.dataset.quick); }
  });
  overlay?.addEventListener("mousedown", (event) => { if (event.target === overlay) closeSearch(); });
  $("#searchClose")?.addEventListener("click", closeSearch);
  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const typing = target && (target.closest("input, textarea, select, [contenteditable='true']"));
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (overlay && overlay.hidden) openSearch(); else closeSearch();
      return;
    }
    if (event.key === "/" && !typing && !event.ctrlKey && !event.metaKey && !event.altKey && overlay?.hidden) {
      event.preventDefault();
      openSearch();
      return;
    }
    if (event.key === "Escape") {
      if (overlay && !overlay.hidden) closeSearch();
      if (document.body.classList.contains("navOpen")) {
        document.body.classList.remove("navOpen");
        menuToggle?.focus();
      }
    }
  });

  /* ── 打印：一次输出全部章节 ───────────────────────── */
  window.addEventListener("beforeprint", () => document.body.classList.add("printingAll"));
  window.addEventListener("afterprint", () => document.body.classList.remove("printingAll"));
  $("#printBtn")?.addEventListener("click", () => window.print());

  /* ── 启动 ─────────────────────────────────────────── */
  const initialId = decodeURIComponent(location.hash.slice(1));
  showChapter(byId.has(initialId) ? initialId : chapters[0].id, { push: false, fromUrl: true });
  if (!location.hash) history.replaceState(null, "", "#" + chapters[0].id);
})();
