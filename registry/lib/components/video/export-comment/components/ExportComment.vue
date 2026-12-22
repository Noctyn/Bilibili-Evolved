<template>
  <VPopup v-model="open" fixed class="export-comment-popup" :trigger-element="activeTriggerElement">
    <div class="export-comment-panel">
      <div class="export-comment-panel-header">
        <div class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 28 28" width="22" height="22">
            <path
              fill="currentColor"
              fill-rule="evenodd"
              clip-rule="evenodd"
              d="M7.75 4.5H20.25A4.75 4.75 0 0 1 25 9.25V14.25A4.75 4.75 0 0 1 20.25 19H10.4L5.35 23.55C4.72 24.12 3.75 23.67 3.75 22.82V9.25A4.75 4.75 0 0 1 7.75 4.5ZM13.1 8.5h1.8v4.4l2.5-2.5 1.3 1.3-4.7 4.7-4.7-4.7 1.3-1.3 2.5 2.5V8.5Z"
            />
          </svg>
        </div>
        <div class="title-area">
          <span class="title">评论区导出</span>
          <span class="subtitle">全站评论区抓取 · UP 主批量导出</span>
        </div>
        <button type="button" class="close-btn" title="关闭面板 (Esc)" @click="open = false">
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            stroke-width="2.4"
            stroke-linecap="round"
          >
            <line x1="6" y1="6" x2="18" y2="18" />
            <line x1="18" y1="6" x2="6" y2="18" />
          </svg>
        </button>
      </div>

      <!-- Tabs -->
      <div v-show="!exporting && !showDashboard" class="tab-selectors" role="tablist">
        <div
          class="tab-selector"
          role="tab"
          :aria-selected="tab === 'video'"
          :class="{ active: tab === 'video' }"
          @click="switchTab('video')"
        >
          评论导出
        </div>
        <div
          class="tab-selector"
          role="tab"
          :aria-selected="tab === 'up'"
          :class="{ active: tab === 'up' }"
          @click="switchTab('up')"
        >
          UP主批量
        </div>
      </div>

      <!-- 全站评论导出表单 -->
      <div v-show="tab === 'video' && !exporting && !showDashboard" class="tab-content">
        <div class="form-group">
          <div class="label-row">
            <div class="label-group">
              <label for="be-ec-target">评论区链接 / ID</label>
              <span v-if="targetTypePill" class="target-pill">{{ targetTypePill }}</span>
            </div>
            <button
              v-if="showFillTarget"
              type="button"
              class="quick-fill-btn"
              @click="fillCurrentTarget()"
            >
              填入当前页面
            </button>
          </div>
          <div class="input-wrap has-clear">
            <input
              id="be-ec-target"
              v-model="videoBvid"
              type="text"
              placeholder="BV / 动态 / 专栏 / 番剧 / 课程 / 漫画链接，或 type:oid"
              @input="onTargetInput()"
              @keyup.enter="startVideoExport()"
            />
            <button
              v-show="videoBvid.trim().length > 0"
              type="button"
              class="input-clear-btn"
              title="清空"
              aria-label="清空输入"
              @click="clearTargetInput()"
            >
              <svg
                viewBox="0 0 24 24"
                width="14"
                height="14"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
              >
                <line x1="6" y1="6" x2="18" y2="18" />
                <line x1="18" y1="6" x2="6" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        <div class="form-group">
          <div class="label-row">
            <label>排序方式</label>
            <span class="hint">全量抓取建议选时间优先</span>
          </div>
          <div class="segmented-control">
            <label v-for="opt in videoOrderOptions" :key="opt.value" class="segmented-item">
              <input v-model="videoOrder" type="radio" name="video-order" :value="opt.value" />
              <span>{{ opt.label }}</span>
            </label>
          </div>
        </div>

        <div class="switch-card">
          <label class="switch-label">
            <div class="switch-text">
              <span class="switch-title">包含楼中楼子评论</span>
              <span class="switch-desc">同时抓取每条主评论下的二级回复</span>
            </div>
            <input v-model="videoSubcomments" type="checkbox" />
            <span class="switch-track" aria-hidden="true"></span>
          </label>
        </div>

        <div class="switch-card">
          <label class="switch-label">
            <div class="switch-text">
              <span class="switch-title">随机延迟（防风控）</span>
              <span class="switch-desc">在请求间隔基础上加入 ±30% 随机抖动</span>
            </div>
            <input v-model="videoRandomDelay" type="checkbox" />
            <span class="switch-track" aria-hidden="true"></span>
          </label>
        </div>

        <div class="form-row">
          <div class="form-group half">
            <label for="be-ec-video-limit">主评论限制</label>
            <div class="input-wrap has-unit">
              <input
                id="be-ec-video-limit"
                v-model.number="videoLimit"
                type="number"
                placeholder="不限"
                min="1"
              />
              <span class="input-unit">条</span>
            </div>
          </div>
          <div class="form-group half">
            <div class="label-row">
              <label for="be-ec-video-delay">请求间隔</label>
              <span class="hint">建议 ≥500</span>
            </div>
            <div class="input-wrap has-unit">
              <input id="be-ec-video-delay" v-model.number="videoDelay" type="number" min="100" />
              <span class="input-unit">ms</span>
            </div>
          </div>
        </div>

        <button class="action-btn primary-btn" :disabled="exporting" @click="startVideoExport()">
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span>开始导出</span>
        </button>
      </div>

      <!-- UP主批量导出表单 -->
      <div v-show="tab === 'up' && !exporting && !showDashboard" class="tab-content">
        <div class="form-group">
          <div class="label-row">
            <label for="be-ec-up-mid">UP主 Mid / 主页链接</label>
            <button
              v-if="showFillMid"
              type="button"
              class="quick-fill-btn"
              @click="fillCurrentMid()"
            >
              填入当前 UP 主
            </button>
          </div>
          <div class="input-wrap has-clear">
            <input
              id="be-ec-up-mid"
              v-model="upMid"
              type="text"
              placeholder="例如: 123344555 或主页链接"
              @input="upMidTouched = true"
              @keyup.enter="startUpExport()"
            />
            <button
              v-show="upMid.trim().length > 0"
              type="button"
              class="input-clear-btn"
              title="清空"
              aria-label="清空输入"
              @click="clearMidInput()"
            >
              <svg
                viewBox="0 0 24 24"
                width="14"
                height="14"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
              >
                <line x1="6" y1="6" x2="18" y2="18" />
                <line x1="18" y1="6" x2="6" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        <div class="form-group">
          <label>视频排序方式</label>
          <div class="segmented-control">
            <label v-for="opt in upOrderOptions" :key="opt.value" class="segmented-item">
              <input v-model="upOrder" type="radio" name="up-order" :value="opt.value" />
              <span>{{ opt.label }}</span>
            </label>
          </div>
        </div>

        <div class="form-row">
          <div class="form-group half">
            <div class="label-row">
              <label for="be-ec-up-pages">爬取页数</label>
              <span class="hint">30 条/页</span>
            </div>
            <div class="input-wrap has-unit">
              <input id="be-ec-up-pages" v-model.number="upPages" type="number" min="1" max="50" />
              <span class="input-unit">页</span>
            </div>
          </div>
          <div class="form-group half">
            <label for="be-ec-up-skip">跳过前几页</label>
            <div class="input-wrap has-unit">
              <input id="be-ec-up-skip" v-model.number="upSkip" type="number" min="0" />
              <span class="input-unit">页</span>
            </div>
          </div>
        </div>

        <div class="switch-card">
          <label class="switch-label">
            <div class="switch-text">
              <span class="switch-title">包含楼中楼子评论</span>
              <span class="switch-desc">同时抓取每部视频下的二级回复</span>
            </div>
            <input v-model="upSubcomments" type="checkbox" />
            <span class="switch-track" aria-hidden="true"></span>
          </label>
        </div>

        <div class="switch-card">
          <label class="switch-label">
            <div class="switch-text">
              <span class="switch-title">随机延迟（防风控）</span>
              <span class="switch-desc">在请求间隔基础上加入 ±30% 随机抖动</span>
            </div>
            <input v-model="upRandomDelay" type="checkbox" />
            <span class="switch-track" aria-hidden="true"></span>
          </label>
        </div>

        <div class="form-row">
          <div class="form-group half">
            <label for="be-ec-up-limit">单视频主评论限制</label>
            <div class="input-wrap has-unit">
              <input
                id="be-ec-up-limit"
                v-model.number="upVideoLimit"
                type="number"
                placeholder="不限"
                min="1"
              />
              <span class="input-unit">条</span>
            </div>
          </div>
          <div class="form-group half">
            <div class="label-row">
              <label for="be-ec-up-delay">请求间隔</label>
              <span class="hint">建议 ≥500</span>
            </div>
            <div class="input-wrap has-unit">
              <input id="be-ec-up-delay" v-model.number="upDelay" type="number" min="100" />
              <span class="input-unit">ms</span>
            </div>
          </div>
        </div>

        <button class="action-btn primary-btn" :disabled="exporting" @click="startUpExport()">
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span>开始批量导出</span>
        </button>
      </div>

      <!-- 进度面板 -->
      <div v-show="exporting" class="progress-overlay">
        <div class="progress-card">
          <div class="progress-header">
            <div class="progress-title-wrap">
              <span class="live-dot" aria-hidden="true"></span>
              <h4>{{ progressTitle }}</h4>
            </div>
            <span class="percent">{{ progressPercentLabel }}</span>
          </div>
          <div class="progress-bar-container">
            <div
              class="progress-bar-fill"
              :class="{ indeterminate: progressIndeterminate }"
              :style="{ width: progressIndeterminate ? '34%' : progressPercent + '%' }"
            ></div>
          </div>
          <div class="stats-summary">
            <div>
              主评论 <span class="badge">{{ statsMain }}</span>
            </div>
            <div>
              子评论 <span class="badge">{{ statsSub }}</span>
            </div>
            <div class="speed">{{ progressSpeed }}</div>
          </div>
        </div>

        <div class="console-box">
          <div class="console-bar">
            <span>运行日志</span>
            <button type="button" class="console-copy-btn" @click="copyLogs()">复制日志</button>
          </div>
          <div ref="consoleLog" class="console-log">
            <div v-for="(logItem, index) in logs" :key="index" :class="['log-line', logItem.type]">
              [{{ logItem.time }}] {{ logItem.msg }}
            </div>
          </div>
        </div>

        <button class="action-btn danger-btn" :disabled="shouldCancel" @click="cancelExport()">
          {{ shouldCancel ? '正在取消...' : '取消导出' }}
        </button>
      </div>

      <!-- 统计面板 -->
      <div v-show="showDashboard" class="dashboard-overlay">
        <div class="dashboard-header">
          <h4>{{ exportIncomplete ? '导出已中断 · 部分数据统计' : '导出完成 · 数据统计' }}</h4>
          <button type="button" class="text-btn" @click="showDashboard = false">
            <svg
              viewBox="0 0 24 24"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <polyline points="15 18 9 12 15 6" />
            </svg>
            <span>返回设置</span>
          </button>
        </div>

        <div v-if="durationText" :class="['dash-duration', { 'is-incomplete': exportIncomplete }]">
          <svg
            v-if="exportIncomplete"
            viewBox="0 0 24 24"
            width="15"
            height="15"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <svg
            v-else
            viewBox="0 0 24 24"
            width="15"
            height="15"
            fill="none"
            stroke="currentColor"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
          <span>{{ durationText }}</span>
        </div>

        <div class="dashboard-summary-cards">
          <div class="summary-card">
            <span class="card-num">{{ totalComments }}</span>
            <span class="card-label">总评论数</span>
          </div>
          <div class="summary-card">
            <span class="card-num">{{ statsMain }}</span>
            <span class="card-label">主评论</span>
          </div>
          <div class="summary-card">
            <span class="card-num">{{ statsSub }}</span>
            <span class="card-label">楼中楼</span>
          </div>
        </div>

        <div class="dashboard-charts">
          <div class="chart-section">
            <div class="chart-section-head">
              <h5>IP 属地分布</h5>
              <span class="chart-section-note">Top 5</span>
            </div>
            <div v-if="topIps.length" class="chart-container">
              <div
                v-for="(item, idx) in topIps"
                :key="item.loc"
                :class="['chart-bar-row', 'rank-' + (idx + 1)]"
              >
                <span :class="['chart-rank', { 'top-1': idx === 0 }]">{{ idx + 1 }}</span>
                <div class="chart-bar-label" :title="item.loc">{{ item.loc }}</div>
                <div class="chart-bar-bg">
                  <div class="chart-bar-fill" :style="{ width: item.fillPct + '%' }"></div>
                </div>
                <div class="chart-bar-val">{{ item.count }} ({{ item.pct }}%)</div>
              </div>
            </div>
            <div v-else class="no-data">无 IP 地理位置数据</div>
          </div>

          <div class="chart-section">
            <div class="chart-section-head">
              <h5>用户等级分布</h5>
              <span class="chart-section-note">LV1 – LV6</span>
            </div>
            <div class="level-stats-container">
              <div v-for="item in levelStats" :key="item.level" class="level-row">
                <div :class="['level-label', 'lv' + item.level]">LV{{ item.level }}</div>
                <div class="level-bar-bg">
                  <div
                    :class="['level-bar-fill', 'lv' + item.level]"
                    :style="{ width: item.fillPct + '%' }"
                  ></div>
                </div>
                <div class="level-val">{{ item.count }} ({{ item.pct }}%)</div>
              </div>
            </div>
          </div>

          <div class="chart-section">
            <div class="chart-section-head">
              <h5>性别比例</h5>
            </div>
            <div class="gender-ratio-bar" aria-hidden="true">
              <div class="gender-ratio-seg male" :style="{ width: genderPct.male + '%' }"></div>
              <div class="gender-ratio-seg female" :style="{ width: genderPct.female + '%' }"></div>
              <div class="gender-ratio-seg secret" :style="{ width: genderPct.secret + '%' }"></div>
            </div>
            <div class="gender-stats-container">
              <div class="gender-item male">
                <div class="g-icon" aria-hidden="true">
                  <svg
                    viewBox="0 0 24 24"
                    width="15"
                    height="15"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.4"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <circle cx="10" cy="14" r="5" />
                    <line x1="19" y1="5" x2="13.6" y2="10.4" />
                    <polyline points="14 5 19 5 19 10" />
                  </svg>
                </div>
                <div class="g-meta">
                  <span class="g-label">男</span>
                  <div class="g-pct-row">
                    <span class="g-pct">{{ genderPct.male }}%</span>
                    <span class="g-count">{{ statsSex['男'] }}</span>
                  </div>
                </div>
              </div>
              <div class="gender-item female">
                <div class="g-icon" aria-hidden="true">
                  <svg
                    viewBox="0 0 24 24"
                    width="15"
                    height="15"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.4"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <circle cx="12" cy="9" r="5" />
                    <line x1="12" y1="14" x2="12" y2="21" />
                    <line x1="9" y1="18" x2="15" y2="18" />
                  </svg>
                </div>
                <div class="g-meta">
                  <span class="g-label">女</span>
                  <div class="g-pct-row">
                    <span class="g-pct">{{ genderPct.female }}%</span>
                    <span class="g-count">{{ statsSex['女'] }}</span>
                  </div>
                </div>
              </div>
              <div class="gender-item secret">
                <div class="g-icon" aria-hidden="true">
                  <svg
                    viewBox="0 0 24 24"
                    width="15"
                    height="15"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.4"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                </div>
                <div class="g-meta">
                  <span class="g-label">保密</span>
                  <div class="g-pct-row">
                    <span class="g-pct">{{ genderPct.secret }}%</span>
                    <span class="g-count">{{ statsSex['保密'] }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <button class="action-btn primary-btn" @click="downloadAgain()">
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span>重新下载 CSV 文件</span>
        </button>
      </div>
    </div>
  </VPopup>
</template>

<script lang="ts">
import { DownloadPackage } from '@/core/download'
import { urlChange } from '@/core/observer'
import { getComponentSettings } from '@/core/settings'
import { addStyle } from '@/core/style'
import { Toast } from '@/core/toast'
import { VPopup } from '@/ui'
import { notifyExporting, PanelTargetPayload } from '../core/panel-controller'
import { Options } from '../options'
import { PANEL_CSS } from '../styles/panel-styles'
import {
  fetchCommentsPage,
  fetchSubCommentsPage,
  fetchUpVideosPage,
  isAbortError,
  mapWithConcurrency,
  rateLimiter,
} from '../utils/api'
import {
  buildCSVBlob,
  CommentRecord,
  mapReplyItem,
  sanitizeFilename,
  updateStats,
} from '../utils/csv'
import {
  clampInt,
  getCommentTypeLabel,
  getPageContext,
  getTargetTitle,
  getUpName,
  parseCommentTarget,
  parseMidInput,
  resolveCommentTarget,
} from '../utils/target'

const LOG_MAX_LINES = 200
const SUB_FETCH_CONCURRENCY = 3

interface TargetContextSelection {
  display: string
  type: number
  oid: string
  bvid: string
  title: string
  sourceEl: Element | null
}

interface ExportRunResult {
  comments: CommentRecord[]
  completed: boolean
  failedFloors: string[]
}

export default Vue.extend({
  components: {
    VPopup,
  },
  props: {
    triggerElement: {
      type: HTMLElement,
      default: null,
    },
  },
  data() {
    const settings = getComponentSettings<Options>('exportComment')
    return {
      open: false,
      activeTriggerElement: this.triggerElement as any,
      tab: 'video',
      // 全站评论导出
      videoBvid: '',
      videoBvidTouched: false,
      selectedTargetContext: null as TargetContextSelection | null,
      videoOrder: settings.options.defaultOrder || '3',
      videoSubcomments: settings.options.includeSubcomments ?? true,
      videoLimit: null as number | null,
      videoDelay: settings.options.defaultDelay || 500,
      videoRandomDelay: true,
      // UP 批量导出
      upMid: '',
      upMidTouched: false,
      upOrder: 'pubdate',
      upPages: 3,
      upSkip: 0,
      upSubcomments: settings.options.includeSubcomments ?? true,
      upVideoLimit: null as number | null,
      upDelay: settings.options.defaultDelay || 500,
      upRandomDelay: true,
      // 页面上下文快照
      pageTargetDisplay: '',
      pageMid: '',
      // 进度与状态
      exporting: false,
      shouldCancel: false,
      exportController: null as AbortController | null,
      progressTitle: '正在准备导出...',
      progressSpeed: '已抓取 0 条',
      progressPercent: 0,
      progressIndeterminate: false,
      // 统计
      statsMain: 0,
      statsSub: 0,
      statsLevel: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 } as Record<number, number>,
      statsSex: { 男: 0, 女: 0, 保密: 0 } as Record<string, number>,
      statsIp: {} as Record<string, number>,
      logs: [] as Array<{ time: string; msg: string; type: string }>,
      // 结果
      showDashboard: false,
      exportIncomplete: false,
      currentExportedComments: [] as CommentRecord[],
      currentFilename: '',
      exportStartTime: 0,
      exportDurationMs: 0,
    }
  },
  computed: {
    totalComments(): number {
      return this.statsMain + this.statsSub
    },
    progressPercentLabel(): string {
      return this.progressIndeterminate ? '—' : `${this.progressPercent}%`
    },
    targetTypePill(): string {
      const val = this.videoBvid.trim()
      if (!val) {
        return ''
      }
      const parsed = parseCommentTarget(val)
      if (!parsed) {
        return ''
      }
      if (parsed.kind === 'bangumi') {
        return '番剧'
      }
      if (parsed.type) {
        return getCommentTypeLabel(parsed.type)
      }
      if (parsed.dynamicId) {
        return '动态'
      }
      return ''
    },
    showFillTarget(): boolean {
      return Boolean(this.pageTargetDisplay && this.videoBvid.trim() !== this.pageTargetDisplay)
    },
    showFillMid(): boolean {
      return Boolean(this.pageMid && this.upMid.trim() !== this.pageMid)
    },
    videoOrderOptions() {
      return [
        { value: '3', label: '热度优先' },
        { value: '2', label: '时间优先' },
      ]
    },
    upOrderOptions() {
      return [
        { value: 'pubdate', label: '最新投稿' },
        { value: 'click', label: '最多播放' },
        { value: 'stow', label: '最多收藏' },
      ]
    },
    durationText(): string {
      if (!this.showDashboard) {
        return ''
      }
      const dur = this.formatDuration(this.exportDurationMs)
      if (this.exportIncomplete) {
        return `导出已中断，耗时 ${dur}，已保存已抓取的 ${this.totalComments} 条评论（不完整）`
      }
      return `导出完成，耗时 ${dur}，共 ${this.totalComments} 条评论`
    },
    topIps() {
      if (!this.totalComments) {
        return []
      }
      const sorted = Object.entries(this.statsIp as Record<string, number>)
        .map(([loc, count]) => ({ loc, count: Number(count) || 0 }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5)
      const maxCount = sorted[0]?.count || 1
      return sorted.map(item => ({
        loc: item.loc,
        count: item.count,
        pct: Math.round((item.count / this.totalComments) * 100),
        fillPct: Math.round((item.count / maxCount) * 100),
      }))
    },
    levelStats() {
      const levels = [1, 2, 3, 4, 5, 6]
      const lvlTotal = levels.reduce((sum, lvl) => sum + (this.statsLevel[lvl] || 0), 0)
      const maxCount = Math.max(...levels.map(lvl => this.statsLevel[lvl] || 0), 1)
      return levels.map(level => {
        const count = this.statsLevel[level] || 0
        return {
          level,
          count,
          pct: lvlTotal ? Math.round((count / lvlTotal) * 100) : 0,
          fillPct: Math.round((count / maxCount) * 100),
        }
      })
    },
    genderPct() {
      if (!this.totalComments) {
        return { male: 0, female: 0, secret: 0 }
      }
      const m = this.statsSex['男'] || 0
      const f = this.statsSex['女'] || 0
      const s = this.statsSex['保密'] || 0
      return {
        male: Math.round((m / this.totalComments) * 100),
        female: Math.round((f / this.totalComments) * 100),
        secret: Math.round((s / this.totalComments) * 100),
      }
    },
  },
  watch: {
    open(value: boolean) {
      if (value) {
        this.detectContext()
        if (
          !this.exporting &&
          !this.showDashboard &&
          !this.selectedTargetContext &&
          !this.pageTargetDisplay &&
          this.pageMid
        ) {
          this.tab = 'up'
        }
      }
    },
  },
  mounted() {
    addStyle(PANEL_CSS, 'export-comment-panel')
    urlChange(() => {
      this.videoBvidTouched = false
      this.upMidTouched = false
      this.selectedTargetContext = null
      this.detectContext()
    })
  },
  methods: {
    setTriggerElement(el: any) {
      if (el !== undefined) {
        this.activeTriggerElement = el
      }
    },
    openForTarget(target: PanelTargetPayload = {}) {
      this.detectContext()
      if (!this.exporting) {
        this.tab = 'video'
        this.showDashboard = false
      }
      if (target.display) {
        this.videoBvid = target.display
        this.videoBvidTouched = true
        this.selectedTargetContext = {
          display: target.display,
          type: target.type || 0,
          oid: target.oid ? String(target.oid) : '',
          bvid: target.bvid || '',
          title: target.title || '',
          sourceEl: target.sourceEl || null,
        }
      }
      this.open = true
    },
    detectContext() {
      const ctx = getPageContext()
      const currentTarget = ctx.display || ctx.bvid || ''
      this.pageTargetDisplay = currentTarget
      this.pageMid = ctx.mid || ''
      if (currentTarget && (!this.videoBvid.trim() || !this.videoBvidTouched)) {
        this.videoBvid = currentTarget
        this.selectedTargetContext = null
      }
      if (ctx.mid && (!this.upMid.trim() || !this.upMidTouched)) {
        this.upMid = ctx.mid
      }
    },
    onTargetInput() {
      this.videoBvidTouched = true
      if (
        this.selectedTargetContext &&
        this.videoBvid.trim() !== this.selectedTargetContext.display
      ) {
        this.selectedTargetContext = null
      }
    },
    clearTargetInput() {
      this.videoBvid = ''
      this.videoBvidTouched = true
      this.selectedTargetContext = null
    },
    clearMidInput() {
      this.upMid = ''
      this.upMidTouched = true
    },
    fillCurrentTarget() {
      this.detectContext()
      if (!this.pageTargetDisplay) {
        return
      }
      this.videoBvid = this.pageTargetDisplay
      this.videoBvidTouched = false
      this.selectedTargetContext = null
    },
    fillCurrentMid() {
      this.detectContext()
      if (!this.pageMid) {
        return
      }
      this.upMid = this.pageMid
      this.upMidTouched = false
    },
    switchTab(name: string) {
      if (this.exporting) {
        return
      }
      this.tab = name
    },
    addLog(msg: string, type = 'info') {
      const time = new Date().toTimeString().split(' ')[0]
      this.logs.push({ time, msg, type })
      if (this.logs.length > LOG_MAX_LINES) {
        this.logs.shift()
      }
      this.$nextTick(() => {
        const consoleEl = this.$refs.consoleLog as HTMLElement | undefined
        if (!consoleEl) {
          return
        }
        const nearBottom =
          consoleEl.scrollHeight - consoleEl.scrollTop - consoleEl.clientHeight < 60
        if (nearBottom || this.logs.length <= 5) {
          consoleEl.scrollTop = consoleEl.scrollHeight
        }
      })
    },
    async copyLogs() {
      const text = this.logs.map(item => `[${item.time}] ${item.msg}`).join('\n')
      if (!text) {
        Toast.info('暂无可复制的日志', '导出评论区', 2500)
        return
      }
      try {
        const clip = (globalThis as unknown as Window).navigator?.clipboard
        if (clip?.writeText) {
          await clip.writeText(text)
          Toast.success('已复制运行日志到剪贴板', '导出评论区', 2500)
        } else {
          Toast.error('当前环境不支持剪贴板写入', '导出评论区', 3000)
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '权限被拒绝'
        Toast.error(`复制失败：${msg}`, '导出评论区', 3000)
      }
    },
    cancelExport() {
      if (this.shouldCancel) {
        return
      }
      this.shouldCancel = true
      if (this.exportController) {
        this.exportController.abort()
      }
      this.addLog('正在取消导出，已中断在途请求...', 'warn')
    },
    updateProgress(count: number, expected: number) {
      if (expected > 0) {
        const pct = Math.min(99, Math.round((count / expected) * 100))
        this.progressIndeterminate = false
        this.progressPercent = pct
        this.progressSpeed = `已抓取 ${count} / 约 ${expected} 条`
      } else {
        this.progressIndeterminate = true
        this.progressPercent = 0
        this.progressSpeed = `已抓取 ${count} 条`
      }
    },
    resetStats() {
      this.statsMain = 0
      this.statsSub = 0
      this.statsLevel = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 }
      this.statsSex = { 男: 0, 女: 0, 保密: 0 }
      this.statsIp = {}
      this.logs = []
      this.progressPercent = 0
      this.progressIndeterminate = false
      this.progressSpeed = '已抓取 0 条'
      this.showDashboard = false
      this.exportIncomplete = false
    },
    pushStats(cmt: CommentRecord) {
      updateStats(
        {
          main: this.statsMain,
          sub: this.statsSub,
          ip: this.statsIp,
          level: this.statsLevel,
          sex: this.statsSex,
        },
        cmt,
      )
    },
    isCancelled(signal: AbortSignal | null): boolean {
      return this.shouldCancel || Boolean(signal?.aborted)
    },
    async exportTargetComments(
      oid: string,
      targetId: string,
      mode: number,
      includeSub: boolean,
      limit: number,
      options: { signal?: AbortSignal | null; type?: number } = {},
    ): Promise<ExportRunResult> {
      const { signal = null, type = 1 } = options
      const oidStr = String(oid)
      const typeLabel = getCommentTypeLabel(type)
      const allComments: CommentRecord[] = []
      const rpidSet = new Set<string>()
      const failedFloors: string[] = []

      const collectSubComments = async (floor: any): Promise<any[]> => {
        const out: any[] = []
        if (!includeSub || !(floor.rcount > 0)) {
          return out
        }
        const preview = Array.isArray(floor.replies) ? floor.replies : []
        if (preview.length > 0 && preview.length >= floor.rcount) {
          return preview
        }

        let subPage = 1
        let totalPages = 0
        while (!this.isCancelled(signal)) {
          if (subPage === 1 || subPage % 5 === 0) {
            this.addLog(`  正在抓取主评论 ${floor.rpid} 的子评论第 ${subPage} 页...`, 'info')
          }
          let data: any
          try {
            data = await fetchSubCommentsPage(oidStr, floor.rpid, subPage, signal, type, (m, l) =>
              this.addLog(m, l),
            )
          } catch (err) {
            if (isAbortError(err) || this.isCancelled(signal)) {
              break
            }
            failedFloors.push(String(floor.rpid))
            const msg = err instanceof Error ? err.message : String(err)
            this.addLog(`  主评论 ${floor.rpid} 的子评论第 ${subPage} 页抓取失败：${msg}`, 'error')
            break
          }

          const subs = Array.isArray(data?.replies) ? data.replies : []
          if (subs.length === 0) {
            break
          }
          out.push(...subs)

          if (!totalPages) {
            const count = data?.page?.count
            if (count > 0) {
              totalPages = Math.ceil(count / 20)
            }
          }
          if (totalPages) {
            if (subPage >= totalPages) {
              break
            }
          } else if (subs.length < 20) {
            break
          }
          subPage++
        }
        return out
      }

      const pushComment = (item: any, isSub: boolean) => {
        const rpidStr = String(item.rpid_str || item.rpid || '')
        if (!rpidStr || rpidSet.has(rpidStr)) {
          return false
        }
        rpidSet.add(rpidStr)
        const mapped = mapReplyItem(item, targetId, oidStr)
        allComments.push(mapped)
        if (isSub) {
          this.statsSub++
        } else {
          this.statsMain++
        }
        this.pushStats(mapped)
        return true
      }

      let paginationStr = ''
      let round = 0
      let expected = 0
      let mainCountFetched = 0
      let maxTryCount = 0
      let completed = false

      while (!this.isCancelled(signal)) {
        round++
        this.addLog(`正在抓取${typeLabel} ${targetId} 的主评论第 ${round} 页...`, 'info')

        let page: any
        try {
          page = await fetchCommentsPage(oidStr, mode, paginationStr, signal, type, (m, l) =>
            this.addLog(m, l),
          )
        } catch (err) {
          if (isAbortError(err) || this.isCancelled(signal)) {
            break
          }
          const msg = err instanceof Error ? err.message : String(err)
          this.addLog(`请求第 ${round} 页主评论失败：${msg}`, 'error')
          break
        }

        if (round === 1) {
          if (includeSub) {
            expected = page.cursor?.all_count || 0
            this.addLog(`该${typeLabel}评论区约 ${expected} 条（含楼中楼）。`, 'info')
          } else {
            expected = 0
            this.addLog('未勾选楼中楼：接口只提供含子评论的总数，进度以已抓取条数显示。', 'info')
          }
          this.updateProgress(this.totalComments, expected)
        }

        const replies = Array.isArray(page.replies) ? page.replies : []
        let currentReplies: any[] = replies.slice()
        if (round === 1) {
          const pinned: any[] = []
          if (Array.isArray(page.top_replies)) {
            pinned.push(...page.top_replies)
          }
          if (page.top) {
            ;['admin', 'upper', 'vote'].forEach(key => {
              if (page.top[key]?.rpid) {
                pinned.push(page.top[key])
              }
            })
          }
          if (pinned.length > 0) {
            currentReplies = pinned.concat(currentReplies)
          }
        }

        if (currentReplies.length === 0) {
          this.addLog('本页未获取到评论，抓取结束。', 'info')
          completed = true
          break
        }

        const cursor = page.cursor || {}
        paginationStr = cursor.pagination_reply?.next_offset || ''

        const pageSeen = new Set<string>()
        const tasks: Array<{ reply: any; subs: any[] }> = []
        let limitReached = false
        for (const reply of currentReplies) {
          const rpidStr = String(reply.rpid_str || reply.rpid || '')
          if (!rpidStr || rpidSet.has(rpidStr) || pageSeen.has(rpidStr)) {
            continue
          }
          if (limit && mainCountFetched + tasks.length >= limit) {
            limitReached = true
            break
          }
          pageSeen.add(rpidStr)
          tasks.push({ reply, subs: [] })
        }
        if (limit && mainCountFetched + tasks.length >= limit) {
          limitReached = true
        }

        if (tasks.length > 0) {
          await mapWithConcurrency(
            tasks,
            SUB_FETCH_CONCURRENCY,
            async task => {
              task.subs = await collectSubComments(task.reply)
            },
            signal,
          )
        }

        let hasNewComments = false
        for (const task of tasks) {
          if (!pushComment(task.reply, false)) {
            continue
          }
          hasNewComments = true
          for (const sub of task.subs) {
            pushComment(sub, true)
          }
          mainCountFetched++
        }

        this.updateProgress(this.totalComments, expected)

        if (limitReached) {
          this.addLog(`已达到设定的主评论获取上限 (${limit} 条)，准备保存数据。`, 'success')
          completed = true
          break
        }
        if (this.isCancelled(signal)) {
          break
        }

        if (!hasNewComments) {
          maxTryCount++
          this.addLog(`本页获取到的全部评论皆为重复数据 (第 ${maxTryCount} 次)...`, 'warn')
          if (maxTryCount >= 5) {
            this.addLog('连续 5 次获取到重复数据，停止抓取，防止陷入死循环。', 'warn')
            break
          }
        } else {
          maxTryCount = 0
        }

        if (!paginationStr || cursor.is_end) {
          this.addLog('已到达主评论底部。', 'success')
          completed = true
          break
        }
      }

      if (!completed && this.isCancelled(signal)) {
        this.addLog(
          `导出已中断：已抓取 ${this.statsMain} 条主评论 / ${this.statsSub} 条楼中楼。`,
          'warn',
        )
      }
      if (failedFloors.length > 0) {
        this.addLog(
          `共 ${failedFloors.length} 个楼层的子评论未能完整获取，已跳过缺失部分。`,
          'warn',
        )
      }

      return { comments: allComments, completed, failedFloors }
    },
    async exportUpComments(
      mid: string,
      upPages: number,
      skipPages: number,
      includeSub: boolean,
      limitPerVideo: number,
      signal: AbortSignal | null,
    ): Promise<ExportRunResult> {
      const videos: any[] = []
      const order = this.upOrder
      const startPage = skipPages + 1
      const endPage = skipPages + upPages
      let listFailed = false

      for (let pageNum = startPage; pageNum <= endPage; pageNum++) {
        if (this.isCancelled(signal)) {
          break
        }
        this.addLog(`正在抓取 UP主 投稿列表第 ${pageNum} 页...`, 'info')
        let listInfo: any
        try {
          listInfo = await fetchUpVideosPage(mid, pageNum, order, signal, (m, l) =>
            this.addLog(m, l),
          )
        } catch (err) {
          if (isAbortError(err) || this.isCancelled(signal)) {
            break
          }
          const msg = err instanceof Error ? err.message : String(err)
          this.addLog(`请求投稿列表第 ${pageNum} 页异常: ${msg}`, 'error')
          listFailed = true
          break
        }
        const vlist = listInfo?.list?.vlist
        if (!vlist?.length) {
          this.addLog('没有更多视频了。', 'info')
          break
        }
        videos.push(...vlist)
      }

      this.addLog(`共成功获取到 ${videos.length} 个视频。准备启动批量导出评论...`, 'success')
      const allComments: CommentRecord[] = []
      const failedFloors: string[] = []
      const totalVideos = videos.length
      let allVideosCompleted = !listFailed && !this.isCancelled(signal)

      for (let i = 0; i < totalVideos; i++) {
        if (this.isCancelled(signal)) {
          allVideosCompleted = false
          break
        }
        const video = videos[i]
        this.addLog('========================================', 'info')
        this.addLog(
          `[视频 ${i + 1}/${totalVideos}] 正在导出: ${video.title} (BVID: ${video.bvid})`,
          'info',
        )
        this.progressTitle = `UP 视频批量导出中... [${i + 1}/${totalVideos}]`
        try {
          const res = await this.exportTargetComments(
            String(video.aid),
            video.bvid,
            3,
            includeSub,
            limitPerVideo,
            { signal, type: 1 },
          )
          allComments.push(...res.comments)
          failedFloors.push(...res.failedFloors)
          if (!res.completed) {
            allVideosCompleted = false
          }
        } catch (err) {
          allVideosCompleted = false
          if (isAbortError(err) || this.isCancelled(signal)) {
            break
          }
          const msg = err instanceof Error ? err.message : String(err)
          this.addLog(`视频 ${video.bvid} 导出失败: ${msg}`, 'error')
        }
      }

      if (this.isCancelled(signal)) {
        allVideosCompleted = false
      }
      return { comments: allComments, completed: allVideosCompleted, failedFloors }
    },
    finishExport(
      result: ExportRunResult,
      filename: string,
      interruptedLabel: string,
      doneLabel: string,
    ) {
      const total = result.comments.length
      const incomplete = !result.completed
      this.exportDurationMs = Date.now() - this.exportStartTime
      this.exportIncomplete = incomplete

      if (incomplete) {
        this.addLog(`${interruptedLabel}：已抓取 ${total} 条，将保存已抓取的部分数据。`, 'warn')
      }
      if (total === 0) {
        Toast.error(
          incomplete ? '导出已中断，且未抓取到任何数据' : '没有抓取到任何评论数据',
          '导出评论区',
          5000,
        )
        return
      }

      const finalName = incomplete ? filename.replace(/\.csv$/i, '_中断.csv') : filename
      this.addLog('正在保存 CSV 文件...', 'success')
      this.downloadCSV(result.comments, finalName, incomplete)
      this.currentExportedComments = result.comments
      this.currentFilename = finalName
      this.showDashboard = true

      if (incomplete) {
        Toast.info(`已中断，已保存 ${total} 条评论（数据可能不完整）`, '导出评论区', 5000)
      } else {
        Toast.success(`${doneLabel}，共 ${total} 条评论，已开始下载 CSV`, '导出评论区', 4200)
      }
    },
    async startVideoExport() {
      if (this.exporting) {
        return
      }
      const rawInput = this.videoBvid.trim()
      const parsed = parseCommentTarget(rawInput)
      if (!parsed) {
        Toast.error(
          '请输入合法的视频 / 动态 / 专栏 / 番剧 / 课程 / 漫画链接或 ID（也支持 type:oid）',
          '导出评论区',
          3500,
        )
        return
      }

      const mode = parseInt(String(this.videoOrder)) === 2 ? 2 : 3
      const includeSub = Boolean(this.videoSubcomments)
      const limit = clampInt(this.videoLimit || 0, 0, 100000, 0)
      const delayVal = clampInt(this.videoDelay || 500, 100, 10000, 500)

      this.resetStats()
      this.exporting = true
      this.shouldCancel = false
      this.exportController = new AbortController()
      this.exportStartTime = Date.now()
      notifyExporting(true)
      rateLimiter.setInterval(delayVal, this.videoRandomDelay)

      this.progressTitle = parsed.needsResolve
        ? '正在解析评论区信息...'
        : `${parsed.kind === 'bangumi' ? '番剧' : getCommentTypeLabel(parsed.type)}评论导出中...`
      this.addLog('准备就绪，开始导出...', 'info')

      const matchedCtx =
        this.selectedTargetContext && rawInput === this.selectedTargetContext.display
          ? this.selectedTargetContext
          : null

      try {
        const resolved = await resolveCommentTarget(parsed, {
          signal: this.exportController.signal,
          onLog: (m, l) => this.addLog(m, l),
        })
        if (!resolved.oid) {
          throw new Error('未能解析出评论区 OID')
        }
        const typeLabel = resolved.kind === 'bangumi' ? '番剧' : getCommentTypeLabel(resolved.type)
        this.progressTitle = `${typeLabel}评论导出中...`

        const result = await this.exportTargetComments(
          resolved.oid,
          resolved.targetId,
          mode,
          includeSub,
          limit,
          { signal: this.exportController.signal, type: resolved.type || 1 },
        )
        const title = getTargetTitle(
          {
            ...resolved,
            title: resolved.title || matchedCtx?.title || '',
          },
          matchedCtx?.sourceEl || null,
        )
        const filename = sanitizeFilename(`${title}_${resolved.targetId}_评论.csv`)
        this.finishExport(result, filename, '导出已中断', '导出完成')
      } catch (err) {
        if (isAbortError(err)) {
          this.addLog('导出已取消。', 'warn')
          Toast.info('导出已取消', '导出评论区', 3000)
        } else {
          const msg = err instanceof Error ? err.message : String(err)
          this.addLog(`导出失败：${msg}`, 'error')
          Toast.error(`导出失败：${msg}`, '导出评论区', 5000)
        }
      } finally {
        this.exporting = false
        this.exportController = null
        rateLimiter.setInterval(0)
        notifyExporting(false)
      }
    },
    async startUpExport() {
      if (this.exporting) {
        return
      }
      const parsedMid = parseMidInput(this.upMid)
      if (!parsedMid) {
        Toast.error('请输入合法的 UP 主 Mid 或主页链接！', '导出评论区', 3500)
        return
      }
      const pages = clampInt(this.upPages || 3, 1, 50, 3)
      const skip = clampInt(this.upSkip || 0, 0, 10000, 0)
      const includeSub = Boolean(this.upSubcomments)
      const limit = clampInt(this.upVideoLimit || 0, 0, 100000, 0)
      const delayVal = clampInt(this.upDelay || 500, 100, 10000, 500)

      this.resetStats()
      this.exporting = true
      this.shouldCancel = false
      this.exportController = new AbortController()
      this.exportStartTime = Date.now()
      notifyExporting(true)
      rateLimiter.setInterval(delayVal, this.upRandomDelay)
      this.progressTitle = 'UP 主视频批量导出中...'
      this.addLog('准备就绪，开始批量导出...', 'info')

      try {
        const result = await this.exportUpComments(
          parsedMid,
          pages,
          skip,
          includeSub,
          limit,
          this.exportController.signal,
        )
        const upName = getUpName()
        const filename = sanitizeFilename(`UP主_${upName || parsedMid}_视频评论.csv`)
        this.finishExport(result, filename, '批量导出已中断', '批量导出完成')
      } catch (err) {
        if (isAbortError(err)) {
          this.addLog('批量导出已取消。', 'warn')
          Toast.info('批量导出已取消', '导出评论区', 3000)
        } else {
          const msg = err instanceof Error ? err.message : String(err)
          this.addLog(`批量导出失败：${msg}`, 'error')
          Toast.error(`批量导出失败：${msg}`, '导出评论区', 5000)
        }
      } finally {
        this.exporting = false
        this.exportController = null
        rateLimiter.setInterval(0)
        notifyExporting(false)
      }
    },
    formatDuration(ms: number) {
      const totalSec = Math.floor(ms / 1000)
      const m = Math.floor(totalSec / 60)
      const s = totalSec % 60
      return m > 0 ? `${m}分${s}秒` : `${s}秒`
    },
    downloadCSV(comments: CommentRecord[], filename: string, silent = false) {
      if (!comments.length) {
        Toast.error('没有可导出的评论数据。', '导出评论区', 3500)
        return
      }
      const blob = buildCSVBlob(comments)
      DownloadPackage.single(filename, blob)
      if (!silent) {
        // finishExport 会统一弹出提示；手动重下载时提示用户
      }
    },
    downloadAgain() {
      if (!this.currentExportedComments.length) {
        Toast.error('没有可重新下载的数据', '导出评论区', 3000)
        return
      }
      this.downloadCSV(this.currentExportedComments, this.currentFilename)
      Toast.success('已开始下载 CSV 文件', '导出评论区', 3000)
    },
  },
})
</script>
