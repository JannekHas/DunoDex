type Child = Node | string | null | false;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = "",
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter((child): child is Node | string => child !== null && child !== false));
  return node;
}

export function button(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const node = el("button", className, label);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

export function link(href: string, className: string, ...children: Child[]): HTMLAnchorElement {
  const node = el("a", className, ...children);
  node.href = href;
  return node;
}

/** Nur für selbst erzeugtes SVG. Fremde Texte vorher durch esc() schicken. */
export function svg(markup: string): SVGSVGElement {
  const holder = document.createElement("div");
  holder.innerHTML = markup;
  return holder.firstElementChild as SVGSVGElement;
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (text: string): string => text.replace(/[&<>"']/g, (char) => ESCAPES[char]!);

export function toast(message: string): void {
  document.querySelector(".toast")?.remove();
  const node = el("p", "toast", message);
  node.setAttribute("role", "status");
  node.addEventListener("click", () => node.remove());
  document.body.append(node);
  setTimeout(() => node.remove(), 5000);
}

/** Rückfrage in einem Dialog. Liefert true, wenn bestätigt wurde. */
export function ask(message: string, yes: string, no: string): Promise<boolean> {
  return new Promise((resolve) => {
    const dialog = el("dialog", "sheet", el("p", "", message));
    dialog.append(
      el(
        "div",
        "row",
        button(no, "secondary", () => dialog.close()),
        button(yes, "primary", () => dialog.close("yes")),
      ),
    );
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "yes");
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
