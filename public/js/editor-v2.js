// ============================================================
// SEO Zero — Editor v2 (GrapesJS Block-Based Editor)
// ============================================================

const REPORT_ID = window.location.pathname.split('/editor-v2/')[1];
const statusEl = document.getElementById('statusText');
const loadingOverlay = document.getElementById('loadingOverlay');
const loadingText = document.getElementById('loadingText');

let seoData = null; // loaded from API, used by blocks for data binding
let saveTimer = null;

// ===== STATUS HELPERS =====
function setStatus(msg) { statusEl.textContent = msg; }
function showLoading(msg) { loadingText.textContent = msg; loadingOverlay.classList.remove('hidden'); }
function hideLoading() { loadingOverlay.classList.add('hidden'); }

// ===== INIT GrapesJS =====
const editor = grapesjs.init({
  container: '#gjs',
  height: '100%',
  width: 'auto',
  fromElement: false,
  storageManager: false, // we handle save/load via API

  canvas: {
    styles: [
      '/css/report-blocks.css',
      'https://fonts.googleapis.com/css2?family=Gelasio:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap',
    ],
  },

  deviceManager: {
    devices: [{
      name: 'A4 Page',
      width: '794px', // 210mm at 96dpi
    }],
  },

  blockManager: {
    appendTo: '#blocks-panel',
  },

  styleManager: {
    appendTo: '#styles-panel',
    sectors: [
      {
        name: 'Layout',
        open: true,
        properties: [
          'display', 'flex-direction', 'justify-content', 'align-items',
          'gap', 'padding', 'margin',
        ],
      },
      {
        name: 'Typography',
        open: false,
        properties: [
          'font-family', 'font-size', 'font-weight', 'color',
          'text-align', 'line-height', 'letter-spacing',
        ],
      },
      {
        name: 'Decorations',
        open: false,
        properties: [
          'background-color', 'background',
          'border', 'border-radius', 'box-shadow', 'opacity',
        ],
      },
      {
        name: 'Dimensions',
        open: false,
        properties: [
          'width', 'max-width', 'min-width',
          'height', 'min-height', 'max-height',
        ],
      },
    ],
  },

  layerManager: {
    appendTo: '#layers-panel',
  },

  // Disable default top panels (we have our own toolbar)
  panels: { defaults: [] },
});

// ===== REGISTER BASIC BLOCKS =====
const bm = editor.BlockManager;

bm.add('page', {
  label: '📄 New Page',
  category: 'Layout',
  content: `<div class="page">
    <h2 class="section-title" style="margin-bottom:15px;">New Section</h2>
    <p style="color:#555;">Click here to add content...</p>
    <div class="page-footer">
      <div class="footer-logo-left"></div>
      <div class="footer-logo-right"></div>
    </div>
  </div>`,
});

bm.add('text-block', {
  label: 'T  Text Block',
  category: 'Basic',
  content: '<p style="font-size:14px; color:#333; padding:8px 0;">Type your text here...</p>',
});

bm.add('heading', {
  label: 'H  Heading',
  category: 'Basic',
  content: '<h2 class="section-title">Section Title</h2>',
});

bm.add('image-block', {
  label: '🖼  Image',
  category: 'Basic',
  content: { type: 'image', style: { width: '100%', 'max-width': '400px' } },
});

bm.add('divider', {
  label: '—  Divider',
  category: 'Basic',
  content: '<hr style="border:none; border-top:2px solid #e0e0e0; margin:20px 0;">',
});

bm.add('metric-row', {
  label: '📊 Metric Row',
  category: 'Components',
  content: `<div class="metric-row" style="margin-top:20px;">
    <div class="metric-box">
      <div class="metric-value dark">0</div>
      <div class="metric-label">Metric Label</div>
      <div class="metric-sublabel">Description</div>
    </div>
    <div class="metric-box">
      <div class="metric-value dark">0</div>
      <div class="metric-label">Metric Label</div>
      <div class="metric-sublabel">Description</div>
    </div>
  </div>`,
});

bm.add('card-row', {
  label: '🃏 Card Row',
  category: 'Components',
  content: `<div class="card-row">
    <div class="card">
      <div class="card-title">Card Title</div>
      <div class="card-body">Card content goes here.</div>
    </div>
    <div class="card">
      <div class="card-title">Card Title</div>
      <div class="card-body">Card content goes here.</div>
    </div>
  </div>`,
});

bm.add('table-block', {
  label: '📋 Table',
  category: 'Components',
  content: `<table>
    <thead><tr><th>Column 1</th><th>Column 2</th><th>Column 3</th></tr></thead>
    <tbody>
      <tr><td>Data 1</td><td>Data 2</td><td>Data 3</td></tr>
      <tr><td>Data 4</td><td>Data 5</td><td>Data 6</td></tr>
    </tbody>
  </table>`,
});

bm.add('warning-box', {
  label: '⚠️ Warning Box',
  category: 'Components',
  content: '<div class="warning-box"><strong>Warning:</strong> Add warning text here.</div>',
});

bm.add('success-box', {
  label: '✅ Success Box',
  category: 'Components',
  content: '<div class="success-box"><strong>Success:</strong> Add success text here.</div>',
});

// ===== CLICK-TO-ADD BLOCKS =====
// GrapesJS blocks are drag-only by default; this adds click support
document.getElementById('blocks-panel').addEventListener('click', e => {
  const blockEl = e.target.closest('.gjs-block');
  if (!blockEl) return;
  const label = blockEl.getAttribute('title') || blockEl.querySelector('.gjs-block-label')?.textContent?.trim();
  if (!label) return;
  const block = editor.BlockManager.getAll().find(b => b.get('label') === label);
  if (block) editor.addComponents(block.get('content'));
});

// ===== TAB SWITCHING =====
document.querySelectorAll('.ev2-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.ev2-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.ev2-tab-content').forEach(c => c.style.display = 'none');
    tab.classList.add('active');
    document.getElementById('tab-' + tab.dataset.tab).style.display = '';
  });
});

// ===== TOOLBAR BUTTONS =====
document.getElementById('undoBtn').addEventListener('click', () => editor.UndoManager.undo());
document.getElementById('redoBtn').addEventListener('click', () => editor.UndoManager.redo());
document.getElementById('saveBtn').addEventListener('click', () => saveProject());
document.getElementById('pdfBtn').addEventListener('click', () => exportPdf());

// Keyboard shortcuts
document.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !e.shiftKey) { e.preventDefault(); editor.UndoManager.undo(); }
  if ((e.metaKey || e.ctrlKey) && (e.key === 'Z' || (e.key === 'z' && e.shiftKey))) { e.preventDefault(); editor.UndoManager.redo(); }
  if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); saveProject(); }
});

// ===== SAVE / LOAD =====

async function loadProject() {
  showLoading('Loading report...');
  try {
    // Load SEO data for block data binding
    const dataRes = await fetch(`/api/editor-v2/${REPORT_ID}/data`);
    const dataJson = await dataRes.json();
    if (dataJson.success) {
      seoData = dataJson.seoData;
      registerSeoBlocks(editor, seoData);
    }

    // Load GrapesJS state
    const res = await fetch(`/api/editor-v2/${REPORT_ID}/load`);
    const json = await res.json();

    if (!json.success) {
      setStatus('Error: ' + json.error);
      hideLoading();
      return;
    }

    // Load components and styles into editor
    if (json.gjsComponents && json.gjsComponents.length > 0) {
      editor.loadProjectData({
        pages: [{ component: json.gjsComponents }],
        styles: json.gjsStyles || [],
      });
    }

    setStatus(`Editing: ${json.business_name || json.domain}`);
    hideLoading();
  } catch (err) {
    setStatus('Error loading: ' + err.message);
    hideLoading();
  }
}

async function saveProject() {
  setStatus('Saving...');
  try {
    const gjsComponents = editor.getProjectData().pages[0]?.component || [];
    const gjsStyles = editor.getProjectData().styles || [];

    const res = await fetch(`/api/editor-v2/${REPORT_ID}/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gjsComponents, gjsStyles }),
    });
    const json = await res.json();

    if (json.success) {
      setStatus('Saved ✓');
      setTimeout(() => setStatus('Ready'), 2000);
    } else {
      setStatus('Save failed: ' + json.error);
    }
  } catch (err) {
    setStatus('Save error: ' + err.message);
  }
}

// Auto-save: debounced 30 seconds after any change
editor.on('component:update', scheduleSave);
editor.on('component:add', scheduleSave);
editor.on('component:remove', scheduleSave);
editor.on('style:change', scheduleSave);

function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => saveProject(), 30000);
}

// ===== PDF EXPORT =====

async function exportPdf() {
  setStatus('Generating PDF...');
  showLoading('Generating PDF...');

  try {
    const html = editor.getHtml();
    const css = editor.getCss();

    const res = await fetch(`/api/editor-v2/${REPORT_ID}/pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ html, css }),
    });
    const json = await res.json();

    if (json.success) {
      setStatus('PDF generated ✓');
      window.open(json.pdf_url, '_blank');
    } else {
      setStatus('PDF error: ' + json.error);
    }
  } catch (err) {
    setStatus('PDF error: ' + err.message);
  }

  hideLoading();
}

// ===== INIT =====
loadProject();
