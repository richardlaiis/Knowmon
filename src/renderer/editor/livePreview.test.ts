import { ensureSyntaxTree } from '@codemirror/language'
import { EditorSelection, EditorState, Text } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import {
  buildDecorations,
  findCodeLanguage,
  frontmatterEnd,
  isOpenableUrl,
  markdownSupport,
  toggleTask
} from './livePreview'
import { createLinkResolver } from '../../shared/links'
import { embedResolver, ImageWidget, MissingEmbedWidget, notePath } from './images'
import { PdfEmbedWidget } from './pdfEmbed'

/** Builds a state with ‸ marking the cursor, making sure the whole document is parsed */
function stateOf(src: string, path = 'note.md', assets: readonly string[] = []): EditorState {
  const cursor = src.indexOf('‸')
  const doc = cursor >= 0 ? src.slice(0, cursor) + src.slice(cursor + 1) : src
  const state = EditorState.create({
    doc,
    selection: EditorSelection.cursor(cursor >= 0 ? cursor : doc.length),
    extensions: [markdownSupport(), notePath.of(path), embedResolver.of(createLinkResolver(assets))]
  })
  ensureSyntaxTree(state, state.doc.length, 5000)
  return state
}

interface Deco {
  kind: 'hide' | 'widget' | 'mark' | 'line'
  text: string
  cls?: string
  attrs?: Record<string, string>
}

/** Turns decorations into an easy-to-compare form; the text of hide/widget is the replaced source */
function decos(src: string): Deco[] {
  const state = stateOf(src)
  const out: Deco[] = []
  buildDecorations(state).between(0, state.doc.length, (from, to, d) => {
    const spec = d.spec as {
      widget?: unknown
      class?: string
      attributes?: Record<string, string>
    }
    const text = state.doc.sliceString(from, to)
    if (d.point && from === to)
      out.push({ kind: 'line', text: state.doc.lineAt(from).text, cls: spec.class })
    else if (spec.widget) out.push({ kind: 'widget', text })
    else if (d.point) out.push({ kind: 'hide', text })
    else out.push({ kind: 'mark', text, cls: spec.class, attrs: spec.attributes })
  })
  return out
}

const hidden = (src: string): string[] =>
  decos(src)
    .filter((d) => d.kind === 'hide')
    .map((d) => d.text)

const lineClasses = (src: string): string[] =>
  decos(src)
    .filter((d) => d.kind === 'line')
    .map((d) => `${d.text} => ${d.cls}`)

describe('headings', () => {
  it('hides # and applies the heading style when the cursor is not on the line', () => {
    expect(hidden('# Title\n\nBody‸')).toEqual(['# '])
    expect(lineClasses('# Title\n\nBody‸')).toEqual(['# Title => cm-lp-h1'])
    expect(lineClasses('### Level three\n\n‸')).toEqual(['### Level three => cm-lp-h3'])
  })

  it('shows the raw syntax when the cursor is on the line, keeping the heading size', () => {
    expect(hidden('# Tit‸le')).toEqual([])
    expect(lineClasses('# Tit‸le')).toEqual(['# Title => cm-lp-h1'])
  })
})

describe('inline styles', () => {
  it('hides the marks of bold, italic, strikethrough and inline code once the cursor leaves', () => {
    expect(hidden('**bold** *italic* ~~struck~~ `code`\n\n‸')).toEqual([
      '**',
      '**',
      '*',
      '*',
      '~~',
      '~~',
      '`',
      '`'
    ])
  })

  it('shows only the marks of the element the cursor is in', () => {
    expect(hidden('**bo‸ld** *italic*')).toEqual(['*', '*'])
  })

  it('adds the code style to inline code content', () => {
    const code = decos('`a + b`\n\n‸').find((d) => d.cls === 'cm-lp-code')
    expect(code?.text).toBe('a + b')
  })
})

describe('links', () => {
  it('hides [ ](url), and the link text carries the URL', () => {
    const src = 'See [the docs](https://example.com) here\n\n‸'
    expect(hidden(src)).toEqual(['[', '](https://example.com)'])
    const link = decos(src).find((d) => d.cls === 'cm-lp-link')
    expect(link?.text).toBe('the docs')
    expect(link?.attrs?.['data-url']).toBe('https://example.com')
  })

  it('shows the full syntax when the cursor is inside the link', () => {
    expect(hidden('[the ‸docs](https://example.com)')).toEqual([])
  })

  it('[[wikilink]] and [[target|alias]]', () => {
    expect(hidden('[[Welcome]] and [[Deep Work|this book]]\n\n‸')).toEqual([
      '[[',
      ']]',
      '[[Deep Work|',
      ']]'
    ])
    const links = decos('[[Deep Work|this book]]\n\n‸').filter((d) => d.cls === 'cm-lp-wikilink')
    expect(links.map((l) => [l.text, l.attrs?.['data-target']])).toEqual([
      ['this book', 'Deep Work']
    ])
  })

  it('[[ ]] inside code is not a link', () => {
    expect(
      decos('`[[not a link]]`\n\n```\n[[not one either]]\n```\n‸').some(
        (d) => d.cls === 'cm-lp-wikilink'
      )
    ).toBe(false)
  })

  it('only allows opening http(s) and mailto', () => {
    expect(isOpenableUrl('https://a.b')).toBe(true)
    expect(isOpenableUrl('mailto:a@b.c')).toBe(true)
    expect(isOpenableUrl('file:///etc/passwd')).toBe(false)
    expect(isOpenableUrl('javascript:alert(1)')).toBe(false)
  })
})

describe('blocks', () => {
  it('list markers become bullets, and task lists become checkboxes', () => {
    const d = decos('- One\n- [ ] To do\n- [x] Done\n\n‸')
    expect(d.filter((x) => x.kind === 'widget').map((x) => x.text)).toEqual(['-', '[ ]', '[x]'])
    // The - of a task item is simply hidden, without a bullet
    expect(d.filter((x) => x.kind === 'hide').map((x) => x.text)).toEqual(['- ', '- '])
    expect(d.find((x) => x.cls === 'cm-lp-task-done')?.text).toBe(' Done')
  })

  it('quotes hide > and apply the quote style', () => {
    expect(hidden('> A quote\n\n‸')).toEqual(['> '])
    expect(lineClasses('> A quote\n\n‸')).toEqual(['> A quote => cm-lp-quote'])
  })

  it('horizontal rules become a line, showing the source when the cursor is on the line', () => {
    expect(
      decos('Above\n\n---\n\nBelow‸')
        .filter((d) => d.kind === 'widget')
        .map((d) => d.text)
    ).toEqual(['---'])
    expect(decos('Above\n\n---‸\n\nBelow').filter((d) => d.kind === 'widget')).toEqual([])
  })

  it('code blocks: with the cursor outside, fences become a language label and the content is not rendered as Markdown', () => {
    const src = '```js\n# not a heading\n**x**\n```\n\n‸'
    const d = decos(src)
    expect(d.filter((x) => x.kind === 'widget').map((x) => x.text)).toEqual(['```js'])
    expect(d.filter((x) => x.kind === 'hide').map((x) => x.text)).toEqual(['```'])
    expect(lineClasses(src)).toEqual([
      '```js => cm-lp-codeblock cm-lp-codeblock-first cm-lp-fence-hidden',
      '# not a heading => cm-lp-codeblock',
      '**x** => cm-lp-codeblock',
      '``` => cm-lp-codeblock cm-lp-codeblock-last cm-lp-fence-hidden'
    ])
  })

  it('code blocks: with the cursor inside, the fences show as written', () => {
    const src = '```js\nconst a‸ = 1\n```'
    expect(decos(src).filter((x) => x.kind === 'widget' || x.kind === 'hide')).toEqual([])
    expect(lineClasses(src)[0]).toBe('```js => cm-lp-codeblock cm-lp-codeblock-first cm-lp-fence')
  })

  it('~~~ fences and unclosed blocks', () => {
    expect(
      decos('~~~ts\nx\n~~~\n\n‸')
        .filter((x) => x.kind === 'widget')
        .map((x) => x.text)
    ).toEqual(['~~~ts'])
    // No closing fence: only the opening is replaced, and the content isn't hidden
    expect(hidden('```\nx\n\n\n‸')).toEqual([])
  })

  it('common languages map to syntax highlighting', () => {
    for (const name of [
      'ts',
      'typescript',
      'js',
      'tsx',
      'json',
      'css',
      'html',
      'python',
      'py',
      'bash',
      'sh',
      'rust',
      'go',
      'sql',
      'yaml',
      'java',
      'c++'
    ]) {
      expect(findCodeLanguage(name), name).not.toBeNull()
    }
    expect(findCodeLanguage('py')?.name).toBe('Python')
    expect(findCodeLanguage('ts title="a.ts"')?.name).toBe('TypeScript')
    expect(findCodeLanguage('no-such-language')).toBeNull()
    expect(findCodeLanguage('')).toBeNull()
  })
})

describe('frontmatter', () => {
  const src = '---\ntitle: Note\ndate: 2026-10-06\n---\n# Title\n‸'

  it('detects frontmatter at the start of the document', () => {
    expect(frontmatterEnd(Text.of(src.replace('‸', '').split('\n')))).toBe(
      '---\ntitle: Note\ndate: 2026-10-06\n---'.length
    )
    expect(frontmatterEnd(Text.of(['# None', '---']))).toBe(0)
    expect(frontmatterEnd(Text.of(['---', '', '---']))).toBe(8)
  })

  it('frontmatter is not rendered as a heading, and the content after it renders normally', () => {
    expect(lineClasses(src)).toEqual([
      '--- => cm-lp-frontmatter',
      'title: Note => cm-lp-frontmatter',
      'date: 2026-10-06 => cm-lp-frontmatter',
      '--- => cm-lp-frontmatter',
      '# Title => cm-lp-h1'
    ])
    expect(hidden(src)).toEqual(['# '])
  })
})

describe('toggleTask', () => {
  it('toggles [ ] and [x]', () => {
    const doc = Text.of(['- [ ] a', '- [X] b'])
    expect(toggleTask(doc, 2)).toEqual({ from: 3, to: 4, insert: 'x' })
    expect(toggleTask(doc, 10)).toEqual({ from: 11, to: 12, insert: ' ' })
    expect(toggleTask(doc, 0)).toBeNull()
  })
})

describe('![](…) is not an embed', () => {
  /** Every widget in the decorations (images, PDF previews, missing boxes) */
  function widgets(src: string): unknown[] {
    const state = stateOf(src, 'Journal/a.md', ['attachments/x.png', 'attachments/Paper.pdf'])
    const out: unknown[] = []
    buildDecorations(state).between(0, state.doc.length, (_from, _to, d) => {
      const w = (d.spec as { widget?: unknown }).widget
      if (
        w instanceof ImageWidget ||
        w instanceof PdfEmbedWidget ||
        w instanceof MissingEmbedWidget
      )
        out.push(w)
    })
    return out
  }

  it('standard image syntax stays source for images and PDFs (only ![[…]] embeds, user decision 2026-12-14)', () => {
    expect(widgets('![Diagram](../attachments/x.png)\n![](../attachments/Paper.pdf)\n‸')).toEqual(
      []
    )
    expect(widgets('![](<Pasted image 1.png>)\n‸')).toEqual([])
  })

  it('equal widgets compare equal, so CodeMirror keeps the loaded preview', () => {
    expect(new PdfEmbedWidget('a.pdf').eq(new PdfEmbedWidget('a.pdf'))).toBe(true)
    expect(new PdfEmbedWidget('a.pdf').eq(new PdfEmbedWidget('b.pdf'))).toBe(false)
    expect(new PdfEmbedWidget('a.pdf', 2).eq(new PdfEmbedWidget('a.pdf', 3))).toBe(false)
    expect(
      new ImageWidget('a.png', '', { width: 100 }).eq(new ImageWidget('a.png', '', { width: 100 }))
    ).toBe(true)
    expect(
      new ImageWidget('a.png', '', { align: 'center' }).eq(
        new ImageWidget('a.png', '', { align: 'right' })
      )
    ).toBe(false)
    expect(
      new ImageWidget('a.png', '', { percent: 50 }).eq(
        new ImageWidget('a.png', '', { percent: 60 })
      )
    ).toBe(false)
  })
})

describe('![[…]] embeds (Obsidian syntax)', () => {
  const assets = ['attachments/circuit.png', 'Lab 3/scope.jpg', 'Slides/L5.pdf']

  /** Each embed widget: its kind and fields, and the source it replaces ('' = shown after the raw syntax) */
  function embeds(src: string): Record<string, unknown>[] {
    const state = stateOf(src, 'Course/note.md', assets)
    const out: Record<string, unknown>[] = []
    buildDecorations(state).between(0, state.doc.length, (from, to, d) => {
      const w = (d.spec as { widget?: unknown }).widget
      const replaced = state.doc.sliceString(from, to)
      if (w instanceof ImageWidget)
        out.push({
          image: w.path,
          alt: w.alt,
          width: w.layout.width,
          height: w.layout.height,
          ...(w.layout.align ? { align: w.layout.align } : {}),
          ...(w.layout.percent ? { percent: w.layout.percent } : {}),
          replaced
        })
      else if (w instanceof PdfEmbedWidget) out.push({ pdf: w.path, page: w.page, replaced })
      else if (w instanceof MissingEmbedWidget)
        out.push({ missing: w.target, kind: w.kind, replaced })
    })
    return out
  }

  it('finds images by name anywhere in the vault, with sizes and alt text', () => {
    expect(
      embeds('A ![[circuit.png]] and ![[Scope.JPG|300x200]] ![[circuit.png|Fig 1]]\n‸')
    ).toEqual([
      {
        image: 'attachments/circuit.png',
        alt: '',
        width: undefined,
        height: undefined,
        replaced: '![[circuit.png]]'
      },
      {
        image: 'Lab 3/scope.jpg',
        alt: '',
        width: 300,
        height: 200,
        replaced: '![[Scope.JPG|300x200]]'
      },
      {
        image: 'attachments/circuit.png',
        alt: 'Fig 1',
        width: undefined,
        height: undefined,
        replaced: '![[circuit.png|Fig 1]]'
      }
    ])
  })

  it('passes alignment and percentage width to the image', () => {
    expect(embeds('![[circuit.png|center|50%]]\n‸')).toEqual([
      {
        image: 'attachments/circuit.png',
        alt: '',
        width: undefined,
        height: undefined,
        align: 'center',
        percent: 50,
        replaced: '![[circuit.png|center|50%]]'
      }
    ])
  })

  it('PDFs get the inline preview with the page; missing files get a red box', () => {
    expect(embeds('![[L5.pdf#page=3]]\n![[nope.png]]\n‸')).toEqual([
      { pdf: 'Slides/L5.pdf', page: 3, replaced: '![[L5.pdf#page=3]]' },
      { missing: 'nope.png', kind: 'image', replaced: '![[nope.png]]' }
    ])
  })

  it('shows the raw syntax with the image after it while the cursor is on it', () => {
    expect(embeds('![[circ‸uit.png|120]]')).toEqual([
      { image: 'attachments/circuit.png', alt: '', width: 120, height: undefined, replaced: '' }
    ])
  })

  it('note embeds stay wikilinks; embeds in code are left alone', () => {
    expect(embeds('![[Deep Work]]\n`![[circuit.png]]`\n\n```\n![[circuit.png]]\n```\n‸')).toEqual(
      []
    )
    expect(
      decos('![[Deep Work]]\n‸')
        .filter((d) => d.cls === 'cm-lp-wikilink')
        .map((d) => d.text)
    ).toEqual(['Deep Work'])
  })
})
