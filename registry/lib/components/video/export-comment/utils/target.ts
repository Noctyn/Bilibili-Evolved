/** 导出评论区组件 - 评论区目标解析与页面上下文识别 */
/* eslint-disable no-underscore-dangle */
import { ApiError, apiGet, LogCallback } from './api'
import { bvid2avid, normalizeBvid, safeAvidToBvid } from './crypto'

const getGlobal = (): typeof globalThis => globalThis
const getHostWindow = (): any => (typeof unsafeWindow !== 'undefined' ? unsafeWindow : getGlobal())

// ==========================================
// 评论区目标解析与页面上下文识别
// ==========================================
export const COMMENT_TYPES: Record<number, { name: string; kind: string }> = {
  1: { name: '视频', kind: 'video' },
  11: { name: '图文动态', kind: 'dynamic' },
  12: { name: '专栏', kind: 'article' },
  14: { name: '音频', kind: 'audio' },
  17: { name: '动态', kind: 'dynamic' },
  19: { name: '专题', kind: 'topic' },
  33: { name: '课程', kind: 'cheese' },
}

export function getCommentTypeLabel(type: unknown): string {
  const n = Number(type)
  if (COMMENT_TYPES[n]) {
    return COMMENT_TYPES[n].name
  }
  return n > 0 ? `类型 ${n}` : '评论区'
}

export function getCommentTypeKind(type: unknown): string {
  const n = Number(type)
  return COMMENT_TYPES[n] ? COMMENT_TYPES[n].kind : 'other'
}

export function formatTargetDisplay(
  type: unknown,
  oid: unknown,
  extra: { bvid?: string } = {},
): string {
  const t = Number(type)
  const oidStr = oid !== undefined && oid !== null ? String(oid).trim() : ''
  if (t === 1) {
    const bvid = extra.bvid || safeAvidToBvid(oidStr)
    return bvid || (oidStr ? `1:${oidStr}` : '')
  }
  if (t === 12 && oidStr) {
    return `cv${oidStr}`
  }
  if (t === 14 && oidStr) {
    return `au${oidStr}`
  }
  if (t > 0 && oidStr) {
    return `${t}:${oidStr}`
  }
  return extra.bvid || ''
}

export function buildTargetId(
  type: unknown,
  oid: unknown,
  extra: { bvid?: string; dynamicId?: string } = {},
): string {
  const t = Number(type)
  const oidStr = oid !== undefined && oid !== null ? String(oid).trim() : ''
  if (t === 1) {
    return extra.bvid || safeAvidToBvid(oidStr) || (oidStr ? `av${oidStr}` : '')
  }
  if (t === 12 && oidStr) {
    return `cv${oidStr}`
  }
  if (t === 14 && oidStr) {
    return `au${oidStr}`
  }
  if (extra.dynamicId) {
    return `dyn_${extra.dynamicId}`
  }
  if (t > 0 && oidStr) {
    return `type${t}_${oidStr}`
  }
  return oidStr || 'unknown'
}

export interface ParsedCommentTarget {
  type: number | null
  oid: string | null
  bvid: string
  targetId: string
  kind: string
  needsResolve: boolean
  dynamicId?: string
  epId?: string
  seasonId?: string
  title?: string
}

export function parseCommentTarget(input: string): ParsedCommentTarget | null {
  if (typeof input !== 'string') {
    return null
  }
  const raw = input.trim()
  if (!raw) {
    return null
  }

  // 1) 显式 type:oid 格式（支持 : ： , 以及可选 type= / oid= 前缀）
  const explicitMatch = raw.match(
    /^(?:type\s*[=:]\s*)?(\d{1,3})\s*[:：,]\s*(?:oid\s*=\s*)?(\d{1,20})$/i,
  )
  if (explicitMatch) {
    const type = parseInt(explicitMatch[1])
    const oid = explicitMatch[2]
    if (!Number.isFinite(type) || type <= 0) {
      return null
    }
    const bvid = type === 1 ? safeAvidToBvid(oid) : ''
    return {
      type,
      oid,
      bvid,
      targetId: buildTargetId(type, oid, { bvid }),
      kind: getCommentTypeKind(type),
      needsResolve: false,
    }
  }

  // 2) 视频链接（/video/BV... 或 ?bvid=BV...）及 /video/av...
  const bvUrlMatch =
    raw.match(/video\/(bv[0-9a-z]{10})/i) || raw.match(/[?&]bvid=(bv[0-9a-z]{10})/i)
  if (bvUrlMatch) {
    const bvid = normalizeBvid(bvUrlMatch[1])
    if (!bvid) {
      return null
    }
    return {
      type: 1,
      oid: bvid2avid(bvid).toString(),
      bvid,
      targetId: bvid,
      kind: 'video',
      needsResolve: false,
    }
  }
  const avUrlMatch = raw.match(/video\/av(\d{1,16})/i)
  if (avUrlMatch) {
    const bvid = safeAvidToBvid(avUrlMatch[1])
    if (!bvid) {
      return null
    }
    return {
      type: 1,
      oid: avUrlMatch[1],
      bvid,
      targetId: bvid,
      kind: 'video',
      needsResolve: false,
    }
  }

  // 3) 直接输入 BV 号
  const directBvid = normalizeBvid(raw)
  if (directBvid) {
    return {
      type: 1,
      oid: bvid2avid(directBvid).toString(),
      bvid: directBvid,
      targetId: directBvid,
      kind: 'video',
      needsResolve: false,
    }
  }

  // 4) 直接输入 AV 号
  const avRaw = raw.match(/^av(\d{1,16})$/i)
  if (avRaw) {
    const bvid = safeAvidToBvid(avRaw[1])
    if (!bvid) {
      return null
    }
    return {
      type: 1,
      oid: avRaw[1],
      bvid,
      targetId: bvid,
      kind: 'video',
      needsResolve: false,
    }
  }

  // 5) 专栏：/read/cv<id>、/read/mobile/<id> 或 cv<id>
  const cvMatch =
    raw.match(/read\/mobile\/(\d{1,16})/i) ||
    raw.match(/read\/cv(\d{1,16})/i) ||
    raw.match(/^cv(\d{1,16})$/i)
  if (cvMatch) {
    const oid = cvMatch[1]
    return {
      type: 12,
      oid,
      bvid: '',
      targetId: `cv${oid}`,
      kind: 'article',
      needsResolve: false,
    }
  }

  // 6) 音频：/audio/au<id> 或 au<id>
  const auMatch = raw.match(/(?:audio\/|^)au(\d{1,16})/i)
  if (auMatch) {
    const oid = auMatch[1]
    return {
      type: 14,
      oid,
      bvid: '',
      targetId: `au${oid}`,
      kind: 'audio',
      needsResolve: false,
    }
  }

  // 7) 动态 / Opus 图文：t.bilibili.com/<id>、bilibili.com/opus/<id> 或 dyn<id>
  const dynMatch =
    raw.match(/t\.bilibili\.com\/(?:h5\/dynamic\/detail\/)?(\d{10,20})/i) ||
    raw.match(/bilibili\.com\/opus\/(\d{10,20})/i) ||
    raw.match(/^dyn(\d{10,20})$/i)
  if (dynMatch) {
    const dynamicId = dynMatch[1]
    return {
      type: null,
      oid: null,
      bvid: '',
      dynamicId,
      targetId: `dyn_${dynamicId}`,
      kind: 'dynamic',
      needsResolve: true,
    }
  }

  // 8) 番剧 / 影视：/bangumi/play/ep<id> | ss<id> 或 ep<id> | ss<id>
  const epMatch = raw.match(/(?:bangumi\/play\/|^)ep(\d{1,12})/i)
  if (epMatch) {
    const epId = epMatch[1]
    return {
      type: 1,
      oid: null,
      bvid: '',
      epId,
      targetId: `ep${epId}`,
      kind: 'bangumi',
      needsResolve: true,
    }
  }
  const ssMatch = raw.match(/(?:bangumi\/play\/|^)ss(\d{1,12})/i)
  if (ssMatch) {
    const seasonId = ssMatch[1]
    return {
      type: 1,
      oid: null,
      bvid: '',
      seasonId,
      targetId: `ss${seasonId}`,
      kind: 'bangumi',
      needsResolve: true,
    }
  }

  // 9) 纯数字：优先按合法 AV 号处理；17~20 位超长数字按动态 ID 处理
  if (/^\d{1,20}$/.test(raw)) {
    const bvid = safeAvidToBvid(raw)
    if (bvid) {
      return {
        type: 1,
        oid: raw,
        bvid,
        targetId: bvid,
        kind: 'video',
        needsResolve: false,
      }
    }
    if (raw.length >= 17) {
      return {
        type: null,
        oid: null,
        bvid: '',
        dynamicId: raw,
        targetId: `dyn_${raw}`,
        kind: 'dynamic',
        needsResolve: true,
      }
    }
  }

  return null
}

export function parseOidInput(input: string): { oid: string; bvid: string } | null {
  const res = parseCommentTarget(input)
  if (res && res.type === 1 && res.oid && res.bvid) {
    return { oid: res.oid, bvid: res.bvid }
  }
  return null
}

export async function resolveCommentTarget(
  parsed: ParsedCommentTarget,
  options: { signal?: AbortSignal | null; onLog?: LogCallback } = {},
): Promise<ParsedCommentTarget> {
  if (!parsed?.needsResolve) {
    return parsed
  }
  const { signal = null, onLog } = options

  if (parsed.dynamicId) {
    const hostWin = typeof window !== 'undefined' ? getHostWindow() : null
    const stateDetail = hostWin?.__INITIAL_STATE__?.detail
    const localBasic =
      stateDetail && stateDetail.id_str === parsed.dynamicId
        ? stateDetail.basic || stateDetail.item?.basic
        : null

    let basic = localBasic
    let dynTitle = localBasic?.title || ''

    if (!basic?.comment_type || !basic?.comment_id_str) {
      const data = await apiGet<any>(
        '/x/polymer/web-dynamic/v1/detail',
        {
          id: parsed.dynamicId,
          features: 'itemOpusStyle',
        },
        { signal, onLog },
      )
      const item = data?.item
      basic = item?.basic
      const major = item?.modules?.module_dynamic?.major
      dynTitle =
        basic?.title || major?.opus?.title || major?.archive?.title || major?.article?.title || ''
    }

    const type = basic ? Number(basic.comment_type) : 0
    const oid =
      basic?.comment_id_str !== undefined && basic?.comment_id_str !== null
        ? String(basic.comment_id_str).trim()
        : ''

    if (!type || !/^\d+$/.test(oid)) {
      throw new ApiError('无法从动态详情解析评论区参数，该动态可能不存在或不支持评论')
    }

    const bvid = type === 1 ? safeAvidToBvid(oid) : ''
    return {
      ...parsed,
      type,
      oid,
      bvid,
      targetId: buildTargetId(type, oid, { bvid, dynamicId: parsed.dynamicId }),
      kind: getCommentTypeKind(type),
      title: dynTitle,
      needsResolve: false,
    }
  }

  if (parsed.epId || parsed.seasonId) {
    const params: Record<string, string> = parsed.epId
      ? { ep_id: parsed.epId }
      : { season_id: parsed.seasonId ?? '' }
    const data = await apiGet<any>('/pgc/view/web/season', params, { signal, onLog })
    const episodes: any[] = []
    if (Array.isArray(data?.episodes)) {
      episodes.push(...data.episodes)
    }
    if (Array.isArray(data?.section)) {
      for (const sec of data.section) {
        if (sec && Array.isArray(sec.episodes)) {
          episodes.push(...sec.episodes)
        }
      }
    }
    const matchedEp = parsed.epId
      ? episodes.find(ep => String(ep?.id) === String(parsed.epId))
      : episodes[0]

    if (!matchedEp?.aid) {
      throw new ApiError('未能找到对应番剧分集的评论区信息')
    }

    const oid = String(matchedEp.aid)
    const bvid = matchedEp.bvid || safeAvidToBvid(oid)
    const title =
      matchedEp.share_copy || matchedEp.long_title || matchedEp.title || data?.title || ''
    return {
      ...parsed,
      type: 1,
      oid,
      bvid,
      targetId: bvid || `ep${matchedEp.id}`,
      kind: 'bangumi',
      title,
      needsResolve: false,
    }
  }

  return parsed
}

export function parseMidInput(input: string): string | null {
  const trimmed = input.trim()
  if (!trimmed) {
    return null
  }
  const match = trimmed.match(/space\.bilibili\.com\/(\d+)/i)
  if (match) {
    return match[1]
  }
  if (/^\d+$/.test(trimmed)) {
    return trimmed
  }
  return null
}

export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = parseInt(String(value))
  if (!Number.isFinite(n)) {
    return fallback
  }
  return Math.min(max, Math.max(min, n))
}

export function readBiliCommentsTarget(bc: Element | null): { type: number; oid: string } | null {
  if (!bc) {
    return null
  }
  const bcAny = bc as any
  const propType = bcAny.type !== undefined && bcAny.type !== null ? Number(bcAny.type) : 0
  const propOid = bcAny.oid !== undefined && bcAny.oid !== null ? String(bcAny.oid).trim() : ''
  if (propType > 0 && /^\d+$/.test(propOid)) {
    return { type: propType, oid: propOid }
  }

  const rawParams =
    (typeof bc.getAttribute === 'function' ? bc.getAttribute('data-params') : '') ||
    (typeof bcAny.params === 'string' ? bcAny.params : '')
  if (rawParams) {
    const m = String(rawParams).match(/^\s*(\d+)\s*,\s*(\d+)\s*$/)
    if (m && Number(m[1]) > 0) {
      return { type: Number(m[1]), oid: m[2] }
    }
  }

  const sr = (bc as HTMLElement).shadowRoot
  const thread = sr?.querySelector('bili-comment-thread-renderer') as any
  const data = thread?.data
  if (data) {
    const tType = Number(data.type)
    let tOid = ''
    if (data.oid_str !== undefined && data.oid_str !== null) {
      tOid = String(data.oid_str).trim()
    } else if (data.oid !== undefined && data.oid !== null) {
      tOid = String(data.oid).trim()
    }
    if (tType > 0 && /^\d+$/.test(tOid)) {
      return { type: tType, oid: tOid }
    }
  }

  return null
}

export interface PageTargetContext {
  bvid: string
  avid: string
  mid: string
  type: number
  oid: string
  display: string
  kind: string
  dynamicId: string
  epId: string
  seasonId: string
  title: string
}

export function getPageContext(): PageTargetContext {
  const url = typeof window !== 'undefined' ? window.location.href || '' : ''
  const hostWin = typeof window !== 'undefined' ? getHostWindow() : null
  let bvid = ''
  let avid = ''
  let mid = ''
  let type = 0
  let oid = ''
  let display = ''
  let kind = ''
  let dynamicId = ''
  let epId = ''
  let seasonId = ''
  let title = ''

  const bvMatch = url.match(/video\/(bv[0-9a-z]{10})/i) || url.match(/[?&]bvid=(bv[0-9a-z]{10})/i)
  const avMatch = url.match(/video\/av(\d{1,16})/i)
  const spaceMatch = url.match(/space\.bilibili\.com\/(\d+)/i)
  const opusMatch = url.match(/bilibili\.com\/opus\/(\d{10,20})/i)
  const tDynMatch = url.match(/t\.bilibili\.com\/(?:h5\/dynamic\/detail\/)?(\d{10,20})/i)
  const cvMatch = url.match(/read\/mobile\/(\d{1,16})/i) || url.match(/read\/cv(\d{1,16})/i)
  const auMatch = url.match(/audio\/au(\d{1,16})/i)
  const epMatch = url.match(/bangumi\/play\/ep(\d{1,12})/i)
  const ssMatch = url.match(/bangumi\/play\/ss(\d{1,12})/i)

  if (spaceMatch) {
    mid = spaceMatch[1]
  }

  if (bvMatch) {
    bvid = normalizeBvid(bvMatch[1]) || ''
    if (bvid) {
      avid = bvid2avid(bvid).toString()
      oid = avid
      type = 1
      display = bvid
      kind = 'video'
    }
  } else if (avMatch) {
    avid = avMatch[1]
    bvid = safeAvidToBvid(avid)
    oid = avid
    type = 1
    display = bvid || `1:${avid}`
    kind = 'video'
  } else if (opusMatch || tDynMatch) {
    const match = opusMatch || tDynMatch
    dynamicId = match ? match[1] : ''
    kind = 'dynamic'
    const stateDetail = hostWin?.__INITIAL_STATE__?.detail
    const basic = stateDetail && (stateDetail.basic || stateDetail.item?.basic)
    if (basic?.comment_type && basic?.comment_id_str) {
      type = Number(basic.comment_type)
      oid = String(basic.comment_id_str).trim()
      bvid = type === 1 ? safeAvidToBvid(oid) : ''
      if (bvid) {
        avid = oid
      }
      display = formatTargetDisplay(type, oid, { bvid })
      kind = getCommentTypeKind(type)
      title = basic.title || ''
    } else {
      const bcs =
        typeof document !== 'undefined' ? document.querySelectorAll('bili-comments') : null
      const bcTarget = bcs && bcs.length === 1 ? readBiliCommentsTarget(bcs[0]) : null
      if (bcTarget) {
        type = bcTarget.type
        oid = bcTarget.oid
        bvid = type === 1 ? safeAvidToBvid(oid) : ''
        if (bvid) {
          avid = oid
        }
        display = formatTargetDisplay(type, oid, { bvid })
        kind = getCommentTypeKind(type)
      } else {
        display = url.split('?')[0].split('#')[0]
      }
    }
  } else if (cvMatch) {
    type = 12
    oid = cvMatch[1]
    display = `cv${oid}`
    kind = 'article'
  } else if (auMatch) {
    type = 14
    oid = auMatch[1]
    display = `au${oid}`
    kind = 'audio'
  } else if (epMatch || ssMatch) {
    kind = 'bangumi'
    if (epMatch) {
      epId = epMatch[1]
    }
    if (ssMatch) {
      seasonId = ssMatch[1]
    }
    const stateEp = hostWin?.__INITIAL_STATE__?.epInfo
    const bcs = typeof document !== 'undefined' ? document.querySelectorAll('bili-comments') : null
    const bcTarget = bcs && bcs.length === 1 ? readBiliCommentsTarget(bcs[0]) : null

    if (bcTarget && bcTarget.type === 1) {
      type = 1
      oid = bcTarget.oid
      avid = oid
      bvid = safeAvidToBvid(oid)
      display = bvid || `1:${oid}`
    } else if (stateEp?.aid) {
      type = 1
      oid = String(stateEp.aid)
      avid = oid
      bvid = stateEp.bvid || safeAvidToBvid(oid)
      display = bvid || `1:${oid}`
    } else {
      type = 1
      display = epId ? `ep${epId}` : `ss${seasonId}`
    }
  }

  if (!display && !bvid && hostWin?.bvid) {
    bvid = normalizeBvid(String(hostWin.bvid)) || ''
    if (bvid) {
      type = 1
      oid = bvid2avid(bvid).toString()
      avid = oid
      display = bvid
      kind = 'video'
    }
  }
  if (!display && !avid && hostWin?.aid) {
    avid = String(hostWin.aid)
    bvid = safeAvidToBvid(avid)
    type = 1
    oid = avid
    display = bvid || `1:${avid}`
    kind = 'video'
  }

  if (!display && typeof document !== 'undefined') {
    const bcs = document.querySelectorAll('bili-comments')
    if (bcs.length === 1) {
      const bcTarget = readBiliCommentsTarget(bcs[0])
      if (bcTarget) {
        type = bcTarget.type
        oid = bcTarget.oid
        bvid = type === 1 ? safeAvidToBvid(oid) : ''
        if (bvid) {
          avid = oid
        }
        display = formatTargetDisplay(type, oid, { bvid })
        kind = getCommentTypeKind(type)
      }
    }
  }

  return { bvid, avid, mid, type, oid, display, kind, dynamicId, epId, seasonId, title }
}

function getCleanedDocumentTitle(): string {
  if (typeof document === 'undefined') {
    return ''
  }
  return (document.title || '')
    .replace(/[-_]\s*哔哩哔哩.*$/i, '')
    .replace(/_bilibili.*$/i, '')
    .trim()
}

function trimTitle(str: unknown, maxLen = 40): string {
  const clean = String(str || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!clean) {
    return ''
  }
  return clean.length > maxLen ? clean.slice(0, maxLen) : clean
}

export function isSamePageTarget(
  target: {
    type?: number | null
    oid?: string | null
    dynamicId?: string
    epId?: string
    seasonId?: string
  },
  ctx: PageTargetContext,
): boolean {
  if (!target || !ctx) {
    return false
  }
  if (target.oid && ctx.oid && String(target.oid) === String(ctx.oid)) {
    if (!target.type || !ctx.type || Number(target.type) === Number(ctx.type)) {
      return true
    }
  }
  if (target.dynamicId && ctx.dynamicId && target.dynamicId === ctx.dynamicId) {
    return true
  }
  if (target.epId && ctx.epId && target.epId === ctx.epId) {
    return true
  }
  if (target.seasonId && ctx.seasonId && target.seasonId === ctx.seasonId) {
    return true
  }
  return false
}

export function getTargetTitle(
  target: {
    type?: number | null
    oid?: string | null
    dynamicId?: string
    epId?: string
    seasonId?: string
    title?: string
  } = {},
  sourceEl: Element | null = null,
): string {
  if (target.title) {
    const t = trimTitle(target.title)
    if (t) {
      return t
    }
  }

  const dynCard = sourceEl?.closest('.bili-dyn-item')
  if (dynCard) {
    const authorEl = dynCard.querySelector('.bili-dyn-title__text') as HTMLElement | null
    const contentEl = dynCard.querySelector(
      '.opus-module-title__text, .bili-rich-text__content, .bili-dyn-card-video__title',
    ) as HTMLElement | null
    const author = authorEl ? trimTitle(authorEl.innerText || authorEl.textContent, 14) : ''
    const snippet = contentEl ? trimTitle(contentEl.innerText || contentEl.textContent, 24) : ''
    const combined = [author, snippet].filter(Boolean).join('_')
    if (combined) {
      return trimTitle(combined)
    }
  }

  const ctx = getPageContext()
  const matchesCurrentPage =
    (!target.oid && !target.dynamicId && !target.epId && !target.seasonId) ||
    isSamePageTarget(target, ctx)
  if (matchesCurrentPage && typeof document !== 'undefined') {
    if (ctx.title) {
      const t = trimTitle(ctx.title)
      if (t) {
        return t
      }
    }
    const selectors = [
      '.video-title',
      '.tit',
      '.video-title-item',
      '.opus-module-title__text',
      '.bili-opus-view__title',
      '.title-container .title',
      'h1',
    ]
    for (const sel of selectors) {
      const el = document.querySelector(sel) as HTMLElement | null
      const text = el ? el.innerText || el.textContent || '' : ''
      const t = trimTitle(text)
      if (t) {
        return t
      }
    }
    const docTitle = trimTitle(getCleanedDocumentTitle())
    if (docTitle) {
      return docTitle
    }
  }

  const label = getCommentTypeLabel(target.type)
  return `B站${label}`
}

export function getUpName(): string {
  if (typeof document === 'undefined') {
    return ''
  }
  const el = document.querySelector(
    '#h-name, .h-name, .nickname, .up-name, .up-info-v2 .username, .up-card .name',
  ) as HTMLElement | null
  return el ? (el.innerText || el.textContent || '').trim() : ''
}
