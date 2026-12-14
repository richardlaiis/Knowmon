// Images and PDFs in notes (pure functions, shared by main and renderer).
// Files in the vault are served to the renderer through the custom protocol knowmon-asset://; notes embed them only as ![[name]] (user decision 2026-12-14).

import { createLinkResolver, linkTextFor } from './links'

export const ASSET_SCHEME = 'knowmon-asset'
const ASSET_ORIGIN = `${ASSET_SCHEME}://vault/`
/** pdf.js's own data files (cMaps, standard fonts, wasm decoders), served read-only from the pdfjs-dist package */
export const PDFJS_ASSET_ORIGIN = `${ASSET_SCHEME}://pdfjs/`

/** Size limit for a single attachment (image or PDF) */
export const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024

export const PDF_MIME = 'application/pdf'

const IMAGE_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  avif: 'image/avif'
}

function extensionOf(name: string): string {
  const m = /\.([^./]+)$/.exec(name)
  return m ? m[1].toLowerCase() : ''
}

/** The MIME type for a file extension, or null when it isn't a supported image */
export function imageMime(path: string): string | null {
  return IMAGE_TYPES[extensionOf(path)] ?? null
}

export function isPdfPath(path: string): boolean {
  return extensionOf(path) === 'pdf'
}

/** The MIME type of a file the asset protocol serves from the vault (images and PDFs), or null */
export function assetMime(path: string): string | null {
  return isPdfPath(path) ? PDF_MIME : imageMime(path)
}

export type EmbedKind = 'image' | 'pdf'

export function embedKind(path: string): EmbedKind | null {
  return isPdfPath(path) ? 'pdf' : imageMime(path) ? 'image' : null
}

/** Vault-relative path → URL for the renderer */
export function assetUrl(rel: string): string {
  return ASSET_ORIGIN + rel.split('/').map(encodeURIComponent).join('/')
}

/** URL → vault-relative path; null when it isn't a knowmon-asset URL (main must still check the path) */
export function assetPathFromUrl(url: string): string | null {
  if (!url.startsWith(ASSET_ORIGIN)) return null
  try {
    return url
      .slice(ASSET_ORIGIN.length)
      .split(/[?#]/)[0]
      .split('/')
      .map(decodeURIComponent)
      .join('/')
  } catch {
    return null
  }
}

/** The parts of an Obsidian-style embed `![[inner]]` (Obsidian-compatible; user decision 2026-12-14) */
export type EmbedAlign = 'left' | 'center' | 'right'

export interface WikiEmbed {
  /** The file part, without #fragment or |options */
  target: string
  /** `#page=N` on a PDF (1-based) */
  page?: number
  /** `|300` or `|300x200`, in CSS pixels */
  width?: number
  height?: number
  /** `|50%`: width as a share of the note's width (1–100) */
  percent?: number
  /** `|left`, `|center`, `|right`: the image gets its own row, aligned (user decision 2026-12-14) */
  align?: EmbedAlign
  /** Other `|text` becomes the alt text */
  alt: string
}

const ALIGN = /^(left|center|right)$/i
const PIXELS = /^(\d+)(?:x(\d+))?$/i
const PERCENT = /^(\d{1,3})%$/

/** `50%` → 50 when it's 1–100, otherwise null */
function percentOf(opt: string): number | null {
  const m = PERCENT.exec(opt)
  const n = m ? Number(m[1]) : 0
  return n >= 1 && n <= 100 ? n : null
}

function isSizeOption(opt: string): boolean {
  return PIXELS.test(opt) || percentOf(opt) !== null
}

/** Parses the text inside `![[…]]`: `name#page=5|300x200|caption`. In tables the pipe is written `\|`. */
export function parseWikiEmbed(inner: string): WikiEmbed {
  const [head, ...options] = inner.split(/\\?\|/)
  const hash = head.indexOf('#')
  const target = (hash < 0 ? head : head.slice(0, hash)).trim()
  const out: WikiEmbed = { target, alt: '' }
  const page = hash < 0 ? null : /^page=(\d+)$/i.exec(head.slice(hash + 1).trim())
  if (page && Number(page[1]) > 0) out.page = Number(page[1])
  const alt: string[] = []
  let sized = false
  for (const raw of options) {
    const opt = raw.trim()
    const pixels = PIXELS.exec(opt)
    const percent = percentOf(opt)
    // The first size (pixels or percent) and the first alignment count; anything else is alt text
    if (!sized && pixels) {
      sized = true
      out.width = Number(pixels[1])
      if (pixels[2]) out.height = Number(pixels[2])
    } else if (!sized && percent !== null) {
      sized = true
      out.percent = percent
    } else if (out.align === undefined && ALIGN.test(opt)) {
      out.align = opt.toLowerCase() as EmbedAlign
    } else if (opt) alt.push(opt)
  }
  out.alt = alt.join(' | ')
  return out
}

/**
 * The inner text of `![[inner]]` with its layout changed (the hover toolbar): align / size undefined keeps the current one,
 * null removes it. Target, #page and alt text are kept; parts are written as target|align|size|alt, with \| kept in tables.
 */
export function withEmbedLayout(
  inner: string,
  change: { align?: EmbedAlign | null; size?: { percent: number } | null }
): string {
  const sep = inner.includes('\\|') ? '\\|' : '|'
  const [head, ...options] = inner.split(/\\?\|/)
  let align: string | null = null
  let size: string | null = null
  const rest: string[] = []
  for (const raw of options) {
    const opt = raw.trim()
    if (size === null && isSizeOption(opt)) size = opt
    else if (align === null && ALIGN.test(opt)) align = opt.toLowerCase()
    else if (opt) rest.push(opt)
  }
  if (change.align !== undefined) align = change.align
  if (change.size !== undefined) size = change.size ? `${change.size.percent}%` : null
  return [head.trim(), align, size, ...rest].filter((p): p is string => !!p).join(sep)
}

/**
 * The `![[…]]` at col in a line (col is an index within the line): the one starting there, else one containing it,
 * else one ending there. from / to cover the whole `![[…]]`; inner is the text between the brackets.
 */
export function wikiEmbedAt(
  line: string,
  col: number
): { from: number; to: number; inner: string } | null {
  const hits = [...line.matchAll(/!\[\[([^[\]\n]+?)\]\]/g)]
    .map((m) => ({ from: m.index, to: m.index + m[0].length, inner: m[1] }))
    .filter((h) => h.from <= col && col <= h.to)
  return (
    hits.find((h) => h.from === col) ??
    hits.find((h) => h.from < col && col < h.to) ??
    hits.find((h) => h.to === col) ??
    null
  )
}

export type ResolvedWikiEmbed =
  | ({ rel: string; kind: EmbedKind } & Omit<WikiEmbed, 'target'>)
  | { missing: string; kind: EmbedKind }

/**
 * `![[inner]]` → the image or PDF it shows, found by name anywhere in the vault with `resolve`
 * (createLinkResolver over the vault's images and PDFs: the same rules as [[links]]).
 * An image or PDF target that doesn't exist gives { missing }; anything else (a note embed) gives null.
 */
export function resolveWikiEmbed(
  inner: string,
  resolve: (target: string) => string | null
): ResolvedWikiEmbed | null {
  const { target, ...options } = parseWikiEmbed(inner)
  const kind = embedKind(target)
  if (!kind) return null
  const rel = resolve(target)
  if (!rel || embedKind(rel) !== kind) return { missing: target, kind }
  return { rel, kind, ...options }
}

/**
 * The embed to insert for a vault file (pasted, dropped or chosen with Insert file): `![[name.png]]` with the shortest
 * target that resolves to it among the vault's images and PDFs (the same rules as [[links]]); folders are added only on a name clash.
 */
export function wikiEmbedMarkdown(path: string, assets: readonly string[]): string {
  const resolve = createLinkResolver(assets.includes(path) ? assets : [...assets, path])
  return `![[${linkTextFor(path, resolve)}]]`
}

const MIME_EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/bmp': 'bmp',
  'image/avif': 'avif'
}

/**
 * The file name for a pasted or dropped image. Clipboard screenshots have no name (Chromium always calls them image.png),
 * so they become "Pasted image <time>"; when the extension isn't an image, one is added from the MIME type.
 */
export function pastedImageName(name: string, mime: string, date: Date): string {
  const ext = MIME_EXTENSIONS[mime] ?? 'png'
  if (!name || /^image\.\w+$/i.test(name)) {
    const pad = (n: number): string => String(n).padStart(2, '0')
    const stamp =
      `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
      `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
    return `Pasted image ${stamp}.${ext}`
  }
  return imageMime(name) ? name : `${name}.${ext}`
}

/** Strips the path, characters the file system doesn't allow, % and #, [ and ] (they break ![[…]] embeds) and leading dots */
function cleanFileName(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? ''
  return (
    base
      // eslint-disable-next-line no-control-regex
      .replace(/[:*?"<>|%#[\]\x00-\x1f]/g, '-')
      .trim()
      .replace(/^\.+/, '')
  )
}

/**
 * The name for a file added to the vault ("Add file" in the sidebar or the file tree): cleaned like attachments,
 * and only Markdown notes, PDFs and images are accepted.
 */
export function importFileName(name: string): string {
  const cleaned = cleanFileName(name)
  if (!/[^.]\.[^.]+$/.test(cleaned) || !(/\.(pdf|md)$/i.test(cleaned) || imageMime(cleaned)))
    throw new Error(`Only Markdown notes, PDFs and images can be added: ${name}`)
  return cleaned
}

/**
 * Cleans a file name before saving: strips the path, characters the file system doesn't allow, and % and #, which break Markdown URLs.
 * Throws for anything that isn't a supported image or a PDF.
 */
export function attachmentFileName(name: string): string {
  const cleaned = cleanFileName(name)
  if (!cleaned || !embedKind(cleaned)) throw new Error(`Not a supported image or PDF: ${name}`)
  return cleaned
}

const PDFJS_TYPES: Record<string, string> = {
  bcmap: 'application/octet-stream',
  pfb: 'application/octet-stream',
  ttf: 'font/ttf',
  icc: 'application/vnd.iccprofile',
  wasm: 'application/wasm',
  js: 'text/javascript'
}

/** Folders of the pdfjs-dist package that may be served, and nothing else */
const PDFJS_DIRS = new Set(['cmaps', 'standard_fonts', 'wasm', 'iccs'])

/**
 * knowmon-asset://pdfjs/<dir>/<file> → the file inside pdfjs-dist and its MIME type;
 * null unless it is one file directly inside one of the allowed folders, with an allowed extension.
 */
export function pdfjsAssetFromUrl(url: string): { file: string; mime: string } | null {
  if (!url.startsWith(PDFJS_ASSET_ORIGIN)) return null
  const parts = url.slice(PDFJS_ASSET_ORIGIN.length).split(/[?#]/)[0].split('/')
  if (parts.length !== 2 || !PDFJS_DIRS.has(parts[0])) return null
  const name = parts[1]
  if (!/^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(name)) return null
  const mime = PDFJS_TYPES[extensionOf(name)]
  return mime ? { file: `${parts[0]}/${name}`, mime } : null
}
