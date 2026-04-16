// Extract report_id from URL: /editor/:reportId
const REPORT_ID = window.location.pathname.split('/editor/')[1];
const frame = document.getElementById('reportFrame');
let selectedElement = null;
let currentMode = 'text'; // 'text' | 'add'

// ===== MODE SWITCHING =====
function setMode(mode) {
  currentMode = mode;
  const isAdd = mode === 'add';

  // Toggle toolbar groups
  document.querySelectorAll('.text-mode-tools').forEach(el => el.style.display = isAdd ? 'none' : '');
  document.querySelectorAll('.add-mode-tools').forEach(el => el.style.display = isAdd ? '' : 'none');

  // Mode button states
  document.getElementById('btnTextMode').classList.toggle('active', !isAdd);
  document.getElementById('btnAddMode').classList.toggle('active', isAdd);

  // Overlay pointer events
  const overlay = document.getElementById('overlayContainer');
  overlay.style.pointerEvents = isAdd ? 'all' : 'none';

  // iframe pointer events
  frame.style.pointerEvents = isAdd ? 'none' : 'all';

  updateStatus(isAdd
    ? 'Add mode — drag elements freely, use toolbar to insert'
    : 'Text mode — click any text to edit'
  );
}

// Load report into iframe
frame.src = `/report-html/${REPORT_ID}`;

frame.onload = function () {
  const doc = frame.contentDocument;
  enableEditing(doc);
  buildSectionList();
  resizeFrame();

  const observer = new MutationObserver(resizeFrame);
  observer.observe(doc.body, { childList: true, subtree: true, characterData: true });
};

function enableEditing(doc) {
  // Inject styles
  const style = doc.createElement('style');
  style.textContent = `
    [contenteditable]:focus { outline: 2px solid #000; outline-offset: 2px; border-radius: 2px; }
    .editor-selected { outline: 2px solid #000 !important; outline-offset: 2px; }
    .editor-hover { outline: 1px dashed rgba(0,0,0,0.2); outline-offset: 1px; }
    img { cursor: pointer; transition: outline 0.15s; }
    img:hover { outline: 2px dashed #000; }
    img.editor-selected { outline: 3px solid #000; }
    .page { position: relative; }
    .free-move-handle {
      position: absolute; top: -8px; left: -8px;
      width: 16px; height: 16px; background: #000; border-radius: 50%;
      cursor: move; z-index: 1000; display: none;
      border: 2px solid #fff; box-shadow: 0 1px 3px rgba(0,0,0,0.3);
    }
    .editor-selected .free-move-handle { display: block; }
    .free-moving { position: absolute !important; z-index: 999; opacity: 0.9; box-shadow: 0 4px 20px rgba(0,0,0,0.2); }
  `;
  doc.head.appendChild(style);

  // Make text editable — walk every element and mark leaf text-bearing nodes
  const allEls = doc.querySelectorAll(
    'h1, h2, h3, h4, h5, h6, p, td, th, li, dt, dd, figcaption,' +
    'span, strong, b, em, i, u, label, a,' +
    'div, section, article, blockquote' // broad — filtered below
  );
  allEls.forEach((el) => {
    // Skip non-visual / structural containers
    if (['BODY', 'HTML', 'HEAD', 'SCRIPT', 'STYLE', 'SVG', 'CANVAS'].includes(el.tagName)) return;
    // Skip elements that contain block-level children (let the children be editable instead)
    const hasBlockChild = el.querySelector('h1,h2,h3,h4,h5,h6,p,div,section,article,table,ul,ol,blockquote');
    if (hasBlockChild) return;
    // Skip elements with no text content at all (pure layout containers)
    if (!el.textContent.trim()) return;
    el.setAttribute('contenteditable', 'true');
  });

  // Click selection
  doc.addEventListener('click', function (e) {
    if (selectedElement) selectedElement.classList.remove('editor-selected');
    selectedElement = e.target;
    selectedElement.classList.add('editor-selected');
    updateToolbarState();
    updateStatus(`Selected: <${selectedElement.tagName.toLowerCase()}>`);
  });

  // Hover highlight
  doc.addEventListener('mouseover', (e) => e.target.classList.add('editor-hover'));
  doc.addEventListener('mouseout', (e) => e.target.classList.remove('editor-hover'));

  // Image click
  doc.querySelectorAll('img').forEach((img) => {
    img.addEventListener('click', function (e) {
      e.stopPropagation();
      if (selectedElement) selectedElement.classList.remove('editor-selected');
      selectedElement = img;
      img.classList.add('editor-selected');
      updateStatus('Image selected — use toolbar to replace or delete');
    });
  });

  doc.designMode = 'off';
}

function resizeFrame() {
  const doc = frame.contentDocument;
  if (doc && doc.body) {
    const h = doc.body.scrollHeight;
    frame.style.height = h + 'px';
    // Sync Fabric overlay canvas height
    if (typeof syncOverlaySize === 'function') syncOverlaySize(h);
  }
}

// ===== TOOLBAR COMMANDS =====
function execCmd(command) {
  frame.contentDocument.execCommand(command, false, null);
  frame.contentWindow.focus();
}

function changeFontSize(size) {
  if (!size) return;
  const doc = frame.contentDocument;
  const selection = doc.getSelection();
  if (selection.rangeCount > 0 && !selection.isCollapsed) {
    const range = selection.getRangeAt(0);
    const span = doc.createElement('span');
    span.style.fontSize = size;
    range.surroundContents(span);
  } else if (selectedElement) {
    selectedElement.style.fontSize = size;
  }
  frame.contentWindow.focus();
}

function changeTextColor(color) {
  const doc = frame.contentDocument;
  const selection = doc.getSelection();
  if (selection.rangeCount > 0 && !selection.isCollapsed) {
    doc.execCommand('foreColor', false, color);
  } else if (selectedElement) {
    selectedElement.style.color = color;
  }
  frame.contentWindow.focus();
}

function changeBgColor(color) {
  if (selectedElement) selectedElement.style.backgroundColor = color;
  frame.contentWindow.focus();
}

function deleteSelected() {
  if (!selectedElement) return;
  if (selectedElement.tagName === 'BODY' || selectedElement.classList.contains('page')) {
    updateStatus('Use sidebar to delete entire sections');
    return;
  }
  selectedElement.remove();
  selectedElement = null;
  updateStatus('Element deleted');
}

function updateToolbarState() {
  if (!selectedElement) return;
  const style = frame.contentWindow.getComputedStyle(selectedElement);
  document.getElementById('textColor').value = rgbToHex(style.color);
  document.getElementById('bgColor').value = rgbToHex(style.backgroundColor) || '#ffffff';
}

function rgbToHex(rgb) {
  if (!rgb || rgb === 'transparent' || rgb === 'rgba(0, 0, 0, 0)') return '#ffffff';
  const match = rgb.match(/\d+/g);
  if (!match || match.length < 3) return '#333333';
  return '#' + match.slice(0, 3).map((x) => parseInt(x).toString(16).padStart(2, '0')).join('');
}

// ===== UNDO / REDO =====
function handleUndo() { frame.contentDocument.execCommand('undo'); }
function handleRedo() { frame.contentDocument.execCommand('redo'); }

// ===== SECTION MANAGEMENT =====
function buildSectionList() {
  const doc = frame.contentDocument;
  const pages = doc.querySelectorAll('.page');
  const list = document.getElementById('sectionList');
  list.innerHTML = '';

  pages.forEach((page, idx) => {
    const heading = page.querySelector('h1, h2, h3');
    let name = heading ? heading.textContent.trim().substring(0, 25) : `Page ${idx + 1}`;
    if (name.length > 25) name = name.substring(0, 22) + '...';

    const item = document.createElement('div');
    item.className = 'section-item';
    item.setAttribute('draggable', 'true');
    item.dataset.index = idx;
    item.innerHTML = `
      <span class="drag-handle">&#9776;</span>
      <span class="section-name">${name}</span>
      <div class="section-actions">
        <button class="section-action-btn" onclick="duplicateSection(${idx})" title="Duplicate">&#9901;</button>
        <button class="section-action-btn delete" onclick="deleteSection(${idx})" title="Delete">&#10005;</button>
      </div>
    `;

    item.addEventListener('click', function (e) {
      if (e.target.closest('.section-action-btn')) return;
      page.scrollIntoView({ behavior: 'smooth', block: 'start' });
      document.querySelectorAll('.section-item').forEach((s) => s.classList.remove('active'));
      item.classList.add('active');
    });

    // Drag events
    item.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', idx); item.classList.add('dragging'); });
    item.addEventListener('dragend', () => item.classList.remove('dragging'));
    item.addEventListener('dragover', (e) => e.preventDefault());
    item.addEventListener('drop', (e) => {
      e.preventDefault();
      const fromIdx = parseInt(e.dataTransfer.getData('text/plain'));
      const toIdx = parseInt(item.dataset.index);
      if (fromIdx !== toIdx) reorderSections(fromIdx, toIdx);
    });

    list.appendChild(item);
  });
}

function reorderSections(fromIdx, toIdx) {
  const doc = frame.contentDocument;
  const pages = Array.from(doc.querySelectorAll('.page'));
  const movingPage = pages[fromIdx];
  if (toIdx > fromIdx) pages[toIdx].after(movingPage);
  else pages[toIdx].before(movingPage);
  buildSectionList();
  updateStatus(`Moved section to position ${toIdx + 1}`);
}

function deleteSection(idx) {
  const doc = frame.contentDocument;
  const pages = doc.querySelectorAll('.page');
  if (pages.length <= 1) { updateStatus('Cannot delete the last section'); return; }
  pages[idx].remove();
  buildSectionList();
  resizeFrame();
  updateStatus('Section deleted');
}

function duplicateSection(idx) {
  const doc = frame.contentDocument;
  const pages = doc.querySelectorAll('.page');
  const clone = pages[idx].cloneNode(true);
  pages[idx].after(clone);
  enableEditing(doc);
  buildSectionList();
  resizeFrame();
  updateStatus('Section duplicated');
}

function addBlankSection() {
  const doc = frame.contentDocument;
  const blank = doc.createElement('div');
  blank.className = 'page';

  // Clone footer from an existing page
  const existingFooter = doc.querySelector('.page-footer');
  const footerHtml = existingFooter ? existingFooter.outerHTML : '';

  blank.innerHTML = `
    <h2 style="font-size:26px; color:#2c3e50; margin-bottom:15px;" contenteditable="true">New Section</h2>
    <p contenteditable="true" style="color:#555;">Click here to add content...</p>
    ${footerHtml}
  `;
  doc.body.appendChild(blank);
  buildSectionList();
  resizeFrame();
  blank.scrollIntoView({ behavior: 'smooth' });
  updateStatus('Blank section added');
}

// ===== GENERATE PDF =====
async function handleGeneratePDF() {
  const overlay = document.getElementById('generatingOverlay');
  const btn = document.getElementById('generateBtn');
  overlay.classList.add('active');
  btn.disabled = true;

  try {
    const doc = frame.contentDocument;
    // Clean editor UI artifacts
    doc.querySelectorAll('.editor-selected').forEach((el) => el.classList.remove('editor-selected'));
    doc.querySelectorAll('.editor-hover').forEach((el) => el.classList.remove('editor-hover'));
    doc.querySelectorAll('.free-move-handle').forEach((el) => el.remove());

    // Inject Fabric overlay objects as absolutely-positioned HTML elements
    const overlayHtml = getOverlayHtml ? getOverlayHtml() : '';
    let injectedEl = null;
    if (overlayHtml) {
      doc.body.style.position = 'relative';
      injectedEl = doc.createElement('div');
      injectedEl.id = '__overlay_export__';
      injectedEl.style.cssText = 'position:absolute;top:0;left:0;width:794px;pointer-events:none;z-index:9999;';
      injectedEl.innerHTML = overlayHtml;
      doc.body.appendChild(injectedEl);
    }

    const html = '<!DOCTYPE html>' + doc.documentElement.outerHTML;

    // Remove injected overlay from live iframe
    if (injectedEl) injectedEl.remove();

    const res = await fetch('/generate-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ html }),
    });
    const result = await res.json();

    if (result.success) {
      updateStatus('PDF generated successfully!');
      window.open(result.pdf_url, '_blank');
    } else {
      updateStatus('Error: ' + result.error);
    }
  } catch (err) {
    updateStatus('Error: ' + err.message);
  }

  overlay.classList.remove('active');
  btn.disabled = false;
}

// ===== KEYBOARD SHORTCUTS =====
document.addEventListener('keydown', function (e) {
  if ((e.metaKey || e.ctrlKey) && e.key === 'z' && !e.shiftKey) { e.preventDefault(); handleUndo(); }
  if ((e.metaKey || e.ctrlKey) && (e.key === 'Z' || (e.key === 'z' && e.shiftKey))) { e.preventDefault(); handleRedo(); }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    const active = document.activeElement;
    if (active && active.tagName === 'IFRAME' && selectedElement && selectedElement.tagName === 'IMG') {
      e.preventDefault();
      deleteSelected();
    }
  }
});

function updateStatus(text) {
  document.getElementById('statusText').textContent = text;
}
