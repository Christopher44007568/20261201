import { describe, expect, it } from 'vitest'
import { parseBibtex } from '../parseBibtex'
import { parseRis } from '../parseRis'
import { parseDelimitedText, parseTableEntries, suggestMappings } from '../parseTable'

const bib = String.raw`
@article{smith2024deep,
  author = {Smith, John A. and M{\"u}ller, Hans},
  title  = {Deep {Learning} for Bibliographic Matching},
  journal = {Journal of Information Science},
  year = {2024}, volume = {48}, number = {3}, pages = {312--328},
  doi = {https://doi.org/10.1177/01655515231201}
}
@misc{,
  title = {No Key Here},
  year = {2025}
}
`

describe('BibTeX parser', () => {
  const entries = parseBibtex(bib, 'src-1')
  it('parses entries with nested braces and latex accents', () => {
    expect(entries).toHaveLength(2)
    expect(entries[0].authors.map((a) => a.family)).toEqual(['Smith', 'Müller'])
    expect(entries[0].title).toBe('Deep Learning for Bibliographic Matching')
    expect(entries[0].volume).toBe('48')
    expect(entries[0].issue).toBe('3')
    expect(entries[0].pages).toBe('312--328')
  })
  it('normalizes DOI URLs to bare DOI', () => {
    expect(entries[0].doi).toBe('10.1177/01655515231201')
  })
  it('generates a fallback key when absent', () => {
    expect(entries[1].key).toMatch(/^ref2025-2$/)
  })
  it('decodes bare and braced latex accents after brace stripping', () => {
    const accented = parseBibtex(
      String.raw`@book{x2020, author = {Garc{\'\i}a, Mar{\'\i}a and M{\"u}ller, Hans}, title = {T}, year = {2020}}`,
      'src-accent'
    )
    expect(accented[0].authors.map((a) => a.family)).toEqual(['García', 'Müller'])
  })
})

const ris = `TY  - JOUR
ID  - abc2020
AU  - Brown, Emma
AU  - Davis, Paul
TI  - Open Metadata
JO  - Library Quarterly
VL  - 10
IS  - 2
SP  - 21
EP  - 35
PY  - 2020
DO  - 10.1234/lq.2020.10
ER  - 
TY  - THES
AU  - Zhao, Qian
TI  - Metadata Quality
PY  - 2021
ER  - 
`

describe('RIS parser', () => {
  const entries = parseRis(ris, 'src-2')
  it('splits records on ER and merges repeated AU tags', () => {
    expect(entries).toHaveLength(2)
    expect(entries[0].authors).toHaveLength(2)
    expect(entries[0].type).toBe('article')
    expect(entries[0].volume).toBe('10')
    expect(entries[0].pages).toBe('21-35')
  })
  it('maps thesis types and builds fallback keys', () => {
    expect(entries[1].type).toBe('thesis')
    expect(entries[1].key).toBe('Zhao2021-2')
  })
})

const csv = `citation_key,authors,year,title,journal,volume,issue,doi
k1,"Smith, John and Li, Wei",2024,Record Matching,JIS,48,3,10.1/abc
,"Brown, Emma",2025,Open Data,LQ,,,10.1/def`

describe('table parser and mapping', () => {
  const table = parseDelimitedText(csv, ',')
  it('handles quoted commas and headers', () => {
    expect(table.headers).toHaveLength(8)
    expect(table.rows).toHaveLength(2)
    expect(table.rows[0][1]).toBe('Smith, John and Li, Wei')
  })
  it('suggests canonical fields from header aliases', () => {
    const mappings = suggestMappings(table.headers)
    expect(mappings.find((m) => m.column === 'authors')?.field).toBe('authors')
    expect(mappings.find((m) => m.column === 'volume')?.field).toBe('volume')
  })
  it('applies mappings and generates missing keys', () => {
    const mappings = suggestMappings(table.headers)
    const entries = parseTableEntries(table, mappings, 'src-3', '{author}{year}-{n}')
    expect(entries[0].key).toBe('k1')
    expect(entries[0].authors[0].family).toBe('Smith')
    expect(entries[1].key).toBe('Brown2025-02')
    expect(entries.every((e) => e.sourceFormat === 'table')).toBe(true)
  })
})
