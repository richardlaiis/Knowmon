import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { buildTree, listAssets, listNotes } from './tree'

let root: string

function write(rel: string, content = ''): void {
  const abs = path.join(root, rel)
  fs.mkdirSync(path.dirname(abs), { recursive: true })
  fs.writeFileSync(abs, content)
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'knowmon-tree-'))
  write('b.md')
  write('a.md')
  write('筆記10.md')
  write('筆記2.md')
  write('圖片.png')
  write('日記/paper.pdf')
  write('日記/2026-10-06.md')
  write('.knowmon/index.db')
  write('.obsidian/x.md')
  fs.mkdirSync(path.join(root, '空資料夾'))
})

afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

describe('buildTree', () => {
  it('folders first, natural zh-Hant ordering, notes, PDFs and images, hidden files skipped', async () => {
    write('notes.txt')
    write('.obsidian/icon.png')
    const tree = await buildTree(root)
    expect(tree.path).toBe('')
    expect(tree.children!.map((c) => c.path)).toEqual([
      '日記',
      '空資料夾',
      '筆記2.md',
      '筆記10.md',
      '圖片.png', // zh-Hant collation goes by stroke count: 筆 (12) before 圖 (14)
      'a.md',
      'b.md'
    ])
    const diary = tree.children!.find((c) => c.path === '日記')!
    expect(diary.kind).toBe('folder')
    expect(diary.children).toEqual([
      { name: '2026-10-06.md', path: '日記/2026-10-06.md', kind: 'file' },
      { name: 'paper.pdf', path: '日記/paper.pdf', kind: 'file' }
    ])
  })
})

describe('listNotes', () => {
  it('lists every note recursively (no PDFs)', async () => {
    expect((await listNotes(root)).sort()).toEqual(
      ['a.md', 'b.md', '日記/2026-10-06.md', '筆記10.md', '筆記2.md'].sort()
    )
  })
})

describe('listAssets', () => {
  it('lists images and PDFs in every folder, skipping notes and hidden folders', async () => {
    write('Lab 3/電路圖.JPG')
    write('.obsidian/icon.png')
    write('attachments/notes.txt')
    expect(await listAssets(root)).toEqual(['Lab 3/電路圖.JPG', '圖片.png', '日記/paper.pdf'])
  })
})
