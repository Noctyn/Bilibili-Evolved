export function normalizeLocation(raw: unknown): string {
  if (typeof raw !== 'string') {
    return ''
  }
  let s = raw.trim()
  if (!s) {
    return ''
  }

  const markerRe = /(?:IP\s*属地|属地|发布于)\s*[：:\s]*/gi
  let lastEnd = -1
  let match = markerRe.exec(s)
  while (match !== null) {
    lastEnd = match.index + match[0].length
    match = markerRe.exec(s)
  }
  if (lastEnd >= 0) {
    s = s.slice(lastEnd).trim()
  } else if (/^IP\s*[：:\s]/i.test(s)) {
    s = s.replace(/^IP\s*[：:\s]*/i, '').trim()
  }

  s = s
    .split(/[·•|｜]/)[0]
    .replace(/\s+\d+(?:\.\d+)?[万亿]?浏览.*$/, '')
    .trim()

  if (
    !s ||
    /^(?:null|undefined)$/i.test(s) ||
    /^\d+$/.test(s) ||
    /(?:浏览|阅读|点赞|评论|转发|编辑于|分钟前|小时前|天前|昨天|刚刚|\d{4}[-年/.]\d{1,2})/.test(s)
  ) {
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
