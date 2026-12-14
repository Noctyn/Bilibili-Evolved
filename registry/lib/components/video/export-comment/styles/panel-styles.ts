/* eslint-disable prettier/prettier */
export const PANEL_CSS = `
.export-comment-popup {
  top: 90px;
  left: 50%;
  z-index: 10000;
  transform: translateX(-50%) scale(0.96);
  transition: 0.2s cubic-bezier(0.23, 1, 0.32, 1);
  width: 452px;
  max-width: calc(100vw - 32px);
}
.export-comment-popup.open {
  transform: translateX(-50%);
}
.export-comment-panel {
  --ec-popup-bg: #ffffff;
  --ec-card-bg: #ffffff;
  --ec-active-pill-bg: #ffffff;
  --ec-active-pill-border: transparent;
  --ec-surface-subtle: #f6f7f8;
  --ec-surface-input: #f8f9fa;
  --ec-surface-input-focus: #ffffff;
  --ec-surface-hover: rgba(0, 0, 0, 0.06);
  --ec-text-primary: #18191c;
  --ec-text-secondary: #61666d;
  --ec-text-muted: #9499a0;
  --ec-border: #dfe1e5;
  --ec-border-subtle: rgba(0, 0, 0, 0.08);
  --ec-border-input: rgba(0, 0, 0, 0.14);
  --ec-switch-track: #c9ccd0;
  --ec-bar-track: rgba(0, 0, 0, 0.06);
  --ec-green: #0a8f49;
  --ec-green-bg: rgba(15, 169, 88, 0.1);
  --ec-orange: #c96a00;
  --ec-orange-bg: rgba(255, 138, 0, 0.12);
  --ec-red: #dc3f47;
  --ec-shadow: 0 18px 48px rgba(15, 20, 30, 0.14), 0 4px 12px rgba(15, 20, 30, 0.05);
  --ec-seg-shadow: 0 2px 6px rgba(0, 0, 0, 0.07);

  background-color: var(--ec-popup-bg);
  color: var(--ec-text-primary);
  border-radius: 14px;
  border: 1px solid var(--ec-border);
  box-sizing: border-box;
  box-shadow: var(--ec-shadow);
  padding: 14px 16px 16px;
  max-height: calc(100vh - 130px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  text-align: left;
  color-scheme: light;
}
body.dark .export-comment-panel,
body.integrated-dark .export-comment-panel,
html.dark .export-comment-panel,
body.bili-dark .export-comment-panel,
html.bili-dark .export-comment-panel,
body.bili_dark .export-comment-panel,
html.bili_dark .export-comment-panel,
html[data-dark="true"] .export-comment-panel {
  --ec-popup-bg: var(--be-color-popup-bg, #1f2024);
  --ec-card-bg: var(--be-color-card-bg, #282a2f);
  --ec-active-pill-bg: #2f3238;
  --ec-active-pill-border: rgba(255, 255, 255, 0.08);
  --ec-surface-subtle: rgba(255, 255, 255, 0.045);
  --ec-surface-input: rgba(255, 255, 255, 0.06);
  --ec-surface-input-focus: rgba(255, 255, 255, 0.095);
  --ec-surface-hover: rgba(255, 255, 255, 0.1);
  --ec-text-primary: var(--be-color-text-title, #eceef0);
  --ec-text-secondary: var(--be-color-text-placeholder, #a8aeb6);
  --ec-text-muted: #868c95;
  --ec-border: var(--be-color-popup-border, rgba(255, 255, 255, 0.12));
  --ec-border-subtle: var(--be-color-card-border, rgba(255, 255, 255, 0.09));
  --ec-border-input: var(--be-color-button-border, rgba(255, 255, 255, 0.16));
  --ec-switch-track: var(--be-color-switch-bg, rgba(255, 255, 255, 0.22));
  --ec-bar-track: rgba(255, 255, 255, 0.09);
  --ec-green: #45d187;
  --ec-green-bg: rgba(69, 209, 135, 0.15);
  --ec-orange: #ffa940;
  --ec-orange-bg: rgba(255, 169, 64, 0.15);
  --ec-red: #ff7875;
  --ec-shadow: 0 20px 52px rgba(0, 0, 0, 0.65), 0 4px 14px rgba(0, 0, 0, 0.45);
  --ec-seg-shadow: 0 2px 6px rgba(0, 0, 0, 0.35);
  color-scheme: dark;
}
.export-comment-panel ::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}
.export-comment-panel ::-webkit-scrollbar-track {
  background: transparent;
}
.export-comment-panel ::-webkit-scrollbar-thumb {
  background: var(--ec-border-input);
  border-radius: 3px;
}
.export-comment-panel > .tab-selectors,
.export-comment-panel > .tab-content,
.export-comment-panel > .progress-overlay,
.export-comment-panel > .dashboard-overlay {
  flex-shrink: 1;
  min-height: 0;
}
.export-comment-panel .export-comment-panel-header {
  display: flex;
  align-items: center;
  gap: 10px;
  border-bottom: 1px solid var(--ec-border-subtle);
  padding-bottom: 11px;
  margin-bottom: 12px;
  flex-shrink: 0;
}
.export-comment-panel .export-comment-panel-header .brand-mark {
  width: 32px;
  height: 32px;
  border-radius: 9px;
  background: var(--theme-color-10, rgba(251, 114, 153, 0.12));
  color: var(--theme-color, #fb7299);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.export-comment-panel .export-comment-panel-header .title-area {
  flex-grow: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.export-comment-panel .export-comment-panel-header .title-area .title {
  font-size: 15px;
  font-weight: 700;
  line-height: 20px;
  color: var(--ec-text-primary);
}
.export-comment-panel .export-comment-panel-header .title-area .subtitle {
  font-size: 11.5px;
  line-height: 15px;
  color: var(--ec-text-muted);
}
.export-comment-panel .export-comment-panel-header .close-btn {
  cursor: pointer;
  border: none;
  background: transparent;
  color: var(--ec-text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  transition: background-color 0.15s, color 0.15s;
}
.export-comment-panel .export-comment-panel-header .close-btn:hover {
  color: var(--theme-color, #fb7299);
  background: var(--theme-color-10, rgba(251, 114, 153, 0.1));
}
.export-comment-panel .tab-selectors {
  display: flex;
  background: var(--ec-surface-subtle);
  border: 1px solid var(--ec-border-subtle);
  border-radius: 9px;
  padding: 3px;
  gap: 4px;
  margin-bottom: 13px;
  flex-shrink: 0;
}
.export-comment-panel .tab-selectors .tab-selector {
  flex: 1;
  text-align: center;
  padding: 6px 12px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  border-radius: 7px;
  border: 1px solid transparent;
  color: var(--ec-text-secondary);
  user-select: none;
  transition: background-color 0.15s, color 0.15s, box-shadow 0.15s, border-color 0.15s;
}
.export-comment-panel .tab-selectors .tab-selector:hover:not(.active) {
  color: var(--ec-text-primary);
}
.export-comment-panel .tab-selectors .tab-selector.active {
  background: var(--ec-active-pill-bg);
  border-color: var(--ec-active-pill-border);
  color: var(--theme-color, #fb7299);
  box-shadow: var(--ec-seg-shadow);
}
.export-comment-panel .tab-content {
  display: flex;
  flex-direction: column;
  gap: 11px;
  overflow-y: auto;
  padding-right: 2px;
}
.export-comment-panel .form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.export-comment-panel .form-group label {
  font-size: 12px;
  font-weight: 600;
  color: var(--ec-text-secondary);
}
.export-comment-panel .form-group .label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.export-comment-panel .form-group .label-group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.export-comment-panel .form-group .target-pill {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 7px;
  border-radius: 999px;
  background: var(--theme-color-10, rgba(251, 114, 153, 0.12));
  color: var(--theme-color, #fb7299);
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
}
.export-comment-panel .form-group .hint {
  font-size: 11px;
  color: var(--ec-text-muted);
}
.export-comment-panel .form-group .quick-fill-btn {
  border: none;
  background: transparent;
  padding: 2px 6px;
  border-radius: 5px;
  font-size: 11.5px;
  font-weight: 600;
  font-family: inherit;
  color: var(--theme-color, #fb7299);
  cursor: pointer;
  white-space: nowrap;
}
.export-comment-panel .form-group .quick-fill-btn:hover {
  background: var(--theme-color-10, rgba(251, 114, 153, 0.1));
}
.export-comment-panel .input-wrap {
  position: relative;
  display: flex;
  align-items: center;
}
.export-comment-panel .input-wrap input[type='text'],
.export-comment-panel .input-wrap input[type='number'] {
  width: 100%;
  box-sizing: border-box;
  background: var(--ec-surface-input);
  border: 1px solid var(--ec-border-input);
  border-radius: 8px;
  padding: 8px 12px;
  font-size: 13px;
  font-family: inherit;
  outline: none;
  transition: border-color 0.15s, background-color 0.15s, box-shadow 0.15s;
  color: var(--ec-text-primary);
  caret-color: var(--theme-color, #fb7299);
}
.export-comment-panel .input-wrap input[type='text']::placeholder,
.export-comment-panel .input-wrap input[type='number']::placeholder {
  color: var(--ec-text-muted);
  opacity: 1;
}
.export-comment-panel .input-wrap input[type='text']:focus,
.export-comment-panel .input-wrap input[type='number']:focus {
  border-color: var(--theme-color, #fb7299);
  background: var(--ec-surface-input-focus);
  box-shadow: 0 0 0 3px var(--theme-color-20, rgba(251, 114, 153, 0.2));
}
.export-comment-panel .input-wrap.has-clear input {
  padding-right: 30px;
}
.export-comment-panel .input-wrap.has-unit input {
  padding-right: 34px;
}
.export-comment-panel .input-wrap .input-clear-btn {
  position: absolute;
  right: 6px;
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--ec-text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}
.export-comment-panel .input-wrap .input-clear-btn:hover {
  color: var(--ec-text-primary);
  background: var(--ec-surface-hover);
}
.export-comment-panel .input-wrap .input-unit {
  position: absolute;
  right: 10px;
  font-size: 11.5px;
  color: var(--ec-text-muted);
  pointer-events: none;
}
.export-comment-panel .form-row {
  display: flex;
  gap: 10px;
}
.export-comment-panel .form-row .form-group.half {
  flex: 1;
  width: 50%;
}
.export-comment-panel .segmented-control {
  display: flex;
  background: var(--ec-surface-subtle);
  border: 1px solid var(--ec-border-subtle);
  border-radius: 8px;
  padding: 3px;
  gap: 3px;
}
.export-comment-panel .segmented-control .segmented-item {
  flex: 1;
  cursor: pointer;
  text-align: center;
  position: relative;
}
.export-comment-panel .segmented-control .segmented-item input {
  position: absolute;
  opacity: 0;
  height: 0;
  width: 0;
}
.export-comment-panel .segmented-control .segmented-item span {
  display: block;
  padding: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ec-text-secondary);
  border-radius: 6px;
  border: 1px solid transparent;
  transition: all 0.16s;
  user-select: none;
}
.export-comment-panel .segmented-control .segmented-item input:checked + span {
  background: var(--ec-active-pill-bg);
  border-color: var(--ec-active-pill-border);
  color: var(--theme-color, #fb7299);
  box-shadow: var(--ec-seg-shadow);
}
.export-comment-panel .switch-card {
  background: var(--ec-surface-subtle);
  border: 1px solid var(--ec-border-subtle);
  border-radius: 9px;
  padding: 9px 11px;
}
.export-comment-panel .switch-card .switch-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  cursor: pointer;
  user-select: none;
  position: relative;
}
.export-comment-panel .switch-card .switch-label input {
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
}
.export-comment-panel .switch-card .switch-label .switch-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.export-comment-panel .switch-card .switch-label .switch-title {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ec-text-primary);
}
.export-comment-panel .switch-card .switch-label .switch-desc {
  font-size: 11px;
  color: var(--ec-text-muted);
}
.export-comment-panel .switch-card .switch-label .switch-track {
  width: 34px;
  height: 19px;
  border-radius: 999px;
  background: var(--ec-switch-track);
  flex-shrink: 0;
  position: relative;
  transition: background-color 0.18s;
}
.export-comment-panel .switch-card .switch-label .switch-track::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  transition: transform 0.18s;
}
.export-comment-panel .switch-card .switch-label input:checked + .switch-track {
  background: var(--theme-color, #fb7299);
}
.export-comment-panel .switch-card .switch-label input:checked + .switch-track::after {
  transform: translateX(15px);
}
.export-comment-panel .action-btn {
  width: 100%;
  margin-top: 4px;
  border: none;
  border-radius: 9px;
  padding: 10px 16px;
  font-size: 14px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  outline: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  transition: all 0.16s;
}
.export-comment-panel .action-btn.primary-btn {
  background: var(--theme-color, #fb7299);
  color: #ffffff;
}
.export-comment-panel .action-btn.primary-btn:hover:not(:disabled) {
  filter: brightness(1.06);
}
.export-comment-panel .action-btn.primary-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.export-comment-panel .action-btn.danger-btn {
  background: #dc3f47;
  color: #ffffff;
}
.export-comment-panel .action-btn.danger-btn:hover:not(:disabled) {
  background: #ec555d;
}
.export-comment-panel .action-btn.danger-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.export-comment-panel .text-btn {
  background: transparent;
  border: none;
  padding: 4px 8px;
  border-radius: 6px;
  color: var(--theme-color, #00aeec);
  font-size: 12px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.export-comment-panel .text-btn:hover {
  background: var(--theme-color-10, rgba(251, 114, 153, 0.1));
}
.export-comment-panel .progress-overlay {
  display: flex;
  flex-direction: column;
  gap: 11px;
}
.export-comment-panel .progress-overlay .progress-card {
  background: var(--ec-surface-subtle);
  border: 1px solid var(--ec-border-subtle);
  border-radius: 10px;
  padding: 11px 12px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.export-comment-panel .progress-overlay .progress-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.export-comment-panel .progress-overlay .progress-header .progress-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.export-comment-panel .progress-overlay .progress-header .live-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--theme-color, #fb7299);
  flex-shrink: 0;
  animation: beEcPulse 1.4s ease-in-out infinite;
}
.export-comment-panel .progress-overlay .progress-header h4 {
  margin: 0;
  font-size: 13.5px;
  color: var(--ec-text-primary);
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.export-comment-panel .progress-overlay .progress-header .percent {
  font-size: 12px;
  color: var(--theme-color, #fb7299);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.export-comment-panel .progress-overlay .progress-bar-container {
  background: var(--ec-bar-track);
  height: 7px;
  border-radius: 999px;
  overflow: hidden;
}
.export-comment-panel .progress-overlay .progress-bar-container .progress-bar-fill {
  background: linear-gradient(90deg, var(--theme-color, #fb7299), var(--theme-color-60, #ff9eb6));
  height: 100%;
  border-radius: 999px;
  transition: width 0.25s ease;
}
.export-comment-panel .progress-overlay .progress-bar-container .progress-bar-fill.indeterminate {
  background: linear-gradient(90deg, transparent, var(--theme-color, #fb7299), transparent);
  animation: beEcSlide 1.4s ease-in-out infinite;
}
.export-comment-panel .progress-overlay .stats-summary {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  font-weight: 500;
  color: var(--ec-text-secondary);
  flex-wrap: wrap;
}
.export-comment-panel .progress-overlay .stats-summary .badge {
  background: var(--theme-color-10, rgba(251, 114, 153, 0.12));
  color: var(--theme-color, #fb7299);
  padding: 1px 7px;
  border-radius: 999px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.export-comment-panel .progress-overlay .stats-summary .speed {
  margin-left: auto;
  font-size: 11.5px;
  color: var(--ec-text-muted);
  font-variant-numeric: tabular-nums;
}
.export-comment-panel .progress-overlay .console-box {
  background: var(--ec-surface-subtle);
  border: 1px solid var(--ec-border-subtle);
  border-radius: 10px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.export-comment-panel .progress-overlay .console-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 11px;
  border-bottom: 1px solid var(--ec-border-subtle);
  font-size: 11.5px;
  font-weight: 600;
  color: var(--ec-text-muted);
}
.export-comment-panel .progress-overlay .console-copy-btn {
  border: none;
  background: transparent;
  padding: 2px 7px;
  border-radius: 5px;
  color: var(--ec-text-muted);
  font-size: 11.5px;
  font-family: inherit;
  cursor: pointer;
}
.export-comment-panel .progress-overlay .console-copy-btn:hover {
  background: var(--ec-surface-hover);
  color: var(--ec-text-primary);
}
.export-comment-panel .progress-overlay .console-log {
  padding: 9px 11px;
  font-family: Menlo, Monaco, Consolas, 'Courier New', monospace;
  font-size: 11.5px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
  height: 156px;
}
.export-comment-panel .progress-overlay .console-log .log-line {
  word-break: break-word;
  line-height: 1.45;
}
.export-comment-panel .progress-overlay .console-log .log-line.info {
  color: var(--ec-text-secondary);
}
.export-comment-panel .progress-overlay .console-log .log-line.success {
  color: var(--ec-green);
}
.export-comment-panel .progress-overlay .console-log .log-line.error {
  color: var(--ec-red);
}
.export-comment-panel .progress-overlay .console-log .log-line.warn {
  color: var(--ec-orange);
}
.export-comment-panel .dashboard-overlay {
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow-y: auto;
  padding-right: 2px;
}
.export-comment-panel .dashboard-overlay .dashboard-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}
.export-comment-panel .dashboard-overlay .dashboard-header h4 {
  margin: 0;
  font-size: 14px;
  color: var(--ec-text-primary);
  font-weight: 700;
}
.export-comment-panel .dashboard-overlay .dash-duration {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ec-green);
  background: var(--ec-green-bg);
  padding: 8px 11px;
  border-radius: 9px;
}
.export-comment-panel .dashboard-overlay .dash-duration.is-incomplete {
  color: var(--ec-orange);
  background: var(--ec-orange-bg);
}
.export-comment-panel .dashboard-overlay .dash-duration svg {
  flex-shrink: 0;
}
.export-comment-panel .dashboard-overlay .dashboard-summary-cards {
  display: flex;
  gap: 8px;
}
.export-comment-panel .dashboard-overlay .dashboard-summary-cards .summary-card {
  flex: 1;
  min-width: 0;
  background: var(--ec-surface-subtle);
  border: 1px solid var(--ec-border-subtle);
  border-radius: 10px;
  padding: 9px 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}
.export-comment-panel .dashboard-overlay .dashboard-summary-cards .summary-card:first-child {
  background: var(--theme-color-10, rgba(251, 114, 153, 0.1));
  border-color: var(--theme-color-20, rgba(251, 114, 153, 0.25));
}
.export-comment-panel .dashboard-overlay .dashboard-summary-cards .summary-card:first-child .card-num {
  color: var(--theme-color, #fb7299);
}
.export-comment-panel .dashboard-overlay .dashboard-summary-cards .summary-card .card-num {
  font-size: 18px;
  font-weight: 700;
  line-height: 22px;
  color: var(--ec-text-primary);
  font-variant-numeric: tabular-nums;
}
.export-comment-panel .dashboard-overlay .dashboard-summary-cards .summary-card .card-label {
  font-size: 11px;
  color: var(--ec-text-muted);
}
.export-comment-panel .dashboard-overlay .dashboard-charts {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .chart-section {
  background: var(--ec-card-bg);
  border: 1px solid var(--ec-border-subtle);
  border-radius: 10px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .chart-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .chart-section-head h5 {
  margin: 0;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ec-text-primary);
}
.export-comment-panel .dashboard-overlay .dashboard-charts .chart-section-head .chart-section-note {
  font-size: 11px;
  color: var(--ec-text-muted);
}
.export-comment-panel .dashboard-overlay .dashboard-charts .no-data {
  font-size: 12px;
  color: var(--ec-text-muted);
  text-align: center;
  padding: 8px 0;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .chart-container {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .chart-bar-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .chart-bar-row .chart-rank {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  background: var(--ec-bar-track);
  color: var(--ec-text-muted);
  font-size: 10.5px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .chart-bar-row .chart-rank.top-1 {
  background: var(--theme-color-10, rgba(251, 114, 153, 0.14));
  color: var(--theme-color, #fb7299);
}
.export-comment-panel .dashboard-overlay .dashboard-charts .chart-bar-row .chart-bar-label {
  width: 52px;
  flex-shrink: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
  color: var(--ec-text-primary);
}
.export-comment-panel .dashboard-overlay .dashboard-charts .chart-bar-row .chart-bar-bg {
  flex-grow: 1;
  background: var(--ec-bar-track);
  height: 7px;
  border-radius: 999px;
  overflow: hidden;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .chart-bar-row .chart-bar-bg .chart-bar-fill {
  background: var(--theme-color, #fb7299);
  height: 100%;
  border-radius: 999px;
  transition: width 0.35s ease;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .chart-bar-row.rank-2 .chart-bar-fill {
  opacity: 0.85;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .chart-bar-row.rank-3 .chart-bar-fill {
  opacity: 0.72;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .chart-bar-row.rank-4 .chart-bar-fill {
  opacity: 0.58;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .chart-bar-row.rank-5 .chart-bar-fill {
  opacity: 0.46;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .chart-bar-row .chart-bar-val {
  width: 74px;
  flex-shrink: 0;
  text-align: right;
  color: var(--ec-text-secondary);
  font-variant-numeric: tabular-nums;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .level-stats-container {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .level-stats-container .level-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .level-stats-container .level-row .level-label {
  width: 32px;
  flex-shrink: 0;
  font-size: 10px;
  font-weight: 700;
  padding: 2px 0;
  border-radius: 4px;
  text-align: center;
  color: #ffffff;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .level-stats-container .level-row .level-label.lv1 {
  background: #adb2b9;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .level-stats-container .level-row .level-label.lv2 {
  background: #56c288;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .level-stats-container .level-row .level-label.lv3 {
  background: #3bb4e8;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .level-stats-container .level-row .level-label.lv4 {
  background: #f59b38;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .level-stats-container .level-row .level-label.lv5 {
  background: #ff7a4d;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .level-stats-container .level-row .level-label.lv6 {
  background: #fb7299;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .level-stats-container .level-row .level-bar-bg {
  flex-grow: 1;
  background: var(--ec-bar-track);
  height: 7px;
  border-radius: 999px;
  overflow: hidden;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .level-stats-container .level-row .level-bar-bg .level-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.35s ease;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .level-stats-container .level-row .level-bar-bg .level-bar-fill.lv1 {
  background: #adb2b9;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .level-stats-container .level-row .level-bar-bg .level-bar-fill.lv2 {
  background: #56c288;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .level-stats-container .level-row .level-bar-bg .level-bar-fill.lv3 {
  background: #3bb4e8;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .level-stats-container .level-row .level-bar-bg .level-bar-fill.lv4 {
  background: #f59b38;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .level-stats-container .level-row .level-bar-bg .level-bar-fill.lv5 {
  background: #ff7a4d;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .level-stats-container .level-row .level-bar-bg .level-bar-fill.lv6 {
  background: #fb7299;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .level-stats-container .level-row .level-val {
  width: 74px;
  flex-shrink: 0;
  text-align: right;
  color: var(--ec-text-secondary);
  font-variant-numeric: tabular-nums;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .gender-ratio-bar {
  display: flex;
  width: 100%;
  height: 8px;
  border-radius: 999px;
  overflow: hidden;
  gap: 2px;
  background: var(--ec-bar-track);
}
.export-comment-panel .dashboard-overlay .dashboard-charts .gender-ratio-bar .gender-ratio-seg {
  height: 100%;
  transition: width 0.35s ease;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .gender-ratio-bar .gender-ratio-seg.male {
  background: #00aeec;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .gender-ratio-bar .gender-ratio-seg.female {
  background: #fb7299;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .gender-ratio-bar .gender-ratio-seg.secret {
  background: #9499a0;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .gender-stats-container {
  display: flex;
  gap: 7px;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .gender-stats-container .gender-item {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 9px;
  border-radius: 8px;
  background: var(--ec-surface-subtle);
}
.export-comment-panel .dashboard-overlay .dashboard-charts .gender-stats-container .gender-item .g-icon {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .gender-stats-container .gender-item.male .g-icon {
  background: rgba(0, 174, 236, 0.14);
  color: #00aeec;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .gender-stats-container .gender-item.female .g-icon {
  background: rgba(251, 114, 153, 0.16);
  color: #fb7299;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .gender-stats-container .gender-item.secret .g-icon {
  background: var(--ec-bar-track);
  color: var(--ec-text-muted);
}
.export-comment-panel .dashboard-overlay .dashboard-charts .gender-stats-container .gender-item .g-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .gender-stats-container .gender-item .g-label {
  font-size: 11px;
  color: var(--ec-text-secondary);
}
.export-comment-panel .dashboard-overlay .dashboard-charts .gender-stats-container .gender-item .g-pct-row {
  display: flex;
  align-items: baseline;
  gap: 4px;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .gender-stats-container .gender-item .g-pct {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--ec-text-primary);
  font-variant-numeric: tabular-nums;
}
.export-comment-panel .dashboard-overlay .dashboard-charts .gender-stats-container .gender-item .g-count {
  font-size: 10.5px;
  color: var(--ec-text-muted);
  font-variant-numeric: tabular-nums;
}
@keyframes beEcPulse {
  0%,
  100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.45;
    transform: scale(0.85);
  }
}
@keyframes beEcSlide {
  0% {
    transform: translateX(-110%);
  }
  100% {
    transform: translateX(330%);
  }
}
`
