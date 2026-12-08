import {
  CommentArea,
  CommentItem,
  CommentReplyItem,
  commentAreaManager,
  forEachCommentItem,
} from '@/components/utils/comment-apis'
import { getComponentSettings } from '@/core/settings'
import { ShadowRootEvents } from '@/core/shadow-root'
import { select } from '@/core/spin-query'
import { translateReply, TranslationResult } from './api'
import { createLoadingIcon, createOriginalIcon, createTranslateIcon } from './icons'
import { DisplayMode, Options, TargetLocale, targetLocaleToCode } from './options'
import {
  EmotesMap,
  extractReplyPrefix,
  renderTranslatedContent,
  ReplyPrefixInfo,
} from './rich-text'

const BTN_WRAP_ATTR = 'data-bili-trans-btn-wrap'
const CONTENT_ATTR = 'data-bili-trans-content'

interface RendererContext {
  rpid: string
  type: string
  oid: string
  message: string
  emotes: EmotesMap | null
  atNameToMid: Record<string, string | number> | null
  domEmotes: EmotesMap
  replyPrefixInfo: ReplyPrefixInfo | null
  rendererEl: HTMLElement
}

const extractMidFromHref = (href: string): string => {
  const m = href.match(/space\.bilibili\.com\/(\d+)/)
  return m ? m[1] : ''
}

const getAreaSubject = (area: CommentArea | undefined): { type: string; oid: string } => {
  const params = area?.element?.getAttribute('data-params') || ''
  const parts = params.split(',').map(s => s.trim())
  if (parts.length >= 2 && /^\d+$/.test(parts[0]) && /^\d+$/.test(parts[1])) {
    return { type: parts[0], oid: parts[1] }
  }
  return { type: '', oid: '' }
}

const extractDomEmotesAndPrefix = (
  richTextEl: Element | null,
): { domEmotes: EmotesMap; replyPrefixInfo: ReplyPrefixInfo | null } => {
  const domEmotes: EmotesMap = {}
  let replyPrefixInfo: ReplyPrefixInfo | null = null
  const sr = richTextEl?.shadowRoot
  if (!sr) {
    return { domEmotes, replyPrefixInfo }
  }

  const imgs = sr.querySelectorAll('img[alt]')
  for (const img of imgs) {
    const alt = img.getAttribute('alt')
    const src = img.getAttribute('src')
    if (alt && src) {
      domEmotes[alt] = { url: src, text: alt }
    }
  }

  const contents = sr.querySelector('#contents') || sr
  const fullText = contents.textContent || ''
  const prefixObj = extractReplyPrefix(fullText)
  if (prefixObj) {
    const firstLink = contents.querySelector('a[href*="space.bilibili.com/"]')
    const mid = firstLink ? extractMidFromHref(firstLink.getAttribute('href') || '') : ''
    replyPrefixInfo = { ...prefixObj, mid }
  }

  return { domEmotes, replyPrefixInfo }
}

export class CommentTranslateController {
  private active = false
  private listenerRegistered = false
  private readonly shownTranslations = new Map<string, TranslationResult>()
  private readonly inFlightKeys = new Set<string>()
  private readonly autoAttemptedKeys = new Set<string>()
  private readonly userCollapsedKeys = new Set<string>()
  private readonly boundRpidMap = new WeakMap<HTMLElement, string>()
  private readonly btnContextMap = new WeakMap<HTMLElement, RendererContext>()
  private readonly tipTimerMap = new WeakMap<HTMLElement, number>()
  private readonly listenedComments = new WeakSet<CommentItem>()
  private readonly trackedThreads = new Set<CommentItem>()

  start() {
    this.active = true
    if (!this.listenerRegistered) {
      this.listenerRegistered = true
      forEachCommentItem({
        added: comment => {
          this.trackedThreads.add(comment)
          if (this.active) {
            this.attachThread(comment)
          }
        },
        removed: comment => {
          this.trackedThreads.delete(comment)
        },
      })
    }
    this.refresh()
  }

  stop() {
    this.active = false
    for (const comment of this.trackedThreads) {
      this.cleanupThread(comment)
    }
  }

  refresh() {
    if (!this.active) {
      return
    }
    commentAreaManager.commentAreas.forEach(area => {
      area.items.forEach(comment => {
        this.trackedThreads.add(comment)
        this.attachThread(comment)
      })
    })
    for (const comment of this.trackedThreads) {
      this.attachThread(comment)
    }
  }

  private getOptions(): Options {
    const settings = getComponentSettings<Options>('commentTranslate')
    return {
      onlyTranslatable: settings?.options?.onlyTranslatable ?? true,
      autoTranslate: settings?.options?.autoTranslate ?? false,
      displayMode: settings?.options?.displayMode ?? DisplayMode.Replace,
      targetLocale: settings?.options?.targetLocale ?? TargetLocale.ZhCn,
    }
  }

  private setButtonAppearance(btn: HTMLButtonElement, mode: 'idle' | 'loading' | 'translated') {
    if (btn.dataset.biliTransState === mode && btn.firstChild) {
      return
    }
    while (btn.firstChild) {
      btn.removeChild(btn.firstChild)
    }
    btn.classList.remove('is-translated', 'is-loading')
    if (mode === 'loading') {
      btn.classList.add('is-loading')
      btn.appendChild(createLoadingIcon(14))
      btn.title = '翻译中...'
      btn.setAttribute('aria-label', '翻译中')
      btn.dataset.biliTransState = 'loading'
    } else if (mode === 'translated') {
      btn.classList.add('is-translated')
      btn.appendChild(createOriginalIcon(16))
      btn.title = '查看原文'
      btn.setAttribute('aria-label', '查看原文')
      btn.dataset.biliTransState = 'translated'
    } else {
      btn.appendChild(createTranslateIcon(16))
      btn.title = '翻译评论'
      btn.setAttribute('aria-label', '翻译评论')
      btn.dataset.biliTransState = 'idle'
    }
  }

  private showTip(wrap: HTMLElement, text: string) {
    let tip = wrap.querySelector('.bili-trans-tip') as HTMLElement | null
    if (!tip) {
      tip = document.createElement('span')
      tip.className = 'bili-trans-tip'
      wrap.appendChild(tip)
    }
    tip.textContent = text
    const prevTimer = this.tipTimerMap.get(tip)
    if (prevTimer !== undefined) {
      window.clearTimeout(prevTimer)
    }
    const timer = window.setTimeout(() => {
      if (tip && tip.parentNode) {
        tip.remove()
      }
    }, 2600)
    this.tipTimerMap.set(tip, timer)
  }

  private clearTip(wrap: HTMLElement | null) {
    const tip = wrap?.querySelector('.bili-trans-tip') as HTMLElement | null
    if (tip) {
      const prevTimer = this.tipTimerMap.get(tip)
      if (prevTimer !== undefined) {
        window.clearTimeout(prevTimer)
      }
      tip.remove()
    }
  }

  private restoreShadowContent(rendererEl: HTMLElement) {
    const sr = rendererEl.shadowRoot
    if (!sr) {
      return
    }
    const richText = sr.querySelector('bili-rich-text')
    if (richText && richText.classList.contains('bili-trans-hidden-rt')) {
      richText.classList.remove('bili-trans-hidden-rt')
    }
    const existing = sr.querySelector(`[${CONTENT_ATTR}]`)
    if (existing) {
      existing.remove()
    }
  }

  private applyTranslationToShadowContent(
    rendererEl: HTMLElement,
    translation: TranslationResult,
    ctx: RendererContext,
    displayMode: DisplayMode,
    localeCode: string,
  ) {
    const sr = rendererEl.shadowRoot
    if (!sr) {
      return
    }
    const richText = sr.querySelector('bili-rich-text')
    if (!richText || !richText.parentNode) {
      return
    }

    const isBilingual = displayMode === DisplayMode.Bilingual
    const wantHidden = !isBilingual
    const renderKey = `${localeCode}|${displayMode}|${translation.translatedText}`
    const existing = sr.querySelector(`[${CONTENT_ATTR}]`) as HTMLElement | null
    if (
      existing &&
      existing.dataset.biliTransKey === renderKey &&
      richText.classList.contains('bili-trans-hidden-rt') === wantHidden
    ) {
      return
    }

    if (existing) {
      existing.remove()
    }

    if (isBilingual) {
      richText.classList.remove('bili-trans-hidden-rt')
    } else {
      richText.classList.add('bili-trans-hidden-rt')
    }

    const container = document.createElement(isBilingual ? 'div' : 'span')
    container.setAttribute(CONTENT_ATTR, '1')
    container.dataset.biliTransKey = renderKey
    container.className = isBilingual
      ? 'bili-trans-content bili-trans-content--bilingual'
      : 'bili-trans-content'

    if (isBilingual) {
      const tag = document.createElement('span')
      tag.className = 'bili-trans-bilingual-tag'
      tag.textContent = '译文'
      container.appendChild(tag)
    }

    const mergedEmotes: EmotesMap = { ...ctx.domEmotes, ...(ctx.emotes || {}) }
    const frag = renderTranslatedContent({
      translatedText: translation.translatedText,
      originalMessage: ctx.message || translation.originalText || '',
      emotesMap: mergedEmotes,
      atNameToMid: ctx.atNameToMid,
      replyPrefixInfo: ctx.replyPrefixInfo,
    })
    container.appendChild(frag)
    richText.insertAdjacentElement('afterend', container)
  }

  private async triggerTranslate(ctx: RendererContext, wrap: HTMLElement, btn: HTMLButtonElement) {
    if (!this.active) {
      return
    }
    const opts = this.getOptions()
    const localeCode = targetLocaleToCode(opts.targetLocale)
    const stateKey = `${localeCode}:${ctx.rpid}`

    if (this.shownTranslations.has(stateKey)) {
      this.shownTranslations.delete(stateKey)
      this.userCollapsedKeys.add(stateKey)
      this.restoreShadowContent(ctx.rendererEl)
      this.setButtonAppearance(btn, 'idle')
      return
    }

    if (this.inFlightKeys.has(stateKey)) {
      return
    }
    this.inFlightKeys.add(stateKey)
    this.userCollapsedKeys.delete(stateKey)
    this.clearTip(wrap)
    this.setButtonAppearance(btn, 'loading')

    try {
      const res = await translateReply({
        type: ctx.type,
        oid: ctx.oid,
        rpid: ctx.rpid,
        targetLocale: localeCode,
      })
      if (!this.active || this.boundRpidMap.get(ctx.rendererEl) !== ctx.rpid) {
        return
      }
      if (res.status === 'ok' && res.translatedText) {
        this.shownTranslations.set(stateKey, res)
        const latestOpts = this.getOptions()
        this.applyTranslationToShadowContent(
          ctx.rendererEl,
          res,
          ctx,
          latestOpts.displayMode,
          localeCode,
        )
        this.setButtonAppearance(btn, 'translated')
      } else if (res.status === 'empty') {
        this.setButtonAppearance(btn, 'idle')
        this.showTip(wrap, '暂不支持翻译')
      } else {
        this.setButtonAppearance(btn, 'idle')
        this.showTip(wrap, '翻译失败')
      }
    } finally {
      this.inFlightKeys.delete(stateKey)
    }
  }

  private ensureShadowActionButton(
    actionsRoot: ShadowRoot,
    context: RendererContext,
  ): { wrap: HTMLElement; btn: HTMLButtonElement } {
    let wrap = actionsRoot.querySelector(`[${BTN_WRAP_ATTR}]`) as HTMLElement | null
    let btn = wrap?.querySelector('.bili-trans-btn') as HTMLButtonElement | null

    if (!wrap || !btn) {
      wrap = document.createElement('div')
      wrap.setAttribute(BTN_WRAP_ATTR, '1')
      wrap.className = 'bili-trans-btn-wrap'

      btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'bili-trans-btn'
      const currentWrap = wrap
      const currentBtn = btn
      btn.addEventListener('click', e => {
        e.preventDefault()
        e.stopPropagation()
        const ctx = this.btnContextMap.get(currentWrap)
        if (!ctx) {
          return
        }
        this.triggerTranslate(ctx, currentWrap, currentBtn)
      })

      wrap.appendChild(btn)

      const replyDiv = actionsRoot.querySelector('#reply')
      const moreDiv = actionsRoot.querySelector('#more')
      if (replyDiv) {
        replyDiv.insertAdjacentElement('afterend', wrap)
      } else if (moreDiv) {
        moreDiv.insertAdjacentElement('beforebegin', wrap)
      } else {
        actionsRoot.appendChild(wrap)
      }
    }

    this.btnContextMap.set(wrap, context)
    return { wrap, btn }
  }

  private removeShadowActionButton(actionsRoot: ShadowRoot | null | undefined) {
    const wrap = actionsRoot?.querySelector(`[${BTN_WRAP_ATTR}]`)
    if (wrap) {
      wrap.remove()
    }
  }

  private async processRenderer(rendererEl: HTMLElement, item: CommentReplyItem) {
    if (!this.active) {
      return
    }
    const actionsRoot = await select(
      () =>
        rendererEl.shadowRoot?.querySelector('bili-comment-action-buttons-renderer')?.shadowRoot ||
        null,
    )
    if (!actionsRoot || !this.active) {
      return
    }

    const props = item.frameworkSpecificProps
    const hostSubj = getAreaSubject(item.parent)
    const rpid = props?.rpid_str || (props?.rpid ? String(props.rpid) : item.id || '')
    const oid = props?.oid_str || (props?.oid ? String(props.oid) : '') || hostSubj.oid
    const type =
      props?.type !== undefined && props?.type !== null ? String(props.type) : hostSubj.type
    const translationSwitch = Number(props?.reply_control?.translation_switch || 0)

    if (!rpid || !oid || !type) {
      return
    }

    const richTextEl = rendererEl.shadowRoot?.querySelector('bili-rich-text') || null
    const { domEmotes, replyPrefixInfo } = extractDomEmotesAndPrefix(richTextEl)
    const message =
      typeof props?.content?.message === 'string' ? props.content.message : item.content || ''
    const emotes = (props?.content?.emote as EmotesMap | undefined) || null
    const atNameToMid =
      (props?.content?.at_name_to_mid as Record<string, string | number> | undefined) || null

    const opts = this.getOptions()
    const localeCode = targetLocaleToCode(opts.targetLocale)
    const stateKey = `${localeCode}:${rpid}`

    const prevBound = this.boundRpidMap.get(rendererEl)
    if (prevBound && prevBound !== rpid) {
      this.restoreShadowContent(rendererEl)
      this.clearTip(actionsRoot.querySelector(`[${BTN_WRAP_ATTR}]`))
    }
    this.boundRpidMap.set(rendererEl, rpid)

    const isOfficialTranslatable = translationSwitch === 2 || translationSwitch === 3
    const shouldShowButton =
      !opts.onlyTranslatable || isOfficialTranslatable || this.shownTranslations.has(stateKey)

    if (!shouldShowButton) {
      this.removeShadowActionButton(actionsRoot)
      this.restoreShadowContent(rendererEl)
      return
    }

    const ctx: RendererContext = {
      rpid,
      type,
      oid,
      message,
      emotes,
      atNameToMid,
      domEmotes,
      replyPrefixInfo,
      rendererEl,
    }
    const { wrap, btn } = this.ensureShadowActionButton(actionsRoot, ctx)

    if (this.inFlightKeys.has(stateKey)) {
      this.setButtonAppearance(btn, 'loading')
      return
    }

    const shownTranslation = this.shownTranslations.get(stateKey)
    if (shownTranslation) {
      this.applyTranslationToShadowContent(
        rendererEl,
        shownTranslation,
        ctx,
        opts.displayMode,
        localeCode,
      )
      this.setButtonAppearance(btn, 'translated')
      return
    }

    this.restoreShadowContent(rendererEl)
    this.setButtonAppearance(btn, 'idle')

    if (
      opts.autoTranslate &&
      translationSwitch === 2 &&
      !this.autoAttemptedKeys.has(stateKey) &&
      !this.userCollapsedKeys.has(stateKey)
    ) {
      this.autoAttemptedKeys.add(stateKey)
      this.triggerTranslate(ctx, wrap, btn)
    }
  }

  private async attachThread(comment: CommentItem) {
    if (!this.active) {
      return
    }
    if (!this.listenedComments.has(comment)) {
      this.listenedComments.add(comment)
      comment.addEventListener('repliesUpdate', e => {
        if (!this.active) {
          return
        }
        e.detail.forEach(reply => {
          this.processRenderer(reply.element, reply)
        })
      })
      comment.shadowDomEntry?.addEventListener(ShadowRootEvents.Updated, () => {
        if (this.active) {
          this.attachThread(comment)
        }
      })
    }

    const topRenderer = await select(
      () =>
        comment.element.shadowRoot?.querySelector('bili-comment-renderer') as HTMLElement | null,
    )
    if (topRenderer && this.active) {
      this.processRenderer(topRenderer, comment)
    }

    if (this.active) {
      comment.replies.forEach(reply => {
        this.processRenderer(reply.element, reply)
      })
    }
  }

  private cleanupRenderer(rendererEl: HTMLElement | null | undefined) {
    if (!rendererEl) {
      return
    }
    const actionsRoot = rendererEl.shadowRoot?.querySelector(
      'bili-comment-action-buttons-renderer',
    )?.shadowRoot
    this.removeShadowActionButton(actionsRoot)
    this.restoreShadowContent(rendererEl)
    this.boundRpidMap.delete(rendererEl)
  }

  private cleanupThread(comment: CommentItem) {
    const topRenderer = comment.element.shadowRoot?.querySelector(
      'bili-comment-renderer',
    ) as HTMLElement | null
    this.cleanupRenderer(topRenderer)
    comment.replies.forEach(reply => {
      this.cleanupRenderer(reply.element)
    })
  }
}
