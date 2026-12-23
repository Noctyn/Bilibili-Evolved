/* eslint-disable no-bitwise */

export interface PbField {
  fieldNo: number
  wireType: number
  value: bigint | Uint8Array
}

export function pbVarint(n: number | bigint): Uint8Array {
  let v = BigInt(n)
  const out: number[] = []
  do {
    const b = Number(v & 0x7fn)
    v >>= 7n
    out.push(v > 0n ? b | 0x80 : b)
  } while (v > 0n)
  return new Uint8Array(out)
}

export function pbConcat(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((acc, p) => acc + p.length, 0)
  const out = new Uint8Array(total)
  let off = 0
  for (const p of parts) {
    out.set(p, off)
    off += p.length
  }
  return out
}

export function pbBytes(fieldNo: number, bytes: Uint8Array): Uint8Array {
  return pbConcat(pbVarint((fieldNo << 3) | 2), pbVarint(bytes.length), bytes)
}

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

export function pbStr(fieldNo: number, str: string): Uint8Array {
  return pbBytes(fieldNo, textEncoder.encode(str))
}

export function pbInt(fieldNo: number, val: number | bigint): Uint8Array {
  return pbConcat(pbVarint((fieldNo << 3) | 0), pbVarint(val))
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i])
  }
  return btoa(bin)
}

export function grpcFrame(payload: Uint8Array): Uint8Array {
  const framed = new Uint8Array(5 + payload.length)
  framed[0] = 0
  new DataView(framed.buffer).setUint32(1, payload.length, false)
  framed.set(payload, 5)
  return framed
}

function readVarint(buf: Uint8Array, offset: number): [bigint, number] {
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

export function pbDecodeFields(buf: Uint8Array): PbField[] {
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
      fields.push({ fieldNo, wireType, value: buf.subarray(i, i + 8) })
      i += 8
    } else if (wireType === 2) {
      const [len, n] = readVarint(buf, i)
      const end = n + Number(len)
      fields.push({ fieldNo, wireType, value: buf.subarray(n, end) })
      i = end
    } else if (wireType === 5) {
      fields.push({ fieldNo, wireType, value: buf.subarray(i, i + 4) })
      i += 4
    } else {
      break
    }
  }
  return fields
}

export function extractDynDetailLocationFromGrpc(rawBuffer: ArrayBuffer | Uint8Array): string {
  const raw = rawBuffer instanceof Uint8Array ? rawBuffer : new Uint8Array(rawBuffer)
  if (raw.length < 5) {
    return ''
  }
  const compressed = raw[0]
  const msgLen = new DataView(raw.buffer, raw.byteOffset, raw.byteLength).getUint32(1, false)
  if (compressed !== 0 || 5 + msgLen > raw.length) {
    return ''
  }
  const msg = raw.subarray(5, 5 + msgLen)
  const replyFields = pbDecodeFields(msg)
  const itemField = replyFields.find(f => f.fieldNo === 1 && f.wireType === 2)
  if (!itemField || !(itemField.value instanceof Uint8Array)) {
    return ''
  }
  const itemFields = pbDecodeFields(itemField.value)
  for (const modField of itemFields) {
    if (
      modField.fieldNo !== 3 ||
      modField.wireType !== 2 ||
      !(modField.value instanceof Uint8Array)
    ) {
      continue
    }
    const modFields = pbDecodeFields(modField.value)
    const authorField = modFields.find(f => f.fieldNo === 2 && f.wireType === 2)
    if (!authorField || !(authorField.value instanceof Uint8Array)) {
      continue
    }
    const authorFields = pbDecodeFields(authorField.value)
    const locField = authorFields.find(f => f.fieldNo === 14 && f.wireType === 2)
    if (locField && locField.value instanceof Uint8Array) {
      return textDecoder.decode(locField.value)
    }
  }
  return ''
}
