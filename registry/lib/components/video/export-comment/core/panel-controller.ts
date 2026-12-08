export interface PanelTargetPayload {
  type?: number
  oid?: string
  bvid?: string
  display?: string
  title?: string
  sourceEl?: Element | null
}

type ExportCommentPanelInstance = Vue & {
  open: boolean
  triggerElement: HTMLElement | null
  openForTarget?: (target: PanelTargetPayload) => void
}

let panelInstance: ExportCommentPanelInstance | null = null
let panelCreatePromise: Promise<ExportCommentPanelInstance> | null = null
let currentExporting = false
const exportingListeners = new Set<(active: boolean) => void>()

export async function ensurePanel(triggerElement: any = null): Promise<ExportCommentPanelInstance> {
  if (panelInstance) {
    if (triggerElement !== null && typeof (panelInstance as any).setTriggerElement === 'function') {
      ;(panelInstance as any).setTriggerElement(triggerElement)
    }
    return panelInstance
  }
  if (!panelCreatePromise) {
    panelCreatePromise = (async () => {
      const ExportComment = (await import('../components/ExportComment.vue')).default
      const instance = new ExportComment({
        propsData: { triggerElement },
      }).$mount() as ExportCommentPanelInstance
      document.body.insertAdjacentElement('beforeend', instance.$el)
      panelInstance = instance
      return instance
    })()
  }
  try {
    const instance = await panelCreatePromise
    if (triggerElement !== null) {
      if (typeof (instance as any).setTriggerElement === 'function') {
        ;(instance as any).setTriggerElement(triggerElement)
      }
    }
    return instance
  } finally {
    panelCreatePromise = null
  }
}

export async function openExportPanel(target?: PanelTargetPayload, triggerElement: any = null) {
  const panel = await ensurePanel(triggerElement)
  if (target && typeof panel.openForTarget === 'function') {
    panel.openForTarget(target)
  } else {
    panel.open = true
  }
}

export async function toggleExportPanel(triggerElement: any = null) {
  const panel = await ensurePanel(triggerElement)
  panel.open = !panel.open
}

export function closeExportPanel() {
  if (panelInstance) {
    panelInstance.open = false
  }
}

export function getExportingState(): boolean {
  return currentExporting
}

export function notifyExporting(active: boolean) {
  currentExporting = Boolean(active)
  exportingListeners.forEach(listener => {
    try {
      listener(currentExporting)
    } catch {
      // 忽略单个入口同步异常
    }
  })
}

export function subscribeExporting(listener: (active: boolean) => void): () => void {
  exportingListeners.add(listener)
  return () => {
    exportingListeners.delete(listener)
  }
}
