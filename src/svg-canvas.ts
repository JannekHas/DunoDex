/** Malt die eigenen SVGs auf Canvas. Kann genau die Bausteine, die DunoDex benutzt. */
type Ctx = CanvasRenderingContext2D;
type Step = (ctx: Ctx, time: number) => void;

const num = (node: Element, name: string, fallback = 0) => parseFloat(node.getAttribute(name) ?? "") || fallback;

function pathOf(node: Element): Path2D | null {
  const path = new Path2D(node.tagName === "path" ? (node.getAttribute("d") ?? "") : node.tagName === "polygon" ? `M${node.getAttribute("points")}Z` : "");
  if (node.tagName === "rect") path.roundRect(num(node, "x"), num(node, "y"), num(node, "width"), num(node, "height"), num(node, "rx"));
  else if (node.tagName === "circle") path.arc(num(node, "cx"), num(node, "cy"), num(node, "r"), 0, 2 * Math.PI);
  else if (node.tagName === "ellipse") path.ellipse(num(node, "cx"), num(node, "cy"), num(node, "rx"), num(node, "ry"), 0, 0, 2 * Math.PI);
  else if (node.tagName !== "path" && node.tagName !== "polygon") return null;
  return path;
}

const matrixOf = (node: Element): DOMMatrix | null => {
  const matrix = (node as SVGGraphicsElement).transform?.baseVal.consolidate()?.matrix;
  return matrix ? new DOMMatrix([matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f]) : null;
};

/** Übersetzt ein SVG einmal in Malschritte. ready meldet sich, wenn Schrift oder Foto nachgeladen sind. */
export function compile(svg: SVGSVGElement, moving: boolean, ready: () => void): Step {
  const byUrl = (value: string) => {
    const id = value.match(/#([^")]+)/)?.[1];
    return id ? svg.querySelector(`[id="${id}"]`) : null;
  };

  /** Farbe oder Verlauf, der sich auf die Fläche der Form bezieht. */
  function paintOf(value: string): ((ctx: Ctx) => string | CanvasGradient) | null {
    if (value === "none") return null;
    if (!value.startsWith("url")) return () => value;
    const source = byUrl(value);
    if (!source) return null;
    const stops = [...source.querySelectorAll("stop")].map((stop) => {
      const style = getComputedStyle(stop);
      const [r = 0, g = 0, b = 0] = style.stopColor.match(/[\d.]+/g)!.map(Number);
      return [num(stop, "offset"), `rgb(${r} ${g} ${b} / ${Number(style.stopOpacity)})`] as const;
    });
    const radial = source.tagName === "radialGradient";
    const add = (gradient: CanvasGradient) => {
      for (const [at, color] of stops) gradient.addColorStop(at, color);
      return gradient;
    };
    return radial
      ? (ctx) => add(ctx.createRadialGradient(num(source, "cx", 0.5), num(source, "cy", 0.5), 0, num(source, "cx", 0.5), num(source, "cy", 0.5), num(source, "r", 0.5)))
      : (ctx) => add(ctx.createLinearGradient(0, 0, 1, 0));
  }

  /** Verläufe rechnen von 0 bis 1 über die Fläche der Form, deshalb wird sie dafür verzerrt gefüllt. */
  function fillGradient(ctx: Ctx, path: Path2D, gradient: CanvasGradient, box: DOMRect, source: Element): void {
    ctx.save();
    ctx.clip(path);
    ctx.translate(box.x, box.y);
    ctx.scale(box.width, box.height);
    const extra = (source as SVGGradientElement).gradientTransform.baseVal.consolidate()?.matrix;
    if (extra) ctx.transform(extra.a, extra.b, extra.c, extra.d, extra.e, extra.f);
    ctx.fillStyle = gradient;
    ctx.fillRect(-9, -9, 19, 19);
    ctx.restore();
  }

  function build(node: Element): Step | null {
    if (/^(clipPath|linearGradient|radialGradient|foreignObject|mask)$/.test(node.tagName)) return null;
    const style = getComputedStyle(node);
    const steps: Step[] = [];
    const matrix = matrixOf(node);
    const clip = style.clipPath.startsWith("url") ? byUrl(style.clipPath)?.firstElementChild : null;
    const clipPath = clip ? pathOf(clip) : null;
    const opacity = Number(style.opacity);

    const path = pathOf(node);
    if (path) {
      const [fillAlpha, strokeAlpha] = [Number(style.fillOpacity), Number(style.strokeOpacity)];
      const fill = paintOf(style.fill);
      const gradient = style.fill.startsWith("url") ? byUrl(style.fill) : null;
      const box = gradient ? boundsOf(node) : null;
      const stroke = paintOf(style.stroke);
      const [width, cap, join] = [parseFloat(style.strokeWidth), style.strokeLinecap as CanvasLineCap, style.strokeLinejoin as CanvasLineJoin];
      steps.push((ctx) => {
        const alpha = ctx.globalAlpha;
        if (fill) {
          ctx.globalAlpha = alpha * fillAlpha;
          const color = fill(ctx);
          if (typeof color === "string") {
            ctx.fillStyle = color;
            ctx.fill(path);
          } else fillGradient(ctx, path, color, box!, gradient!);
        }
        if (stroke) {
          ctx.globalAlpha = alpha * strokeAlpha;
          ctx.strokeStyle = stroke(ctx);
          Object.assign(ctx, { lineWidth: width, lineCap: cap, lineJoin: join });
          ctx.stroke(path);
        }
        ctx.globalAlpha = alpha;
      });
    } else if (node.tagName === "text") {
      const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const text = node.textContent ?? "";
      if (!document.fonts.check(font, text)) void document.fonts.load(font, text).then(ready);
      const [x, y, width] = [num(node, "x"), num(node, "y"), parseFloat(style.strokeWidth)];
      const [fill, stroke, strokeAlpha, anchor] = [style.fill, style.stroke, Number(style.strokeOpacity), style.textAnchor];
      steps.push((ctx) => {
        Object.assign(ctx, { font, textAlign: anchor === "middle" ? "center" : anchor === "end" ? "right" : "left", lineJoin: style.strokeLinejoin || "round", lineWidth: width });
        if (fill !== "none") {
          ctx.fillStyle = fill;
          ctx.fillText(text, x, y);
        }
        if (stroke !== "none" && width) {
          const alpha = ctx.globalAlpha;
          ctx.globalAlpha = alpha * strokeAlpha;
          ctx.lineJoin = "round";
          ctx.strokeStyle = stroke;
          ctx.strokeText(text, x, y);
          ctx.globalAlpha = alpha;
        }
      });
    } else if (node.tagName === "image") {
      let photo: ImageBitmap | null = null;
      void fetch(node.getAttribute("href")!).then((r) => r.blob()).then(createImageBitmap).then((bitmap) => {
        photo = bitmap;
        ready();
      }).catch(() => {});
      steps.push((ctx) => photo && ctx.drawImage(photo, 0, 0, num(node, "width"), num(node, "height")));
    }
    for (const child of node.children) {
      const step = build(child);
      if (step) steps.push(step);
    }
    if (!steps.length) return null;

    const spin = moving && node.classList.contains("rays");
    const twinkle = moving && node.classList.contains("sparkle");
    const [ox = 0, oy = 0] = ((node as SVGElement).style?.transformOrigin ?? "").split(" ").map(parseFloat);
    const delay = parseFloat((node as SVGElement).style?.animationDelay) || 0;
    return (ctx, time) => {
      ctx.save();
      if (matrix) ctx.transform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f);
      if (spin || twinkle) {
        ctx.translate(ox, oy);
        if (spin) ctx.rotate((time / 40000) * 2 * Math.PI);
        else {
          const size = 0.575 - 0.425 * Math.cos(((time / 1000 - delay) / 2.4) * 2 * Math.PI);
          ctx.scale(size, size);
        }
        ctx.translate(-ox, -oy);
      }
      if (clipPath) ctx.clip(clipPath);
      if (opacity < 1) ctx.globalAlpha *= opacity;
      for (const step of steps) step(ctx, time);
      ctx.restore();
    };
  }

  const steps = [...svg.children].map(build).filter((step): step is Step => step !== null);
  return (ctx, time) => steps.forEach((step) => step(ctx, time));
}

/** getBBox gibt es nur für sichtbare Formen. Zu diesem Zeitpunkt ist das SVG noch eingeblendet. */
const boundsOf = (node: Element) => (node as SVGGraphicsElement).getBBox();
