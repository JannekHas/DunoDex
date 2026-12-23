/**
 * Zeichnet Flächen und Grafiken auf Canvas nach, weil manche Browser alle anderen Farben verändern.
 * Als Vorlage dienen die normalen Gestaltungsregeln und SVGs, hier steht also kein zweites Design.
 */
import { parseColor, rgba, textColor } from "./recolor";
import { compile } from "./svg-canvas";

type Box = { style: CSSStyleDeclaration; x: number; y: number; w: number; h: number };
type Shadow = { inset: boolean; color: string; x: number; y: number; blur: number; spread: number };
type Radii = [number, number, number, number];

const SKIP = "svg *, canvas, input, textarea, select, option, video, img, script, style";
/** Kleine Schmuckteile malt ihr Elternteil mit, das spart viele Canvas. */
const isLeaf = (node: Element) => node.tagName === "I" || node.tagName === "B";
const hostOf = (node: Element): Element => (isLeaf(node) && node.parentElement ? hostOf(node.parentElement) : node);

const own = new WeakSet<Node>();
/** Was zu einem Element gemalt wird. Gemalt wird erst in der Nähe des Bildschirms. */
interface Layer { canvas: HTMLCanvasElement; width: number; height: number; paint: (ctx: CanvasRenderingContext2D) => void; animated?: boolean }
const layers = new Map<Element, Layer[]>();
const dirty = new Set<Element>();
let queued = false;

const px = (value: string) => parseFloat(value) || 0;

/** Zerlegt an Kommas oder Leerzeichen, die nicht in Klammern stehen. */
function split(text: string, at: "," | " "): string[] {
  const parts: string[] = [];
  let depth = 0;
  let part = "";
  for (const char of text) {
    if (char === "(") depth++;
    if (char === ")") depth--;
    if (char === at && !depth) {
      if (part.trim()) parts.push(part.trim());
      part = "";
    } else part += char;
  }
  if (part.trim()) parts.push(part.trim());
  return parts;
}

function parseShadows(text: string): Shadow[] {
  if (text === "none") return [];
  return split(text, ",").map((part) => {
    const words = split(part, " ");
    const color = words.find((word) => /[a-z]\(/.test(word)) ?? "#000";
    const [x = 0, y = 0, blur = 0, spread = 0] = words.filter((word) => /^-?[\d.]/.test(word)).map(px);
    return { inset: words.includes("inset"), color, x, y, blur, spread };
  });
}

function radiiOf(style: CSSStyleDeclaration, w: number, h: number): Radii {
  const all = [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius].map(
    (value) => (value.includes("%") ? (px(value) / 100) * w : px(value)),
  ) as Radii;
  const [a, b, c, d] = all;
  const shrink = Math.min(1, w / (a + b || 1), w / (c + d || 1), h / (a + d || 1), h / (b + c || 1));
  return all.map((value) => value * shrink) as Radii;
}

/** Rundes Rechteck, um grow größer oder kleiner als die Fläche. */
function shape(box: Box, radii: Radii, grow = 0, dx = 0, dy = 0): Path2D {
  const path = new Path2D();
  const [w, h] = [Math.max(0, box.w + 2 * grow), Math.max(0, box.h + 2 * grow)];
  path.roundRect(box.x - grow + dx, box.y - grow + dy, w, h, radii.map((r) => (r ? Math.max(0, r + grow) : 0)));
  return path;
}

type Stop = [at: number, color: string];
function parseStops(parts: string[], length: number): Stop[] {
  const raw = parts.map((part) => {
    const [color = "", at] = split(part, " ");
    return { color, at: at === undefined ? null : at.endsWith("%") ? px(at) / 100 : px(at) / length };
  });
  const stops = raw.map(({ color, at }, i): Stop => [at ?? i / (raw.length - 1), color]);
  // CSS blendet nach durchsichtig in der Nachbarfarbe aus, Canvas über Schwarz.
  return stops.map(([at, color], i) => {
    const parsed = parseColor(color);
    if (parsed[3] > 0) return [at, color];
    const [r, g, b] = parseColor((stops[i - 1] ?? stops[i + 1])![1]);
    return [at, rgba([r, g, b, 0])];
  });
}

const addStops = (gradient: CanvasGradient, stops: Stop[]) => {
  for (const [at, color] of stops) gradient.addColorStop(Math.min(1, Math.max(0, at)), color);
  return gradient;
};

/** Verlauf in CSS-Richtung: 0 Grad zeigt nach oben. */
function linear(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, degrees: number) {
  const angle = (degrees * Math.PI) / 180;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const length = Math.abs(w * sin) + Math.abs(h * cos);
  const [cx, cy, dx, dy] = [x + w / 2, y + h / 2, (sin * length) / 2, (-cos * length) / 2];
  return { gradient: ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy), length };
}

function fillImage(ctx: CanvasRenderingContext2D, image: string, box: Box): void {
  const { x, y, w, h } = box;
  const parts = split(image.slice(image.indexOf("(") + 1, -1), ",");
  if (image.startsWith("linear-gradient")) {
    const degrees = /deg$/.test(parts[0]!) ? px(parts.shift()!) : 180;
    const { gradient, length } = linear(ctx, x, y, w, h, degrees);
    ctx.fillStyle = addStops(gradient, parseStops(parts, length));
    ctx.fillRect(x, y, w, h);
  } else if (image.startsWith("radial-gradient")) {
    const [size = "", position = ""] = parts.shift()!.split(" at ");
    const [rx, ry] = size.split(" ").map(px);
    const [left, top] = position.split(" ");
    const place = (value: string, full: number) => (value.endsWith("%") ? (px(value) / 100) * full : px(value));
    ctx.save();
    ctx.translate(x + place(left!, w), y + place(top!, h));
    ctx.scale(rx! / ry!, 1);
    ctx.fillStyle = addStops(ctx.createRadialGradient(0, 0, 0, 0, 0, ry!), parseStops(parts, rx!));
    ctx.fillRect(-9999, -9999, 19998, 19998);
    ctx.restore();
  }
}

/** Malt nur den Schatten einer Form, die selbst weit außerhalb liegt. */
function dropShadow(ctx: CanvasRenderingContext2D, { color, blur, x, y }: Shadow, path: Path2D): void {
  const scale = ctx.getTransform().a;
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur * scale;
  ctx.shadowOffsetX = (20000 + x) * scale;
  ctx.shadowOffsetY = y * scale;
  ctx.translate(-20000, 0);
  ctx.fillStyle = "#000";
  ctx.fill(path, "evenodd");
  ctx.restore();
}

function paintBox(ctx: CanvasRenderingContext2D, box: Box): void {
  const { style, x, y, w, h } = box;
  if (!w && !h) return;
  const radii = radiiOf(style, w, h);
  const outline = shape(box, radii);
  const shadows = parseShadows(style.boxShadow).reverse();
  const outside = new Path2D("M-9999-9999H9999V9999H-9999Z");
  outside.addPath(outline);
  ctx.save();
  ctx.clip(outside, "evenodd");
  for (const shadow of shadows) if (!shadow.inset) dropShadow(ctx, shadow, shape(box, radii, shadow.spread));
  ctx.restore();

  const border = [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth].map(px);
  const [top = 0, right = 0, bottom = 0, left = 0] = border;
  const inner: Box = { style, x: x + left, y: y + top, w: w - left - right, h: h - top - bottom };
  ctx.save();
  ctx.clip(outline);
  ctx.fillStyle = style.backgroundColor;
  ctx.fillRect(x, y, w, h);
  if (style.backgroundImage !== "none") for (const image of split(style.backgroundImage, ",").reverse()) fillImage(ctx, image, inner);
  for (const shadow of shadows) {
    if (!shadow.inset) continue;
    const frame = new Path2D(`M${x - 200} ${y - 200}h${w + 400}v${h + 400}h${-w - 400}Z`);
    frame.addPath(shape(inner, radii.map((r) => Math.max(0, r - top)) as Radii, -shadow.spread));
    dropShadow(ctx, shadow, frame);
  }
  ctx.restore();

  if (border.every((width) => width > 0)) {
    ctx.strokeStyle = style.borderTopColor;
    ctx.lineWidth = top;
    ctx.stroke(shape(box, radii, -top / 2));
  } else if (top || bottom) {
    const width = top || bottom;
    ctx.beginPath();
    ctx.strokeStyle = top ? style.borderTopColor : style.borderBottomColor;
    ctx.lineWidth = width;
    if ((top ? style.borderTopStyle : style.borderBottomStyle) === "dashed") ctx.setLineDash([width * 2, width * 2]);
    const line = top ? y + width / 2 : y + h - width / 2;
    ctx.moveTo(x, line);
    ctx.lineTo(x + w, line);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (style.outlineStyle === "solid") {
    const width = px(style.outlineWidth);
    ctx.strokeStyle = style.outlineColor;
    ctx.lineWidth = width;
    ctx.stroke(shape(box, radii, px(style.outlineOffset) + width / 2));
  }
}

const isVisible = (style: CSSStyleDeclaration) =>
  style.display !== "none" &&
  (style.backgroundImage !== "none" || parseColor(style.backgroundColor)[3] > 0 || style.boxShadow !== "none" ||
    px(style.borderTopWidth) > 0 || px(style.borderBottomWidth) > 0 || style.outlineStyle === "solid");

/** So weit ragen Schatten und Rahmen über die Fläche hinaus. */
const reach = (style: CSSStyleDeclaration) =>
  Math.ceil(Math.max(
    style.outlineStyle === "solid" ? px(style.outlineOffset) + px(style.outlineWidth) : 0,
    ...parseShadows(style.boxShadow).filter((s) => !s.inset).map((s) => Math.max(Math.abs(s.x), Math.abs(s.y)) + s.blur + s.spread),
  ));

const pixels = () => Math.min(3, window.devicePixelRatio || 1);

function draw(layer: Layer): void {
  const { canvas, width, height } = layer;
  const [w, h] = [Math.max(1, Math.round(width * pixels())), Math.max(1, Math.round(height * pixels()))];
  if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.scale(w / width, h / height);
  layer.paint(ctx);
}

const newCanvas = (): HTMLCanvasElement => {
  const canvas = document.createElement("canvas");
  canvas.ariaHidden = "true";
  own.add(canvas);
  return canvas;
};

/** Canvas hinter dem Inhalt des Elements, um pad größer als seine Fläche. */
function backdrop(style: Partial<CSSStyleDeclaration>, w: number, h: number, pad: number, paint: Layer["paint"]): Layer {
  const canvas = newCanvas();
  canvas.className = "paint";
  Object.assign(canvas.style, style, { width: `${w + 2 * pad}px`, height: `${h + 2 * pad}px` });
  return {
    canvas, width: w + 2 * pad, height: h + 2 * pad,
    paint: (ctx) => {
      ctx.translate(pad, pad);
      paint(ctx);
    },
  };
}

function surfaces(host: HTMLElement): Layer[] {
  const style = getComputedStyle(host);
  const [w, h] = [px(style.width), host.tagName === "DIALOG" ? Math.max(px(style.height), host.scrollHeight) : px(style.height)];
  const result: Layer[] = [];
  if (host === document.body) {
    const night = getComputedStyle(document.documentElement).getPropertyValue("--night");
    const box: Box = { style: snapshot(style), x: 0, y: 0, w: innerWidth, h: innerHeight };
    return [backdrop({ position: "fixed", left: "0", top: "0" }, innerWidth, innerHeight, 0, (ctx) => {
      ctx.fillStyle = night;
      ctx.fillRect(0, 0, innerWidth, innerHeight);
      paintBox(ctx, box);
    })];
  }
  const boxes: Box[] = isVisible(style) ? [{ style, x: 0, y: 0, w, h }] : [];
  const origin = host.getBoundingClientRect();
  for (const leaf of host.querySelectorAll("i, b")) {
    const look = getComputedStyle(leaf);
    if (hostOf(leaf) !== host || !isVisible(look)) continue;
    const rect = leaf.getBoundingClientRect();
    boxes.push({ style: look, x: rect.x - origin.x, y: rect.y - origin.y, w: rect.width, h: rect.height });
  }
  if (boxes.length) {
    const pad = Math.max(...boxes.map((box) => reach(box.style)));
    const copy = boxes.map((box) => ({ ...box, style: snapshot(box.style) }));
    const place = { left: `${-pad - px(style.borderLeftWidth)}px`, top: `${-pad - px(style.borderTopWidth)}px` };
    result.push(backdrop(place, w, h, pad, (ctx) => copy.forEach((box) => paintBox(ctx, box))));
  }
  for (const pseudo of ["::before", "::after"]) {
    const look = getComputedStyle(host, pseudo);
    if (look.content === "none" || look.content === "normal" || !isVisible(look)) continue;
    const pad = reach(look);
    const box: Box = { style: snapshot(look), x: 0, y: 0, w: px(look.width), h: px(look.height) };
    const place = { position: look.position, left: `${px(look.left) - pad}px`, top: `${px(look.top) - pad}px` };
    result.push(backdrop(place, box.w, box.h, pad, (ctx) => paintBox(ctx, box)));
  }
  return result;
}

const USED = [
  "backgroundColor", "backgroundImage", "boxShadow", "borderTopLeftRadius", "borderTopRightRadius", "borderBottomRightRadius",
  "borderBottomLeftRadius", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "borderTopColor",
  "borderBottomColor", "borderTopStyle", "borderBottomStyle", "outlineStyle", "outlineWidth", "outlineColor", "outlineOffset",
] as const;
/** Die Regeln werden gleich ausgeblendet, darum hier ihre Werte merken. */
const snapshot = (style: CSSStyleDeclaration) =>
  Object.fromEntries(USED.map((key) => [key, style[key]])) as unknown as CSSStyleDeclaration;

/** Der Schimmer der großen Karte. Zwei Canvas wandern per CSS mit dem Finger. */
function shine(host: HTMLElement): Layer[] {
  const style = getComputedStyle(host);
  const [w, h] = [px(style.width), px(style.height)];
  const color = (name: string, alpha: number) => `rgb(${style.getPropertyValue(name)} / ${alpha})`;
  const rare = style.getPropertyValue("--satt") !== "";
  const spot = newCanvas();
  spot.className = "shine-spot";
  const radius = Math.hypot(w, h) * 0.8;
  const result: Layer[] = [{
    canvas: spot, width: 3 * w, height: 3 * h,
    paint: (ctx) => {
      const gradient = ctx.createRadialGradient(1.5 * w, 1.5 * h, 0, 1.5 * w, 1.5 * h, radius);
      addStops(gradient, rare
        ? [[0, color("--hell", 0.5)], [0.45, color("--hell", 0)]]
        : [[0, "#fff"], [0.26, "rgb(255 255 255 / 0.35)"], [0.55, "rgb(255 255 255 / 0)"]]);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 3 * w, 3 * h);
    },
  }];
  if (rare) {
    const bands = newCanvas();
    bands.className = "shine-bands";
    const pattern: Stop[] = [
      [0, color("--tief", 0.3)], [0.05, color("--tief", 0.3)], [0.11, color("--satt", 0.42)],
      [0.15, color("--hell", 0.46)], [0.19, color("--satt", 0.42)], [0.3, color("--tief", 0.3)],
    ];
    result.unshift({
      canvas: bands, width: 2.2 * w, height: 2.2 * h,
      paint: (ctx) => {
        const { gradient } = linear(ctx, 0, 0, 2.2 * w, 2.2 * h, 115);
        ctx.fillStyle = addStops(gradient, [0, 0.3, 0.6, 0.9].flatMap((start) => pattern.map(([at, tint]): Stop => [start + at, tint])).filter(([at]) => at <= 1));
        ctx.fillRect(0, 0, 2.2 * w, 2.2 * h);
      },
    });
  }
  return result;
}

/** Legt das Canvas in das SVG selbst. So gelten Drehung, Schatten und Ausschnitt weiter. */
function drawing(host: SVGSVGElement): Layer[] {
  const { x, y, width, height } = host.viewBox.baseVal;
  const style = getComputedStyle(host);
  const shown = Math.min(px(style.width) / width, px(style.height) / height);
  if (!shown) return [];
  const canvas = newCanvas();
  const frame = document.createElementNS("http://www.w3.org/2000/svg", "foreignObject");
  own.add(frame);
  for (const [name, value] of Object.entries({ x, y, width, height })) frame.setAttribute(name, String(value));
  Object.assign(canvas.style, { display: "block", width: `${width}px`, height: `${height}px` });
  frame.append(canvas);
  const moving = host.closest(".tilt") !== null && host.querySelector(".rays, .sparkle") !== null;
  const layer: Layer = { canvas, width: width * shown, height: height * shown, paint: () => {}, animated: moving };
  const picture = compile(host, moving, () => layers.get(host)?.includes(layer) && draw(layer));
  // Samsung übergeht filter: invert(), darum entsteht die helle Silhouette hier.
  const silhouette = host.closest(".unknown") !== null;
  layer.paint = (ctx) => {
    ctx.scale(shown, shown);
    ctx.translate(-x, -y);
    picture(ctx, performance.now());
    if (!silhouette) return;
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = "#fff";
    ctx.fillRect(x, y, width, height);
    ctx.globalCompositeOperation = "source-over";
  };
  return [layer];
}

const isNear = (host: Element) => {
  const rect = host.getBoundingClientRect();
  return host === document.body || (rect.bottom > -500 && rect.top < innerHeight + 500);
};
const nearby = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    for (const layer of layers.get(target) ?? []) {
      if (isIntersecting && layer.canvas.width <= 1) draw(layer);
      else if (!isIntersecting && target !== document.body) layer.canvas.width = layer.canvas.height = 1;
    }
  }
}, { rootMargin: "600px" });

const sizes = new WeakMap<Element, string>();
const resized = new ResizeObserver((entries) => {
  for (const { target, contentRect } of entries) {
    const size = `${contentRect.width}x${contentRect.height}`;
    const before = sizes.get(target);
    sizes.set(target, size);
    if (before !== undefined && before !== size) mark(target);
  }
});

function mark(node: Element, deep = false): void {
  if (own.has(node) || !node.isConnected || node.parentElement?.closest("svg")) return;
  for (const each of deep ? [node, ...node.querySelectorAll("*")] : [node]) if (!each.matches(SKIP)) dirty.add(hostOf(each));
  if (queued) return;
  queued = true;
  // Vor dem nächsten Bild, damit nichts kurz in falschen Farben aufblitzt.
  queueMicrotask(flush);
}

function flush(): void {
  queued = false;
  const hosts = [...dirty].filter((host) => host.isConnected);
  dirty.clear();
  // Erst alle Vorlagen freilegen, dann messen, dann malen. Sonst rechnet der Browser jedes Mal neu.
  for (const host of hosts) {
    for (const { canvas } of layers.get(host) ?? []) (canvas.parentNode instanceof SVGElement ? canvas.parentNode : canvas).remove();
    layers.delete(host);
    for (const node of [host, ...host.querySelectorAll("i, b")]) node.removeAttribute("data-painted");
  }
  const texts: [HTMLElement, string][] = [];
  const near = new Set<Element>();
  for (const host of hosts) {
    const made = host instanceof SVGSVGElement ? (host.hasAttribute("viewBox") ? drawing(host) : []) : host.matches(".shine") ? shine(host as HTMLElement) : surfaces(host as HTMLElement);
    if (made.length) layers.set(host, made);
    if (isNear(host)) near.add(host);
    if (host instanceof HTMLElement && [...host.childNodes].some((node) => node.nodeType === 3 && node.textContent!.trim())) texts.push([host, textColor(getComputedStyle(host).color)]);
  }
  for (const [node, color] of texts) node.style.webkitTextFillColor = color;
  for (const host of hosts) {
    const made = layers.get(host);
    resized.observe(host);
    if (!made) continue;
    host.setAttribute("data-painted", "");
    for (const leaf of host instanceof SVGElement ? [] : host.querySelectorAll("i, b")) if (hostOf(leaf) === host) leaf.setAttribute("data-painted", "");
    // Hinten anhängen, damit Regeln mit :first-child weiter stimmen.
    host.append(...made.map(({ canvas }) => canvas.parentNode ?? canvas));
    if (near.has(host)) made.forEach(draw);
    else for (const { canvas } of made) canvas.width = canvas.height = 1;
    nearby.observe(host);
  }
}

function onChange(records: MutationRecord[]): void {
  for (const { type, target, addedNodes, attributeName } of records) {
    const node = target as Element;
    if (type === "childList") {
      const added = [...addedNodes].filter((child) => !own.has(child));
      if (!added.length) continue;
      mark(node);
      for (const child of added) if (child instanceof Element) mark(child, true);
    } else if (attributeName === "style") {
      // Beim Aufschneiden wächst nur die Schnittlinie.
      if (node.matches(".pack")) node.querySelectorAll(".cut-line").forEach((line) => mark(line));
    } else if (!node.matches(".tilt")) mark(node, true);
  }
}

/** Strahlen und Funkeln der großen Karte, mit 30 Bildern je Sekunde. */
function animate(): void {
  let last = 0;
  const step = (time: number) => {
    requestAnimationFrame(step);
    if (time - last < 32) return;
    last = time;
    for (const [host, made] of layers) {
      if (!host.isConnected) layers.delete(host);
      else for (const layer of made) if (layer.animated && layer.canvas.width > 1) draw(layer);
    }
  };
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) requestAnimationFrame(step);
}

export function start(): void {
  document.documentElement.classList.add("faithful");
  mark(document.body, true);
  new MutationObserver(onChange).observe(document.body, {
    subtree: true, childList: true, attributes: true, attributeFilter: ["class", "aria-current", "aria-pressed", "disabled", "style"],
  });
  window.addEventListener("resize", () => mark(document.body));
  animate();
}
