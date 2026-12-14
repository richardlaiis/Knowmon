// Renders parseMarkdown's result as React elements; wikilinks open notes and Q&A [n] citations open sources
import { useLayoutEffect, useMemo, useRef } from 'react'
import { assetUrl } from '../../shared/assets'
import type { AskSource } from '../../shared/types'
import { renderMath } from '../editor/mathRender'
import { parseMarkdown, type MdBlock, type MdInline, type ParseOptions } from './parseMarkdown'

export interface MarkdownProps {
  text: string
  className?: string
  /** Without it (PDF export), wikilinks are plain styled text */
  onOpenLink?: (target: string, newTab: boolean) => void
  /** A whole note (PDF export): see ParseOptions.note */
  note?: ParseOptions['note']
  /** Added to heading levels (default 2: a reply's # becomes h3) */
  headingOffset?: number
  /** Renders a code block's content (default: the plain text) */
  renderCode?: (text: string, lang: string) => React.ReactNode
  /** When set, [n] renders as a citation that opens its source */
  citations?: {
    sources: AskSource[]
    onOpen: (source: AskSource, newTab: boolean) => void
  }
}

/** Puts the DOM nodes KaTeX creates into a ref (never through an HTML string) */
function TexMath({
  tex,
  display,
  block
}: {
  tex: string
  display: boolean
  block?: boolean
}): React.JSX.Element {
  const ref = useRef<HTMLDivElement & HTMLSpanElement>(null)
  useLayoutEffect(() => {
    ref.current?.replaceChildren(renderMath(tex, display))
  }, [tex, display])
  return block ? (
    <div ref={ref} className="md-math-block" />
  ) : (
    <span ref={ref} className="md-math" />
  )
}

export function Markdown({
  text,
  className,
  onOpenLink,
  note,
  headingOffset = 2,
  renderCode,
  citations
}: MarkdownProps): React.JSX.Element {
  const withCitations = !!citations
  const notePath = note?.path
  const resolveAsset = note?.resolveAsset
  const tree = useMemo(
    () =>
      parseMarkdown(text, {
        citations: withCitations,
        ...(notePath !== undefined ? { note: { path: notePath, resolveAsset } } : {})
      }),
    [text, withCitations, notePath, resolveAsset]
  )

  const inline = (nodes: MdInline[]): React.ReactNode[] =>
    nodes.map((n, i) => {
      switch (n.t) {
        case 'text':
          return n.text
        case 'strong':
          return <strong key={i}>{inline(n.children)}</strong>
        case 'em':
          return <em key={i}>{inline(n.children)}</em>
        case 'del':
          return <del key={i}>{inline(n.children)}</del>
        case 'code':
          return <code key={i}>{n.text}</code>
        case 'link':
          return (
            <a key={i} href={n.href} target="_blank" rel="noreferrer" title={n.href}>
              {inline(n.children)}
            </a>
          )
        case 'math':
          return <TexMath key={i} tex={n.tex} display={n.display} />
        case 'cite': {
          const source = citations?.sources.find((s) => s.n === n.n)
          if (!source) return `[${n.n}]`
          return (
            <button
              key={i}
              className="cite"
              title={`${source.title} · ${source.path}:${source.line} (Ctrl+click opens a new tab)`}
              onClick={(e) => citations!.onOpen(source, e.ctrlKey || e.metaKey)}
            >
              {n.n}
            </button>
          )
        }
        case 'image': {
          const img = (
            <img
              key={i}
              src={assetUrl(n.rel)}
              alt={n.alt}
              title={n.alt || undefined}
              style={
                n.percent
                  ? { width: `${n.percent}%` }
                  : n.width || n.height
                    ? { width: n.width, height: n.height }
                    : undefined
              }
            />
          )
          // Aligned or percentage-wide: its own row, like in the editor
          return n.align || n.percent ? (
            <span key={i} className="md-image-block" style={{ textAlign: n.align ?? 'left' }}>
              {img}
            </span>
          ) : (
            img
          )
        }
        case 'pdf':
          return (
            <span key={i} className="md-pdf" title={n.rel}>
              PDF: {n.rel.slice(n.rel.lastIndexOf('/') + 1)}
            </span>
          )
        case 'wikilink':
          if (!onOpenLink)
            return (
              <span key={i} className="wikilink">
                {n.label}
              </span>
            )
          return (
            <a
              key={i}
              className="wikilink"
              href="#"
              title={`${n.target} (Ctrl+click opens a new tab)`}
              onClick={(e) => {
                e.preventDefault()
                onOpenLink(n.target, e.ctrlKey || e.metaKey)
              }}
            >
              {n.label}
            </a>
          )
      }
    })

  const blocks = (nodes: MdBlock[]): React.ReactNode[] =>
    nodes.map((b, i) => {
      switch (b.t) {
        case 'p':
          return <p key={i}>{inline(b.children)}</p>
        case 'h': {
          const H = `h${Math.min(6, Math.max(1, b.level + headingOffset))}` as 'h1'
          return <H key={i}>{inline(b.children)}</H>
        }
        case 'list': {
          const items = b.items.map((item, j) => {
            const check = b.checks?.[j]
            if (check === undefined || check === null) return <li key={j}>{blocks(item)}</li>
            return (
              <li key={j} className={check ? 'task done' : 'task'}>
                <input type="checkbox" checked={check} readOnly tabIndex={-1} />
                {blocks(item)}
              </li>
            )
          })
          return b.ordered ? (
            <ol key={i} start={b.start}>
              {items}
            </ol>
          ) : (
            <ul key={i}>{items}</ul>
          )
        }
        case 'code':
          return (
            <pre key={i}>
              <code>{renderCode ? renderCode(b.text, b.lang ?? '') : b.text}</code>
            </pre>
          )
        case 'quote':
          return <blockquote key={i}>{blocks(b.children)}</blockquote>
        case 'hr':
          return <hr key={i} />
        case 'math':
          return <TexMath key={i} tex={b.tex} display block />
        case 'table':
          return (
            <table key={i}>
              <thead>
                <tr>
                  {b.head.map((cell, j) => (
                    <th key={j} style={b.align[j] ? { textAlign: b.align[j] } : undefined}>
                      {inline(cell)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {b.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, j) => (
                      <td key={j} style={b.align[j] ? { textAlign: b.align[j] } : undefined}>
                        {inline(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )
      }
    })

  return <div className={className}>{blocks(tree)}</div>
}
