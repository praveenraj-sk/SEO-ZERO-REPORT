const REPORT_STEPS = [
  { id: 'data-loading', label: 'Loading Data from Database' },
  { id: 'data-processing', label: 'Processing & Scoring Data' },
  { id: 'insight-generation', label: 'Generating Insights' },
  { id: 'report-rendering', label: 'Rendering Report' },
];

const EXTRACTION_STEPS = [
  { id: 'page-indexing', label: 'Counting Indexed Pages' },
  { id: 'seo-extraction', label: 'Extracting SEO Metrics (Semrush)' },
  { id: 'web-vitals', label: 'Analyzing Core Web Vitals' },
  { id: 'onpage-analysis', label: 'On-Page SEO Analysis' },
  { id: 'platform-detection', label: 'Detecting Website Platforms' },
  { id: 'site-info', label: 'Detecting Business Info' },
  { id: 'gbp-analysis', label: 'Google Business Profile Analysis' },
];

const MODULE_LABELS = {
  'page-indexing': 'Pages',
  'seo-extraction': 'SEO',
  'web-vitals': 'Vitals',
  'onpage-analysis': 'OnPage',
  'platform-detection': 'Platform',
  'site-info': 'SiteInfo',
  'gbp-analysis': 'GBP',
};

const form = document.getElementById('reportForm');
const submitBtn = document.getElementById('submitBtn');
const progressPanel = document.getElementById('progressPanel');
const stepList = document.getElementById('stepList');
const progressError = document.getElementById('progressError');
const clientSelect = document.getElementById('clientSelect');
const domainPicker = document.getElementById('domainPicker');
const selectedInfo = document.getElementById('selectedInfo');
const selectedCount = document.getElementById('selectedCount');
const refreshBtn = document.getElementById('refreshDomains');
const logoInput = document.getElementById('logoInput');
const logoPreview = document.getElementById('logoPreview');

// Re-extract modal elements
const reextractModal = document.getElementById('reextractModal');
const reextractDomain = document.getElementById('reextractDomain');
const reextractForm = document.getElementById('reextractForm');
const reextractService = document.getElementById('reextractService');
const reextractLocation = document.getElementById('reextractLocation');
const reextractStartBtn = document.getElementById('reextractStartBtn');
const reextractSteps = document.getElementById('reextractSteps');
const reextractError = document.getElementById('reextractError');
const reextractSuccess = document.getElementById('reextractSuccess');
const modalClose = document.getElementById('modalClose');

let logoBase64 = null;
let allDomains = []; // all domains from DB
let competitorOrder = []; // tracks check order: [first_checked_domain, second_checked_domain, ...]

// ===== Keyword Selection =====
const MAX_KW_CLIENT = 10;
const MAX_KW_COMPETITOR = 3;
const kwCache = {};          // { domain: KeywordEntry[] }
const kwSelections = {};     // { domain: string[] } — ordered selected keyword strings

// Logo upload
logoPreview.addEventListener('click', () => logoInput.click());
logoInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    logoBase64 = ev.target.result;
    logoPreview.innerHTML = `<img src="${logoBase64}" alt="Logo">`;
  };
  reader.readAsDataURL(file);
});

// Close modal
modalClose.addEventListener('click', () => {
  reextractModal.style.display = 'none';
});
reextractModal.addEventListener('click', (e) => {
  if (e.target === reextractModal) reextractModal.style.display = 'none';
});

// Load domains from DB into both client dropdown and competitor list
async function loadDomains() {
  clientSelect.innerHTML = '<option value="">Loading...</option>';
  domainPicker.innerHTML = '<p class="loading-text">Loading domains...</p>';
  competitorOrder = [];

  try {
    const res = await fetch('/api/domains');
    const data = await res.json();

    if (!data.success || data.domains.length === 0) {
      clientSelect.innerHTML = '<option value="">No domains in DB</option>';
      domainPicker.innerHTML = '<p class="empty-text">No domains in database. <a href="/">Extract data first</a></p>';
      return;
    }

    allDomains = data.domains;
    buildClientDropdown();
    buildCompetitorList();
  } catch (err) {
    clientSelect.innerHTML = '<option value="">Error loading</option>';
    domainPicker.innerHTML = `<p class="empty-text">Error: ${err.message}</p>`;
  }
}

function buildClientDropdown() {
  const currentClient = clientSelect.value;
  clientSelect.innerHTML = '<option value="">-- Select client --</option>';
  allDomains.forEach((d) => {
    const opt = document.createElement('option');
    opt.value = d.domain;
    opt.textContent = d.domain;
    clientSelect.appendChild(opt);
  });
  // Restore previous selection if still valid
  if (currentClient && allDomains.find(d => d.domain === currentClient)) {
    clientSelect.value = currentClient;
  }
}

function buildCompetitorList() {
  const client = clientSelect.value;
  domainPicker.innerHTML = '';
  competitorOrder = [];

  const competitors = allDomains.filter(d => d.domain !== client);

  if (competitors.length === 0) {
    domainPicker.innerHTML = '<p class="empty-text">No other domains available as competitors.</p>';
    updateSelectedCount();
    return;
  }

  competitors.forEach((d) => {
    const item = document.createElement('div');
    item.className = 'domain-check-item';

    const modules = d.modules || [];
    const allModules = Object.keys(MODULE_LABELS);
    const lastUpdate = d.updated_at ? new Date(d.updated_at).toLocaleDateString() : '';

    const badgesHtml = allModules.map((m) => {
      const present = modules.includes(m);
      return `<span class="module-badge ${present ? 'active' : 'missing'}" title="${m}">${MODULE_LABELS[m]}</span>`;
    }).join('');

    item.innerHTML = `
      <input type="checkbox" name="selected_domains" value="${d.domain}" id="comp-${d.domain}">
      <div class="domain-check-info" style="flex:1;min-width:0;">
        <div class="domain-check-top">
          <label class="domain-check-name" for="comp-${d.domain}">${d.domain}</label>
          <button type="button" class="reextract-btn" data-domain="${d.domain}" title="Re-extract this domain">Re-extract</button>
        </div>
        <div class="domain-check-modules">${badgesHtml}</div>
        <span class="domain-check-meta">${modules.length}/7 modules${lastUpdate ? ' \u00b7 Updated ' + lastUpdate : ''}</span>
        <div class="kw-picker-wrap" id="kw-wrap-${d.domain}"></div>
      </div>
    `;
    domainPicker.appendChild(item);
  });

  // Checkbox order tracking + keyword loading
  domainPicker.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const domain = cb.value;
      const kwWrap = document.getElementById(`kw-wrap-${domain}`);
      if (cb.checked) {
        if (!competitorOrder.includes(domain)) competitorOrder.push(domain);
        if (kwWrap) loadKeywordsFor(domain, kwWrap);
      } else {
        competitorOrder = competitorOrder.filter(d => d !== domain);
        if (kwWrap) kwWrap.innerHTML = '';
        delete kwSelections[domain];
      }
      updateSelectedCount();
    });
  });

  // Re-extract button handlers
  domainPicker.querySelectorAll('.reextract-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openReextractModal(btn.dataset.domain);
    });
  });

  updateSelectedCount();
}

// When client changes, rebuild competitor list + load client keywords
clientSelect.addEventListener('change', () => {
  buildCompetitorList();
  const client = clientSelect.value;
  if (client) {
    loadKeywordsFor(client, document.getElementById('clientKeywords'));
  } else {
    document.getElementById('clientKeywords').innerHTML = '';
  }
});

function updateSelectedCount() {
  selectedCount.textContent = competitorOrder.length;
  selectedInfo.style.display = competitorOrder.length > 0 ? 'block' : 'none';
}

refreshBtn.addEventListener('click', loadDomains);

// ===== Re-extract single domain =====

function openReextractModal(domain) {
  reextractDomain.textContent = domain;
  reextractService.value = '';
  reextractLocation.value = '';
  reextractError.style.display = 'none';
  reextractSuccess.style.display = 'none';
  reextractForm.style.display = 'block';
  reextractSteps.style.display = 'none';
  reextractSteps.innerHTML = '';
  reextractModal.style.display = 'flex';
}

reextractStartBtn.addEventListener('click', () => {
  const domain = reextractDomain.textContent;
  const service = reextractService.value.trim();
  const location = reextractLocation.value.trim();

  if (!service || !location) {
    reextractError.textContent = 'Service and location are required.';
    reextractError.style.display = 'block';
    return;
  }

  reextractError.style.display = 'none';
  reextractForm.style.display = 'none';
  reextractSteps.style.display = 'block';

  EXTRACTION_STEPS.forEach((step) => {
    const li = document.createElement('li');
    li.className = 'step-item';
    li.id = `re-step-${step.id}`;
    li.innerHTML = `
      <div class="step-icon pending"></div>
      <span class="step-label">${step.label}</span>
      <span class="step-detail"></span>
    `;
    reextractSteps.appendChild(li);
  });

  fetch('/extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ service, location, domains: [domain], force: true }),
  })
  .then((res) => res.json())
  .then((result) => {
    if (!result.success) {
      reextractError.textContent = result.error;
      reextractError.style.display = 'block';
      return;
    }

    const evtSource = new EventSource(`/extract/stream/${result.run_id}`);
    evtSource.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.type === 'step_update') {
        const li = document.getElementById(`re-step-${msg.data.id}`);
        if (!li) return;
        const icon = li.querySelector('.step-icon');
        const detailEl = li.querySelector('.step-detail');
        icon.className = `step-icon ${msg.data.status}`;
        li.className = `step-item ${msg.data.status === 'running' ? 'active' : msg.data.status}`;
        if (msg.data.status === 'done') icon.textContent = '\u2713';
        else if (msg.data.status === 'error') icon.textContent = '\u2717';
        else icon.textContent = '';
        if (msg.data.detail) detailEl.textContent = msg.data.detail;
        if (msg.data.error) detailEl.textContent = msg.data.error;
      }
      if (msg.type === 'extraction_complete') {
        evtSource.close();
        reextractSuccess.innerHTML = `Done! <strong>${domain}</strong> data refreshed. <button type="button" class="refresh-btn" onclick="document.getElementById('reextractModal').style.display='none'; loadDomains();">Close & Refresh</button>`;
        reextractSuccess.style.display = 'block';
      }
      if (msg.type === 'pipeline_error') {
        evtSource.close();
        reextractError.textContent = msg.data.error;
        reextractError.style.display = 'block';
      }
    };
    evtSource.onerror = () => {
      evtSource.close();
      reextractError.textContent = 'Connection lost.';
      reextractError.style.display = 'block';
    };
  })
  .catch((err) => {
    reextractError.textContent = 'Error: ' + err.message;
    reextractError.style.display = 'block';
  });
});

// ===== Keyword Picker =====

async function loadKeywordsFor(domain, container) {
  container.innerHTML = '<span style="font-size:11px;color:var(--text-muted);">Loading keywords…</span>';

  let keywords = kwCache[domain];
  if (!keywords) {
    try {
      const res = await fetch(`/api/keywords/${encodeURIComponent(domain)}`);
      const data = await res.json();
      keywords = data.keywords || [];
      kwCache[domain] = keywords;
    } catch {
      keywords = [];
    }
  }

  if (keywords.length === 0) {
    container.innerHTML = '<div class="kw-empty">No keywords found for this domain</div>';
    return;
  }

  // Sort by relevance then volume
  const sorted = [...keywords].sort((a, b) => {
    if ((b.relevance_score || 0) !== (a.relevance_score || 0)) return (b.relevance_score || 0) - (a.relevance_score || 0);
    return (Number(b.volume) || 0) - (Number(a.volume) || 0);
  });

  const isClient = domain === clientSelect.value;
  const maxKw = isClient ? MAX_KW_CLIENT : MAX_KW_COMPETITOR;

  // Pre-select first N if not already set
  if (!kwSelections[domain]) {
    kwSelections[domain] = sorted.slice(0, maxKw).map(k => k.keyword);
  }

  renderKwPicker(domain, sorted, container, maxKw);
}

function renderKwPicker(domain, keywords, container, maxKw) {
  const sel = kwSelections[domain] || [];
  const countClass = sel.length >= maxKw ? 'kw-count full' : 'kw-count';

  let html = `<div class="kw-picker-label">Top Keywords <span class="${countClass}">${sel.length}/${maxKw}</span></div>`;
  html += '<div class="kw-picker">';

  keywords.forEach((kw) => {
    const checked = sel.includes(kw.keyword);
    const order = checked ? sel.indexOf(kw.keyword) + 1 : '';
    const vol = Number(kw.volume) || 0;
    const volStr = vol >= 1000 ? (vol / 1000).toFixed(1) + 'K' : String(vol);

    html += `<div class="kw-row${checked ? ' checked' : ''}" data-domain="${domain}" data-kw="${escapeAttr(kw.keyword)}">
      <input type="checkbox" ${checked ? 'checked' : ''}>
      <span class="kw-badge">${order}</span>
      <span class="kw-text" title="${escapeAttr(kw.keyword)}">${escapeHtml(kw.keyword)}</span>
      <span class="kw-vol">${volStr}</span>
      <span class="kw-pos">#${kw.position || '—'}</span>
    </div>`;
  });

  html += '</div>';
  container.innerHTML = html;

  // Bind click handlers
  container.querySelectorAll('.kw-row').forEach((row) => {
    row.addEventListener('click', (e) => {
      if (e.target.tagName === 'INPUT') e.preventDefault(); // we handle state manually
      toggleKw(row.dataset.domain, row.dataset.kw, container, keywords, maxKw);
    });
  });
}

function toggleKw(domain, keyword, container, keywords, maxKw) {
  if (!kwSelections[domain]) kwSelections[domain] = [];
  const sel = kwSelections[domain];
  const idx = sel.indexOf(keyword);

  if (idx >= 0) {
    sel.splice(idx, 1);
  } else {
    if (sel.length >= maxKw) return; // silently ignore
    sel.push(keyword);
  }

  renderKwPicker(domain, keywords, container, maxKw);
}

function escapeHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
function escapeAttr(s) {
  return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ===== Report Generation =====

function renderSteps() {
  stepList.innerHTML = '';
  REPORT_STEPS.forEach((step) => {
    const li = document.createElement('li');
    li.className = 'step-item';
    li.id = `step-${step.id}`;
    li.innerHTML = `
      <div class="step-icon pending"></div>
      <span class="step-label">${step.label}</span>
      <span class="step-detail"></span>
    `;
    stepList.appendChild(li);
  });
}

function updateStep(stepId, status, detail, error) {
  const li = document.getElementById(`step-${stepId}`);
  if (!li) return;
  const icon = li.querySelector('.step-icon');
  const detailEl = li.querySelector('.step-detail');
  icon.className = `step-icon ${status}`;
  li.className = `step-item ${status === 'running' ? 'active' : status}`;
  if (status === 'done') icon.textContent = '\u2713';
  else if (status === 'error') icon.textContent = '\u2717';
  else icon.textContent = '';
  if (detail) detailEl.textContent = detail;
  if (error) detailEl.textContent = error;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  submitBtn.disabled = true;

  progressPanel.classList.add('active');
  progressError.style.display = 'none';
  renderSteps();

  const client = clientSelect.value;
  if (!client) {
    progressError.textContent = 'Select a client domain.';
    progressError.style.display = 'block';
    submitBtn.disabled = false;
    return;
  }

  if (competitorOrder.length === 0) {
    progressError.textContent = 'Select at least 1 competitor.';
    progressError.style.display = 'block';
    submitBtn.disabled = false;
    return;
  }

  const data = {
    client,
    competitors: competitorOrder,
    logo: logoBase64,
    keyword_selections: kwSelections,
  };

  try {
    const res = await fetch('/report/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const result = await res.json();

    if (!result.success) {
      progressError.textContent = result.error;
      progressError.style.display = 'block';
      submitBtn.disabled = false;
      return;
    }

    const evtSource = new EventSource(`/report/stream/${result.run_id}`);
    evtSource.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.type === 'step_update') {
        updateStep(msg.data.id, msg.data.status, msg.data.detail, msg.data.error);
      }
      if (msg.type === 'pipeline_complete') {
        evtSource.close();
        setTimeout(() => {
          window.location.href = `/editor/${msg.data.report_id}`;
        }, 500);
      }
      if (msg.type === 'pipeline_error') {
        evtSource.close();
        progressError.textContent = msg.data.error;
        progressError.style.display = 'block';
        submitBtn.disabled = false;
      }
    };
    evtSource.onerror = () => {
      evtSource.close();
      progressError.textContent = 'Connection lost. Check terminal for errors.';
      progressError.style.display = 'block';
      submitBtn.disabled = false;
    };
  } catch (err) {
    progressError.textContent = 'Connection error: ' + err.message;
    progressError.style.display = 'block';
    submitBtn.disabled = false;
  }
});

// Initial load
loadDomains();
