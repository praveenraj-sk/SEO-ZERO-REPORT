const EXTRACTION_STEPS = [
  { id: 'page-indexing', label: 'Counting Indexed Pages' },
  { id: 'seo-extraction', label: 'Extracting SEO Metrics (Semrush)' },
  { id: 'web-vitals', label: 'Analyzing Core Web Vitals' },
  { id: 'onpage-analysis', label: 'On-Page SEO Analysis' },
  { id: 'platform-detection', label: 'Detecting Website Platforms' },
  { id: 'site-info', label: 'Detecting Business Info' },
  { id: 'gbp-analysis', label: 'Google Business Profile Analysis' },
];

const form = document.getElementById('extractForm');
const submitBtn = document.getElementById('submitBtn');
const progressPanel = document.getElementById('progressPanel');
const stepList = document.getElementById('stepList');
const progressError = document.getElementById('progressError');
const progressSuccess = document.getElementById('progressSuccess');
const progressDomainLabel = document.getElementById('progressDomainLabel');
const fillDummy = document.getElementById('fillDummy');
const addDomainBtn = document.getElementById('addDomainBtn');
const domainList = document.getElementById('domainList');

let domainCount = 1;

// Add domain row
addDomainBtn.addEventListener('click', () => {
  domainCount++;
  const row = makeDomainRow(domainCount);
  domainList.appendChild(row);
  row.querySelector('.domain-input').focus();
});

// Remove domain row
domainList.addEventListener('click', (e) => {
  if (e.target.classList.contains('remove-domain')) {
    const rows = domainList.querySelectorAll('.domain-row');
    if (rows.length > 1) {
      e.target.closest('.domain-row').remove();
    }
  }

  // Toggle URL section
  if (e.target.classList.contains('url-toggle')) {
    const row = e.target.closest('.domain-row');
    const section = row.querySelector('.url-section');
    const isOpen = section.classList.toggle('open');
    e.target.textContent = isOpen ? '▼ URLs' : '+ URLs';
    e.target.classList.toggle('active', isOpen);
  }

  // Toggle Maps section
  if (e.target.classList.contains('maps-toggle')) {
    const row = e.target.closest('.domain-row');
    const section = row.querySelector('.maps-section');
    const isOpen = section.classList.toggle('open');
    e.target.textContent = isOpen ? '▼ Maps' : '+ Maps';
    e.target.classList.toggle('active', isOpen);
  }
});

// When competitor is checked, hide and clear URL section only (Maps stays — GBP runs for competitors too)
domainList.addEventListener('change', (e) => {
  if (e.target.classList.contains('competitor-check')) {
    const row = e.target.closest('.domain-row');
    const urlSection = row.querySelector('.url-section');
    const urlToggle = row.querySelector('.url-toggle');
    if (e.target.checked) {
      urlSection.classList.remove('open');
      urlSection.querySelector('.url-input').value = '';
      urlToggle.textContent = '+ URLs';
      urlToggle.classList.remove('active');
      urlToggle.style.visibility = 'hidden';
    } else {
      urlToggle.style.visibility = 'visible';
    }
  }
});

function makeDomainRow(index, value = '', required = false) {
  const row = document.createElement('div');
  row.className = 'domain-row';
  row.innerHTML = `
    <div class="domain-row-top">
      <input class="form-input domain-input" type="text" name="domain_${index}" placeholder="e.g. domain.com" value="${value}" ${required ? 'required' : ''}>
      <input class="form-input business-name-input" type="text" placeholder="Business name">
      <label class="competitor-toggle" title="Mark as competitor — skips On-Page analysis">
        <input type="checkbox" class="competitor-check">
        <span>Competitor</span>
      </label>
      <span class="url-toggle" title="Specify pages to analyze instead of full site crawl">+ URLs</span>
      <span class="maps-toggle" title="Paste Google Maps share link for accurate GBP data">+ Maps</span>
      <span class="remove-domain" title="Remove">&times;</span>
    </div>
    <div class="url-section">
      <textarea class="url-input" placeholder="https://domain.com/page1&#10;https://domain.com/page2&#10;(one URL per line — leave empty to crawl full site)"></textarea>
    </div>
    <div class="maps-section">
      <input class="maps-input" type="text" placeholder="https://share.google/... or https://maps.app.goo.gl/...">
    </div>
  `;
  return row;
}

// Fill test data
fillDummy.addEventListener('click', (e) => {
  e.preventDefault();
  form.service.value = 'school';
  form.location.value = 'chennai';

  // Clear existing rows and add 3
  domainList.innerHTML = '';
  const testDomains = ['aachiglobalschool.com', 'dibber.in', 'eurokidsindia.com'];
  testDomains.forEach((d, i) => {
    const row = makeDomainRow(i + 1, d, i === 0);
    domainList.appendChild(row);
    // Mark competitors (index 1+) for demo
    if (i > 0) row.querySelector('.competitor-check').checked = true;
  });
  domainCount = 3;
});

// Build step UI
function renderSteps() {
  stepList.innerHTML = '';
  EXTRACTION_STEPS.forEach((step) => {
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

function resetSteps() {
  EXTRACTION_STEPS.forEach((step) => {
    const li = document.getElementById(`step-${step.id}`);
    if (!li) return;
    const icon = li.querySelector('.step-icon');
    const detail = li.querySelector('.step-detail');
    icon.className = 'step-icon pending';
    icon.textContent = '';
    li.className = 'step-item';
    detail.textContent = '';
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

// Check which domains already have data in DB
async function getExistingDomains(domains) {
  try {
    const res = await fetch('/api/domains');
    const data = await res.json();
    const existingSet = new Set((data.domains || []).map(d => d.domain));
    return domains.filter(d => existingSet.has(d));
  } catch {
    return [];
  }
}

// Show override modal — returns a Promise resolving to { domain -> 'override'|'skip' }
function showOverrideModal(existingDomains) {
  return new Promise((resolve) => {
    const modal = document.getElementById('overrideModal');
    const list = document.getElementById('overrideList');
    const confirmBtn = document.getElementById('overrideConfirmBtn');
    const cancelBtn = document.getElementById('overrideCancelBtn');
    const closeBtn = document.getElementById('overrideModalClose');

    list.innerHTML = existingDomains.map(d => `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--border);">
        <span style="font-size:14px;color:var(--text-primary);">${d}</span>
        <div style="display:flex;gap:6px;">
          <label style="font-size:12px;cursor:pointer;display:flex;align-items:center;gap:4px;">
            <input type="radio" name="override_${d.replace(/\./g,'_')}" value="override" checked>
            <span style="color:var(--warning);">Override</span>
          </label>
          <label style="font-size:12px;cursor:pointer;display:flex;align-items:center;gap:4px;">
            <input type="radio" name="override_${d.replace(/\./g,'_')}" value="skip">
            <span style="color:var(--text-muted);">Skip</span>
          </label>
        </div>
      </div>
    `).join('');

    modal.style.display = 'flex';

    function finish(cancelled) {
      modal.style.display = 'none';
      if (cancelled) { resolve(null); return; }
      const decisions = {};
      existingDomains.forEach(d => {
        const key = d.replace(/\./g, '_');
        const val = list.querySelector(`input[name="override_${key}"]:checked`)?.value || 'skip';
        decisions[d] = val;
      });
      resolve(decisions);
    }

    confirmBtn.onclick = () => finish(false);
    cancelBtn.onclick = () => finish(true);
    closeBtn.onclick = () => finish(true);
  });
}

// Extract a single domain — returns a Promise
function extractDomain(domain, service, location, force = false, isCompetitor = false, specificUrls = [], mapsUrl = '', businessName = '') {
  return new Promise((resolve, reject) => {
    fetch('/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        service, location, domains: [domain], force,
        competitors: isCompetitor ? [domain] : [],
        onpageUrls: specificUrls.length > 0 ? { [domain]: specificUrls } : {},
        mapsUrls: mapsUrl ? { [domain]: mapsUrl } : {},
        businessNames: businessName ? { [domain]: businessName } : {},
      }),
    })
    .then((res) => res.json())
    .then((result) => {
      if (!result.success) {
        reject(new Error(result.error));
        return;
      }

      const evtSource = new EventSource(`/extract/stream/${result.run_id}`);

      evtSource.onmessage = (event) => {
        const msg = JSON.parse(event.data);

        if (msg.type === 'step_update') {
          updateStep(msg.data.id, msg.data.status, msg.data.detail, msg.data.error);
        }

        if (msg.type === 'extraction_complete') {
          evtSource.close();
          resolve(domain);
        }

        if (msg.type === 'pipeline_error') {
          evtSource.close();
          reject(new Error(msg.data.error));
        }
      };

      evtSource.onerror = () => {
        evtSource.close();
        reject(new Error('Connection lost'));
      };
    })
    .catch(reject);
  });
}

// Form submit — extract domains one by one
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  submitBtn.disabled = true;

  progressPanel.classList.add('active');
  progressError.style.display = 'none';
  progressSuccess.style.display = 'none';
  renderSteps();

  // Collect domains, competitor flags, specific URLs, Maps URLs, and business names per domain
  const domains = [];
  const competitors = [];
  const onpageUrls = {};
  const mapsUrls = {};
  const businessNames = {};
  domainList.querySelectorAll('.domain-row').forEach((row) => {
    const val = row.querySelector('.domain-input')?.value.trim();
    if (!val) return;
    domains.push(val);
    const businessName = row.querySelector('.business-name-input')?.value.trim() || '';
    if (businessName) businessNames[val] = businessName;
    const mapsUrl = row.querySelector('.maps-input')?.value.trim() || '';
    if (mapsUrl.startsWith('http')) mapsUrls[val] = mapsUrl;
    if (row.querySelector('.competitor-check')?.checked) {
      competitors.push(val);
    } else {
      const urlText = row.querySelector('.url-input')?.value.trim() || '';
      const urls = urlText.split('\n').map(u => u.trim()).filter(u => u.startsWith('http'));
      if (urls.length > 0) onpageUrls[val] = urls;
    }
  });

  if (domains.length === 0) {
    progressError.textContent = 'At least 1 domain is required.';
    progressError.style.display = 'block';
    submitBtn.disabled = false;
    return;
  }

  const service = form.service.value.trim();
  const location = form.location.value.trim();

  // Check for existing data and ask about overrides
  const existing = await getExistingDomains(domains);
  const forceMap = {};

  if (existing.length > 0) {
    submitBtn.disabled = false; // re-enable while modal is open
    const decisions = await showOverrideModal(existing);
    submitBtn.disabled = true;

    if (decisions === null) {
      // User cancelled entirely
      submitBtn.disabled = false;
      return;
    }

    for (const d of existing) {
      forceMap[d] = decisions[d] === 'override';
    }
  }

  // Filter out domains the user chose to skip
  const domainsToExtract = domains.filter(d => !existing.includes(d) || forceMap[d] !== false);
  const skipped = domains.filter(d => existing.includes(d) && forceMap[d] === false);

  const completed = [];
  const failed = [];

  for (let i = 0; i < domainsToExtract.length; i++) {
    const domain = domainsToExtract[i];
    progressDomainLabel.textContent = `Extracting ${i + 1} of ${domainsToExtract.length}: ${domain}`;
    resetSteps();

    const force = !!forceMap[domain];
    const isCompetitor = competitors.includes(domain);
    const specificUrls = onpageUrls[domain] || [];
    const mapsUrl = mapsUrls[domain] || '';
    const businessName = businessNames[domain] || '';
    try {
      await extractDomain(domain, service, location, force, isCompetitor, specificUrls, mapsUrl, businessName);
      completed.push(domain);
    } catch (err) {
      failed.push({ domain, error: err.message });
    }
  }

  progressDomainLabel.textContent = '';

  // Show summary
  let summaryHtml = '';
  if (completed.length > 0) {
    summaryHtml += `<strong>${completed.length}</strong> domain${completed.length > 1 ? 's' : ''} extracted and stored successfully.`;
  }
  if (skipped.length > 0) {
    summaryHtml += `<br><span style="color:var(--text-muted)">${skipped.length} skipped (kept existing data): ${skipped.join(', ')}</span>`;
  }
  if (failed.length > 0) {
    summaryHtml += `<br><span style="color:var(--error)">${failed.length} failed: ${failed.map((f) => f.domain).join(', ')}</span>`;
  }
  summaryHtml += ' <a href="/report">Go to Report Generator</a>';

  progressSuccess.innerHTML = summaryHtml;
  progressSuccess.style.display = 'block';
  submitBtn.disabled = false;
});
