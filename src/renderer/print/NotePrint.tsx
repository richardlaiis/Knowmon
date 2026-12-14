// A note laid out for printing: the same Markdown renderer as AI replies (React elements, no HTML strings) in note mode
import { useEffect, useMemo, useState } from 'react'
import { createLinkResolver } from '../../shared/links'
import { Markdown } from '../chat/Markdown'
import { parseMarkdown } from '../chat/parseMarkdown'
import { codeKey, highlight, type CodeToken } from './highlight'
import { codeBlocks, noteName, startsWithTitle } from './note'

export interface NotePrintProps {
  path: string
  doc: string
  /** The vault's images and PDFs, for ![[name.png]] embeds */
  assets?: readonly string[]
  /** Called once code highlighting is done and the note is in the DOM */
  onReady: () => void
}

export function NotePrint({
  path,
  doc,
  assets,
  onReady
}: NotePrintProps): React.JSX.Element | null {
  const resolveAsset = useMemo(() => (assets ? createLinkResolver(assets) : undefined), [assets])
  const tree = useMemo(
    () => parseMarkdown(doc, { note: { path, resolveAsset } }),
    [doc, path, resolveAsset]
  )
  const [tokens, setTokens] = useState<Map<string, CodeToken[]> | null>(null)

  useEffect(() => {
    let stale = false
    Promise.all(
      codeBlocks(tree).map(
        async (c) => [codeKey(c.text, c.lang), await highlight(c.text, c.lang)] as const
      )
    ).then((entries) => {
      if (!stale) setTokens(new Map(entries))
    })
    return () => {
      stale = true
    }
  }, [tree])

  useEffect(() => {
    if (tokens) onReady()
  }, [tokens, onReady])

  if (!tokens) return null
  return (
    <article className="print-note">
      {!startsWithTitle(tree) && <h1>{noteName(path)}</h1>}
      <Markdown
        className="print-md"
        text={doc}
        note={{ path, resolveAsset }}
        headingOffset={0}
        renderCode={(text, lang) =>
          tokens.get(codeKey(text, lang))?.map((t, i) =>
            t.cls ? (
              <span key={i} className={t.cls}>
                {t.text}
              </span>
            ) : (
              t.text
            )
          ) ?? text
        }
      />
    </article>
  )
}
