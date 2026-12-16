// Kiosk product feature callouts: keep the responsive grid and anchor each
// connector to the visible product image, rather than a fixed negative margin.
import "./kiosk-hotspots.css";

const SELECTOR = "#kiosk-feature-front, #kiosk-feature-back";
const NS = "http://www.w3.org/2000/svg";
const desktop = window.matchMedia("(min-width: 1024px)");
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
const layouts = {
  // Coordinates within the visible (non-transparent) image silhouette.
  // Calibrated from the old front/back reference screenshots, by side and row.
  front: {
    bounds: [135 / 1408, 52 / 2808, 1270 / 1408, 2773 / 2808],
    left: [[.10, .112], [.10, .376], [.10, .702]],
    right: [[.90, .112], [.90, .424], [.90, .679]],
  },
  back: {
    bounds: [19 / 341, 11 / 732, 321 / 341, 728 / 732],
    left: [[.135, .049], [.319, .313], [.135, .655]],
    right: [[.784, .114], [.985, .400], [.784, .708], [.681, .950]],
  },
};

let serial = 0;
const instances = new Map();
const svgNode = (name, attrs = {}) => {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
};
const round = n => Math.round(n * 100) / 100;

function findGrid(section) {
  // Match only the NEW component grid; old detail-page layout is left alone.
  const image = section.querySelector('img[src*="Floor-Standing-Kiosk-Display"]');
  const grid = image?.closest(".grid");
  if (!grid || grid.children.length !== 3) return null;
  const [left, center, right] = grid.children;
  if (!center.contains(image)) return null;
  const getRows = col => [...col.children].map(row => {
    const card = [...row.children].find(el => el.tagName === "ARTICLE");
    const connector = [...row.children].find(el => el.tagName === "SPAN" && el.getAttribute("aria-hidden") === "true");
    return { row, card, connector };
  }).filter(item => item.card && item.connector);
  const rows = { left: getRows(left), right: getRows(right) };
  const config = layouts[section.id === "kiosk-feature-back" ? "back" : "front"];
  if (rows.left.length !== config.left.length || rows.right.length !== config.right.length) return null;
  return { grid, image, rows, config };
}

function createCallout(svg, item, side, index, config, isBack) {
  const color = side === "left" ? "#0ea5e9" : "#3b82f6";
  const lineColor = side === "left" ? "#38bdf8" : "#60a5fa";
  const id = `gctl-hotspot-path-${++serial}`;
  const group = svgNode("g", { "data-side": side, "data-index": index });
  const path = svgNode("path", { id, fill: "none", stroke: lineColor, "stroke-width": 1.6, "stroke-linecap": "round", "stroke-linejoin": "round" });
  const halo = svgNode("circle", { r: 5.5, fill: color, class: "gctl-hotspot-halo" });
  const dot = svgNode("circle", { r: 5, fill: color, class: "gctl-hotspot-dot" });
  group.append(path, halo, dot);
  // Match original front moving signals (2.4s). The old back used two
  // stationary source dots instead, on left rows one and three.
  let source = null;
  if (!isBack) {
    const signal = svgNode("circle", { r: 3.5, fill: color, class: "gctl-hotspot-signal" });
    const motion = svgNode("animateMotion", { dur: "2.4s", repeatCount: "indefinite", calcMode: "paced" });
    motion.append(svgNode("mpath", { href: `#${id}` }));
    signal.append(motion, svgNode("animate", {
      attributeName: "opacity", values: "0;1;1;0", keyTimes: "0;0.12;0.88;1", dur: "2.4s", repeatCount: "indefinite",
    }));
    group.append(signal);
  } else if (side === "left" && (index === 0 || index === 2)) {
    source = svgNode("circle", { r: 3.5, fill: color });
    group.append(source);
  }
  svg.append(group);
  item.connector.classList.add("gctl-hotspot-original");
  return { ...item, group, path, dot, halo, source, anchor: config[side][index], side };
}

function mount(section) {
  if (instances.has(section)) return;
  const found = findGrid(section);
  if (!found) return;
  const { grid, image, rows, config } = found;
  const svg = svgNode("svg", { class: "gctl-hotspot-overlay", "aria-hidden": "true", focusable: "false" });
  const isBack = section.id === "kiosk-feature-back";
  const callouts = ["left", "right"].flatMap(side =>
    rows[side].map((item, index) => createCallout(svg, item, side, index, config, isBack))
  );
  grid.classList.add("gctl-hotspot-grid");
  grid.append(svg);
  let frame = 0;
  let trackUntil = 0;
  let disposed = false;

  function draw() {
    if (!desktop.matches || !image.complete || !image.naturalWidth) {
      grid.classList.remove("gctl-hotspot-ready");
      return;
    }
    const g = grid.getBoundingClientRect();
    const im = image.getBoundingClientRect();
    if (!g.width || !g.height || !im.width || !im.height) {
      grid.classList.remove("gctl-hotspot-ready");
      return;
    }
    svg.setAttribute("viewBox", `0 0 ${g.width} ${g.height}`);
    const [u0, v0, u1, v1] = config.bounds;
    const imageOpacity = Number(getComputedStyle(image).opacity);
    for (const item of callouts) {
      const card = item.card.getBoundingClientRect();
      const sx = (item.side === "left" ? card.right : card.left) - g.left;
      const sy = card.top + card.height / 2 - g.top;
      const [u, v] = item.anchor;
      const ex = im.left - g.left + im.width * (u0 + u * (u1 - u0));
      const ey = im.top - g.top + im.height * (v0 + v * (v1 - v0));
      const delta = ex - sx;
      // Preserve card positions: horizontal line near both ends; a short
      // sloped middle joins them if the card center differs from anchor Y.
      // When Y already matches, all segments form one straight line.
      const x1 = sx + delta * .35;
      const x2 = sx + delta * .78;
      const d = `M${round(sx)} ${round(sy)} L${round(x1)} ${round(sy)} L${round(x2)} ${round(ey)} L${round(ex)} ${round(ey)}`;
      item.path.setAttribute("d", d);
      for (const node of [item.dot, item.halo]) {
        node.setAttribute("cx", round(ex));
        node.setAttribute("cy", round(ey));
      }
      if (item.source) {
        item.source.setAttribute("cx", round(sx + Math.sign(delta) * 4));
        item.source.setAttribute("cy", round(sy));
      }
      item.group.setAttribute("opacity", Math.min(imageOpacity, Number(getComputedStyle(item.row).opacity)));
    }
    grid.classList.add("gctl-hotspot-ready");
  }

  function tick(now) {
    frame = 0;
    if (disposed || !section.isConnected) return;
    draw();
    if (desktop.matches && now < trackUntil) frame = requestAnimationFrame(tick);
  }
  function schedule(track = false) {
    if (disposed) return;
    // Follow AOS movement/opacity during its entry transition, then stop RAF.
    if (track) trackUntil = performance.now() + 2000;
    if (!frame) frame = requestAnimationFrame(tick);
  }
  const onResize = () => schedule();
  const onMotion = () => schedule(true);
  const onImage = () => schedule(true);
  const onReduced = () => {
    if (reduced.matches) svg.pauseAnimations?.();
    else svg.unpauseAnimations?.();
    schedule();
  };
  const resize = new ResizeObserver(onResize);
  [grid, image, ...callouts.map(c => c.card)].forEach(el => resize.observe(el));
  const mutation = new MutationObserver(onMotion);
  [image, ...callouts.map(c => c.row)].forEach(el =>
    mutation.observe(el, { attributes: true, attributeFilter: ["class", "style"] })
  );
  section.addEventListener("transitionrun", onMotion);
  section.addEventListener("transitionend", onResize);
  image.addEventListener("load", onImage);
  desktop.addEventListener("change", onMotion);
  reduced.addEventListener("change", onReduced);
  onReduced();
  instances.set(section, () => {
    disposed = true;
    cancelAnimationFrame(frame);
    resize.disconnect();
    mutation.disconnect();
    section.removeEventListener("transitionrun", onMotion);
    section.removeEventListener("transitionend", onResize);
    image.removeEventListener("load", onImage);
    desktop.removeEventListener("change", onMotion);
    reduced.removeEventListener("change", onReduced);
    grid.classList.remove("gctl-hotspot-ready", "gctl-hotspot-grid");
    callouts.forEach(c => c.connector.classList.remove("gctl-hotspot-original"));
    svg.remove();
  });
  schedule(true);
}

function scan() {
  for (const [section, cleanup] of instances) {
    if (!section.isConnected) { cleanup(); instances.delete(section); }
  }
  document.querySelectorAll(SELECTOR).forEach(mount);
}
function start() {
  scan();
  // These sections arrive asynchronously via loadSingleComponent / innerHTML.
  const observer = new MutationObserver(records => {
    if (records.some(record => [...record.addedNodes, ...record.removedNodes].some(node =>
      node.nodeType === 1 && (node.matches(SELECTOR) || node.querySelector(SELECTOR))
    ))) scan();
  });
  observer.observe(document.body, { childList: true, subtree: true });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
else start();
