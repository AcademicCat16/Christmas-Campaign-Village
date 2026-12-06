/** Text extraction for supporting documents (PDF via pdfjs-dist, PPTX/DOCX via fflate). Read-only. */
import { readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'

export async function pdfPages(file: string): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const data = new Uint8Array(await readFile(file))
  const doc = await pdfjs.getDocument({ data, verbosity: 0, useSystemFonts: false }).promise
  const out: string[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const tc = await page.getTextContent()
    out.push(tc.items.map((it) => ('str' in it ? it.str : '')).join(' ').replace(/\s+/g, ' ').trim())
  }
  await (doc as unknown as { cleanup?: () => Promise<void> }).cleanup?.()
  return out
}

/** Slides of a .pptx (or any OOXML zip with ppt/slides/slideN.xml), in order. */
export async function pptxSlides(file: string): Promise<string[]> {
  const zip = unzipSync(new Uint8Array(await readFile(file)))
  const names = Object.keys(zip).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]))
  return names.map((n) => [...strFromU8(zip[n]).matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => decodeXml(m[1])).join(' ').replace(/\s+/g, ' ').trim())
}

export async function docxText(file: string): Promise<string> {
  const zip = unzipSync(new Uint8Array(await readFile(file)))
  const xml = strFromU8(zip['word/document.xml'])
  return xml.replace(/<\/w:p>/g, '\n').replace(/<w:tab\/>/g, '\t').replace(/<[^>]+>/g, '').split('\n').map(decodeXml).join('\n')
}

export async function zipEntries(file: string): Promise<string[]> {
  return Object.keys(unzipSync(new Uint8Array(await readFile(file))))
}

const decodeXml = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
