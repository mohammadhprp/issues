/**
 * Allow-list HTML sanitizer for stored wiki content.
 *
 * The backend stores rich-text as HTML, so any read-only render path is a
 * potential stored-XSS sink. Rather than pulling in a sanitizer dependency we
 * implement a small, explicit allow-list walker: unknown elements are unwrapped
 * (their text survives), dangerous elements are removed entirely, and every
 * attribute/URL is checked against a policy.
 *
 * This is intentionally conservative — the editor re-applies its own classes
 * and structure after parsing, so nothing presentational needs to survive.
 */

const DROP_ENTIRELY = new Set([
  "script",
  "style",
  "iframe",
  "frame",
  "frameset",
  "object",
  "embed",
  "applet",
  "form",
  "input",
  "button",
  "select",
  "option",
  "textarea",
  "link",
  "meta",
  "base",
  "svg",
  "math",
  "template",
  "noscript",
  "audio",
  "video",
  "source",
  "track",
  "canvas",
]);

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "del",
  "strike",
  "code",
  "pre",
  "blockquote",
  "hr",
  "ul",
  "ol",
  "li",
  "a",
  "img",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "span",
  "div",
  "mark",
  "sub",
  "sup",
]);

/** Attributes permitted per element (lowercased tag names). */
const ALLOWED_ATTRS: Record<string, Set<string>> = {
  a: new Set(["href", "title"]),
  img: new Set(["src", "alt", "title", "width", "height"]),
  ol: new Set(["start"]),
  ul: new Set(["data-type"]),
  li: new Set(["data-type", "data-checked"]),
  span: new Set(["data-type", "data-id", "data-label"]),
  td: new Set(["colspan", "rowspan", "colwidth"]),
  th: new Set(["colspan", "rowspan", "colwidth"]),
  table: new Set(["data-type"]),
  div: new Set(["data-type"]),
};

const SAFE_LINK_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);
const SAFE_IMAGE_PROTOCOLS = new Set(["http:", "https:"]);

function isSafeUrl(raw: string, kind: "link" | "image"): boolean {
  const value = raw.trim();
  if (value === "") return false;
  // Relative URLs and in-page anchors are always safe.
  if (value.startsWith("#") || value.startsWith("/") || value.startsWith("./") || value.startsWith("../")) {
    return true;
  }
  // Protocol-relative URLs inherit the page scheme (http/https).
  if (value.startsWith("//")) return true;

  const lower = value.toLowerCase();
  if (kind === "image" && lower.startsWith("data:image/")) {
    // Block SVG data URIs (script-capable); allow raster data images.
    return !lower.startsWith("data:image/svg");
  }

  let url: URL;
  try {
    url = new URL(value, "https://sanitize.invalid");
  } catch {
    return false;
  }
  if (kind === "image") return SAFE_IMAGE_PROTOCOLS.has(url.protocol);
  return SAFE_LINK_PROTOCOLS.has(url.protocol);
}

function cleanAttributes(el: Element, tag: string): void {
  const allowed = ALLOWED_ATTRS[tag];
  for (const attr of Array.from(el.attributes)) {
    const name = attr.name.toLowerCase();
    const keep = allowed?.has(name) ?? false;
    if (!keep) {
      el.removeAttribute(attr.name);
      continue;
    }
    if ((name === "href" || name === "src") && !isSafeUrl(attr.value, name === "src" ? "image" : "link")) {
      el.removeAttribute(attr.name);
    }
  }
  if (tag === "a") {
    // Force safe external-link behavior on every anchor.
    const href = el.getAttribute("href");
    if (href) {
      el.setAttribute("rel", "noopener noreferrer nofollow");
      el.setAttribute("target", "_blank");
    }
  }
}

function unwrap(el: Element): void {
  const parent = el.parentNode;
  if (!parent) {
    el.remove();
    return;
  }
  while (el.firstChild) {
    parent.insertBefore(el.firstChild, el);
  }
  parent.removeChild(el);
}

function walk(node: Node): void {
  for (const child of Array.from(node.childNodes)) {
    if (child.nodeType === 1) {
      const el = child as Element;
      const tag = el.tagName.toLowerCase();
      if (DROP_ENTIRELY.has(tag)) {
        el.remove();
        continue;
      }
      if (!ALLOWED_TAGS.has(tag)) {
        // Keep the (sanitized) descendants, drop the unknown wrapper.
        walk(el);
        unwrap(el);
        continue;
      }
      cleanAttributes(el, tag);
      walk(el);
    } else if (child.nodeType === 8) {
      // Comments can hide conditional-compilation payloads in old IE; drop them.
      child.remove();
    }
  }
}

/**
 * Returns a sanitized HTML string. On the server (no `DOMParser`) this returns
 * an empty string — callers render read-only content only after mount.
 */
export function sanitizeHtml(html: string | null | undefined): string {
  if (!html) return "";
  if (typeof window === "undefined" || typeof DOMParser === "undefined") {
    return "";
  }
  const doc = new DOMParser().parseFromString(html, "text/html");
  if (!doc.body) return "";
  walk(doc.body);
  return doc.body.innerHTML;
}

/** Plain-text projection of rich content, for previews and search snippets. */
export function htmlToText(html: string | null | undefined): string {
  if (!html) return "";
  if (typeof window === "undefined" || typeof DOMParser === "undefined") {
    return "";
  }
  const doc = new DOMParser().parseFromString(html, "text/html");
  return (doc.body?.textContent ?? "").replace(/\s+/g, " ").trim();
}
