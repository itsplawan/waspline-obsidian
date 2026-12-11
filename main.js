/* WaspLine Reader 0.1.2 — Copyright (C) 2026 Plawan — GPL-3.0-only — built from the WaspLine monorepo. Do not edit directly. */
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// obsidian/src/main.js
var main_exports = {};
__export(main_exports, {
  default: () => WaspLinePlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian3 = require("obsidian");

// extension/js/waspline.js
(function(global) {
  "use strict";
  var DEFAULT_COLOR_1 = "#0000FF";
  var DEFAULT_COLOR_2 = "#FF0000";
  var DEFAULT_TEXT_COLOR = "#000000";
  var DEFAULT_BACKGROUND = "#FFFFFF";
  var READABLE_SELECTOR = "p, li, blockquote, dd, dt, figcaption, td, th, article, section, main";
  var HEADING_SELECTOR = "h1, h2, h3, h4, h5, h6";
  var SKIP_SELECTOR = [
    "pre",
    "code",
    "kbd",
    "samp",
    "textarea",
    "input",
    "select",
    "option",
    "script",
    "style",
    "noscript",
    "svg",
    "math",
    "canvas",
    "iframe",
    "video",
    "audio",
    "[contenteditable]",
    '[aria-hidden="true"]',
    // extension's own UI / generated markup
    '[class*="dp-waspline"]',
    '[id^="dp-"]'
  ].join(", ");
  var STYLE_ID = "dp-waspline-style";
  var CHAR_CLASS = "dp-waspline-char";
  var CHAR_ATTR = "data-dpw-char";
  var ROOT_ATTR = "data-dpw-root";
  var FAST_CLASS = "dp-waspline-fast";
  var MAX_BLOCKS = 2500;
  var MAX_CHARS = 12e4;
  var SYNC_CHAR_BUDGET = 5e4;
  var SYNC_BLOCK_BUDGET = 1500;
  var BATCH_CHAR_BUDGET = 2e4;
  var BATCH_BLOCK_BUDGET = 400;
  var OBSERVE_DEBOUNCE = 250;
  var SHOW_TEXT = 4;
  var FILTER_ACCEPT = 1;
  var FILTER_REJECT = 2;
  var FAST_CSS = [
    ".dp-waspline-fast {",
    "  background-image: linear-gradient(var(--dpw-dir, 90deg), var(--dpw-c1), var(--dpw-base), var(--dpw-c2)) !important;",
    "  background-size: 100% 100% !important;",
    "  -webkit-background-clip: text !important;",
    "  background-clip: text !important;",
    "  color: transparent !important;",
    "  -webkit-text-fill-color: transparent !important;",
    "}",
    ".dp-waspline-fast ::selection { color: #000 !important; background: #ffe066 !important; -webkit-text-fill-color: #000 !important; }"
  ].join("\n");
  var raf = global.requestAnimationFrame && global.requestAnimationFrame.bind(global) || function(cb) {
    return global.setTimeout(cb, 16);
  };
  var state = {
    applied: false,
    mode: null,
    settings: null,
    charCount: 0,
    blockCount: 0
  };
  var trackedRoots = [];
  var generation = 0;
  var mutationObserver = null;
  var debounceTimer = null;
  var fastBlockIndex = 0;
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }
  function lerp(a, b, t) {
    return a + (b - a) * t;
  }
  function matchesSelector(el, sel) {
    var fn = el.matches || el.msMatchesSelector || el.webkitMatchesSelector;
    return fn ? fn.call(el, sel) : false;
  }
  function inSkipped(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.closest) {
      try {
        return !!el.closest(SKIP_SELECTOR);
      } catch (e) {
      }
    }
    var node = el;
    while (node && node.nodeType === 1) {
      if (matchesSelector(node, SKIP_SELECTOR)) return true;
      node = node.parentElement;
    }
    return false;
  }
  function isHidden(el) {
    var cs = null;
    try {
      cs = global.getComputedStyle(el);
    } catch (e) {
      cs = null;
    }
    if (cs) {
      if (cs.display === "none") return true;
      if (cs.visibility === "hidden" || cs.visibility === "collapse") return true;
    }
    var rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    if (rect && rect.width === 0 && rect.height === 0) return true;
    return false;
  }
  function countVisibleChars(str) {
    if (!str) return 0;
    var m = str.match(/\S/g);
    return m ? m.length : 0;
  }
  function normalizeHex(value, fallback) {
    if (typeof value !== "string") return fallback;
    var v = value.trim();
    if (v.charAt(0) === "#") v = v.slice(1);
    if (/^[0-9a-fA-F]{3}$/.test(v)) {
      v = v.charAt(0) + v.charAt(0) + v.charAt(1) + v.charAt(1) + v.charAt(2) + v.charAt(2);
    } else if (!/^[0-9a-fA-F]{6}$/.test(v)) {
      return fallback;
    }
    return "#" + v.toUpperCase();
  }
  function hexToRgb2(hex) {
    var v = hex.charAt(0) === "#" ? hex.slice(1) : hex;
    return [
      parseInt(v.substr(0, 2), 16),
      parseInt(v.substr(2, 2), 16),
      parseInt(v.substr(4, 2), 16)
    ];
  }
  function rgbToHex2(rgb) {
    function h(n) {
      var s = clamp(Math.round(n), 0, 255).toString(16);
      return s.length === 1 ? "0" + s : s;
    }
    return "#" + h(rgb[0]) + h(rgb[1]) + h(rgb[2]);
  }
  function srgbToLinear2(c) {
    c = c / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }
  function luminance2(rgb) {
    return 0.2126 * srgbToLinear2(rgb[0]) + 0.7152 * srgbToLinear2(rgb[1]) + 0.0722 * srgbToLinear2(rgb[2]);
  }
  function contrastRatio(l1, l2) {
    var hi = Math.max(l1, l2);
    var lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  }
  function mixRgb2(rgb, target, t) {
    return [
      Math.round(lerp(rgb[0], target[0], t)),
      Math.round(lerp(rgb[1], target[1], t)),
      Math.round(lerp(rgb[2], target[2], t))
    ];
  }
  function adjustForContrast(rgb, bgLum, target, toward) {
    if (contrastRatio(luminance2(rgb), bgLum) >= target) return rgb;
    var lo = 0, hi = 0.94, best = rgb;
    for (var i = 0; i < 12; i++) {
      var mid = (lo + hi) / 2;
      var cand = mixRgb2(rgb, toward, mid);
      if (contrastRatio(luminance2(cand), bgLum) >= target) {
        best = cand;
        hi = mid;
      } else {
        lo = mid;
      }
    }
    return best;
  }
  function normalizeGradientSize(value) {
    var n = typeof value === "number" ? value : parseFloat(value);
    if (!isFinite(n)) return 50;
    return clamp(n, 0, 100);
  }
  function normalizeSettings(input) {
    var s = input && typeof input === "object" ? input : {};
    var out = {};
    var rawColors = s.colors;
    if (typeof rawColors === "string") rawColors = [rawColors];
    if (!rawColors || typeof rawColors.length !== "number") rawColors = [];
    out.colors = [
      normalizeHex(rawColors[0], DEFAULT_COLOR_1),
      normalizeHex(rawColors[1], DEFAULT_COLOR_2)
    ];
    out.textColor = normalizeHex(s.textColor, DEFAULT_TEXT_COLOR);
    out.background = normalizeHex(s.background, DEFAULT_BACKGROUND);
    out.gradientSize = normalizeGradientSize(s.gradientSize);
    out.mode = s.mode === "fast" ? "fast" : "full";
    out.autoContrast = !(s.autoContrast === false || s.autoContrast === 0 || s.autoContrast === "false");
    out.includeHeadings = s.includeHeadings === true || s.includeHeadings === 1 || s.includeHeadings === "true";
    out.root = s.root && typeof s.root.querySelectorAll === "function" ? s.root : null;
    return out;
  }
  function prepareColors(s) {
    var bg = hexToRgb2(s.background);
    var bgLum = luminance2(bg);
    var isDark = bgLum < 0.18;
    var c1 = hexToRgb2(s.colors[0]);
    var c2 = hexToRgb2(s.colors[1]);
    var base = hexToRgb2(s.textColor);
    if (s.autoContrast) {
      if (isDark) {
        c1 = adjustForContrast(c1, bgLum, 3, [255, 255, 255]);
        c2 = adjustForContrast(c2, bgLum, 3, [255, 255, 255]);
      } else {
        c1 = adjustForContrast(c1, bgLum, 1.9, [0, 0, 0]);
        c2 = adjustForContrast(c2, bgLum, 1.9, [0, 0, 0]);
      }
    }
    base = adjustForContrast(base, bgLum, 3, isDark ? [255, 255, 255] : [0, 0, 0]);
    s._rgbColors = [c1, c2];
    s._baseRgb = base;
    s._bgRgb = bg;
    s._c1Hex = rgbToHex2(c1);
    s._c2Hex = rgbToHex2(c2);
    s._baseHex = rgbToHex2(base);
    s._isDark = isDark;
  }
  function markAncestors(el, set, arr) {
    var p = el.parentElement;
    while (p) {
      if (set) set.add(p);
      else if (arr.indexOf(p) === -1) arr.push(p);
      p = p.parentElement;
    }
  }
  function collectReadableBlocks(s) {
    var body = s.root || document.body || document.documentElement;
    if (!body) return [];
    var selector = s.includeHeadings ? READABLE_SELECTOR + ", " + HEADING_SELECTOR : READABLE_SELECTOR;
    var raw;
    try {
      raw = body.querySelectorAll(selector);
    } catch (e) {
      return [];
    }
    var eligible = [];
    for (var i = 0; i < raw.length; i++) {
      var el = raw[i];
      if (inSkipped(el)) continue;
      if (isHidden(el)) continue;
      eligible.push(el);
    }
    if (!eligible.length) return [];
    var canSet = typeof Set === "function";
    var candidateSet = canSet ? new Set(eligible) : null;
    var descendantSet = canSet ? /* @__PURE__ */ new Set() : null;
    var descendantArr = canSet ? null : [];
    for (var j = 0; j < eligible.length; j++) {
      markAncestors(eligible[j], descendantSet, descendantArr);
    }
    var roots = [];
    for (var k = 0; k < eligible.length; k++) {
      var candidate = eligible[k];
      var hasDescendant = canSet ? descendantSet.has(candidate) : descendantArr.indexOf(candidate) !== -1;
      if (!hasDescendant) roots.push(candidate);
    }
    if (roots.length > MAX_BLOCKS) roots = roots.slice(0, MAX_BLOCKS);
    return roots;
  }
  function collectEligibleTextNodes(root) {
    var nodes = [];
    if (!document.createTreeWalker) return nodes;
    var walker = document.createTreeWalker(
      root,
      SHOW_TEXT,
      {
        acceptNode: function(node) {
          var value = node.nodeValue;
          if (!value || !/\S/.test(value)) return FILTER_REJECT;
          var parent = node.parentElement;
          if (!parent || inSkipped(parent)) return FILTER_REJECT;
          return FILTER_ACCEPT;
        }
      },
      false
    );
    var n;
    while (n = walker.nextNode()) nodes.push(n);
    return nodes;
  }
  function detectLines(spans) {
    var lines = [];
    var current = [];
    var lastKey = null;
    for (var i = 0; i < spans.length; i++) {
      var span = spans[i];
      var rect = span.getBoundingClientRect();
      var key = Math.round(span.offsetTop + rect.height);
      if (lastKey === null || Math.abs(key - lastKey) <= 1) {
        current.push(span);
      } else {
        if (current.length) lines.push(current);
        current = [span];
      }
      lastKey = key;
    }
    if (current.length) lines.push(current);
    return lines;
  }
  function processRootFull(root, s, ps) {
    var nodes = collectEligibleTextNodes(root);
    if (!nodes.length) return null;
    var total = 0;
    for (var i = 0; i < nodes.length; i++) total += countVisibleChars(nodes[i].nodeValue);
    if (total < 2) return null;
    var spans = [];
    for (var j = 0; j < nodes.length; j++) {
      var textNode = nodes[j];
      var parent = textNode.parentNode;
      if (!parent) continue;
      var value = textNode.nodeValue;
      if (!value) continue;
      var frag = document.createDocumentFragment();
      for (var c = 0; c < value.length; c++) {
        var span = document.createElement("span");
        span.className = CHAR_CLASS;
        span.setAttribute(CHAR_ATTR, "1");
        span.style.setProperty("text-shadow", "none", "important");
        span.appendChild(document.createTextNode(value.charAt(c)));
        frag.appendChild(span);
        spans.push(span);
      }
      parent.replaceChild(frag, textNode);
    }
    if (!spans.length) return null;
    var lines = detectLines(spans);
    for (var li = 0; li < lines.length; li++) colorLine(lines[li], s, ps);
    return spans;
  }
  function colorLine(line, s, ps) {
    var lineIndex = ps.line++;
    var colors = s._rgbColors;
    var active = colors[Math.floor(lineIndex / 2) % colors.length];
    var base = s._baseRgb;
    var sequence = lineIndex % 2 === 0 ? line.slice().reverse() : line;
    var span = sequence.length * (s.gradientSize / 50);
    if (!isFinite(span) || span <= 0) span = 1;
    for (var loc = 0; loc < sequence.length; loc++) {
      var t = clamp(1 - loc / span, 0, 1);
      var r = Math.round(lerp(base[0], active[0], t));
      var g = Math.round(lerp(base[1], active[1], t));
      var b = Math.round(lerp(base[2], active[2], t));
      sequence[loc].style.setProperty("color", "rgb(" + r + "," + g + "," + b + ")", "important");
    }
  }
  function processFullBatch(ps, isSync) {
    if (ps.gen !== generation) return;
    var s = ps.settings;
    var charLimit = isSync ? SYNC_CHAR_BUDGET : BATCH_CHAR_BUDGET;
    var blockLimit = isSync ? SYNC_BLOCK_BUDGET : BATCH_BLOCK_BUDGET;
    var startChars = ps.chars;
    var startBlocks = ps.index;
    var processedSomething = false;
    while (ps.index < ps.roots.length) {
      if (ps.chars >= MAX_CHARS) break;
      if (ps.chars - startChars >= charLimit) break;
      if (ps.index - startBlocks >= blockLimit) break;
      var root = ps.roots[ps.index++];
      var spans = null;
      try {
        spans = processRootFull(root, s, ps);
      } catch (e) {
        console.warn("[WaspLine] failed to process a block:", e);
      }
      if (spans && spans.length) {
        try {
          root.setAttribute(ROOT_ATTR, "1");
        } catch (e) {
        }
        trackedRoots.push({ root, spans, mode: "full" });
        ps.chars += spans.length;
        processedSomething = true;
      }
    }
    state.charCount = ps.chars;
    state.blockCount = trackedRoots.length;
    if (ps.index < ps.roots.length && ps.gen === generation) {
      raf(function() {
        processFullBatch(ps, false);
      });
    }
    return processedSomething;
  }
  function runFullPass(s, roots, gen) {
    var ps = { gen, settings: s, roots, index: 0, line: 0, chars: 0 };
    processFullBatch(ps, true);
    state.charCount = ps.chars;
    state.blockCount = trackedRoots.length;
    state.applied = trackedRoots.length > 0;
  }
  function ensureFastStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement("style");
    style.id = STYLE_ID;
    style.setAttribute("type", "text/css");
    style.appendChild(document.createTextNode(FAST_CSS));
    (document.head || document.documentElement).appendChild(style);
  }
  function removeInjectedStyle() {
    var el = document.getElementById(STYLE_ID);
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }
  function applyFastBlock(block, s, index) {
    var dir = index % 2 === 0 ? "90deg" : "270deg";
    block.classList.add(FAST_CLASS);
    block.style.setProperty("--dpw-c1", s._c1Hex);
    block.style.setProperty("--dpw-c2", s._c2Hex);
    block.style.setProperty("--dpw-base", s._baseHex);
    block.style.setProperty("--dpw-dir", dir);
    block.style.setProperty(
      "background-image",
      "linear-gradient(" + dir + ", " + s._c1Hex + ", " + s._baseHex + ", " + s._c2Hex + ")",
      "important"
    );
    block.style.setProperty("background-size", "100% 100%", "important");
    block.style.setProperty("-webkit-background-clip", "text", "important");
    block.style.setProperty("background-clip", "text", "important");
    block.style.setProperty("color", "transparent", "important");
    block.style.setProperty("-webkit-text-fill-color", "transparent", "important");
    block.style.setProperty("text-shadow", "none", "important");
    trackedRoots.push({ root: block, block, mode: "fast" });
    fastBlockIndex = index + 1;
  }
  function applyFastAll(s, roots) {
    ensureFastStyle();
    var limit = Math.min(roots.length, MAX_BLOCKS);
    for (var i = 0; i < limit; i++) {
      try {
        applyFastBlock(roots[i], s, i);
      } catch (e) {
        console.warn("[WaspLine] failed to apply fast block:", e);
      }
    }
    state.charCount = 0;
    state.blockCount = trackedRoots.length;
    state.applied = trackedRoots.length > 0;
    if (state.applied) setupFastObserver();
  }
  function setupFastObserver() {
    if (typeof MutationObserver === "undefined") return;
    if (mutationObserver) mutationObserver.disconnect();
    mutationObserver = new MutationObserver(function() {
      if (!state.applied || state.mode !== "fast") return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = global.setTimeout(function() {
        debounceTimer = null;
        applyFastToNewBlocks();
      }, OBSERVE_DEBOUNCE);
    });
    try {
      mutationObserver.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {
      console.warn("[WaspLine] could not install MutationObserver:", e);
    }
  }
  function applyFastToNewBlocks() {
    try {
      if (!state.applied || state.mode !== "fast" || !state.settings) return;
      var blocks = collectReadableBlocks(state.settings);
      for (var i = 0; i < blocks.length; i++) {
        if (trackedRoots.length >= MAX_BLOCKS) break;
        var block = blocks[i];
        if (block.classList && block.classList.contains(FAST_CLASS)) continue;
        applyFastBlock(block, state.settings, fastBlockIndex);
      }
      state.blockCount = trackedRoots.length;
    } catch (e) {
      console.warn("[WaspLine] fast mutation pass failed:", e);
    }
  }
  function unwrapSpans(spans) {
    var parents = [];
    for (var i = 0; i < spans.length; i++) {
      var span = spans[i];
      var parent = span.parentNode;
      if (!parent) continue;
      var text = document.createTextNode(span.textContent != null ? span.textContent : "");
      parent.replaceChild(text, span);
      if (parents.indexOf(parent) === -1) parents.push(parent);
    }
    for (var j = 0; j < parents.length; j++) {
      try {
        parents[j].normalize();
      } catch (e) {
      }
    }
  }
  function reset() {
    try {
      generation++;
      if (mutationObserver) {
        mutationObserver.disconnect();
        mutationObserver = null;
      }
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      for (var i = 0; i < trackedRoots.length; i++) {
        var rec = trackedRoots[i];
        if (rec.spans && rec.spans.length) {
          unwrapSpans(rec.spans);
        }
        if (rec.block) {
          try {
            rec.block.classList.remove(FAST_CLASS);
            rec.block.style.removeProperty("--dpw-c1");
            rec.block.style.removeProperty("--dpw-c2");
            rec.block.style.removeProperty("--dpw-base");
            rec.block.style.removeProperty("--dpw-dir");
            rec.block.style.removeProperty("background-image");
            rec.block.style.removeProperty("background-size");
            rec.block.style.removeProperty("-webkit-background-clip");
            rec.block.style.removeProperty("background-clip");
            rec.block.style.removeProperty("color");
            rec.block.style.removeProperty("-webkit-text-fill-color");
            rec.block.style.removeProperty("text-shadow");
          } catch (e) {
          }
        }
        if (rec.root && rec.root.removeAttribute) {
          try {
            rec.root.removeAttribute(ROOT_ATTR);
          } catch (e) {
          }
        }
      }
      trackedRoots = [];
      removeInjectedStyle();
      state.applied = false;
      state.mode = null;
      state.settings = null;
      state.charCount = 0;
      state.blockCount = 0;
      fastBlockIndex = 0;
    } catch (e) {
      console.warn("[WaspLine] reset failed:", e);
    }
  }
  function apply2(settings) {
    try {
      var s = normalizeSettings(settings);
      if (state.applied || trackedRoots.length) reset();
      generation++;
      var gen = generation;
      prepareColors(s);
      var roots = collectReadableBlocks(s);
      state.settings = s;
      state.mode = s.mode;
      if (!roots.length) {
        state.applied = false;
        return false;
      }
      if (s.mode === "fast") {
        applyFastAll(s, roots);
      } else {
        runFullPass(s, roots, gen);
      }
      return state.applied;
    } catch (e) {
      console.warn("[WaspLine] apply failed:", e);
      return false;
    }
  }
  function resetPublic() {
    reset();
  }
  function toggle(settings) {
    if (state.applied) {
      reset();
      return false;
    }
    apply2(settings);
    return state.applied;
  }
  function isApplied() {
    return !!state.applied;
  }
  function getState() {
    var s = state.settings;
    return {
      applied: !!state.applied,
      mode: state.mode,
      rootCount: trackedRoots.length,
      charCount: state.charCount,
      blockCount: state.blockCount,
      settings: s ? {
        colors: s.colors.slice(),
        textColor: s.textColor,
        background: s.background,
        gradientSize: s.gradientSize,
        mode: s.mode,
        autoContrast: s.autoContrast,
        includeHeadings: s.includeHeadings
      } : null
    };
  }
  global.WaspLine = {
    apply: apply2,
    reset: resetPublic,
    toggle,
    isApplied,
    getState
  };
})(window);

// obsidian/src/settings.js
var import_obsidian = require("obsidian");
var DEFAULT_SETTINGS = {
  enabled: true,
  // "line" paints a CSS gradient per visual line: no DOM mutation, cheap on
  // phones. "glyph" wraps characters in spans for exact colours.
  mode: "line",
  // Where colour is drawn: "both" | "reading" | "editing".
  scope: "both",
  colors: ["#0000FF", "#FF0000"],
  textColor: "",
  gradientSize: 50,
  autoContrast: true,
  includeHeadings: false
};
var HEX = /^#[0-9a-fA-F]{6}$/;
function mergeSettings(raw) {
  const out = { ...DEFAULT_SETTINGS };
  const data = raw && typeof raw === "object" ? raw : {};
  if (typeof data.enabled === "boolean") out.enabled = data.enabled;
  if (data.mode === "line" || data.mode === "glyph") out.mode = data.mode;
  if (data.scope === "both" || data.scope === "reading" || data.scope === "editing") {
    out.scope = data.scope;
  } else if (typeof data.livePreview === "boolean") {
    out.scope = data.livePreview ? "both" : "reading";
  }
  if (typeof data.autoContrast === "boolean") out.autoContrast = data.autoContrast;
  if (typeof data.includeHeadings === "boolean") out.includeHeadings = data.includeHeadings;
  if (Array.isArray(data.colors) && data.colors.length === 2) {
    out.colors = data.colors.map((c, i) => HEX.test(c) ? c : DEFAULT_SETTINGS.colors[i]);
  }
  if (typeof data.textColor === "string" && (data.textColor === "" || HEX.test(data.textColor))) {
    out.textColor = data.textColor;
  }
  const size = Number(data.gradientSize);
  if (Number.isFinite(size)) out.gradientSize = Math.min(100, Math.max(0, size));
  return out;
}
var WaspLineSettingTab = class extends import_obsidian.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    new import_obsidian.Setting(containerEl).setName("Enable WaspLine").setDesc("Colour notes with a reading gradient.").addToggle(
      (t) => t.setValue(this.plugin.settings.enabled).onChange(async (v) => {
        this.plugin.settings.enabled = v;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Rendering mode").setDesc("Line mode is fastest. Glyph mode gives exact per-character colours but costs more on long notes.").addDropdown(
      (d) => d.addOption("line", "Line (fast)").addOption("glyph", "Glyph (exact)").setValue(this.plugin.settings.mode).onChange(async (v) => {
        this.plugin.settings.mode = v;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Apply colours in").setDesc(
      "Reading view, the editor, or both. The two are styled separately, so one can stay plain while the other is coloured."
    ).addDropdown(
      (d) => d.addOption("both", "Reading and editing").addOption("reading", "Reading view only").addOption("editing", "Editing view only").setValue(this.plugin.settings.scope).onChange(async (v) => {
        this.plugin.settings.scope = v;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Start colour").addColorPicker(
      (c) => c.setValue(this.plugin.settings.colors[0]).onChange(async (v) => {
        this.plugin.settings.colors[0] = v.toUpperCase();
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("End colour").addColorPicker(
      (c) => c.setValue(this.plugin.settings.colors[1]).onChange(async (v) => {
        this.plugin.settings.colors[1] = v.toUpperCase();
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Gradient length").setDesc("How far the gradient runs before fading to the text colour.").addSlider(
      (s) => s.setLimits(0, 100, 5).setValue(this.plugin.settings.gradientSize).setDynamicTooltip().onChange(async (v) => {
        this.plugin.settings.gradientSize = v;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Fade colour").setDesc("Hex like #FF0000, or blank to use the theme's text colour.").addText(
      (t) => t.setPlaceholder("theme text colour").setValue(this.plugin.settings.textColor).onChange(async (v) => {
        const value = v.trim();
        if (value !== "" && !HEX.test(value)) return;
        this.plugin.settings.textColor = value.toUpperCase();
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Auto contrast").setDesc("Lift colours that are too faint against the page background.").addToggle(
      (t) => t.setValue(this.plugin.settings.autoContrast).onChange(async (v) => {
        this.plugin.settings.autoContrast = v;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).setName("Include headings").addToggle(
      (t) => t.setValue(this.plugin.settings.includeHeadings).onChange(async (v) => {
        this.plugin.settings.includeHeadings = v;
        await this.plugin.saveSettings();
      })
    );
    new import_obsidian.Setting(containerEl).addButton(
      (b) => b.setButtonText("Reset to defaults").onClick(async () => {
        this.plugin.settings = mergeSettings(null);
        await this.plugin.saveSettings();
        this.display();
      })
    );
  }
};

// obsidian/src/markdown.js
var import_obsidian2 = require("obsidian");
var MAX_GLYPH_CHARS = 8e4;
var MAX_PAINTED_LINES = 2e4;
var BODY_BLOCKS = "p, li, blockquote, dd, dt, figcaption, td, th";
var HEADING_BLOCKS = "h1, h2, h3, h4, h5, h6";
var NESTED_BLOCKS = /* @__PURE__ */ new Set([
  "P",
  "DIV",
  "LI",
  "UL",
  "OL",
  "BLOCKQUOTE",
  "PRE",
  "TABLE",
  "THEAD",
  "TBODY",
  "TR",
  "TD",
  "TH",
  "SECTION",
  "ARTICLE",
  "FIGURE",
  "FIGCAPTION",
  "DETAILS",
  "SUMMARY",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "HR"
]);
var SKIP_ANCESTORS = "pre, .callout, .markdown-embed, .popover, .math, .mermaid";
var EDITOR_SKIP = ".HyperMD-codeblock, .HyperMD-frontmatter, .cm-embed-block";
var frame = 0;
var warnedLong = false;
function requestRefresh(plugin) {
  if (plugin._wlOff) return;
  if (frame) clearTimeout(frame);
  frame = setTimeout(() => {
    frame = 0;
    apply(plugin);
  }, 16);
}
function fadePercent(size) {
  const s = Math.max(0, Math.min(100, Number(size) || 0));
  return Math.max(0, Math.min(200, s / 50 * 100));
}
function requestEditorPaint(plugin) {
  requestRefresh(plugin);
}
function apply(plugin) {
  const W = window.WaspLine;
  if (!W) return;
  const s = plugin.settings;
  const body = document.body;
  const inReading = s.scope !== "editing";
  const inEditing = s.scope !== "reading";
  const lineMode = s.enabled && s.mode === "line";
  const fade = fadePercent(s.gradientSize);
  const theme = readTheme(plugin);
  const pal = resolvePalette(s, theme);
  body.classList.toggle("waspline-line", lineMode && inReading);
  body.classList.toggle("waspline-live", s.enabled && inEditing);
  body.style.setProperty("--wl-color-1", pal.c1);
  body.style.setProperty("--wl-color-2", pal.c2);
  body.style.setProperty("--wl-text", pal.base);
  body.style.setProperty("--wl-fade", fade.toFixed(1) + "%");
  if (lineMode && inReading) paintLineGradients(plugin, s, fade, pal);
  else clearPainted(plugin);
  if (s.enabled && inEditing) paintEditorLines(plugin, s, fade, pal);
  else unpaintEditor(plugin);
  if (!s.enabled || s.mode !== "glyph" || !inReading) {
    W.reset();
    plugin._wlRoot = null;
    plugin._wlSig = null;
    return;
  }
  const view = plugin.app.workspace.getActiveViewOfType(import_obsidian2.MarkdownView);
  const container = view && view.getMode() === "preview" ? view.previewMode.containerEl : null;
  if (!container || !container.isConnected) {
    W.reset();
    plugin._wlRoot = null;
    plugin._wlSig = null;
    return;
  }
  if ((container.textContent || "").length > MAX_GLYPH_CHARS) {
    body.classList.add("waspline-line");
    paintLineGradients(plugin, s, fade, pal);
    W.reset();
    plugin._wlRoot = null;
    plugin._wlSig = null;
    if (!warnedLong) {
      warnedLong = true;
      new import_obsidian2.Notice("WaspLine: note is long \u2014 using line mode for performance.");
    }
    return;
  }
  const sig = JSON.stringify([
    s.colors,
    s.textColor,
    s.gradientSize,
    s.autoContrast,
    s.includeHeadings
  ]);
  const hasSpans = !!container.querySelector("[data-dpw-char]");
  if (plugin._wlRoot === container && plugin._wlSig === sig && hasSpans) return;
  const glyphTheme = pageColors(container);
  W.apply({
    colors: s.colors.slice(),
    textColor: s.textColor || glyphTheme.textColor,
    background: glyphTheme.background,
    gradientSize: s.gradientSize,
    mode: "full",
    autoContrast: s.autoContrast,
    includeHeadings: s.includeHeadings,
    root: container
  });
  plugin._wlRoot = container;
  plugin._wlSig = sig;
}
function paintLineGradients(plugin, s, fade, pal) {
  if (!(fade > 0)) {
    clearPainted(plugin);
    return;
  }
  const containers = [];
  for (const el of document.querySelectorAll(".markdown-preview-view")) {
    if (!el.isConnected) continue;
    containers.push(el);
    watchScroller(plugin, el, () => requestRefresh(plugin));
    watchScroller(plugin, el.parentElement, () => requestRefresh(plugin));
    watchPreviewDom(plugin, el);
  }
  const sig = JSON.stringify([
    pal.c1,
    pal.c2,
    pal.base,
    fade,
    s.includeHeadings,
    Math.round(window.innerWidth),
    containers.map((el) => Math.round(el.clientWidth))
  ]);
  if (plugin._wlPaintSig !== sig) {
    unpaintAll(plugin);
    plugin._wlPaintSig = sig;
    plugin._wlBlockSig = /* @__PURE__ */ new WeakMap();
  }
  const marks = plugin._wlBlockSig;
  const selector = `${BODY_BLOCKS}, ${HEADING_BLOCKS}`;
  const sectionLines = sectionLineMap(plugin);
  const measured = [];
  let total = 0;
  for (const container of containers) {
    const sizer = container.querySelector(".markdown-preview-sizer");
    const sections = sizer ? [...sizer.children] : [container];
    for (const section of sections) {
      if (total > MAX_PAINTED_LINES) break;
      const blocks = [];
      if (section.matches(selector)) blocks.push(section);
      blocks.push(...section.querySelectorAll(selector));
      if (!blocks.length) continue;
      const start = sectionLines.get(section);
      const base = typeof start === "number" ? start : textHash(section.textContent || "") % 4;
      let offset = 0;
      for (const block of blocks) {
        if (block.closest(SKIP_ANCESTORS)) continue;
        const isHeading = block.matches(HEADING_BLOCKS);
        const paint = !isHeading || s.includeHeadings;
        const hash = textHash(block.textContent || "");
        const mark = marks.get(block);
        const fresh = mark && mark.sig === sig && mark.hash === hash && block.isConnected;
        let rows;
        if (fresh) {
          rows = mark.rows;
        } else {
          const lines = measureLines(block);
          rows = lines.length;
          marks.set(block, { sig, hash, rows });
          if (!rows) continue;
          if (paint) {
            measured.push({
              block,
              hash,
              lines,
              phase: (base + offset) % 4,
              base: pal.base,
              // Border widths shift the padding box, where positions start.
              originX: block.getBoundingClientRect().left + block.clientLeft,
              originY: block.getBoundingClientRect().top + block.clientTop
            });
          }
        }
        if (!rows) continue;
        total += rows;
        if (total > MAX_PAINTED_LINES) break;
        offset += rows;
      }
    }
  }
  for (const item of measured) {
    const images = [];
    const sizes = [];
    const positions = [];
    for (let i = 0; i < item.lines.length; i++) {
      const n = item.phase + i;
      const line = item.lines[i];
      const colour = Math.floor(n / 2) % 2 === 0 ? pal.c1 : pal.c2;
      const dir = n % 2 === 0 ? 270 : 90;
      const w = Math.max(1, line.right - line.left);
      const h = Math.max(1, line.bottom - line.top);
      images.push(`linear-gradient(${dir}deg, ${colour} 0%, ${item.base} ${fade}%)`);
      sizes.push(`${w.toFixed(1)}px ${h.toFixed(1)}px`);
      positions.push(
        `${(line.left - item.originX).toFixed(1)}px ${(line.top - item.originY).toFixed(1)}px`
      );
    }
    const st = item.block.style;
    st.setProperty("background-image", images.join(", "));
    st.setProperty("background-size", sizes.join(", "));
    st.setProperty("background-position", positions.join(", "));
    st.setProperty("background-repeat", "no-repeat");
    item.block.setAttribute("data-wl-painted", "1");
    marks.set(item.block, { sig, hash: item.hash, rows: item.lines.length });
    plugin._wlPainted.add(item.block);
  }
  if (plugin._wlPainted.size > 4e3) {
    for (const el of plugin._wlPainted) {
      if (!el.isConnected) plugin._wlPainted.delete(el);
    }
  }
}
function textHash(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
function measureLines(block) {
  const nodes = [];
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, {
    acceptNode(node2) {
      if (!node2.nodeValue || !node2.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      let p = node2.parentElement;
      while (p && p !== block) {
        if (NESTED_BLOCKS.has(p.tagName)) return NodeFilter.FILTER_REJECT;
        p = p.parentElement;
      }
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  let node = walker.nextNode();
  while (node) {
    nodes.push(node);
    if (nodes.length > 4e3) break;
    node = walker.nextNode();
  }
  if (!nodes.length) return [];
  const rects = [];
  const range = document.createRange();
  for (const text of nodes) {
    range.selectNodeContents(text);
    for (const r of range.getClientRects()) {
      if (r.width < 0.5 || r.height < 0.5) continue;
      rects.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
    }
  }
  range.detach?.();
  if (!rects.length) return [];
  rects.sort((a, b) => a.top - b.top || a.left - b.left);
  const lines = [];
  for (const r of rects) {
    let hit = null;
    for (let i = lines.length - 1; i >= 0 && i >= lines.length - 40; i--) {
      const l = lines[i];
      const overlap = Math.min(l.bottom, r.bottom) - Math.max(l.top, r.top);
      const minHeight = Math.min(l.bottom - l.top, r.bottom - r.top);
      if (overlap > minHeight * 0.5) {
        hit = l;
        break;
      }
    }
    if (hit) {
      hit.left = Math.min(hit.left, r.left);
      hit.right = Math.max(hit.right, r.right);
      hit.top = Math.min(hit.top, r.top);
      hit.bottom = Math.max(hit.bottom, r.bottom);
    } else {
      lines.push({ ...r });
    }
  }
  lines.sort((a, b) => a.top - b.top);
  return lines;
}
function watchScroller(plugin, el, handler) {
  if (!el || !plugin._wlScrollers || plugin._wlScrollers.has(el)) return;
  plugin._wlScrollers.add(el);
  plugin.registerDomEvent(el, "scroll", handler, { passive: true });
}
function watchPreviewDom(plugin, container) {
  const sizer = container.querySelector(".markdown-preview-sizer");
  if (!sizer || !plugin._wlPreviewObservers || plugin._wlPreviewObservers.has(sizer)) return;
  plugin._wlPreviewObservers.add(sizer);
  const observer = new MutationObserver(() => requestRefresh(plugin));
  observer.observe(sizer, { childList: true, subtree: true, characterData: true });
  plugin.register(() => observer.disconnect());
}
function sectionLineMap(plugin) {
  const map = /* @__PURE__ */ new WeakMap();
  for (const leaf of plugin.app.workspace.getLeavesOfType("markdown")) {
    const renderer = leaf.view && leaf.view.previewMode && leaf.view.previewMode.renderer;
    const sections = renderer && renderer.sections;
    if (!Array.isArray(sections)) continue;
    for (const section of sections) {
      if (!section || !section.el) continue;
      const start = section.start;
      const line = typeof start === "number" ? start : start && typeof start.line === "number" ? start.line : null;
      if (line !== null) map.set(section.el, line);
    }
  }
  return map;
}
function paintEditorLines(plugin, s, fade, pal) {
  unpaintEditor(plugin);
  if (!(fade > 0)) return;
  const measured = [];
  let total = 0;
  let fallback = 0;
  for (const sv of document.querySelectorAll(".markdown-source-view.mod-cm6")) {
    if (!sv.isConnected || !sv.offsetParent) continue;
    watchScroller(plugin, sv.querySelector(".cm-scroller"), () => requestEditorPaint(plugin));
    watchEditorDom(plugin, sv);
    const content = sv.querySelector(".cm-content");
    const cm = content && content.cmTile && content.cmTile.view;
    for (const el of sv.querySelectorAll(".cm-line")) {
      if (el.matches(EDITOR_SKIP)) continue;
      if (el.querySelector(".cm-embed-block, .cm-table-widget")) continue;
      const isHeading = el.classList.contains("HyperMD-header");
      const paint = !isHeading || s.includeHeadings;
      const lines = measureLines(el);
      if (!lines.length) {
        fallback++;
        continue;
      }
      let base = fallback;
      if (cm) {
        try {
          base = cm.state.doc.lineAt(cm.posAtDOM(el, 0)).number - 1;
        } catch {
          base = fallback;
        }
      }
      fallback = base + lines.length;
      if (!paint) continue;
      total += lines.length;
      if (total > MAX_PAINTED_LINES) break;
      const rect = el.getBoundingClientRect();
      measured.push({
        el,
        lines,
        base,
        originX: rect.left + el.clientLeft,
        originY: rect.top + el.clientTop
      });
    }
  }
  for (const item of measured) {
    const images = [];
    const sizes = [];
    const positions = [];
    for (let i = 0; i < item.lines.length; i++) {
      const n = item.base + i;
      const line = item.lines[i];
      const colour = Math.floor(n / 2) % 2 === 0 ? pal.c1 : pal.c2;
      const dir = n % 2 === 0 ? 270 : 90;
      const w = Math.max(1, line.right - line.left);
      const h = Math.max(1, line.bottom - line.top);
      images.push(`linear-gradient(${dir}deg, ${colour} 0%, ${pal.base} ${fade}%)`);
      sizes.push(`${w.toFixed(1)}px ${h.toFixed(1)}px`);
      positions.push(
        `${(line.left - item.originX).toFixed(1)}px ${(line.top - item.originY).toFixed(1)}px`
      );
    }
    const st = item.el.style;
    st.setProperty("background-image", images.join(", "));
    st.setProperty("background-size", sizes.join(", "));
    st.setProperty("background-position", positions.join(", "));
    st.setProperty("background-repeat", "no-repeat");
    item.el.setAttribute("data-wl-painted", "1");
    plugin._wlEditorPainted.add(item.el);
  }
}
function watchEditorDom(plugin, sv) {
  const root = sv.querySelector(".cm-editor") || sv;
  if (!plugin._wlEditorObservers || plugin._wlEditorObservers.has(root)) return;
  plugin._wlEditorObservers.add(root);
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      const el = record.target;
      if (record.type === "attributes" && el.nodeType === 1 && el.style.backgroundImage) continue;
      requestEditorPaint(plugin);
      return;
    }
  });
  observer.observe(root, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["style", "class"]
  });
  plugin.register(() => observer.disconnect());
}
function unpaintEditor(plugin) {
  const painted = plugin._wlEditorPainted;
  if (!painted || !painted.size) return;
  for (const el of painted) {
    if (!el.isConnected) {
      painted.delete(el);
      continue;
    }
    el.style.removeProperty("background-image");
    el.style.removeProperty("background-size");
    el.style.removeProperty("background-position");
    el.style.removeProperty("background-repeat");
    el.removeAttribute("data-wl-painted");
  }
  painted.clear();
}
function unpaintAll(plugin) {
  const painted = plugin._wlPainted;
  if (!painted || !painted.size) return;
  for (const el of painted) {
    if (!el.isConnected) {
      painted.delete(el);
      continue;
    }
    el.style.removeProperty("background-image");
    el.style.removeProperty("background-size");
    el.style.removeProperty("background-position");
    el.style.removeProperty("background-repeat");
    el.removeAttribute("data-wl-painted");
  }
  painted.clear();
}
function clearPainted(plugin) {
  unpaintAll(plugin);
  plugin._wlPaintSig = null;
}
function teardown(plugin) {
  if (window.WaspLine) window.WaspLine.reset();
  clearPainted(plugin);
  unpaintEditor(plugin);
  const body = document.body;
  body.classList.remove("waspline-line", "waspline-live", "waspline-headings");
  for (const prop of ["--wl-color-1", "--wl-color-2", "--wl-size", "--wl-fade", "--wl-text"]) {
    body.style.removeProperty(prop);
  }
  plugin._wlRoot = null;
  plugin._wlSig = null;
}
function toHex(color) {
  const text = (color || "").trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(text);
  if (hex) return "#" + hex[1].toLowerCase();
  const m = /^rgba?\(([^)]+)\)$/i.exec(text);
  if (!m) return null;
  const parts = m[1].split(",").map((n) => parseFloat(n));
  if (parts.length < 3 || parts.some((n) => !Number.isFinite(n))) return null;
  if (parts.length > 3 && parts[3] === 0) return null;
  return "#" + parts.slice(0, 3).map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, "0")).join("");
}
function pageColors(el) {
  let node = el;
  let background = null;
  while (node && !background) {
    background = toHex(getComputedStyle(node).backgroundColor);
    node = node.parentElement;
  }
  if (!background) {
    const themed = toHex(getComputedStyle(document.body).getPropertyValue("--background-primary"));
    background = themed || (document.body.classList.contains("theme-dark") ? "#1e1e1e" : "#ffffff");
  }
  return {
    background,
    textColor: toHex(getComputedStyle(el).color) || "#000000"
  };
}
function resolvePalette(s, theme) {
  const bg = hexToRgb(theme.background) || { r: 255, g: 255, b: 255 };
  const isDark = luminance(bg) < 0.18;
  let c1 = hexToRgb(s.colors[0]) || { r: 0, g: 0, b: 255 };
  let c2 = hexToRgb(s.colors[1]) || { r: 255, g: 0, b: 0 };
  let base = hexToRgb(s.textColor || theme.textColor) || { r: 0, g: 0, b: 0 };
  if (isDark && s.autoContrast) {
    c1 = lighten(c1, 0.45);
    c2 = lighten(c2, 0.45);
    base = lighten(base, 0.88);
  }
  return { c1: rgbToHex(c1), c2: rgbToHex(c2), base: rgbToHex(base), isDark };
}
function readTheme(plugin) {
  const view = plugin.app.workspace.getActiveViewOfType(import_obsidian2.MarkdownView);
  let el = null;
  if (view) {
    el = view.getMode() === "preview" ? view.previewMode.containerEl : view.contentEl;
  }
  if (!el || !el.isConnected) {
    el = document.querySelector(".markdown-preview-view") || document.body;
  }
  return pageColors(el);
}
function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || "").trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: n >> 16 & 255, g: n >> 8 & 255, b: n & 255 };
}
function rgbToHex(c) {
  return "#" + [c.r, c.g, c.b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
}
function mixRgb(a, b, t) {
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t
  };
}
function lighten(c, amount) {
  return mixRgb(c, { r: 255, g: 255, b: 255 }, amount);
}
function srgbToLinear(c) {
  c = c / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
function luminance(c) {
  return 0.2126 * srgbToLinear(c.r) + 0.7152 * srgbToLinear(c.g) + 0.0722 * srgbToLinear(c.b);
}

// obsidian/src/main.js
var WaspLinePlugin = class extends import_obsidian3.Plugin {
  async onload() {
    this.settings = mergeSettings(await this.loadData());
    this._wlPainted = /* @__PURE__ */ new Set();
    this._wlPaintSig = null;
    this._wlBlockSig = /* @__PURE__ */ new WeakMap();
    this._wlEditorPainted = /* @__PURE__ */ new Set();
    this._wlScrollers = /* @__PURE__ */ new WeakSet();
    this._wlEditorObservers = /* @__PURE__ */ new WeakSet();
    this._wlPreviewObservers = /* @__PURE__ */ new WeakSet();
    this.addSettingTab(new WaspLineSettingTab(this.app, this));
    this.addRibbonIcon("highlighter", "Toggle WaspLine", () => this.toggle());
    this.addCommand({
      id: "toggle",
      name: "Toggle WaspLine",
      callback: () => this.toggle()
    });
    this.addCommand({
      id: "refresh",
      name: "Re-apply WaspLine",
      callback: () => requestRefresh(this)
    });
    const resurface = () => requestRefresh(this);
    const resurfaceSoon = () => {
      requestRefresh(this);
      window.clearTimeout(this._wlLate);
      this._wlLate = window.setTimeout(resurface, 140);
    };
    this.registerEvent(this.app.workspace.on("layout-change", resurfaceSoon));
    this.registerEvent(this.app.workspace.on("active-leaf-change", resurfaceSoon));
    this.registerEvent(this.app.workspace.on("file-open", resurfaceSoon));
    this.registerDomEvent(window, "resize", resurface);
    this.app.workspace.onLayoutReady(resurfaceSoon);
  }
  onunload() {
    this._wlOff = true;
    window.clearTimeout(this._wlLate);
    teardown(this);
  }
  async saveSettings() {
    await this.saveData(this.settings);
    requestRefresh(this);
  }
  toggle() {
    this.settings.enabled = !this.settings.enabled;
    void this.saveSettings();
    new import_obsidian3.Notice(`WaspLine ${this.settings.enabled ? "on" : "off"}`);
  }
};
