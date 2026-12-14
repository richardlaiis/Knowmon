import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createLinkResolver } from '../../shared/links'
import { Markdown } from './Markdown'

describe('Markdown (note mode)', () => {
  it('renders ![[…]] embeds with the resolver passed in note (as PDF export does)', () => {
    const resolveAsset = createLinkResolver(['attachments/circuit.png'])
    const html = renderToStaticMarkup(
      createElement(Markdown, {
        text: 'Lab: ![[circuit.png|120]] ![[nope.png]]',
        note: { path: 'Course/Lab.md', resolveAsset }
      })
    )
    expect(html).toContain('src="knowmon-asset://vault/attachments/circuit.png"')
    expect(html).toContain('width:120px')
    expect(html).toContain('![[nope.png]]')
  })

  it('an aligned, percentage-wide image gets its own row in export', () => {
    const resolveAsset = createLinkResolver(['attachments/circuit.png'])
    const html = renderToStaticMarkup(
      createElement(Markdown, {
        text: '![[circuit.png|right|40%]]',
        note: { path: 'Lab.md', resolveAsset }
      })
    )
    expect(html).toContain('class="md-image-block" style="text-align:right"')
    expect(html).toContain('width:40%')
  })
})
