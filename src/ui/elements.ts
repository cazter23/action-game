export function element<T extends HTMLElement = HTMLElement>(id: string) {
  const node = document.querySelector<T>(`#${id}`);
  if (!node) throw new Error(`Missing #${id}`);
  return node;
}
