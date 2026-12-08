export function normalizeLocation(raw: unknown): string {
  if (typeof raw !== 'string') {
    return ''
  }
  let s = raw.trim()
  if (!s) {
    return ''
  }
  s = s.replace(/^(?:IP\s*属地|属地|IP|发布于)\s*[：:\s]*/i, '').trim()
  if (!s || s === 'null' || s === 'undefined') {
    return ''
  }
  return s
}

export function extractBvid(str: unknown): string | null {
  if (typeof str !== 'string' || !str) {
    return null
  }
  const m = str.match(/BV1[0-9A-Za-z]{9}/)
  return m ? m[0] : null
}

export function extractMidFromUrl(url: unknown): string | null {
  if (typeof url !== 'string' || !url) {
    return null
  }
  const m = url.match(/space\.bilibili\.com\/(\d+)/)
  return m ? m[1] : null
}
