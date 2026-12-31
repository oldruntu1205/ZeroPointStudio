/* ZeroPoint AI Studio 新手实操手册 —— 离线交互脚本 */
(() => {
  "use strict";
  const root = document.documentElement;
  const $ = (selector, scope = document) => scope.querySelector(selector);
  const $$ = (selector, scope = document) => Array.from(scope.querySelectorAll(selector));
  const units = $$("article.unit");
  if (!units.length) return;
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const requiredUnits = units.filter((unit) => unit.dataset.kind === "required");
  const prefix = "zeroPointHandsOnV1:";
  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(prefix + key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(prefix + key, JSON.stringify(value)); } catch { /* 无存储时静默降级为本次页面有效 */ }
    },
  };
  const checked = new Set(store.get("tasks", []));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let currentId = "";

  const iconSearch = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.8" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m20 20-3.7-3.7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  const iconMenu = '<svg class="icon lg" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  const iconCheck = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const iconSun = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  const iconMoon = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.3 8.3 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const iconCopy = '<svg class="icon" style="width:13px;height:13px" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const clean = (value) => value.replace(/\s+/g, " ").trim();
  const escapeHtml = (value) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  /* ── 主题 ─────────────────────────────────────────── */
  const themeBtn = $("#themeToggle");
  function applyTheme(theme) {
    root.dataset.theme = theme;
    if (!themeBtn) return;
    const isDark = theme === "dark";
    themeBtn.innerHTML = isDark ? iconSun : iconMoon;
    const label = isDark ? "切换到浅色主题" : "切换到深色主题";
    themeBtn.setAttribute("aria-label", label);
    themeBtn.title = label;
  }
  let theme = root.dataset.theme || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  applyTheme(theme);
  themeBtn?.addEventListener("click", () => {
    theme = theme === "dark" ? "light" : "dark";
    applyTheme(theme);
    try { localStorage.setItem("zeroPointHandsOnTheme", theme); } catch { /* noop */ }
  });

  /* ── 课程任务状态 ─────────────────────────────────── */
  function unitTasks(unit) { return $$("input[data-task]", unit); }
  function unitDone(unit) {
    const tasks = unitTasks(unit);
    return tasks.length > 0 && tasks.every((task) => task.checked);
  }

  /* ── 侧栏与每课底部导航 ───────────────────────────── */
  const sideNav = $("#sideNav");
  let lastGroup = "";
  let groupBox = null;
  units.forEach((unit, index) => {
    const groupName = unit.dataset.group || "课程";
    if (groupName !== lastGroup) {
      lastGroup = groupName;
      groupBox = el("div", "navGroup");
      groupBox.appendChild(el("p", "navGroupTitle", groupName));
      sideNav.appendChild(groupBox);
    }
    const link = el("a", "navItem");
    link.href = "#" + unit.id;
    link.dataset.navId = unit.id;
    if (unit.dataset.kind === "optional") link.classList.add("optional");
    link.title = unit.dataset.title || unit.id;
    link.append(el("span", "navNum", unit.dataset.num || String(index).padStart(2, "0")));
    link.append(el("span", "navText", unit.dataset.nav || unit.dataset.title || unit.id));
    const mark = el("span", "navMark");
    mark.innerHTML = iconCheck;
    mark.setAttribute("aria-hidden", "true");
    link.append(mark);
    groupBox.appendChild(link);

    const foot = el("nav", "unitFoot");
    foot.setAttribute("aria-label", "上一课与下一课");
    const previous = units[index - 1];
    const next = units[index + 1];
    if (previous) {
      const a = el("a", "unitLink prev");
      a.href = "#" + previous.id;
      a.append(el("small", "", "← 上一站"));
      a.append(el("strong", "", previous.dataset.nav || previous.dataset.title || previous.id));
      foot.append(a);
    } else foot.append(el("span", "unitLink prev empty"));
    if (next) {
      const a = el("a", "unitLink next");
      a.href = "#" + next.id;
      a.append(el("small", "", "下一站 →"));
      a.append(el("strong", "", next.dataset.nav || next.dataset.title || next.id));
      foot.append(a);
    } else foot.append(el("span", "unitLink next empty"));
    unit.append(foot);
  });
  const totalCount = $("#totalCount");
  if (totalCount) totalCount.textContent = String(requiredUnits.length);

  function renderTaskCards() {
    units.forEach((unit, index) => {
      const card = $(".taskCard", unit);
      if (!card) return;
      const tasks = unitTasks(unit);
      const done = tasks.filter((task) => task.checked).length;
      const all = done === tasks.length && tasks.length > 0;
      const isOptional = unit.dataset.kind === "optional";
      card.classList.toggle("isComplete", all);
      card.classList.toggle("isOptional", isOptional);
      const count = $(".taskCount", card);
      if (count) count.textContent = `${done} / ${tasks.length} 项`;
      const foot = $(".taskFoot", card);
      if (!foot) return;
      const next = units[index + 1];
      let status = "";
      if (all) {
        status = isOptional ? "选做体验已完成（不计入必修进度）。" : "本课已完成，进度已更新。";
      } else if (isOptional) {
        status = `选做关卡，不计入必修进度；还差 <b>${tasks.length - done}</b> 项完成体验。`;
      } else {
        status = `还差 <b>${tasks.length - done}</b> 项，全部勾选后本课自动打卡。`;
      }
      let cta;
      if (all && next) {
        cta = el("a", "nextCta", `下一课：${next.dataset.nav || next.dataset.title} →`);
        cta.href = "#" + next.id;
      } else {
        cta = el("span", "nextCta mutedCta", isOptional ? "按自己的需要体验" : "完成后这里会亮起下一课");
      }
      foot.replaceChildren(el("span", "taskStatus"), cta);
      $(".taskStatus", foot).innerHTML = status;
    });
  }
  function renderProgress() {
    const done = requiredUnits.filter(unitDone).length;
    const count = $("#doneCount");
    if (count) count.textContent = String(done);
    const fill = $(".progressFill");
    if (fill) fill.style.width = `${requiredUnits.length ? Math.round((done / requiredUnits.length) * 100) : 0}%`;
    const targetInfo = nextTarget();
    const target = targetInfo.unit;
    const topLabel = $("#resumeLabel");
    if (topLabel) topLabel.textContent = targetInfo.label;
    const sideLabel = $("#resumeSideLabel");
    if (sideLabel) sideLabel.textContent = targetInfo.sideLabel;
    $$("[data-resume]").forEach((button) => { button.dataset.target = target.id; });
  }
  function nextTarget() {
    const current = byId.get(currentId);
    if (current && current.dataset.kind === "required" && !unitDone(current)) {
      const isCamp = current.id === "camp";
      return { unit: current, label: isCamp ? "开始开营" : "继续本课", sideLabel: isCamp ? "开始开营" : "继续本课" };
    }
    const currentIndex = requiredUnits.indexOf(current);
    const ordered = currentIndex >= 0
      ? [...requiredUnits.slice(currentIndex + 1), ...requiredUnits.slice(0, currentIndex + 1)]
      : requiredUnits;
    const next = ordered.find((unit) => !unitDone(unit));
    if (next) {
      const isCamp = next.id === "camp";
      const lessonNo = Number(next.dataset.num);
      const shownNo = Number.isFinite(lessonNo) ? String(lessonNo) : next.dataset.num;
      return {
        unit: next,
        label: isCamp ? "补完开营任务" : `继续：第 ${shownNo} 课`,
        sideLabel: isCamp ? "补完开营" : `继续第 ${shownNo} 课`,
      };
    }
    return { unit: byId.get("review") || requiredUnits[requiredUnits.length - 1], label: "查看结营自检", sideLabel: "查看结营自检" };
  }
  function resume() {
    const target = $("[data-resume]")?.dataset.target;
    if (target && byId.has(target)) showUnit(target);
  }
  $$("[data-resume]").forEach((button) => button.addEventListener("click", resume));

  /* ── 学习地图 ─────────────────────────────────────── */
  const roadmap = $("#roadmap");
  function buildRoadmap() {
    if (!roadmap) return;
    const lessonUnits = units.filter((unit) => ["required", "optional"].includes(unit.dataset.kind) && unit.dataset.num !== "00");
    lessonUnits.forEach((unit) => {
      const button = el("button", "roadCard");
      button.type = "button";
      button.dataset.roadId = unit.id;
      if (unit.dataset.kind === "optional") button.classList.add("isOptional");
      button.append(el("span", "roadNum", unit.dataset.num || ""));
      const body = el("span", "roadBody");
      body.append(el("span", "roadTitle", unit.dataset.roadTitle || unit.dataset.nav || unit.dataset.title));
      body.append(el("span", "roadMeta", `${unit.dataset.time || ""}${unit.dataset.outcome ? " · 产出：" + unit.dataset.outcome : ""}`));
      button.append(body);
      const state = el("span", "roadState", "");
      button.append(state);
      roadmap.append(button);
    });
  }
  function renderRoadmap() {
    if (!roadmap) return;
    $$(".roadCard", roadmap).forEach((card) => {
      const unit = byId.get(card.dataset.roadId);
      if (!unit) return;
      const done = unitDone(unit);
      const optional = unit.dataset.kind === "optional";
      card.classList.toggle("isDone", done);
      card.classList.toggle("isCurrent", unit.id === currentId);
      const state = $(".roadState", card);
      if (state) state.textContent = done ? (optional ? "选做已完成" : "已完成") : unit.id === currentId ? (optional ? "选做" : "进行中") : (optional ? "选做" : "待开始");
      card.setAttribute("aria-label", `${unit.dataset.num} ${unit.dataset.roadTitle || unit.dataset.nav}：${state?.textContent || ""}`);
    });
  }
  roadmap?.addEventListener("click", (event) => {
    const card = event.target.closest("[data-road-id]");
    if (card) showUnit(card.dataset.roadId);
  });

  /* ── 本课任务变化 ─────────────────────────────────── */
  $$("input[data-task]").forEach((input) => {
    input.checked = checked.has(input.dataset.task);
    input.addEventListener("change", () => {
      if (input.checked) checked.add(input.dataset.task);
      else checked.delete(input.dataset.task);
      store.set("tasks", Array.from(checked));
      updateAll();
    });
  });
  function updateAll() {
    renderTaskCards();
    renderProgress();
    renderRoadmap();
    renderNavState();
  }

  /* ── 页面渲染：当前课、目录与导航状态 ─────────────── */
  const toc = $("#toc");
  function renderNavState() {
    $$(".navItem").forEach((link) => {
      const unit = byId.get(link.dataset.navId);
      const current = link.dataset.navId === currentId;
      link.classList.toggle("current", current);
      link.classList.toggle("done", !!unit && unitDone(unit));
      if (current) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
  }
  function buildToc(unit) {
    if (!toc) return;
    toc.replaceChildren();
    const headings = $$("h2", unit);
    if (!headings.length) return;
    toc.append(el("p", "tocTitle", "本课目录"));
    headings.forEach((heading, index) => {
      if (!heading.id) heading.id = `${unit.id}-sec-${index + 1}`;
      const button = el("button", "tocLink", clean(heading.textContent));
      button.type = "button";
      button.dataset.tocTarget = heading.id;
      toc.append(button);
    });
  }
  function showUnit(id, options = {}) {
    const unit = byId.get(id) || units[0];
    currentId = unit.id;
    units.forEach((item) => { item.hidden = item !== unit; });
    document.body.classList.remove("navOpen");
    const menuToggle = $("#menuToggle");
    menuToggle?.setAttribute("aria-expanded", "false");
    const crumb = $("#crumbTitle");
    if (crumb) crumb.textContent = unit.dataset.title || unit.dataset.nav || unit.id;
    document.title = `${unit.dataset.nav || unit.dataset.title} · ZeroPoint 新手实操手册`;
    buildToc(unit);
    updateAll();
    if (options.push !== false && location.hash !== "#" + unit.id) history.pushState(null, "", "#" + unit.id);
    if (options.target) {
      window.scrollTo({ top: 0, behavior: "auto" });
      requestAnimationFrame(() => requestAnimationFrame(() => revealTarget(options.target)));
    } else if (options.scroll !== false) {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
    updateScrollUi();
  }
  function revealTarget(target) {
    if (!target || !target.isConnected) return;
    const details = target.closest("details");
    if (details && !details.open) details.open = true;
    target.scrollIntoView({ block: "center", behavior: reduceMotion ? "auto" : "smooth" });
    target.classList.remove("flash");
    void target.offsetWidth;
    target.classList.add("flash");
    window.setTimeout(() => target.classList.remove("flash"), 1700);
  }
  document.addEventListener("click", (event) => {
    const anchor = event.target.closest('a[href^="#"]');
    if (!anchor) return;
    const id = anchor.getAttribute("href").slice(1);
    if (byId.has(id)) {
      event.preventDefault();
      showUnit(id);
    }
  });
  toc?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-toc-target]");
    if (!button) return;
    const target = document.getElementById(button.dataset.tocTarget);
    if (target) target.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
  });
  window.addEventListener("popstate", () => {
    const id = decodeURIComponent(location.hash.slice(1));
    showUnit(byId.has(id) ? id : units[0].id, { push: false });
  });
  window.addEventListener("hashchange", () => {
    const id = decodeURIComponent(location.hash.slice(1));
    if (byId.has(id) && id !== currentId) showUnit(id, { push: false });
  });

  /* ── 顶部滚动进度、回到顶部、目录高亮 ─────────────── */
  const progressFill = $("#scrollProgress");
  const toTop = $("#toTop");
  let queued = false;
  function updateScrollUi() {
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    if (progressFill) progressFill.style.width = `${(progress * 100).toFixed(2)}%`;
    toTop?.classList.toggle("show", window.scrollY > 460);
    const unit = byId.get(currentId);
    if (!unit) return;
    const links = $$(".tocLink", toc || document);
    if (!links.length) return;
    const headings = $$("h2", unit);
    let active = headings[0]?.id || "";
    headings.forEach((heading) => { if (heading.getBoundingClientRect().top <= 130) active = heading.id; });
    links.forEach((link) => link.classList.toggle("active", link.dataset.tocTarget === active));
  }
  window.addEventListener("scroll", () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; updateScrollUi(); });
  }, { passive: true });
  window.addEventListener("resize", updateScrollUi);
  toTop?.addEventListener("click", () => window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }));

  /* ── 移动端侧栏 ───────────────────────────────────── */
  const menuToggle = $("#menuToggle");
  menuToggle?.addEventListener("click", () => {
    const open = document.body.classList.toggle("navOpen");
    menuToggle.setAttribute("aria-expanded", String(open));
  });
  $("#scrim")?.addEventListener("click", () => {
    document.body.classList.remove("navOpen");
    menuToggle?.setAttribute("aria-expanded", "false");
  });

  /* ── 复制按钮 ─────────────────────────────────────── */
  async function copyText(value) {
    if (navigator.clipboard && window.isSecureContext) {
      try { await navigator.clipboard.writeText(value); return true; } catch { /* 尝试降级 */ }
    }
    const area = el("textarea");
    area.value = value;
    area.setAttribute("readonly", "");
    area.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    area.remove();
    return ok;
  }
  document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-copy]");
    if (!button) return;
    const textNode = button.closest(".promptCard")?.querySelector(".copyText");
    if (!textNode) return;
    const label = button.querySelector(".copyLabel") || button;
    const original = label.textContent;
    const ok = await copyText(textNode.textContent.replace(/\s+$/, ""));
    button.classList.toggle("copied", ok);
    label.textContent = ok ? "已复制" : "复制失败";
    window.setTimeout(() => {
      button.classList.remove("copied");
      label.textContent = original;
    }, 1700);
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
  const QUICK = ["camp", "l1", "l3", "l6", "l8", "l10", "review"];
  function buildSearchIndex() {
    searchIndex = [];
    units.forEach((unit) => {
      const headings = $$("h2, h3", unit);
      const headingText = new Map(headings.map((heading) => [heading, clean(heading.textContent)]));
      const blocks = $$(".unitLede, h2, h3, p, li, summary, tr, pre, figcaption", unit);
      blocks.forEach((block) => {
        if (block.closest("[data-no-search], .unitFoot, .taskFoot, .roadmap, .toc")) return;
        if (block.matches("li") && block.closest("tr")) return;
        if (block.matches("p") && block.closest(".navItem")) return;
        const text = clean(block.textContent || "");
        if (text.length < 3) return;
        let heading = "";
        for (const candidate of headings) {
          if (candidate === block || (candidate.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING)) heading = headingText.get(candidate) || "";
          else break;
        }
        searchIndex.push({ unit, el: block, text, lower: text.toLowerCase(), heading, unitTitle: unit.dataset.nav || unit.dataset.title || unit.id });
      });
    });
  }
  function snippet(entry, tokens) {
    const lower = entry.text.toLowerCase();
    let position = -1;
    for (const token of tokens) {
      const found = lower.indexOf(token);
      if (found >= 0 && (position < 0 || found < position)) position = found;
    }
    if (position < 0) position = 0;
    const start = Math.max(0, position - 26);
    const end = Math.min(entry.text.length, position + 118);
    const raw = (start > 0 ? "…" : "") + entry.text.slice(start, end) + (end < entry.text.length ? "…" : "");
    const pattern = new RegExp("(" + tokens.map(escapeRegex).join("|") + ")", "gi");
    return raw.split(pattern).map((part, index) => (index % 2 ? `<mark>${escapeHtml(part)}</mark>` : escapeHtml(part))).join("");
  }
  function renderSearchHome() {
    if (searchMeta) searchMeta.textContent = "搜索课程、步骤、参考答案与提示词";
    if (searchFoot) searchFoot.hidden = false;
    if (!searchResults) return;
    const home = el("div", "searchHome");
    home.append(el("p", "", "直接输入关键词，例如「画风」「时间账」「拼接视频」「首帧」。多个词用空格分隔，会一起匹配。"));
    const suggestions = el("div", "searchSuggestions");
    ["画风", "时间账", "分镜稿", "白模", "拼接视频"].forEach((word) => {
      const button = el("button", "searchSuggestion", word);
      button.type = "button";
      button.dataset.suggestion = word;
      suggestions.append(button);
    });
    home.append(suggestions);
    home.append(el("p", "", "直接跳到"));
    const quick = el("div", "searchQuickLinks");
    QUICK.forEach((id) => {
      const unit = byId.get(id);
      if (!unit) return;
      const button = el("button", "searchQuickLink");
      button.type = "button";
      button.dataset.quick = id;
      button.append(el("span", "", unit.dataset.nav || unit.dataset.title));
      button.append(el("small", "", unit.dataset.num || ""));
      quick.append(button);
    });
    home.append(quick);
    searchResults.replaceChildren(home);
  }
  function setActive(index) {
    const buttons = $$(".searchResult", searchResults);
    if (!buttons.length) { activeResult = -1; return; }
    activeResult = index < 0 ? buttons.length - 1 : index % buttons.length;
    buttons.forEach((button, number) => {
      const active = number === activeResult;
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
        const at = entry.lower.indexOf(token);
        if (at < 0) return;
        score++;
        if (at === 0) score += 2;
        if (entry.heading.toLowerCase().includes(token)) score += 5;
        if (entry.unitTitle.toLowerCase().includes(token)) score += 7;
        if (entry.el.matches("h2, h3")) score += 3;
      }
      ranked.push({ entry, score });
    });
    ranked.sort((a, b) => b.score - a.score || searchIndex.indexOf(a.entry) - searchIndex.indexOf(b.entry));
    currentResults = ranked.slice(0, 30).map((item) => item.entry);
    activeResult = -1;
    if (searchMeta) searchMeta.textContent = currentResults.length ? `找到 ${ranked.length} 条相关结果，显示前 ${currentResults.length} 条` : "没有找到匹配内容";
    if (!currentResults.length) {
      const empty = el("div", "searchEmpty");
      empty.innerHTML = `没有找到包含「${tokens.map(escapeHtml).join(" ")}」的内容。<br>试试更短的关键词，或换成界面里的说法，例如「镜头稿」「资产库」「拼接视频」。`;
      searchResults.replaceChildren(empty);
      return;
    }
    const fragment = document.createDocumentFragment();
    currentResults.forEach((entry, index) => {
      const button = el("button", "searchResult");
      button.type = "button";
      button.dataset.searchIndex = String(index);
      button.setAttribute("role", "option");
      button.setAttribute("aria-selected", "false");
      const title = el("span", "searchResultTitle");
      title.append(el("span", "searchResultChapter", entry.unitTitle));
      title.append(document.createTextNode(entry.heading || entry.unitTitle));
      const text = el("span", "searchResultSnippet");
      text.innerHTML = snippet(entry, tokens);
      button.append(title, text);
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
    window.setTimeout(() => { searchInput.focus(); searchInput.select(); }, 20);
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
    showUnit(entry.unit.id, { target: entry.el });
  }
  $("#searchTrigger")?.addEventListener("click", () => openSearch());
  searchInput?.addEventListener("input", () => runSearch(searchInput.value));
  searchInput?.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "ArrowDown") { event.preventDefault(); setActive(activeResult < 0 ? 0 : activeResult + 1); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setActive(activeResult < 0 ? -1 : activeResult - 1); }
    else if (event.key === "Enter") { event.preventDefault(); if (activeResult >= 0) openResult(activeResult); else if (currentResults.length) openResult(0); }
    else if (event.key === "Escape") { event.preventDefault(); closeSearch(); }
  });
  searchResults?.addEventListener("click", (event) => {
    const result = event.target.closest(".searchResult");
    if (result) { openResult(Number(result.dataset.searchIndex)); return; }
    const suggestion = event.target.closest("[data-suggestion]");
    if (suggestion) { if (searchInput) { searchInput.value = suggestion.dataset.suggestion; runSearch(searchInput.value); searchInput.focus(); } return; }
    const quick = event.target.closest("[data-quick]");
    if (quick && byId.has(quick.dataset.quick)) { closeSearch(); showUnit(quick.dataset.quick); }
  });
  overlay?.addEventListener("mousedown", (event) => { if (event.target === overlay) closeSearch(); });
  $("#searchClose")?.addEventListener("click", closeSearch);
  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const typing = target && target.closest("input, textarea, select, [contenteditable='true']");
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
        menuToggle?.setAttribute("aria-expanded", "false");
        menuToggle?.focus();
      }
    }
  });

  /* ── 打印与启动 ───────────────────────────────────── */
  window.addEventListener("beforeprint", () => document.body.classList.add("printingAll"));
  window.addEventListener("afterprint", () => document.body.classList.remove("printingAll"));
  $("#printBtn")?.addEventListener("click", () => window.print());

  buildRoadmap();
  updateAll();
  buildSearchIndex();
  renderSearchHome();
  const initial = decodeURIComponent(location.hash.slice(1));
  const startId = byId.has(initial) ? initial : units[0].id;
  showUnit(startId, { push: false });
  // 带 hash 打开页面时，浏览器可能在显示单元后把锚点滚到最顶、让吸顶栏遮住标题区；加载完成后校正回页首
  const resetToTop = () => window.scrollTo({ top: 0, behavior: "auto" });
  if (document.readyState === "complete") {
    resetToTop();
    window.setTimeout(resetToTop, 80);
  } else {
    window.addEventListener("load", () => {
      resetToTop();
      window.setTimeout(resetToTop, 80);
    }, { once: true });
  }
})();
