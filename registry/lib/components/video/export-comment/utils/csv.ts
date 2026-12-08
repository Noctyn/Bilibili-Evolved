/** 导出评论区组件 - 评论数据模型、统计汇总与 CSV 构建 */

// ==========================================
// 数据模型与统计
// ==========================================
export interface CommentRecord {
  bvid: string
  upname: string
  sex: string
  content: string
  pictures: string
  rpid: number | string
  oid: string
  mid: number | string
  parent: number | string
  fans_grade: number
  ctime: number
  like: number
  level: number
  location: string
}

export interface ExportStats {
  main: number
  sub: number
  ip: Record<string, number>
  level: Record<number, number>
  sex: Record<string, number>
}

export function createEmptyStats(): ExportStats {
  return {
    main: 0,
    sub: 0,
    ip: Object.create(null),
    level: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 },
    sex: { 男: 0, 女: 0, 保密: 0 },
  }
}

export function mapReplyItem(
  item: any,
  targetId: string,
  targetOid: string | null = null,
): CommentRecord {
  let picURLs = ''
  if (item.content?.pictures?.length) {
    picURLs = `${item.content.pictures.map((p: any) => p.img_src).join(';')};`
  }
  let location = ''
  if (item.reply_control?.location) {
    location = String(item.reply_control.location).replace('IP属地：', '')
  }
  let safeOid = ''
  if (item.oid_str) {
    safeOid = String(item.oid_str)
  } else if (targetOid !== undefined && targetOid !== null) {
    safeOid = String(targetOid)
  } else if (item.oid !== undefined && item.oid !== null) {
    safeOid = String(item.oid)
  }
  return {
    bvid: targetId,
    upname: item.member?.uname || '',
    sex: item.member?.sex || '保密',
    content: item.content?.message || '',
    pictures: picURLs,
    rpid: item.rpid_str || item.rpid,
    oid: safeOid,
    mid: item.mid,
    parent: item.parent_str || item.parent || 0,
    fans_grade: item.fansgrade ?? item.fans_grade ?? 0,
    ctime: item.ctime,
    like: item.like || 0,
    level: item.member?.level_info?.current_level ?? 0,
    location,
  }
}

export function updateStats(stats: ExportStats, cmt: CommentRecord) {
  const loc = cmt.location || '未知'
  stats.ip[loc] = (stats.ip[loc] || 0) + 1
  const lvl = cmt.level
  if (lvl >= 1 && lvl <= 6) {
    stats.level[lvl]++
  }
  const sex = cmt.sex || '保密'
  if (stats.sex[sex] !== undefined) {
    stats.sex[sex]++
  } else {
    stats.sex['保密']++
  }
}

export function mergeStats(target: ExportStats, source: ExportStats) {
  target.main += source.main
  target.sub += source.sub
  Object.keys(source.ip).forEach(loc => {
    target.ip[loc] = (target.ip[loc] || 0) + source.ip[loc]
  })
  for (let lvl = 1; lvl <= 6; lvl++) {
    target.level[lvl] += source.level[lvl]
  }
  Object.keys(source.sex).forEach(s => {
    target.sex[s] = (target.sex[s] || 0) + source.sex[s]
  })
}

// ==========================================
// CSV 构建与文件名清理
// ==========================================
const CSV_FORMULA_PREFIX = /^[=+\-@\t\r]/
export const CSV_CHUNK_ROWS = 2000
export const CSV_HEADERS = [
  'bvid',
  'upname',
  'sex',
  'content',
  'pictures',
  'rpid',
  'oid',
  'mid',
  'parent',
  'fans_grade',
  'ctime',
  'like',
  'level',
  'location',
]

export function escapeCSVField(field: unknown): string {
  if (field === null || field === undefined) {
    return '""'
  }
  let str = String(field)
  if (CSV_FORMULA_PREFIX.test(str)) {
    str = `'${str}`
  }
  return `"${str.replace(/"/g, '""')}"`
}

export function buildCSVBlob(comments: CommentRecord[]): Blob {
  const parts: string[] = [`\uFEFF${CSV_HEADERS.join(',')}\r\n`]
  let chunk: string[] = []
  for (const cmt of comments) {
    const row = [
      cmt.bvid,
      cmt.upname,
      cmt.sex,
      cmt.content,
      cmt.pictures,
      cmt.rpid,
      cmt.oid,
      cmt.mid,
      cmt.parent,
      cmt.fans_grade,
      cmt.ctime,
      cmt.like,
      cmt.level,
      cmt.location,
    ]
    chunk.push(row.map(escapeCSVField).join(','))
    if (chunk.length >= CSV_CHUNK_ROWS) {
      parts.push(`${chunk.join('\r\n')}\r\n`)
      chunk = []
    }
  }
  if (chunk.length > 0) {
    parts.push(`${chunk.join('\r\n')}\r\n`)
  }
  return new Blob(parts, { type: 'text/csv;charset=utf-8;' })
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_')
}
