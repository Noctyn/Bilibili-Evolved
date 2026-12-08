/** 导出评论区组件 - MD5 / BV-AV 转换 / Wbi 签名 */
/* eslint-disable no-bitwise */

// ==========================================
// MD5 (纯 JS 实现)
// ==========================================
function rotl(lValue: number, iShiftBits: number) {
  return (lValue << iShiftBits) | (lValue >>> (32 - iShiftBits))
}
function addUnsigned(lX: number, lY: number) {
  const lX4 = lX & 0x40000000
  const lY4 = lY & 0x40000000
  const lX8 = lX & 0x80000000
  const lY8 = lY & 0x80000000
  const lResult = (lX & 0x3fffffff) + (lY & 0x3fffffff)
  if (lX4 & lY4) {
    return lResult ^ 0x80000000 ^ lX8 ^ lY8
  }
  if (lX4 | lY4) {
    return lResult & 0x40000000
      ? lResult ^ 0xc0000000 ^ lX8 ^ lY8
      : lResult ^ 0x40000000 ^ lX8 ^ lY8
  }
  return lResult ^ lX8 ^ lY8
}
function md5F(x: number, y: number, z: number) {
  return (x & y) | (~x & z)
}
function md5G(x: number, y: number, z: number) {
  return (x & z) | (y & ~z)
}
function md5H(x: number, y: number, z: number) {
  return x ^ y ^ z
}
function md5I(x: number, y: number, z: number) {
  return y ^ (x | ~z)
}
function md5FF(a: number, b: number, c: number, d: number, x: number, s: number, ac: number) {
  a = addUnsigned(a, addUnsigned(addUnsigned(md5F(b, c, d), x), ac))
  return addUnsigned(rotl(a, s), b)
}
function md5GG(a: number, b: number, c: number, d: number, x: number, s: number, ac: number) {
  a = addUnsigned(a, addUnsigned(addUnsigned(md5G(b, c, d), x), ac))
  return addUnsigned(rotl(a, s), b)
}
function md5HH(a: number, b: number, c: number, d: number, x: number, s: number, ac: number) {
  a = addUnsigned(a, addUnsigned(addUnsigned(md5H(b, c, d), x), ac))
  return addUnsigned(rotl(a, s), b)
}
function md5II(a: number, b: number, c: number, d: number, x: number, s: number, ac: number) {
  a = addUnsigned(a, addUnsigned(addUnsigned(md5I(b, c, d), x), ac))
  return addUnsigned(rotl(a, s), b)
}
function convertToWordArray(str: string) {
  const lMessageLength = str.length
  const lNumberOfWords = (((lMessageLength + 8) >>> 6) + 1) << 4
  const lWordArray = new Array<number>(lNumberOfWords).fill(0)
  let lByteCount = 0
  while (lByteCount < lMessageLength) {
    const lWordCount = lByteCount >>> 2
    lWordArray[lWordCount] |= str.charCodeAt(lByteCount) << ((lByteCount % 4) * 8)
    lByteCount++
  }
  const lWordCount = lByteCount >>> 2
  lWordArray[lWordCount] |= 0x80 << ((lByteCount % 4) * 8)
  lWordArray[lNumberOfWords - 2] = lMessageLength << 3
  lWordArray[lNumberOfWords - 1] = lMessageLength >>> 29
  return lWordArray
}
function wordToHex(lValue: number) {
  let result = ''
  for (let i = 0; i < 4; i++) {
    const lByte = (lValue >>> (i * 8)) & 255
    result += `0${lByte.toString(16)}`.slice(-2)
  }
  return result
}
function utf8Encode(str: string) {
  str = str.replace(/\r\n/g, '\n')
  let utftext = ''
  for (let n = 0; n < str.length; n++) {
    const c = str.charCodeAt(n)
    if (c < 128) {
      utftext += String.fromCharCode(c)
    } else if (c < 2048) {
      utftext += String.fromCharCode((c >> 6) | 192, (c & 63) | 128)
    } else {
      utftext += String.fromCharCode((c >> 12) | 224, ((c >> 6) & 63) | 128, (c & 63) | 128)
    }
  }
  return utftext
}
const md5S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21]
export function md5(string: string) {
  string = utf8Encode(string)
  const x = convertToWordArray(string)
  let a = 0x67452301
  let b = 0xefcdab89
  let c = 0x98badcfe
  let d = 0x10325476
  for (let k = 0; k < x.length; k += 16) {
    const aa = a
    const bb = b
    const cc = c
    const dd = d
    a = md5FF(a, b, c, d, x[k], md5S[0], 0xd76aa478)
    d = md5FF(d, a, b, c, x[k + 1], md5S[1], 0xe8c7b756)
    c = md5FF(c, d, a, b, x[k + 2], md5S[2], 0x242070db)
    b = md5FF(b, c, d, a, x[k + 3], md5S[3], 0xc1bdceee)
    a = md5FF(a, b, c, d, x[k + 4], md5S[0], 0xf57c0faf)
    d = md5FF(d, a, b, c, x[k + 5], md5S[1], 0x4787c62a)
    c = md5FF(c, d, a, b, x[k + 6], md5S[2], 0xa8304613)
    b = md5FF(b, c, d, a, x[k + 7], md5S[3], 0xfd469501)
    a = md5FF(a, b, c, d, x[k + 8], md5S[0], 0x698098d8)
    d = md5FF(d, a, b, c, x[k + 9], md5S[1], 0x8b44f7af)
    c = md5FF(c, d, a, b, x[k + 10], md5S[2], 0xffff5bb1)
    b = md5FF(b, c, d, a, x[k + 11], md5S[3], 0x895cd7be)
    a = md5FF(a, b, c, d, x[k + 12], md5S[0], 0x6b901122)
    d = md5FF(d, a, b, c, x[k + 13], md5S[1], 0xfd987193)
    c = md5FF(c, d, a, b, x[k + 14], md5S[2], 0xa679438e)
    b = md5FF(b, c, d, a, x[k + 15], md5S[3], 0x49b40821)
    a = md5GG(a, b, c, d, x[k + 1], md5S[4], 0xf61e2562)
    d = md5GG(d, a, b, c, x[k + 6], md5S[5], 0xc040b340)
    c = md5GG(c, d, a, b, x[k + 11], md5S[6], 0x265e5a51)
    b = md5GG(b, c, d, a, x[k], md5S[7], 0xe9b6c7aa)
    a = md5GG(a, b, c, d, x[k + 5], md5S[4], 0xd62f105d)
    d = md5GG(d, a, b, c, x[k + 10], md5S[5], 0x02441453)
    c = md5GG(c, d, a, b, x[k + 15], md5S[6], 0xd8a1e681)
    b = md5GG(b, c, d, a, x[k + 4], md5S[7], 0xe7d3fbc8)
    a = md5GG(a, b, c, d, x[k + 9], md5S[4], 0x21e1cde6)
    d = md5GG(d, a, b, c, x[k + 14], md5S[5], 0xc33707d6)
    c = md5GG(c, d, a, b, x[k + 3], md5S[6], 0xf4d50d87)
    b = md5GG(b, c, d, a, x[k + 8], md5S[7], 0x455a14ed)
    a = md5GG(a, b, c, d, x[k + 13], md5S[4], 0xa9e3e905)
    d = md5GG(d, a, b, c, x[k + 2], md5S[5], 0xfcefa3f8)
    c = md5GG(c, d, a, b, x[k + 7], md5S[6], 0x676f02d9)
    b = md5GG(b, c, d, a, x[k + 12], md5S[7], 0x8d2a4c8a)
    a = md5HH(a, b, c, d, x[k + 5], md5S[8], 0xfffa3942)
    d = md5HH(d, a, b, c, x[k + 8], md5S[9], 0x8771f681)
    c = md5HH(c, d, a, b, x[k + 11], md5S[10], 0x6d9d6122)
    b = md5HH(b, c, d, a, x[k + 14], md5S[11], 0xfde5380c)
    a = md5HH(a, b, c, d, x[k + 1], md5S[8], 0xa4beea44)
    d = md5HH(d, a, b, c, x[k + 4], md5S[9], 0x4bdecfa9)
    c = md5HH(c, d, a, b, x[k + 7], md5S[10], 0xf6bb4b60)
    b = md5HH(b, c, d, a, x[k + 10], md5S[11], 0xbebfbc70)
    a = md5HH(a, b, c, d, x[k + 13], md5S[8], 0x289b7ec6)
    d = md5HH(d, a, b, c, x[k], md5S[9], 0xeaa127fa)
    c = md5HH(c, d, a, b, x[k + 3], md5S[10], 0xd4ef3085)
    b = md5HH(b, c, d, a, x[k + 6], md5S[11], 0x04881d05)
    a = md5HH(a, b, c, d, x[k + 9], md5S[8], 0xd9d4d039)
    d = md5HH(d, a, b, c, x[k + 12], md5S[9], 0xe6db99e5)
    c = md5HH(c, d, a, b, x[k + 15], md5S[10], 0x1fa27cf8)
    b = md5HH(b, c, d, a, x[k + 2], md5S[11], 0xc4ac5665)
    a = md5II(a, b, c, d, x[k], md5S[12], 0xf4292244)
    d = md5II(d, a, b, c, x[k + 7], md5S[13], 0x432aff97)
    c = md5II(c, d, a, b, x[k + 14], md5S[14], 0xab9423a7)
    b = md5II(b, c, d, a, x[k + 5], md5S[15], 0xfc93a039)
    a = md5II(a, b, c, d, x[k + 12], md5S[12], 0x655b59c3)
    d = md5II(d, a, b, c, x[k + 3], md5S[13], 0x8f0ccc92)
    c = md5II(c, d, a, b, x[k + 10], md5S[14], 0xffeff47d)
    b = md5II(b, c, d, a, x[k + 1], md5S[15], 0x85845dd1)
    a = md5II(a, b, c, d, x[k + 8], md5S[12], 0x6fa87e4f)
    d = md5II(d, a, b, c, x[k + 15], md5S[13], 0xfe2ce6e0)
    c = md5II(c, d, a, b, x[k + 6], md5S[14], 0xa3014314)
    b = md5II(b, c, d, a, x[k + 13], md5S[15], 0x4e0811a1)
    a = md5II(a, b, c, d, x[k + 4], md5S[12], 0xf7537e82)
    d = md5II(d, a, b, c, x[k + 11], md5S[13], 0xbd3af235)
    c = md5II(c, d, a, b, x[k + 2], md5S[14], 0x2ad7d2bb)
    b = md5II(b, c, d, a, x[k + 9], md5S[15], 0xeb86d391)
    a = addUnsigned(a, aa)
    b = addUnsigned(b, bb)
    c = addUnsigned(c, cc)
    d = addUnsigned(d, dd)
  }
  return (wordToHex(a) + wordToHex(b) + wordToHex(c) + wordToHex(d)).toLowerCase()
}

// ==========================================
// Bvid <-> Avid 转换与校验
// ==========================================
const XOR_CODE = 23442827791579n
const MAX_CODE = 2251799813685247n
const CHARTS = 'FcwAPNKTMug3GV5Lj7EJnHpWsx4tb8haYeviqBz6rkCy12mUSDQX9RdoZf'
export const BVID_PATTERN = /^BV1[1-9A-HJ-NP-Za-km-z]{9}$/

function swapString(s: string, x: number, y: number) {
  const arr = s.split('')
  ;[arr[x], arr[y]] = [arr[y], arr[x]]
  return arr.join('')
}

export function bvid2avid(bvid: string) {
  const s = swapString(swapString(bvid, 3, 9), 4, 7)
  const bv1 = s.slice(3)
  let temp = 0n
  for (const c of bv1) {
    temp = temp * 58n + BigInt(CHARTS.indexOf(c))
  }
  return Number((temp & MAX_CODE) ^ XOR_CODE)
}

export function avid2bvid(avid: bigint) {
  const arr = ['B', 'V', '1', '', '', '', '', '', '', '', '', '']
  let bvIdx = arr.length - 1
  let temp = (avid | (MAX_CODE + 1n)) ^ XOR_CODE
  while (temp > 0n) {
    arr[bvIdx--] = CHARTS[Number(temp % 58n)]
    temp /= 58n
  }
  return swapString(swapString(arr.join(''), 3, 9), 4, 7)
}

export function safeAvidToBvid(oid: unknown): string {
  if (oid === undefined || oid === null) {
    return ''
  }
  const s = String(oid).trim()
  if (!/^\d{1,16}$/.test(s)) {
    return ''
  }
  try {
    const n = BigInt(s)
    if (n <= 0n || n > MAX_CODE) {
      return ''
    }
    return avid2bvid(n)
  } catch {
    return ''
  }
}

export function normalizeBvid(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null
  }
  const s = raw.trim()
  if (!s) {
    return null
  }
  const candidate = /^bv/i.test(s) ? `BV${s.slice(2)}` : s
  return BVID_PATTERN.test(candidate) ? candidate : null
}

// ==========================================
// Wbi 签名
// ==========================================
const mixinKeyEncTab = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29, 28,
  14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54,
  21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52,
]

function getMixinKey(orig: string) {
  return mixinKeyEncTab
    .map(n => orig[n])
    .join('')
    .slice(0, 32)
}

export function signWbiUrl(
  baseUrl: string,
  params: Record<string, string | number>,
  imgKey: string,
  subKey: string,
) {
  const mixinKey = getMixinKey(imgKey + subKey)
  const wts = Math.round(Date.now() / 1000)
  const signedParams: Record<string, string | number> = { ...params, wts }
  const keys = Object.keys(signedParams).sort()
  const queryParts = keys.map(key => {
    const val = String(signedParams[key]).replace(/[!'()*]/g, '')
    return `${encodeURIComponent(key)}=${encodeURIComponent(val)}`
  })
  const queryStr = queryParts.join('&')
  const wRid = md5(queryStr + mixinKey)
  return `${baseUrl}?${queryStr}&w_rid=${wRid}`
}
