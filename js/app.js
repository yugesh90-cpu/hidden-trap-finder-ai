/**
 * Hidden Trap Finder AI — Main Application Controller
 * Security: All untrusted document content is escaped via escapeHtml()
 * before being inserted into the DOM to prevent XSS.
 */

const STORAGE_PREFS_KEY = 'htf_preferences_v1';
const STORAGE_HISTORY_KEY = 'htf_history_v1';

const state = {
  currentPage: 'dashboard',
  selectedMode: 'guardrailed', // 'guardrailed' | 'raw'
  currentFilename: '',
  currentDocText: '',
  currentReport: null,
  selectedHighlightClause: '',
  // API key kept in memory only (not persisted to localStorage for security)
  sessionApiKey: '',
  prefs: {
    model: 'gemini-2.0-flash',
    saveHistory: true,
    defaultMode: 'guardrailed'
  },
  history: []
};

const PAGE_TITLES = {
  dashboard: { title: 'Dashboard', crumb: 'Home / Overview' },
  analyze: { title: 'Analyze Document', crumb: 'Workspace / Analyze' },
  results: { title: 'Analysis Results', crumb: 'Workspace / Results' },
  comparison: { title: 'AI Comparison', crumb: 'Workspace / Raw vs Guardrailed' },
  samples: { title: 'Sample Documents', crumb: 'Library / Demo Agreements' },
  history: { title: 'Analysis History', crumb: 'Library / Past Reports' },
  settings: { title: 'Settings', crumb: 'System / Configuration' },
  about: { title: 'About Project', crumb: 'Info / Documentation' }
};

// ---- Security Utility ----
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

// ---- Toast Notifications ----
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const iconName = type === 'success' ? 'check-circle-2' : type === 'error' ? 'alert-circle' : type === 'warning' ? 'alert-triangle' : 'info';
  toast.innerHTML = `<i data-lucide="${iconName}"></i><span>${escapeHtml(message)}</span>`;
  container.appendChild(toast);
  refreshIcons();
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    toast.style.transition = 'all 0.2s ease';
    setTimeout(() => toast.remove(), 220);
  }, 3400);
}

// ---- Preferences & History Persistence (non-sensitive only) ----
function loadPrefsAndHistory() {
  try {
    const savedPrefs = localStorage.getItem(STORAGE_PREFS_KEY);
    if (savedPrefs) {
      state.prefs = { ...state.prefs, ...JSON.parse(savedPrefs) };
      state.selectedMode = state.prefs.defaultMode || 'guardrailed';
    }
    const savedHistory = localStorage.getItem(STORAGE_HISTORY_KEY);
    if (savedHistory) {
      state.history = JSON.parse(savedHistory);
    }
  } catch (e) {
    // Ignore storage errors gracefully
  }
}

function savePrefs() {
  try {
    localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(state.prefs));
  } catch (e) {}
}

function saveHistory() {
  if (!state.prefs.saveHistory) return;
  try {
    // Store metadata & structured findings only (no API keys)
    const trimmed = state.history.slice(0, 20);
    localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(trimmed));
  } catch (e) {}
}

// ---- Navigation ----
function navigateTo(pageId) {
  if (!PAGE_TITLES[pageId]) pageId = 'dashboard';
  state.currentPage = pageId;

  document.querySelectorAll('.page-section').forEach(sec => {
    sec.classList.toggle('active', sec.id === `page-${pageId}`);
  });

  document.querySelectorAll('.nav-item[data-page]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.page === pageId);
  });

  const info = PAGE_TITLES[pageId];
  document.getElementById('headerPageTitle').textContent = info.title;
  document.getElementById('headerBreadcrumb').textContent = info.crumb;

  // Close mobile drawer if open
  closeMobileSidebar();

  // Trigger page-specific renders
  if (pageId === 'dashboard') renderDashboard();
  if (pageId === 'results') renderResultsPage();
  if (pageId === 'comparison') renderComparisonPage();
  if (pageId === 'history') renderHistoryPage();

  window.scrollTo({ top: 0, behavior: 'smooth' });
  refreshIcons();
}

function toggleSidebarCollapse() {
  const sidebar = document.getElementById('sidebar');
  sidebar.classList.toggle('collapsed');
}

function openMobileSidebar() {
  document.getElementById('sidebar').classList.add('mobile-open');
  document.getElementById('sidebarOverlay').classList.add('open');
}

function closeMobileSidebar() {
  document.getElementById('sidebar').classList.remove('mobile-open');
  document.getElementById('sidebarOverlay').classList.remove('open');
}

// ---- Connection Status Indicator ----
function updateConnectionIndicators() {
  const hasKey = Boolean(state.sessionApiKey && state.sessionApiKey.trim().length > 10);
  const topPill = document.getElementById('headerModePill');
  const sidebarDot = document.getElementById('sidebarStatusDot');
  const sidebarStatusText = document.getElementById('sidebarStatusText');
  const analyzerStatus = document.getElementById('analyzerEngineStatus');
  const settingsStatus = document.getElementById('geminiConnectionBadge');

  if (hasKey) {
    topPill.className = 'mode-pill online';
    topPill.innerHTML = `<span class="status-dot online"></span> Gemini API Ready`;
    sidebarDot.className = 'status-dot online';
    sidebarStatusText.textContent = 'Gemini API Configured';
    if (analyzerStatus) analyzerStatus.innerHTML = `<span class="badge badge-low"><i data-lucide="wifi"></i> Gemini API Ready</span>`;
    if (settingsStatus) settingsStatus.innerHTML = `<span class="badge badge-low">Key Loaded (Session Only)</span>`;
  } else {
    topPill.className = 'mode-pill';
    topPill.innerHTML = `<span class="status-dot offline"></span> Offline Demo Mode Active`;
    sidebarDot.className = 'status-dot offline';
    sidebarStatusText.textContent = 'Offline Demo Mode';
    if (analyzerStatus) analyzerStatus.innerHTML = `<span class="badge badge-medium"><i data-lucide="wifi-off"></i> Offline Demo Mode Active</span>`;
    if (settingsStatus) settingsStatus.innerHTML = `<span class="badge badge-medium">Offline Fallback Active</span>`;
  }
  refreshIcons();
}

// ---- Dashboard Render ----
function renderDashboard() {
  const realCount = state.history.length;
  let highTotal = 0;
  let medTotal = 0;
  let allFindings = 0;

  if (realCount > 0) {
    state.history.forEach(item => {
      highTotal += item.stats.high || 0;
      medTotal += item.stats.medium || 0;
      allFindings += item.stats.total || 0;
    });
    document.getElementById('dashDataNotice').style.display = 'none';
  } else {
    // Clearly labeled illustrative sample figures
    document.getElementById('dashDataNotice').style.display = 'flex';
  }

  document.getElementById('statDocsCount').textContent = realCount > 0 ? realCount : '6';
  document.getElementById('statHighCount').textContent = realCount > 0 ? highTotal : '14';
  document.getElementById('statMedCount').textContent = realCount > 0 ? medTotal : '11';
  document.getElementById('statTotalCount').textContent = realCount > 0 ? allFindings : '32';

  const tbody = document.getElementById('recentActivityBody');
  if (!tbody) return;

  if (state.history.length === 0) {
    const demoRows = [
      { name: 'Hostel Agreement (Sample)', cat: 'Housing', date: 'Demo Data', mode: 'Guardrailed V1', risk: 'High', id: 'hostel' },
      { name: 'Internship Offer Letter (Sample)', cat: 'Career', date: 'Demo Data', mode: 'Guardrailed V1', risk: 'High', id: 'internship' },
      { name: 'Mobile App Privacy Policy (Sample)', cat: 'Digital', date: 'Demo Data', mode: 'Guardrailed V1', risk: 'Medium', id: 'privacy' }
    ];
    tbody.innerHTML = demoRows
      .map(
        r => `
        <tr>
          <td><strong>${escapeHtml(r.name)}</strong></td>
          <td><span class="badge badge-neutral">${escapeHtml(r.cat)}</span></td>
          <td>${escapeHtml(r.date)}</td>
          <td><span class="badge badge-indigo">${escapeHtml(r.mode)}</span></td>
          <td><span class="badge badge-${r.risk.toLowerCase()}">${escapeHtml(r.risk)} Risk</span></td>
          <td><button class="btn btn-secondary btn-sm" onclick="loadSampleAndAnalyze('${r.id}')">Load & Analyze</button></td>
        </tr>`
      )
      .join('');
    return;
  }

  tbody.innerHTML = state.history
    .slice(0, 5)
    .map(item => {
      const riskLabel = item.stats.high > 0 ? 'High' : item.stats.medium > 0 ? 'Medium' : 'Low';
      return `
        <tr>
          <td><strong>${escapeHtml(item.filename)}</strong></td>
          <td><span class="badge badge-neutral">${escapeHtml(item.engine_source === 'gemini_api' ? 'Gemini API' : 'Offline Demo')}</span></td>
          <td>${escapeHtml(new Date(item.timestamp).toLocaleDateString())}</td>
          <td><span class="badge badge-indigo">${item.mode === 'raw' ? 'Raw V0' : 'Guardrailed V1'}</span></td>
          <td><span class="badge badge-${riskLabel.toLowerCase()}">${riskLabel} Risk</span></td>
          <td><button class="btn btn-secondary btn-sm" onclick="openHistoryReport('${item.id}')">View</button></td>
        </tr>`;
    })
    .join('');
}

// ---- Document Input & Mode Selection ----
function updateEditorMeta() {
  const textarea = document.getElementById('docTextarea');
  const counter = document.getElementById('charCounter');
  const text = textarea.value || '';
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  counter.textContent = `${text.length.toLocaleString()} characters • ${words.toLocaleString()} words`;
  state.currentDocText = text;
}

function setSelectedFileDisplay(filename) {
  const bar = document.getElementById('fileMetaBar');
  const nameEl = document.getElementById('selectedFilename');
  state.currentFilename = filename || '';
  if (filename) {
    nameEl.textContent = filename;
    bar.style.display = 'flex';
  } else {
    bar.style.display = 'none';
  }
}

function selectAnalysisMode(mode) {
  state.selectedMode = mode;
  document.getElementById('modeCardRaw').classList.toggle('selected', mode === 'raw');
  document.getElementById('modeCardGuardrailed').classList.toggle('selected', mode === 'guardrailed');
}

function clearDocumentEditor() {
  document.getElementById('docTextarea').value = '';
  document.getElementById('fileInput').value = '';
  setSelectedFileDisplay('');
  updateEditorMeta();
  showToast('Document cleared.', 'info');
}

function resetAnalysisWorkspace() {
  clearDocumentEditor();
  state.currentReport = null;
  state.selectedHighlightClause = '';
  showToast('Workspace and results reset.', 'info');
}

async function handleFileSelection(file) {
  if (!file) return;
  try {
    showToast(`Processing "${file.name}"...`, 'info');
    const extracted = await extractTextFromFile(file);
    document.getElementById('docTextarea').value = extracted;
    setSelectedFileDisplay(file.name);
    updateEditorMeta();
    showToast(`Successfully extracted text from ${file.name}`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ---- Run Document Analysis ----
async function runDocumentAnalysis() {
  const text = document.getElementById('docTextarea').value.trim();
  if (!text) {
    showToast('Please paste agreement text or upload a PDF/TXT file before analyzing.', 'error');
    return;
  }

  const btn = document.getElementById('analyzeSubmitBtn');
  const progressWrap = document.getElementById('analysisProgressWrap');
  const progressFill = document.getElementById('analysisProgressFill');
  const progressLabel = document.getElementById('analysisProgressLabel');

  btn.disabled = true;
  progressWrap.classList.add('active');
  progressFill.style.width = '20%';
  progressLabel.textContent = 'Validating document text...';

  try {
    await new Promise(r => setTimeout(r, 250));
    progressFill.style.width = '50%';

    let guardrailedResult = null;
    let rawResult = null;
    let usedEngine = 'offline_demo';

    if (state.sessionApiKey && state.sessionApiKey.trim().length > 10) {
      progressLabel.textContent = 'Sending document to Google Gemini API...';
      try {
        guardrailedResult = await callGeminiAPI({
          text,
          mode: 'guardrailed',
          apiKey: state.sessionApiKey.trim(),
          model: state.prefs.model
        });
        rawResult = await callGeminiAPI({
          text,
          mode: 'raw',
          apiKey: state.sessionApiKey.trim(),
          model: state.prefs.model
        });
        usedEngine = 'gemini_api';
      } catch (apiErr) {
        showToast(apiErr.message, 'warning');
        guardrailedResult = runOfflineGuardrailedAnalysis(text);
        rawResult = runOfflineRawAnalysis(text);
        usedEngine = 'offline_demo';
      }
    } else {
      progressLabel.textContent = 'Running Offline Rule-Based Analysis Engine...';
      await new Promise(r => setTimeout(r, 300));
      guardrailedResult = runOfflineGuardrailedAnalysis(text);
      rawResult = runOfflineRawAnalysis(text);
      usedEngine = 'offline_demo';
    }

    progressFill.style.width = '90%';
    progressLabel.textContent = 'Building findings report...';
    await new Promise(r => setTimeout(r, 200));

    const stats = computeReportStats(guardrailedResult);
    const report = {
      id: 'rep_' + Date.now(),
      filename: state.currentFilename || 'Pasted Agreement',
      timestamp: new Date().toISOString(),
      mode: state.selectedMode,
      engine_source: usedEngine,
      document_text: text,
      guardrailed: guardrailedResult,
      raw: rawResult,
      stats
    };

    state.currentReport = report;
    state.history.unshift(report);
    saveHistory();

    progressFill.style.width = '100%';
    progressLabel.textContent = 'Analysis complete!';
    showToast(
      usedEngine === 'gemini_api'
        ? 'Analysis complete via Google Gemini API.'
        : 'Analysis complete in Offline Demo Mode.',
      'success'
    );

    navigateTo('results');
  } catch (err) {
    showToast(err.message || 'Analysis failed.', 'error');
  } finally {
    btn.disabled = false;
    setTimeout(() => {
      progressWrap.classList.remove('active');
      progressFill.style.width = '0%';
    }, 500);
  }
}

function computeReportStats(guardrailed) {
  const cats = guardrailed?.categories || {};
  const all = [
    ...(cats.hidden_charges?.findings || []),
    ...(cats.data_privacy?.findings || []),
    ...(cats.lock_in_exit?.findings || [])
  ];
  return {
    high: all.filter(f => f.risk_level === 'High').length,
    medium: all.filter(f => f.risk_level === 'Medium').length,
    low: all.filter(f => f.risk_level === 'Low').length,
    total: all.length
  };
}

// ---- Results Page Render ----
function renderResultsPage() {
  const container = document.getElementById('resultsContent');
  const empty = document.getElementById('resultsEmptyState');

  if (!state.currentReport) {
    container.style.display = 'none';
    empty.style.display = 'block';
    return;
  }

  container.style.display = 'block';
  empty.style.display = 'none';

  const r = state.currentReport;
  const s = r.stats;

  document.getElementById('resFilename').textContent = r.filename;
  document.getElementById('resDate').textContent = new Date(r.timestamp).toLocaleString();
  document.getElementById('resModeBadge').textContent = r.mode === 'raw' ? 'Raw AI Mode (V0)' : 'Guardrailed AI Mode (V1)';
  document.getElementById('resSourceBadge').textContent =
    r.engine_source === 'gemini_api' ? 'Google Gemini API' : 'Offline Demo Mode (Rule-Based)';
  document.getElementById('resSummaryText').textContent = r.guardrailed.document_summary;

  document.getElementById('resHighCount').textContent = s.high;
  document.getElementById('resMedCount').textContent = s.medium;
  document.getElementById('resLowCount').textContent = s.low;
  document.getElementById('resTotalCount').textContent = s.total;

  // Donut Chart
  const donut = document.getElementById('riskDonutChart');
  document.getElementById('donutTotalNum').textContent = s.total;
  if (s.total > 0) {
    const pHigh = (s.high / s.total) * 100;
    const pMed = pHigh + (s.medium / s.total) * 100;
    donut.style.background = `conic-gradient(#DC2626 0% ${pHigh}%, #D97706 ${pHigh}% ${pMed}%, #16A34A ${pMed}% 100%)`;
  } else {
    donut.style.background = `conic-gradient(#E2E8F0 0% 100%)`;
  }

  // Raw AI notice if user selected Raw mode
  const rawBox = document.getElementById('resultsRawWarningBox');
  if (r.mode === 'raw') {
    rawBox.style.display = 'block';
    document.getElementById('resultsRawSummaryContent').textContent = r.raw?.raw_summary || '';
  } else {
    rawBox.style.display = 'none';
  }

  // Render the 3 main cards
  renderCategoryCard('hidden_charges', 'cardHiddenChargesBody', 'countHiddenCharges');
  renderCategoryCard('data_privacy', 'cardDataPrivacyBody', 'countDataPrivacy');
  renderCategoryCard('lock_in_exit', 'cardLockInExitBody', 'countLockInExit');

  // Render Split-Screen Document Highlighting Preview
  renderSplitHighlightView(r.document_text, state.selectedHighlightClause);
  refreshIcons();
}

function renderCategoryCard(catKey, bodyId, countId) {
  const findings = state.currentReport?.guardrailed?.categories?.[catKey]?.findings || [];
  document.getElementById(countId).textContent = `${findings.length} ${findings.length === 1 ? 'finding' : 'findings'}`;
  const body = document.getElementById(bodyId);

  if (findings.length === 0) {
    body.innerHTML = `
      <div class="empty-category">
        <i data-lucide="info"></i>
        <span>Not mentioned in the provided document.</span>
      </div>`;
    return;
  }

  body.innerHTML = findings
    .map((f, idx) => {
      const riskLower = f.risk_level.toLowerCase();
      const uid = `${catKey}_${idx}`;
      const encodedClause = encodeURIComponent(f.original_clause);
      return `
        <div class="finding-item risk-${riskLower} ${idx === 0 ? 'expanded' : ''}" id="finding-${uid}">
          <div class="finding-head" onclick="toggleFinding('${uid}')">
            <div class="finding-title-wrap">
              <div class="finding-summary">${escapeHtml(f.simple_explanation)}</div>
              <div class="finding-tags">
                <span class="badge badge-${riskLower}">${escapeHtml(f.risk_level)} Risk</span>
                <span class="badge badge-neutral">${escapeHtml(f.finding_type)}</span>
              </div>
            </div>
            <i data-lucide="chevron-down"></i>
          </div>
          <div class="finding-details">
            <div class="detail-block">
              <div class="detail-label">Original Clause (Exact Quotation)</div>
              <div class="clause-quote">"${escapeHtml(f.original_clause)}"</div>
            </div>
            <div class="detail-block">
              <div class="detail-label">Why It Matters</div>
              <div class="detail-text">${escapeHtml(f.why_it_matters)}</div>
            </div>
            <div class="detail-block">
              <div class="detail-label">Recommended Action</div>
              <div class="detail-text">${escapeHtml(f.recommended_action)}</div>
            </div>
            <div class="finding-actions">
              <button class="btn btn-secondary btn-sm" onclick="copyFindingText('${catKey}', ${idx})">
                <i data-lucide="copy"></i> Copy Finding
              </button>
              <button class="btn btn-primary btn-sm" onclick="highlightClauseInDoc(decodeURIComponent('${encodedClause}'))">
                <i data-lucide="highlighter"></i> View in Document
              </button>
            </div>
          </div>
        </div>`;
    })
    .join('');
}

function toggleFinding(uid) {
  const el = document.getElementById(`finding-${uid}`);
  if (el) el.classList.toggle('expanded');
}

function copyFindingText(catKey, idx) {
  const f = state.currentReport?.guardrailed?.categories?.[catKey]?.findings?.[idx];
  if (!f) return;
  const formatted =
    `Category: ${catKey.toUpperCase()}\n` +
    `Risk Level: ${f.risk_level} (${f.finding_type})\n` +
    `Original Clause: "${f.original_clause}"\n` +
    `Explanation: ${f.simple_explanation}\n` +
    `Why It Matters: ${f.why_it_matters}\n` +
    `Recommended Action: ${f.recommended_action}`;
  navigator.clipboard.writeText(formatted).then(
    () => showToast('Finding copied to clipboard.', 'success'),
    () => showToast('Unable to copy to clipboard.', 'error')
  );
}

function highlightClauseInDoc(clause) {
  state.selectedHighlightClause = clause;
  renderSplitHighlightView(state.currentReport?.document_text || '', clause);
  const splitEl = document.getElementById('splitReviewSection');
  if (splitEl) splitEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
  showToast('Clause highlighted in the source document preview.', 'info');
}

function renderSplitHighlightView(docText, clause) {
  const docPane = document.getElementById('splitDocPreview');
  const notePane = document.getElementById('splitClauseDetail');
  if (!docPane || !notePane) return;

  if (!docText) {
    docPane.textContent = 'No document loaded.';
    return;
  }

  if (clause && docText.toLowerCase().includes(clause.toLowerCase().slice(0, 32))) {
    const idx = docText.toLowerCase().indexOf(clause.toLowerCase().slice(0, 32));
    const endIdx = Math.min(docText.length, idx + clause.length);
    const before = escapeHtml(docText.slice(0, idx));
    const mid = escapeHtml(docText.slice(idx, endIdx));
    const after = escapeHtml(docText.slice(endIdx));
    docPane.innerHTML = `${before}<mark class="doc-highlight" id="activeDocHighlight">${mid}</mark>${after}`;
    notePane.innerHTML = `
      <div class="detail-label">Selected Source Clause</div>
      <div class="clause-quote" style="margin-bottom:12px;">"${escapeHtml(clause)}"</div>
      <p class="detail-text" style="color:var(--text-secondary);">This excerpt is matched directly against the extracted document text to verify accuracy and prevent hallucinated claims.</p>`;
  } else {
    docPane.textContent = docText;
    notePane.innerHTML = `<p class="detail-text" style="color:var(--text-secondary);">Click <strong>"View in Document"</strong> on any finding card above to highlight its exact sentence inside the original agreement.</p>`;
  }
}

// ---- Comparison Page ----
function renderComparisonPage() {
  const rawEl = document.getElementById('compareRawOutput');
  const guardEl = document.getElementById('compareGuardedOutput');
  const empty = document.getElementById('compareEmpty');
  const grid = document.getElementById('compareGrid');

  if (!state.currentReport) {
    empty.style.display = 'block';
    grid.style.display = 'none';
    return;
  }

  empty.style.display = 'none';
  grid.style.display = 'grid';

  rawEl.textContent = state.currentReport.raw?.raw_summary || 'No Raw AI output available.';

  const cats = state.currentReport.guardrailed.categories;
  const sections = [
    { key: 'hidden_charges', label: 'Hidden Charges' },
    { key: 'data_privacy', label: 'Data / Privacy' },
    { key: 'lock_in_exit', label: 'Lock-in / Exit' }
  ];

  guardEl.innerHTML = sections
    .map(sec => {
      const list = cats[sec.key]?.findings || [];
      if (list.length === 0) {
        return `<div style="margin-bottom:14px;"><strong>${sec.label}</strong><div class="badge badge-neutral" style="margin-left:8px;">Missing Information</div><p style="font-size:0.82rem;color:var(--text-secondary);margin-top:4px;">Not mentioned in the provided document.</p></div>`;
      }
      return `
        <div style="margin-bottom:16px;">
          <strong>${sec.label}</strong>
          <span class="badge badge-low" style="margin-left:8px;">Supported by Document (${list.length})</span>
          <ul style="margin-top:6px;padding-left:18px;font-size:0.82rem;">
            ${list.map(f => `<li style="margin-bottom:6px;"><span class="badge badge-${f.risk_level.toLowerCase()}" style="margin-right:4px;">${f.risk_level}</span> ${escapeHtml(f.simple_explanation)}</li>`).join('')}
          </ul>
        </div>`;
    })
    .join('');
}

// ---- Sample Documents Page ----
function renderSampleDocuments() {
  const grid = document.getElementById('samplesGrid');
  if (!grid || typeof SAMPLE_DOCUMENTS === 'undefined') return;

  grid.innerHTML = SAMPLE_DOCUMENTS.map(
    doc => `
      <div class="sample-card">
        <div>
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <div class="stat-icon indigo"><i data-lucide="${doc.icon}"></i></div>
            <span class="badge badge-indigo">${escapeHtml(doc.badge)}</span>
          </div>
          <h3>${escapeHtml(doc.title)}</h3>
          <p>${escapeHtml(doc.description)}</p>
        </div>
        <div class="sample-card-actions">
          <button class="btn btn-secondary btn-sm" style="flex:1;" onclick="previewSample('${doc.id}')">
            <i data-lucide="eye"></i> Preview
          </button>
          <button class="btn btn-primary btn-sm" style="flex:1;" onclick="loadSampleIntoEditor('${doc.id}')">
            <i data-lucide="upload"></i> Load Sample
          </button>
        </div>
      </div>`
  ).join('');
  refreshIcons();
}

function previewSample(id) {
  const doc = SAMPLE_DOCUMENTS.find(s => s.id === id);
  if (!doc) return;
  document.getElementById('modalTitle').textContent = `${doc.title} (Demo Content)`;
  document.getElementById('modalBody').textContent = doc.content;
  document.getElementById('modalLoadBtn').onclick = () => {
    closeModal();
    loadSampleIntoEditor(id);
  };
  document.getElementById('previewModal').classList.add('open');
}

function closeModal() {
  document.getElementById('previewModal').classList.remove('open');
}

function loadSampleIntoEditor(id) {
  const doc = SAMPLE_DOCUMENTS.find(s => s.id === id);
  if (!doc) return;
  document.getElementById('docTextarea').value = doc.content;
  setSelectedFileDisplay(`${doc.title} (Sample Demo)`);
  updateEditorMeta();
  navigateTo('analyze');
  showToast(`Loaded "${doc.title}" into the analyzer.`, 'success');
}

function loadSampleAndAnalyze(id) {
  loadSampleIntoEditor(id);
  setTimeout(() => runDocumentAnalysis(), 150);
}

// ---- Analysis History Page ----
function renderHistoryPage() {
  const query = (document.getElementById('historySearch')?.value || '').toLowerCase();
  const modeFilter = document.getElementById('historyModeFilter')?.value || 'all';
  const sortOrder = document.getElementById('historySort')?.value || 'newest';

  let list = [...state.history];
  if (query) {
    list = list.filter(item => item.filename.toLowerCase().includes(query));
  }
  if (modeFilter !== 'all') {
    list = list.filter(item => item.mode === modeFilter);
  }
  list.sort((a, b) =>
    sortOrder === 'newest'
      ? new Date(b.timestamp) - new Date(a.timestamp)
      : new Date(a.timestamp) - new Date(b.timestamp)
  );

  const empty = document.getElementById('historyEmpty');
  const tableCard = document.getElementById('historyTableCard');
  const tbody = document.getElementById('historyTableBody');

  if (list.length === 0) {
    empty.style.display = 'block';
    tableCard.style.display = 'none';
    return;
  }

  empty.style.display = 'none';
  tableCard.style.display = 'block';

  tbody.innerHTML = list
    .map(item => {
      const riskLabel = item.stats.high > 0 ? 'High' : item.stats.medium > 0 ? 'Medium' : 'Low';
      return `
        <tr>
          <td><strong>${escapeHtml(item.filename)}</strong></td>
          <td>${escapeHtml(new Date(item.timestamp).toLocaleString())}</td>
          <td><span class="badge badge-indigo">${item.mode === 'raw' ? 'Raw V0' : 'Guardrailed V1'}</span></td>
          <td>${item.stats.total} findings</td>
          <td><span class="badge badge-${riskLabel.toLowerCase()}">${riskLabel} Risk</span></td>
          <td>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-secondary btn-sm" onclick="openHistoryReport('${item.id}')">View</button>
              <button class="btn btn-danger btn-sm" onclick="deleteHistoryItem('${item.id}')"><i data-lucide="trash-2"></i></button>
            </div>
          </td>
        </tr>`;
    })
    .join('');
  refreshIcons();
}

function openHistoryReport(id) {
  const item = state.history.find(h => h.id === id);
  if (!item) return;
  state.currentReport = item;
  state.selectedHighlightClause = '';
  navigateTo('results');
}

function deleteHistoryItem(id) {
  state.history = state.history.filter(h => h.id !== id);
  saveHistory();
  renderHistoryPage();
  renderDashboard();
  showToast('History entry deleted.', 'info');
}

function clearAllHistory() {
  state.history = [];
  try { localStorage.removeItem(STORAGE_HISTORY_KEY); } catch (e) {}
  renderHistoryPage();
  renderDashboard();
  showToast('All local analysis history cleared.', 'info');
}

// ---- Settings ----
function applySettingsForm() {
  const key = document.getElementById('apiKeyInput').value.trim();
  state.sessionApiKey = key;
  state.prefs.model = document.getElementById('geminiModelSelect').value;
  state.prefs.defaultMode = document.getElementById('defaultModeSelect').value;
  state.prefs.saveHistory = document.getElementById('saveHistoryToggle').checked;
  state.selectedMode = state.prefs.defaultMode;
  savePrefs();
  updateConnectionIndicators();
  showToast(
    key ? 'Gemini API key loaded into session memory (never hardcoded).' : 'Saved settings. Offline Demo Mode active.',
    'success'
  );
}

// ---- Export PDF ----
function handleExportPdf() {
  if (!state.currentReport) {
    showToast('No analysis report available to export.', 'warning');
    return;
  }
  try {
    downloadAnalysisPdfReport(state.currentReport);
    showToast('PDF report downloaded successfully.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ---- Initialization ----
document.addEventListener('DOMContentLoaded', () => {
  loadPrefsAndHistory();

  // Populate settings fields
  document.getElementById('geminiModelSelect').value = state.prefs.model;
  document.getElementById('defaultModeSelect').value = state.prefs.defaultMode;
  document.getElementById('saveHistoryToggle').checked = state.prefs.saveHistory;
  selectAnalysisMode(state.selectedMode);

  // Sidebar nav listeners
  document.querySelectorAll('.nav-item[data-page]').forEach(btn => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.page));
  });

  // File input & Drag-and-Drop
  const fileInput = document.getElementById('fileInput');
  fileInput.addEventListener('change', e => {
    if (e.target.files?.[0]) handleFileSelection(e.target.files[0]);
  });

  const dropzone = document.getElementById('dropzone');
  dropzone.addEventListener('dragover', e => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', e => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    if (e.dataTransfer.files?.[0]) handleFileSelection(e.dataTransfer.files[0]);
  });

  // Editor counter
  document.getElementById('docTextarea').addEventListener('input', updateEditorMeta);

  // Render initial sections
  renderSampleDocuments();
  updateConnectionIndicators();
  renderDashboard();
  refreshIcons();
});
