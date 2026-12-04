// The knowmon-asset:// protocol:
// - knowmon-asset://vault/<path> serves only images and PDFs inside the current vault (for embeds in notes and the PDF tab)
// - knowmon-asset://pdfjs/<dir>/<file> serves pdf.js's own data files (cMaps, standard fonts, wasm decoders) from the pdfjs-dist package
import fs from 'node:fs/promises'
import path from 'node:path'
import { assetMime, assetPathFromUrl, pdfjsAssetFromUrl } from '../../shared/assets'
import { resolveInVault } from './paths'

// pdf.js fetches PDFs and its data files with fetch/XHR, which is cross-origin from the page (http://localhost in development, file:// when packaged)
const CORS = { 'Access-Control-Allow-Origin': '*' }

/** Reads a file inside the vault by URL; hidden files, paths escaping the vault and other file types are never served */
export async function assetResponse(root: string | null, url: string): Promise<Response> {
  const rel = assetPathFromUrl(url)
  const mime = rel ? assetMime(rel) : null
  if (!root || !rel || !mime) return new Response(null, { status: 404, headers: CORS })
  let abs: string
  try {
    abs = resolveInVault(root, rel)
  } catch {
    return new Response(null, { status: 403, headers: CORS })
  }
  try {
    const data = await fs.readFile(abs)
    // The file may be replaced externally, so don't let the browser reuse its cache
    return new Response(new Uint8Array(data), {
      headers: { 'Content-Type': mime, 'Cache-Control': 'no-cache', ...CORS }
    })
  } catch {
    return new Response(null, { status: 404, headers: CORS })
  }
}

/** Reads one of pdf.js's data files from the pdfjs-dist folder (pdfjsDir); only the folders and types pdfjsAssetFromUrl allows */
export async function pdfjsAssetResponse(pdfjsDir: string, url: string): Promise<Response> {
  const asset = pdfjsAssetFromUrl(url)
  if (!asset) return new Response(null, { status: 404, headers: CORS })
  try {
    const data = await fs.readFile(path.join(pdfjsDir, ...asset.file.split('/')))
    return new Response(new Uint8Array(data), {
      headers: { 'Content-Type': asset.mime, ...CORS }
    })
  } catch {
    return new Response(null, { status: 404, headers: CORS })
  }
}
