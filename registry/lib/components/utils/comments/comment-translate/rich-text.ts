const REPLY_PREFIX_RE = /^(回复\s+@([^\s:：]+)\s*[:：]\s*)/
const EMOTE_SPLIT_RE = /(\[[^\[\]\s]{1,24}\])/g
const URL_OR_MENTION_RE = /(https?:\/\/[^\s<>"'\u3000]+)|(@[^\s:：@,，。！？!?\n]+)/g

export interface ReplyPrefixInfo {
  prefix: string
  name: string
  mid?: string
}

export type EmotesMap = Record<string, { url?: string; text?: string } | string>

const normalizeSafeUrl = (rawUrl?: string): string => {
  if (typeof rawUrl !== 'string') {
    return ''
  }
  const trimmed = rawUrl.trim()
  if (/^(https?:)?\/\//i.test(trimmed)) {
    return trimmed
  }
  return ''
}

export const extractReplyPrefix = (originalMessage: string): ReplyPrefixInfo | null => {
  if (!originalMessage) {
    return null
  }
  const m = originalMessage.match(REPLY_PREFIX_RE)
  if (!m) {
    return null
  }
  return { prefix: m[1], name: m[2] }
}

const appendPlainWithLinks = (
  container: DocumentFragment,
  text: string,
  atNameToMid: Record<string, string | number>,
) => {
  if (!text) {
    return
  }
  let lastIdx = 0
  URL_OR_MENTION_RE.lastIndex = 0
  let m: RegExpExecArray | null = URL_OR_MENTION_RE.exec(text)
  while (m !== null) {
    if (m.index > lastIdx) {
      container.appendChild(document.createTextNode(text.slice(lastIdx, m.index)))
    }
    const urlToken = m[1]
    const mentionToken = m[2]
    if (urlToken) {
      const safeHref = normalizeSafeUrl(urlToken)
      if (safeHref) {
        const a = document.createElement('a')
        a.className = 'bili-trans-link'
        a.href = safeHref
        a.target = '_blank'
        a.rel = 'noopener noreferrer'
        a.textContent = urlToken
        container.appendChild(a)
      } else {
        container.appendChild(document.createTextNode(urlToken))
      }
    } else if (mentionToken) {
      const uname = mentionToken.slice(1)
      const mid = atNameToMid[uname]
      if (mid && /^\d+$/.test(String(mid))) {
        const a = document.createElement('a')
        a.className = 'bili-trans-link'
        a.href = `//space.bilibili.com/${mid}`
        a.target = '_blank'
        a.rel = 'noopener noreferrer'
        a.textContent = mentionToken
        container.appendChild(a)
      } else {
        container.appendChild(document.createTextNode(mentionToken))
      }
    }
    lastIdx = URL_OR_MENTION_RE.lastIndex
    m = URL_OR_MENTION_RE.exec(text)
  }
  if (lastIdx < text.length) {
    container.appendChild(document.createTextNode(text.slice(lastIdx)))
  }
}

export const renderTranslatedContent = (opts: {
  translatedText: string
  originalMessage?: string
  emotesMap?: EmotesMap | null
  atNameToMid?: Record<string, string | number> | null
  replyPrefixInfo?: ReplyPrefixInfo | null
}): DocumentFragment => {
  const frag = document.createDocumentFragment()
  const {
    translatedText,
    originalMessage = '',
    emotesMap = null,
    atNameToMid = null,
    replyPrefixInfo = null,
  } = opts
  if (!translatedText) {
    return frag
  }

  const mergedAt: Record<string, string | number> = { ...(atNameToMid || {}) }
  if (replyPrefixInfo?.name && replyPrefixInfo?.mid) {
    mergedAt[replyPrefixInfo.name] = replyPrefixInfo.mid
  }

  const prefixFromOrig = extractReplyPrefix(originalMessage)
  const effectivePrefix = prefixFromOrig || replyPrefixInfo
  if (effectivePrefix && !/^回复\s+@/.test(translatedText)) {
    const colonMatch = effectivePrefix.prefix.match(/\s*[:：]\s*$/)
    const sep = colonMatch ? colonMatch[0] : ' :'
    if (effectivePrefix.name) {
      frag.appendChild(document.createTextNode('回复 '))
      appendPlainWithLinks(frag, `@${effectivePrefix.name}`, mergedAt)
      frag.appendChild(document.createTextNode(sep))
    } else {
      frag.appendChild(document.createTextNode(effectivePrefix.prefix))
    }
  }

  const parts = translatedText.split(EMOTE_SPLIT_RE)
  for (const part of parts) {
    if (!part) {
      continue
    }
    const emoteEntry =
      emotesMap && Object.prototype.hasOwnProperty.call(emotesMap, part) ? emotesMap[part] : null
    const rawUrl = typeof emoteEntry === 'string' ? emoteEntry : emoteEntry?.url
    const safeSrc = normalizeSafeUrl(rawUrl)
    if (safeSrc) {
      const img = document.createElement('img')
      img.className = 'bili-trans-emote'
      img.src = safeSrc
      img.alt = part
      img.loading = 'lazy'
      frag.appendChild(img)
    } else {
      appendPlainWithLinks(frag, part, mergedAt)
    }
  }

  return frag
}
