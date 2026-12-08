/* eslint-disable no-bitwise */

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

export interface PbField {
  fieldNo: number
  wireType: number
  value: bigint | Uint8Array
}

export interface TranslatedReplyEntry {
  rpid: string
  originalText: string
  translatedText: string
  translationSwitch: number
}

export const pbVarint = (n: number | bigint): Uint8Array => {
  let v = BigInt(n)
  const out: number[] = []
  let hasMore = true
  while (hasMore) {
    const b = Number(v & 0x7fn)
    v >>= 7n
    if (v > 0n) {
      out.push(b | 0x80)
    } else {
      out.push(b)
      hasMore = false
    }
  }
  return new Uint8Array(out)
}

export const pbConcat = (...parts: Uint8Array[]): Uint8Array => {
  const total = parts.reduce((acc, p) => acc + p.length, 0)
  const out = new Uint8Array(total)
  let off = 0
  for (const p of parts) {
    out.set(p, off)
    off += p.length
  }
  return out
}

export const pbBytes = (fieldNo: number, bytes: Uint8Array): Uint8Array =>
  pbConcat(pbVarint((fieldNo << 3) | 2), pbVarint(bytes.length), bytes)

export const pbStr = (fieldNo: number, str: string): Uint8Array =>
  pbBytes(fieldNo, textEncoder.encode(str))

export const pbInt = (fieldNo: number, val: number | bigint): Uint8Array =>
  pbConcat(pbVarint((fieldNo << 3) | 0), pbVarint(val))

export const bytesToBase64 = (bytes: Uint8Array): string => {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i])
  }
  return btoa(bin)
}

export const grpcFrame = (payload: Uint8Array): Uint8Array => {
  const framed = new Uint8Array(5 + payload.length)
  framed[0] = 0
  new DataView(framed.buffer).setUint32(1, payload.length, false)
  framed.set(payload, 5)
  return framed
}

const readVarint = (buf: Uint8Array, offset: number): [bigint, number] => {
  let res = 0n
  let shift = 0n
  let i = offset
  while (i < buf.length) {
    const b = buf[i++]
    res |= BigInt(b & 0x7f) << shift
    if ((b & 0x80) === 0) {
      return [res, i]
    }
    shift += 7n
  }
  throw new Error('Truncated varint')
}

export const pbDecodeFields = (buf: Uint8Array): PbField[] => {
  const fields: PbField[] = []
  let i = 0
  while (i < buf.length) {
    const [tag, nextI] = readVarint(buf, i)
    i = nextI
    const fieldNo = Number(tag >> 3n)
    const wireType = Number(tag & 7n)
    if (wireType === 0) {
      const [val, n] = readVarint(buf, i)
      fields.push({ fieldNo, wireType, value: val })
      i = n
    } else if (wireType === 1) {
      if (i + 8 > buf.length) {
        break
      }
      fields.push({ fieldNo, wireType, value: buf.subarray(i, i + 8) })
      i += 8
    } else if (wireType === 2) {
      const [len, n] = readVarint(buf, i)
      const end = n + Number(len)
      if (end > buf.length) {
        break
      }
      fields.push({ fieldNo, wireType, value: buf.subarray(n, end) })
      i = end
    } else if (wireType === 5) {
      if (i + 4 > buf.length) {
        break
      }
      fields.push({ fieldNo, wireType, value: buf.subarray(i, i + 4) })
      i += 4
    } else {
      break
    }
  }
  return fields
}

export const unwrapGrpcPayload = async (
  rawBuffer: ArrayBuffer | Uint8Array | null | undefined,
): Promise<Uint8Array | null> => {
  if (!rawBuffer) {
    return null
  }
  const raw = rawBuffer instanceof Uint8Array ? rawBuffer : new Uint8Array(rawBuffer)
  if (raw.length < 5) {
    return null
  }
  const compressed = raw[0]
  const msgLen = new DataView(raw.buffer, raw.byteOffset, raw.byteLength).getUint32(1, false)
  if (5 + msgLen > raw.length) {
    return null
  }
  const payload = raw.subarray(5, 5 + msgLen)
  if (compressed === 0) {
    return payload
  }
  if (compressed === 1 && typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('gzip')
    const blobStream = new Blob([payload.slice().buffer]).stream() as unknown as {
      pipeThrough: (transform: DecompressionStream) => BodyInit
    }
    const stream = blobStream.pipeThrough(ds)
    const ab = await new Response(stream).arrayBuffer()
    return new Uint8Array(ab)
  }
  return null
}

export const encodeTranslateReplyReq = (params: {
  type: string | number | bigint
  oid: string | number | bigint
  rpids: Array<string | number | bigint>
}): Uint8Array => {
  const packedRpids = pbConcat(...params.rpids.map(id => pbVarint(BigInt(id))))
  return pbConcat(
    pbInt(1, BigInt(params.type)),
    pbInt(2, BigInt(params.oid)),
    pbBytes(3, packedRpids),
  )
}

export const decodeTranslateReplyResp = (
  msgBytes: Uint8Array,
): Map<string, TranslatedReplyEntry> => {
  const result = new Map<string, TranslatedReplyEntry>()
  if (!msgBytes || msgBytes.length === 0) {
    return result
  }

  const topFields = pbDecodeFields(msgBytes)
  for (const tf of topFields) {
    if (tf.fieldNo !== 1 || tf.wireType !== 2 || !(tf.value instanceof Uint8Array)) {
      continue
    }
    const entryFields = pbDecodeFields(tf.value)
    const keyField = entryFields.find(f => f.fieldNo === 1 && f.wireType === 0)
    const valField = entryFields.find(f => f.fieldNo === 2 && f.wireType === 2)
    if (!keyField || !valField || !(valField.value instanceof Uint8Array)) {
      continue
    }

    const rpid = BigInt.asUintN(64, keyField.value as bigint).toString()
    const replyFields = pbDecodeFields(valField.value)

    let originalText = ''
    let translatedText = ''
    let translationSwitch = 0

    for (const rf of replyFields) {
      if (!(rf.value instanceof Uint8Array)) {
        continue
      }
      if (rf.fieldNo === 12 && rf.wireType === 2) {
        const cf = pbDecodeFields(rf.value)
        const msgF = cf.find(f => f.fieldNo === 1 && f.wireType === 2)
        if (msgF && msgF.value instanceof Uint8Array) {
          originalText = textDecoder.decode(msgF.value)
        }
      } else if (rf.fieldNo === 17 && rf.wireType === 2) {
        const cf = pbDecodeFields(rf.value)
        const msgF = cf.find(f => f.fieldNo === 1 && f.wireType === 2)
        if (msgF && msgF.value instanceof Uint8Array) {
          translatedText = textDecoder.decode(msgF.value)
        }
      } else if (rf.fieldNo === 14 && rf.wireType === 2) {
        const rcf = pbDecodeFields(rf.value)
        const tsF = rcf.find(f => f.fieldNo === 37 && f.wireType === 0)
        if (tsF && typeof tsF.value === 'bigint') {
          translationSwitch = Number(tsF.value)
        }
      }
    }

    result.set(rpid, {
      rpid,
      originalText,
      translatedText,
      translationSwitch,
    })
  }

  return result
}
