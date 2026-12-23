export function go(path: string): void {
  location.hash = `#/${path}`;
}

export const currentPath = (): string[] => (location.hash.replace(/^#\//, "") || "home").split("/");
