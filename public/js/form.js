const PIPELINE_STEPS = [
  { id: 'page-indexing', label: 'Counting Indexed Pages' },
  { id: 'seo-extraction', label: 'Extracting SEO Metrics (Semrush)' },
  { id: 'web-vitals', label: 'Analyzing Core Web Vitals' },
  { id: 'onpage-analysis', label: 'On-Page SEO Analysis' },
  { id: 'platform-detection', label: 'Detecting Website Platforms' },
  { id: 'site-info', label: 'Detecting Business Info' },
  { id: 'gbp-analysis', label: 'Google Business Profile Analysis' },
  { id: 'data-processing', label: 'Processing & Scoring Data' },
  { id: 'insight-generation', label: 'Generating Insights' },
  { id: 'report-rendering', label: 'Rendering Report' },
];

const form = document.getElementById('seoForm');
const submitBtn = document.getElementById('submitBtn');
const progressPanel = document.getElementById('progressPanel');
const stepList = document.getElementById('stepList');
const progressError = document.getElementById('progressError');
const fillDummy = document.getElementById('fillDummy');
const logoInput = document.getElementById('logoInput');
const logoPreview = document.getElementById('logoPreview');
const logoUpload = document.getElementById('logoUpload');
let logoBase64 = null;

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

// Fill test data
fillDummy.addEventListener('click', (e) => {
  e.preventDefault();
  form.business_name.value = 'Aachi Global School';
  form.service.value = 'school';
  form.location.value = 'chennai';
  form.website.value = 'aachiglobalschool.com';
  form.competitor_1.value = 'dibber.in';
  form.competitor_2.value = 'eurokidsindia.com';
});

// Build step UI
function renderSteps() {
  stepList.innerHTML = '';
  PIPELINE_STEPS.forEach((step) => {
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

  if (status === 'done') icon.textContent = '✓';
  else if (status === 'error') icon.textContent = '✗';
  else if (status === 'running') icon.textContent = '';
  else icon.textContent = '';

  if (detail) detailEl.textContent = detail;
  if (error) detailEl.textContent = error;
}

// Form submit
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  submitBtn.disabled = true;

  // Show progress
  progressPanel.classList.add('active');
  progressError.style.display = 'none';
  renderSteps();

  const data = Object.fromEntries(new FormData(form));
  if (logoBase64) data.logo = logoBase64;

  try {
    // Start pipeline
    const res = await fetch('/run', {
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

    // Connect to SSE for progress
    const evtSource = new EventSource(`/run/stream/${result.run_id}`);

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
      progressError.textContent = 'Connection lost. Check the terminal for errors.';
      progressError.style.display = 'block';
      submitBtn.disabled = false;
    };

  } catch (err) {
    progressError.textContent = 'Connection error: ' + err.message;
    progressError.style.display = 'block';
    submitBtn.disabled = false;
  }
});
