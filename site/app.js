import { buildDeepLink, encodeSetupCode } from "./codec.js";
import { projectMomentum, rubberband, SpringValue } from "./spring.js";

const STARTER_PACKS = {
  "minimal-dev": {
    name: "Minimal Dev",
    tweaks: [
      { id: "dock.autohide", enabled: true },
      { id: "dock.autohide-delay", enabled: true, params: { delay: 0 } },
      { id: "dock.hide-recents", enabled: true },
      { id: "finder.show-hidden-files", enabled: true },
      { id: "finder.show-extensions", enabled: true },
      { id: "finder.show-path-bar", enabled: true },
      { id: "keyboard.disable-press-and-hold", enabled: true },
      { id: "dev.expand-save-panel", enabled: true },
    ],
  },
  presentation: {
    name: "Presentation & Recording",
    tweaks: [
      { id: "desktop.hide-all-icons", enabled: true },
      { id: "dock.autohide", enabled: true },
      { id: "screenshots.disable-shadow", enabled: true },
      { id: "screenshots.hide-thumbnail", enabled: true },
    ],
  },
  "zero-anim": {
    name: "Zero-Animation Speed",
    tweaks: [
      { id: "animations.instant-window-resize", enabled: true },
      { id: "animations.disable-window-open", enabled: true },
      { id: "animations.disable-dock-bounce", enabled: true },
      { id: "animations.disable-quicklook-anim", enabled: true },
    ],
  },
};

const state = {
  tweaks: [],
  category: "All",
  source: "all",
  query: "",
  selected: new Map(),
};

const els = {
  search: document.getElementById("search-input"),
  sourceTabs: document.getElementById("source-tabs"),
  tabIndicator: document.getElementById("tab-indicator"),
  categoryPills: document.getElementById("category-pills"),
  tweakList: document.getElementById("tweak-list"),
  setupName: document.getElementById("setup-name"),
  selectedCount: document.getElementById("selected-count"),
  selectedSummary: document.getElementById("selected-summary"),
  codeOutput: document.getElementById("setup-code-output"),
  copyBtn: document.getElementById("copy-code-btn"),
  openLink: document.getElementById("open-dial-link"),
  feedback: document.getElementById("copy-feedback"),
  clearBtn: document.getElementById("clear-selection-btn"),
  builderCard: document.getElementById("builder-card"),
  sheetGrabber: document.getElementById("sheet-grabber"),
  builderHead: document.getElementById("builder-head"),
  previewClock: document.getElementById("preview-clock"),
  previewIcons: document.getElementById("preview-icons"),
  previewWindow: document.getElementById("preview-window"),
  previewDockWrap: document.getElementById("preview-dock-wrap"),
  previewDockRecent: document.getElementById("preview-dock-recent"),
};

const tabXSpring = new SpringValue(0, { damping: 1.0, response: 0.28 });
const tabWSpring = new SpringValue(0, { damping: 1.0, response: 0.28 });

tabXSpring.onUpdate((x) => {
  els.tabIndicator.style.transform = `translate3d(${x}px, 0, 0)`;
});
tabWSpring.onUpdate((w) => {
  els.tabIndicator.style.width = `${w}px`;
});

async function init() {
  const [coreRes, commRes] = await Promise.all([
    fetch("./data/core-tweaks.json"),
    fetch("./data/community.json"),
  ]);
  const core = (await coreRes.json()).map((t) => ({ ...t, source: "built-in" }));
  const community = (await commRes.json()).map((t) => ({ ...t, source: "community" }));
  state.tweaks = [...community, ...core];

  renderCategoryPills();
  bindEvents();
  positionTabIndicator(document.querySelector(".tab-btn.active"), true);
  initMobileSheet();
  renderCatalog();
  await updateSetupCode();
}

function positionTabIndicator(btn, immediate = false) {
  if (!btn) return;
  const x = btn.offsetLeft;
  const w = btn.offsetWidth;
  if (immediate) {
    tabXSpring.snap(x);
    tabWSpring.snap(w);
  } else {
    tabXSpring.animateTo(x);
    tabWSpring.animateTo(w);
  }
}

function bindEvents() {
  window.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      els.search.focus();
      els.search.select();
    }
  });

  window.addEventListener("resize", () => {
    positionTabIndicator(document.querySelector(".tab-btn.active"), true);
  });

  els.search.addEventListener("input", (e) => {
    state.query = e.target.value.trim().toLowerCase();
    renderCatalog();
  });

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      state.source = btn.dataset.source;
      positionTabIndicator(btn, false);
      renderCatalog();
    });
  });

  document.querySelectorAll(".pack-btn[data-pack]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const pack = STARTER_PACKS[btn.dataset.pack];
      if (!pack) return;
      state.selected.clear();
      els.setupName.value = pack.name;
      for (const item of pack.tweaks) {
        state.selected.set(item.id, {
          id: item.id,
          enabled: item.enabled ?? true,
          params: item.params ? { ...item.params } : {},
        });
      }
      renderCatalog();
      await updateSetupCode();
    });
  });

  els.clearBtn.addEventListener("click", async () => {
    state.selected.clear();
    renderCatalog();
    await updateSetupCode();
  });

  els.setupName.addEventListener("input", () => {
    updateSetupCode();
  });

  els.copyBtn.addEventListener("click", async () => {
    if (!els.codeOutput.value) return;
    await navigator.clipboard.writeText(els.codeOutput.value);
    els.copyBtn.textContent = "Copied";
    els.feedback.textContent = "Copied to clipboard — paste in Dial with ⇧⌘V";
    setTimeout(() => {
      els.copyBtn.textContent = "Copy Setup Code";
      els.feedback.textContent = "";
    }, 2500);
  });
}

function initMobileSheet() {
  const sheetY = new SpringValue(0, { damping: 0.85, response: 0.34 });
  sheetY.onUpdate((y) => {
    if (window.innerWidth <= 920) {
      els.builderCard.style.transform = `translate3d(0, ${y}px, 0)`;
    } else {
      els.builderCard.style.transform = "";
    }
  });

  const collapsedOffset = () => Math.max(240, els.builderCard.offsetHeight - 76);

  const syncMode = () => {
    if (window.innerWidth <= 920) {
      sheetY.snap(collapsedOffset());
    } else {
      sheetY.snap(0);
    }
  };
  syncMode();
  window.addEventListener("resize", syncMode);

  let dragging = false;
  let startPointerY = 0;
  let startSheetY = 0;
  let history = [];

  const handleDragTarget = (target) =>
    target.closest("#sheet-grabber") || target.closest("#builder-head");

  els.builderCard.addEventListener("pointerdown", (e) => {
    if (window.innerWidth > 920 || !handleDragTarget(e.target)) return;
    dragging = true;
    sheetY.cancel();
    els.builderCard.setPointerCapture(e.pointerId);
    startPointerY = e.clientY;
    startSheetY = sheetY.value;
    history = [{ y: e.clientY, t: performance.now() }];
  });

  els.builderCard.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const maxOffset = collapsedOffset();
    const raw = startSheetY + (e.clientY - startPointerY);
    let next = raw;
    if (raw < 0) {
      next = rubberband(raw, 280, 0.45);
    } else if (raw > maxOffset) {
      next = maxOffset + rubberband(raw - maxOffset, 280, 0.45);
    }
    sheetY.snap(next);

    const now = performance.now();
    history.push({ y: e.clientY, t: now });
    if (history.length > 5) history.shift();
  });

  const finishDrag = () => {
    if (!dragging) return;
    dragging = false;
    const maxOffset = collapsedOffset();
    let velocity = 0;
    if (history.length >= 2) {
      const first = history[0];
      const last = history[history.length - 1];
      const dt = (last.t - first.t) / 1000;
      if (dt > 0.005) {
        velocity = (last.y - first.y) / dt;
      }
    }
    const projected = sheetY.value + projectMomentum(velocity, 0.992);
    const target = projected > maxOffset / 2 ? maxOffset : 0;
    sheetY.animateTo(target, { velocity, damping: 0.82, response: 0.32 });
  };

  els.builderCard.addEventListener("pointerup", finishDrag);
  els.builderCard.addEventListener("pointercancel", finishDrag);

  els.builderHead.addEventListener("click", () => {
    if (window.innerWidth > 920) return;
    const maxOffset = collapsedOffset();
    const isCollapsed = sheetY.value > maxOffset / 2;
    sheetY.animateTo(isCollapsed ? 0 : maxOffset, { damping: 0.88, response: 0.32 });
  });
}

function updateMacPreview() {
  const has = (id) => state.selected.has(id);
  els.previewDockWrap.classList.toggle("autohide", has("dock.autohide"));
  els.previewDockRecent.classList.toggle("hidden", has("dock.hide-recents"));
  els.previewIcons.classList.toggle("hidden", has("desktop.hide-all-icons"));
  els.previewWindow.classList.toggle("no-shadow", has("screenshots.disable-shadow"));
  els.previewClock.textContent = has("menubar.clock-seconds") ? "09:41:27" : "09:41";
}

function renderCategoryPills() {
  const categories = ["All", ...new Set(state.tweaks.map((t) => t.category))];
  els.categoryPills.innerHTML = "";
  for (const cat of categories) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `cat-pill${state.category === cat ? " active" : ""}`;
    btn.textContent = cat;
    btn.addEventListener("click", () => {
      state.category = cat;
      renderCategoryPills();
      renderCatalog();
    });
    els.categoryPills.appendChild(btn);
  }
}

function filteredTweaks() {
  return state.tweaks.filter((t) => {
    if (state.source !== "all" && t.source !== state.source) return false;
    if (state.category !== "All" && t.category !== state.category) return false;
    if (!state.query) return true;
    const hay = [
      t.name,
      t.description,
      t.id,
      ...(t.keywords ?? []),
      ...t.operations.map((o) => `${o.domain} ${o.key}`),
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(state.query);
  });
}

function renderCatalog() {
  const list = filteredTweaks();
  els.tweakList.innerHTML = "";

  if (list.length === 0) {
    const empty = document.createElement("div");
    empty.className = "tweak-row";
    empty.textContent = "No tweaks match your current filter.";
    els.tweakList.appendChild(empty);
    return;
  }

  for (const tweak of list) {
    const isSelected = state.selected.has(tweak.id);
    const row = document.createElement("div");
    row.className = `tweak-row${isSelected ? " selected" : ""}`;
    row.setAttribute("role", "listitem");

    const main = document.createElement("div");
    main.className = "tweak-main";

    const info = document.createElement("div");
    const titleLine = document.createElement("div");
    titleLine.className = "tweak-title-line";

    const name = document.createElement("span");
    name.className = "tweak-name";
    name.textContent = tweak.name;
    titleLine.appendChild(name);

    if (tweak.source === "community") {
      const badge = document.createElement("span");
      badge.className = "badge-community";
      badge.textContent = "Community";
      titleLine.appendChild(badge);
    }

    const desc = document.createElement("p");
    desc.className = "tweak-desc";
    desc.textContent = tweak.description;

    const meta = document.createElement("div");
    meta.className = "tweak-meta";
    const firstOp = tweak.operations[0];
    const catSpan = document.createElement("span");
    catSpan.textContent = tweak.category;
    const keySpan = document.createElement("span");
    keySpan.textContent = `${firstOp.domain} ${firstOp.key}`;
    meta.append(catSpan, keySpan);

    info.append(titleLine, desc, meta);

    const toggleWrap = document.createElement("label");
    toggleWrap.className = "tweak-toggle";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.className = "dial-switch";
    cb.checked = isSelected;
    cb.ariaLabel = `Include ${tweak.name}`;
    cb.addEventListener("change", async () => {
      if (cb.checked) {
        const defaults = {};
        for (const p of tweak.parameters ?? []) {
          defaults[p.id] = p.defaultValue;
        }
        state.selected.set(tweak.id, { id: tweak.id, enabled: true, params: defaults });
      } else {
        state.selected.delete(tweak.id);
      }
      renderCatalog();
      await updateSetupCode();
    });
    toggleWrap.appendChild(cb);

    main.append(info, toggleWrap);
    row.appendChild(main);

    if (cb.checked && tweak.parameters?.length) {
      const paramsWrap = document.createElement("div");
      paramsWrap.className = "param-controls";
      const sel = state.selected.get(tweak.id);

      for (const param of tweak.parameters) {
        const item = document.createElement("label");
        item.className = "param-item";
        item.textContent = `${param.label}: `;

        const currentVal = sel.params[param.id] ?? param.defaultValue;
        if (param.control.kind === "slider") {
          const input = document.createElement("input");
          input.type = "range";
          input.min = param.control.min;
          input.max = param.control.max;
          input.step = param.control.step;
          input.value = currentVal;
          const valSpan = document.createElement("span");
          valSpan.textContent = `${currentVal}${param.control.unit ?? ""}`;
          input.addEventListener("input", async () => {
            const num = Number(input.value);
            sel.params[param.id] = num;
            valSpan.textContent = `${num}${param.control.unit ?? ""}`;
            await updateSetupCode();
          });
          item.append(input, valSpan);
        } else if (param.control.kind === "stepper") {
          const input = document.createElement("input");
          input.type = "number";
          input.min = param.control.min;
          input.max = param.control.max;
          input.step = param.control.step;
          input.value = currentVal;
          input.addEventListener("change", async () => {
            sel.params[param.id] = Number(input.value);
            await updateSetupCode();
          });
          item.appendChild(input);
        } else if (param.control.kind === "picker") {
          const select = document.createElement("select");
          for (const opt of param.control.options) {
            const o = document.createElement("option");
            o.value = String(opt.value);
            o.textContent = opt.label;
            o.selected = opt.value === currentVal;
            select.appendChild(o);
          }
          select.addEventListener("change", async () => {
            const matched = param.control.options.find(
              (o) => String(o.value) === select.value
            );
            sel.params[param.id] = matched ? matched.value : select.value;
            await updateSetupCode();
          });
          item.appendChild(select);
        }
        paramsWrap.appendChild(item);
      }

      row.appendChild(paramsWrap);
    }

    els.tweakList.appendChild(row);
  }
}

async function updateSetupCode() {
  updateMacPreview();
  const count = state.selected.size;
  els.selectedCount.textContent = `${count} selected`;

  els.selectedSummary.innerHTML = "";
  if (count === 0) {
    const p = document.createElement("p");
    p.className = "empty-hint";
    p.textContent = "Select tweaks from the catalog to build a shareable Setup Code.";
    els.selectedSummary.appendChild(p);
    els.codeOutput.value = "";
    els.copyBtn.disabled = true;
    els.openLink.classList.add("disabled");
    els.openLink.setAttribute("aria-disabled", "true");
    els.openLink.href = "#";
    return;
  }

  const byID = new Map(state.tweaks.map((t) => [t.id, t]));
  const tweaksPayload = [];

  for (const sel of state.selected.values()) {
    const chip = document.createElement("div");
    chip.className = "selected-chip";
    const title = document.createElement("span");
    title.textContent = byID.get(sel.id)?.name ?? sel.id;
    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3.5 3.5L10.5 10.5M10.5 3.5L3.5 10.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>`;
    removeBtn.ariaLabel = `Remove ${title.textContent}`;
    removeBtn.addEventListener("click", async () => {
      state.selected.delete(sel.id);
      renderCatalog();
      await updateSetupCode();
    });
    chip.append(title, removeBtn);
    els.selectedSummary.appendChild(chip);

    const entry = { id: sel.id, enabled: sel.enabled };
    if (sel.params && Object.keys(sel.params).length > 0) {
      entry.params = sel.params;
    }
    tweaksPayload.push(entry);
  }

  const payload = {
    v: 1,
    name: els.setupName.value.trim() || "Dial Setup",
    tweaks: tweaksPayload,
  };

  const code = await encodeSetupCode(payload);
  els.codeOutput.value = code;
  els.copyBtn.disabled = false;
  els.openLink.classList.remove("disabled");
  els.openLink.setAttribute("aria-disabled", "false");
  els.openLink.href = buildDeepLink(code);
}

init();
