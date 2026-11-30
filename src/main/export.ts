// PDF export: the renderer lays out #print-root, main prints it with printToPDF and writes the file the user picks.
// Not a vault operation (the target comes from an OS Save dialog), so it doesn't go through the Vault queue.
import type { PrintToPDFOptions } from 'electron'
import type { PdfExportOptions } from '../shared/types'

/** Regions that use US Letter paper; everything else gets A4 */
const LETTER_REGIONS = new Set(['US', 'CA', 'MX', 'PH'])

/** A safe file name for the Save dialog: no path separators or characters Windows rejects, always ending in .pdf */
export function pdfFileName(name: string): string {
  const base = name
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[.\s]+/, '')
    .replace(/\.pdf$/i, '')
    .trim()
  return `${(base || 'Untitled').slice(0, 200)}.pdf`
}

/** Paper size from the system locale ("en-US", "zh-Hant-TW", "de_DE"…) */
export function defaultPageSize(locale: string): 'A4' | 'Letter' {
  const region = locale
    .split(/[-_]/)
    .slice(1)
    .find((part) => /^[A-Za-z]{2}$/.test(part))
  return region && LETTER_REGIONS.has(region.toUpperCase()) ? 'Letter' : 'A4'
}

const FOOTER = [
  '<div style="width:100%;font-size:8px;color:#5c5750;text-align:center;',
  'font-family:system-ui,sans-serif;">',
  '<span class="pageNumber"></span> / <span class="totalPages"></span></div>'
].join('')

/** printToPDF options (margins in inches) */
export function printOptions(opts: PdfExportOptions, locale: string): PrintToPDFOptions {
  const numbers = opts.pageNumbers === true
  return {
    pageSize: defaultPageSize(locale),
    landscape: opts.landscape === true,
    printBackground: true,
    margins: { top: 0.6, bottom: numbers ? 0.75 : 0.6, left: 0.6, right: 0.6 },
    generateDocumentOutline: true,
    ...(numbers
      ? { displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: FOOTER }
      : {})
  }
}

/** Options from the renderer; anything invalid falls back to the defaults */
export function pdfExportOptions(input: unknown): PdfExportOptions {
  const o = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>
  return {
    fileName: typeof o.fileName === 'string' ? o.fileName : '',
    landscape: o.landscape === true,
    pageNumbers: o.pageNumbers === true
  }
}
