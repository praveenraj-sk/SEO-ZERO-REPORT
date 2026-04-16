// ============================================================
// SEO Zero — Fabric.js Canvas Editor
// ============================================================

const REPORT_ID = window.location.pathname.split('/editor/')[1];
const PAGE_W = 794;
const PAGE_H = 1123;
const SNAP_THRESHOLD = 8;

let canvases = [];        // fabric.Canvas instances per page
let activeCanvasIdx = 0;  // currently focused page index
let undoStack = [];       // [{idx, json}]
let redoStack = [];
let pendingImage = null;  // base64 for insert

// ============================================================
// INIT
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('loadingOverlay').classList.add('active');
  loadReport();
});

async function loadReport() {
  try {
    const res = await fetch(`/report-screenshots/${REPORT_ID}`);
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Failed to load screenshots');

    for (let i = 0; i < data.screenshots.length; i++) {
      await createPage(i, data.screenshots[i]);
    }

    buildSidebar();
    setStatus('Click a page to start editing');
    document.getElementById('generateBtn').disabled = false;
    document.getElementById('loadingOverlay').classList.remove('active');
    scrollToPage(0);
  } catch (err) {
    document.getElementById('loadingText').textContent = 'Error: ' + err.message;
  }
}

// ============================================================
// PAGE CREATION
// ============================================================

async function createPage(idx, screenshotDataUrl) {
  const stack = document.getElementById('canvasStack');

  const wrapper = document.createElement('div');
  wrapper.className = 'canvas-page-wrapper';
  wrapper.id = `page-wrapper-${idx}`;

  const canvasEl = document.createElement('canvas');
  canvasEl.id = `canvas-${idx}`;
  wrapper.appendChild(canvasEl);
  stack.appendChild(wrapper);

  const fc = new fabric.Canvas(`canvas-${idx}`, {
    width: PAGE_W,
    height: PAGE_H,
    backgroundColor: '#ffffff',
    selection: true,
    preserveObjectStacking: true,
  });

  // Load screenshot as locked background
  if (screenshotDataUrl) {
    await new Promise((resolve) => {
      fabric.Image.fromURL(screenshotDataUrl, (img) => {
        img.set({
          left: 0, top: 0,
          scaleX: PAGE_W / img.width,
          scaleY: PAGE_H / img.height,
          selectable: false,
          evented: false,
          lockMovementX: true,
          lockMovementY: true,
          hoverCursor: 'default',
          name: '__background__',
        });
        fc.add(img);
        fc.sendToBack(img);
        resolve();
      }, { crossOrigin: 'anonymous' });
    });
  }

  // Snap alignment guides
  enableSnapGuides(fc);

  // Selection events
  fc.on('selection:created', () => onObjectSelected(fc));
  fc.on('selection:updated', () => onObjectSelected(fc));
  fc.on('selection:cleared', () => onSelectionCleared());
  fc.on('mouse:down', () => setActiveCanvas(idx));

  // Save state on modification
  fc.on('object:modified', () => saveState(idx));
  fc.on('object:added', (e) => {
    if (e.target.name !== '__background__') saveState(idx);
  });
  fc.on('object:removed', (e) => {
    if (e.target.name !== '__background__') saveState(idx);
  });

  canvases.push(fc);
}

function createBlankPage() {
  const idx = canvases.length;
  const stack = document.getElementById('canvasStack');

  const wrapper = document.createElement('div');
  wrapper.className = 'canvas-page-wrapper';
  wrapper.id = `page-wrapper-${idx}`;

  const canvasEl = document.createElement('canvas');
  canvasEl.id = `canvas-${idx}`;
  wrapper.appendChild(canvasEl);
  stack.appendChild(wrapper);

  const fc = new fabric.Canvas(`canvas-${idx}`, {
    width: PAGE_W,
    height: PAGE_H,
    backgroundColor: '#ffffff',
    selection: true,
    preserveObjectStacking: true,
  });

  enableSnapGuides(fc);
  fc.on('selection:created', () => onObjectSelected(fc));
  fc.on('selection:updated', () => onObjectSelected(fc));
  fc.on('selection:cleared', () => onSelectionCleared());
  fc.on('mouse:down', () => setActiveCanvas(idx));
  fc.on('object:modified', () => saveState(idx));
  fc.on('object:added', (e) => { if (e.target.name !== '__background__') saveState(idx); });
  fc.on('object:removed', (e) => { if (e.target.name !== '__background__') saveState(idx); });

  canvases.push(fc);
  buildSidebar();
  scrollToPage(idx);
}

// ============================================================
// SNAP / ALIGNMENT GUIDES
// ============================================================

function enableSnapGuides(fc) {
  let lines = [];

  fc.on('object:moving', (e) => {
    lines.forEach(l => fc.remove(l));
    lines = [];

    const obj = e.target;
    const objCX = obj.left + (obj.width * obj.scaleX) / 2;
    const objCY = obj.top + (obj.height * obj.scaleY) / 2;

    const canvasCX = PAGE_W / 2;
    const canvasCY = PAGE_H / 2;

    // Snap to canvas center H
    if (Math.abs(objCX - canvasCX) < SNAP_THRESHOLD) {
      obj.set('left', canvasCX - (obj.width * obj.scaleX) / 2);
      lines.push(makeLine(canvasCX, 0, canvasCX, PAGE_H));
    }
    // Snap to canvas center V
    if (Math.abs(objCY - canvasCY) < SNAP_THRESHOLD) {
      obj.set('top', canvasCY - (obj.height * obj.scaleY) / 2);
      lines.push(makeLine(0, canvasCY, PAGE_W, canvasCY));
    }

    // Snap to other objects
    fc.getObjects().forEach((other) => {
      if (other === obj || other.name === '__background__') return;
      const oCX = other.left + (other.width * other.scaleX) / 2;
      const oCY = other.top + (other.height * other.scaleY) / 2;

      if (Math.abs(objCX - oCX) < SNAP_THRESHOLD) {
        obj.set('left', oCX - (obj.width * obj.scaleX) / 2);
        lines.push(makeLine(oCX, 0, oCX, PAGE_H));
      }
      if (Math.abs(objCY - oCY) < SNAP_THRESHOLD) {
        obj.set('top', oCY - (obj.height * obj.scaleY) / 2);
        lines.push(makeLine(0, oCY, PAGE_W, oCY));
      }
      // Edge snapping (left edge)
      if (Math.abs(obj.left - other.left) < SNAP_THRESHOLD) {
        obj.set('left', other.left);
        lines.push(makeLine(other.left, 0, other.left, PAGE_H));
      }
      // Top edge
      if (Math.abs(obj.top - other.top) < SNAP_THRESHOLD) {
        obj.set('top', other.top);
        lines.push(makeLine(0, other.top, PAGE_W, other.top));
      }
    });

    lines.forEach(l => { fc.add(l); fc.bringToFront(l); });
    fc.renderAll();
  });

  fc.on('object:modified', () => {
    lines.forEach(l => fc.remove(l));
    lines = [];
    fc.renderAll();
  });

  fc.on('mouse:up', () => {
    lines.forEach(l => fc.remove(l));
    lines = [];
    fc.renderAll();
  });
}

function makeLine(x1, y1, x2, y2) {
  return new fabric.Line([x1, y1, x2, y2], {
    stroke: '#4f8ef7',
    strokeWidth: 1,
    strokeDashArray: [4, 4],
    selectable: false,
    evented: false,
    name: '__guide__',
  });
}

// ============================================================
// SIDEBAR
// ============================================================

function buildSidebar() {
  const list = document.getElementById('sectionList');
  list.innerHTML = '';
  canvases.forEach((fc, i) => {
    const item = document.createElement('div');
    item.className = 'section-item' + (i === activeCanvasIdx ? ' active' : '');
    item.id = `sidebar-item-${i}`;
    item.innerHTML = `
      <span class="section-name">Page ${i + 1}</span>
      <div class="section-actions">
        <button class="section-action-btn delete" onclick="deletePage(${i})" title="Delete page">✕</button>
      </div>
    `;
    item.addEventListener('click', () => scrollToPage(i));
    list.appendChild(item);
  });
}

function scrollToPage(idx) {
  setActiveCanvas(idx);
  const wrapper = document.getElementById(`page-wrapper-${idx}`);
  if (wrapper) wrapper.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function setActiveCanvas(idx) {
  activeCanvasIdx = idx;
  document.querySelectorAll('.section-item').forEach((el, i) => {
    el.classList.toggle('active', i === idx);
  });
}

// ============================================================
// TOOLBAR — TEXT
// ============================================================

function addTextBox() {
  const fc = canvases[activeCanvasIdx];
  const txt = new fabric.IText('Double-click to edit text', {
    left: 100, top: 100,
    fontSize: 16,
    fill: '#333333',
    fontFamily: 'Helvetica, Arial, sans-serif',
    width: 300,
  });
  fc.add(txt);
  fc.setActiveObject(txt);
  fc.renderAll();
}

function setTextProp(prop, val) {
  const fc = canvases[activeCanvasIdx];
  const obj = fc.getActiveObject();
  if (!obj) return;
  if (obj.type === 'i-text' || obj.type === 'textbox') {
    // Toggle for fontWeight/fontStyle/underline
    if (prop === 'fontWeight') {
      obj.set(prop, obj.fontWeight === 'bold' ? 'normal' : 'bold');
    } else if (prop === 'fontStyle') {
      obj.set(prop, obj.fontStyle === 'italic' ? 'normal' : 'italic');
    } else if (prop === 'underline') {
      obj.set('underline', !obj.underline);
    } else {
      obj.set(prop, val);
    }
    fc.renderAll();
    updateToolbar(obj);
  }
}

function setFontSize(val) {
  if (!val) return;
  const fc = canvases[activeCanvasIdx];
  const obj = fc.getActiveObject();
  if (obj && (obj.type === 'i-text' || obj.type === 'textbox')) {
    obj.set('fontSize', parseInt(val));
    fc.renderAll();
  }
}

// ============================================================
// TOOLBAR — OBJECTS
// ============================================================

function addShape(type) {
  const fc = canvases[activeCanvasIdx];
  let shape;
  if (type === 'rect') {
    shape = new fabric.Rect({
      left: 100, top: 100,
      width: 200, height: 100,
      fill: 'rgba(79,142,247,0.15)',
      stroke: '#4f8ef7',
      strokeWidth: 1,
      rx: 6, ry: 6,
    });
  }
  if (shape) { fc.add(shape); fc.setActiveObject(shape); fc.renderAll(); }
}

function bringForward() {
  const fc = canvases[activeCanvasIdx];
  const obj = fc.getActiveObject();
  if (obj) { fc.bringForward(obj); fc.renderAll(); }
}

function sendBackward() {
  const fc = canvases[activeCanvasIdx];
  const obj = fc.getActiveObject();
  if (obj && obj.name !== '__background__') { fc.sendBackwards(obj); fc.renderAll(); }
}

function alignCenter(axis) {
  const fc = canvases[activeCanvasIdx];
  const obj = fc.getActiveObject();
  if (!obj) return;
  if (axis === 'h') obj.set('left', (PAGE_W - obj.width * obj.scaleX) / 2);
  if (axis === 'v') obj.set('top', (PAGE_H - obj.height * obj.scaleY) / 2);
  fc.renderAll();
  saveState(activeCanvasIdx);
}

function deleteSelected() {
  const fc = canvases[activeCanvasIdx];
  const obj = fc.getActiveObject();
  if (obj && obj.name !== '__background__') {
    fc.remove(obj);
    fc.discardActiveObject();
    fc.renderAll();
  }
}

function deletePage(idx) {
  if (canvases.length <= 1) { alert('Cannot delete the only page.'); return; }
  if (!confirm(`Delete Page ${idx + 1}?`)) return;

  const wrapper = document.getElementById(`page-wrapper-${idx}`);
  if (wrapper) wrapper.remove();
  canvases[idx].dispose();
  canvases.splice(idx, 1);

  // Re-ID remaining wrappers/canvases
  canvases.forEach((fc, i) => {
    const w = document.getElementById(`page-wrapper-${i > idx ? i + 1 : i}`);
    if (w) w.id = `page-wrapper-${i}`;
  });

  if (activeCanvasIdx >= canvases.length) activeCanvasIdx = canvases.length - 1;
  buildSidebar();
}

function addBlankPage() {
  createBlankPage();
}

// ============================================================
// SELECTION EVENTS
// ============================================================

function onObjectSelected(fc) {
  const obj = fc.getActiveObject();
  if (!obj || obj.name === '__background__') { onSelectionCleared(); return; }

  document.getElementById('objectToolbar').style.display = 'flex';

  if (obj.type === 'i-text' || obj.type === 'textbox') {
    document.getElementById('textToolbar').style.display = 'flex';
    updateToolbar(obj);
  } else {
    document.getElementById('textToolbar').style.display = 'none';
  }

  setStatus('Selected: ' + (obj.type || 'object'));
}

function onSelectionCleared() {
  document.getElementById('textToolbar').style.display = 'none';
  document.getElementById('objectToolbar').style.display = 'none';
  setStatus('Click a page to start editing');
}

function updateToolbar(obj) {
  document.getElementById('btnBold').classList.toggle('active', obj.fontWeight === 'bold');
  document.getElementById('btnItalic').classList.toggle('active', obj.fontStyle === 'italic');
  document.getElementById('btnUnderline').classList.toggle('active', !!obj.underline);
  document.getElementById('fontSizeSelect').value = obj.fontSize || '';
  if (obj.fill) document.getElementById('textColorPicker').value = obj.fill;
}

// ============================================================
// UNDO / REDO
// ============================================================

function saveState(idx) {
  const json = canvases[idx].toJSON(['name']);
  undoStack.push({ idx, json });
  redoStack = [];
  if (undoStack.length > 50) undoStack.shift();
  document.getElementById('undoBtn').disabled = false;
  document.getElementById('redoBtn').disabled = true;
}

function handleUndo() {
  if (undoStack.length === 0) return;
  const state = undoStack.pop();
  const currentJson = canvases[state.idx].toJSON(['name']);
  redoStack.push({ idx: state.idx, json: currentJson });
  canvases[state.idx].loadFromJSON(state.json, () => {
    canvases[state.idx].renderAll();
    lockBackground(state.idx);
  });
  document.getElementById('undoBtn').disabled = undoStack.length === 0;
  document.getElementById('redoBtn').disabled = false;
}

function handleRedo() {
  if (redoStack.length === 0) return;
  const state = redoStack.pop();
  const currentJson = canvases[state.idx].toJSON(['name']);
  undoStack.push({ idx: state.idx, json: currentJson });
  canvases[state.idx].loadFromJSON(state.json, () => {
    canvases[state.idx].renderAll();
    lockBackground(state.idx);
  });
  document.getElementById('redoBtn').disabled = redoStack.length === 0;
  document.getElementById('undoBtn').disabled = false;
}

function lockBackground(idx) {
  canvases[idx].getObjects().forEach((obj) => {
    if (obj.name === '__background__') {
      obj.set({ selectable: false, evented: false, lockMovementX: true, lockMovementY: true, hoverCursor: 'default' });
    }
  });
}

// ============================================================
// IMAGE INSERT
// ============================================================

function openImageModal() {
  pendingImage = null;
  document.getElementById('imagePreview').style.display = 'none';
  document.getElementById('imagePreview').src = '';
  document.getElementById('insertImageBtn').disabled = true;
  document.getElementById('imageInput').value = '';
  document.getElementById('imageModal').classList.add('active');
}

function closeImageModal() {
  document.getElementById('imageModal').classList.remove('active');
  pendingImage = null;
}

function handleImageFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    pendingImage = e.target.result;
    const preview = document.getElementById('imagePreview');
    preview.src = pendingImage;
    preview.style.display = 'block';
    document.getElementById('insertImageBtn').disabled = false;
  };
  reader.readAsDataURL(file);
}

function insertImage() {
  if (!pendingImage) return;
  const fc = canvases[activeCanvasIdx];
  fabric.Image.fromURL(pendingImage, (img) => {
    const maxW = PAGE_W * 0.5;
    if (img.width > maxW) {
      const scale = maxW / img.width;
      img.scale(scale);
    }
    img.set({ left: 80, top: 80 });
    fc.add(img);
    fc.setActiveObject(img);
    fc.renderAll();
    closeImageModal();
  });
}

// Drag-over support on dropzone
document.addEventListener('DOMContentLoaded', () => {
  const dz = document.getElementById('dropzone');
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
  dz.addEventListener('drop', (e) => {
    e.preventDefault();
    dz.classList.remove('dragover');
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) handleImageFile(file);
  });
});

// ============================================================
// PDF EXPORT (jsPDF, client-side)
// ============================================================

async function handleGeneratePDF() {
  const overlay = document.getElementById('generatingOverlay');
  overlay.classList.add('active');

  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const mmW = 210;
    const mmH = 297;

    for (let i = 0; i < canvases.length; i++) {
      const fc = canvases[i];

      // Deselect and hide guides before export
      fc.discardActiveObject();
      fc.getObjects().forEach(obj => { if (obj.name === '__guide__') fc.remove(obj); });
      fc.renderAll();

      const dataUrl = fc.toDataURL({ format: 'jpeg', quality: 0.95, multiplier: 2 });
      if (i > 0) doc.addPage();
      doc.addImage(dataUrl, 'JPEG', 0, 0, mmW, mmH);
    }

    doc.save('seo_report.pdf');
  } catch (err) {
    alert('PDF generation failed: ' + err.message);
  } finally {
    overlay.classList.remove('active');
  }
}

// ============================================================
// UTILS
// ============================================================

function setStatus(msg) {
  document.getElementById('statusText').textContent = msg;
}
