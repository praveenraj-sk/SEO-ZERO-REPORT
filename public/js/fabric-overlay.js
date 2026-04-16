// ============================================================
// Fabric.js Overlay — free-moving elements on top of iframe
// ============================================================

const CANVAS_W   = 794;
const SNAP_PX    = 8;
const PAGE_H_EST = 1123; // estimated page height for snap guides

let overlayCanvas = null;
let pendingImage  = null;

// ── Init (called after iframe loads via resizeFrame → syncOverlaySize) ────

function syncOverlaySize(totalH) {
  if (!overlayCanvas) {
    overlayCanvas = new fabric.Canvas('overlayCanvas', {
      width: CANVAS_W,
      height: totalH || PAGE_H_EST,
      backgroundColor: 'transparent',
      selection: true,
      preserveObjectStacking: true,
      renderOnAddRemove: true,
    });

    // Make canvas background truly transparent
    overlayCanvas.wrapperEl.style.background = 'transparent';

    attachOverlayHandlers();
  } else {
    overlayCanvas.setHeight(totalH || PAGE_H_EST);
    overlayCanvas.renderAll();
  }

  // Keep the container div sized correctly
  const container = document.getElementById('overlayContainer');
  container.style.height = (totalH || PAGE_H_EST) + 'px';
}

function attachOverlayHandlers() {
  overlayCanvas.on('selection:created', onOverlaySelected);
  overlayCanvas.on('selection:updated', onOverlaySelected);
  overlayCanvas.on('selection:cleared', onOverlayCleared);
  enableSnapGuides(overlayCanvas);
}

// ── Snap guides ───────────────────────────────────────────────

function enableSnapGuides(fc) {
  let guides = [];

  fc.on('object:moving', e => {
    guides.forEach(g => fc.remove(g));
    guides = [];
    const obj = e.target;
    if (!obj) return;

    const objCX = obj.left + obj.getScaledWidth()  / 2;
    const objCY = obj.top  + obj.getScaledHeight() / 2;
    const cCX   = CANVAS_W / 2;

    // Snap to canvas horizontal center
    if (Math.abs(objCX - cCX) < SNAP_PX) {
      obj.set('left', cCX - obj.getScaledWidth() / 2);
      guides.push(snapLine(cCX, 0, cCX, fc.height));
    }

    // Snap to page boundaries (every PAGE_H_EST px)
    const pages = Math.ceil(fc.height / PAGE_H_EST);
    for (let p = 0; p <= pages; p++) {
      const pageY = p * PAGE_H_EST;
      if (Math.abs(obj.top - pageY) < SNAP_PX) {
        obj.set('top', pageY);
        guides.push(snapLine(0, pageY, CANVAS_W, pageY));
      }
    }

    // Snap to other objects
    fc.getObjects().forEach(other => {
      if (other === obj || other.name === '__guide__') return;
      const ocx = other.left + other.getScaledWidth()  / 2;
      const ocy = other.top  + other.getScaledHeight() / 2;

      if (Math.abs(objCX - ocx) < SNAP_PX) {
        obj.set('left', ocx - obj.getScaledWidth() / 2);
        guides.push(snapLine(ocx, 0, ocx, fc.height));
      }
      if (Math.abs(objCY - ocy) < SNAP_PX) {
        obj.set('top', ocy - obj.getScaledHeight() / 2);
        guides.push(snapLine(0, ocy, CANVAS_W, ocy));
      }
      if (Math.abs(obj.left - other.left) < SNAP_PX) {
        obj.set('left', other.left);
        guides.push(snapLine(other.left, 0, other.left, fc.height));
      }
      if (Math.abs(obj.top - other.top) < SNAP_PX) {
        obj.set('top', other.top);
        guides.push(snapLine(0, other.top, CANVAS_W, other.top));
      }
    });

    guides.forEach(g => { fc.add(g); fc.bringToFront(g); });
    fc.renderAll();
  });

  const clearGuides = () => {
    guides.forEach(g => fc.remove(g));
    guides = [];
    fc.renderAll();
  };
  fc.on('object:modified', clearGuides);
  fc.on('mouse:up',        clearGuides);
}

function snapLine(x1, y1, x2, y2) {
  return new fabric.Line([x1, y1, x2, y2], {
    stroke: '#4f8ef7', strokeWidth: 1, strokeDashArray: [4, 4],
    selectable: false, evented: false, name: '__guide__',
  });
}

// ── Selection toolbar sync ────────────────────────────────────

function onOverlaySelected() {
  const obj = overlayCanvas.getActiveObject();
  if (!obj) return;

  document.getElementById('addObjectTools').style.display = '';

  const isText = obj.type === 'i-text' || obj.type === 'textbox';
  document.getElementById('overlayBoldBtn').classList.toggle('active',   isText && obj.fontWeight === 'bold');
  document.getElementById('overlayItalicBtn').classList.toggle('active', isText && obj.fontStyle === 'italic');
  if (isText) {
    document.getElementById('overlayFontSize').value = obj.fontSize || '';
    document.getElementById('overlayColor').value = obj.fill || '#333333';
  }
  updateStatus('Element selected — drag to move, use toolbar to style');
}

function onOverlayCleared() {
  document.getElementById('addObjectTools').style.display = 'none';
  updateStatus('Add mode — drag elements freely, use toolbar to insert');
}

// ── Add elements ──────────────────────────────────────────────

function getScrollTop() {
  return document.querySelector('.editor-container').scrollTop;
}

function overlayAddText() {
  if (!overlayCanvas) return;
  const txt = new fabric.IText('Type here...', {
    left: 100, top: getScrollTop() + 100,
    fontSize: 16, fill: '#333333',
    fontFamily: 'Helvetica, Arial, sans-serif',
    width: 300,
  });
  overlayCanvas.add(txt);
  overlayCanvas.setActiveObject(txt);
  overlayCanvas.renderAll();
}

function overlayAddRect() {
  if (!overlayCanvas) return;
  const rect = new fabric.Rect({
    left: 100, top: getScrollTop() + 100,
    width: 200, height: 80,
    fill: 'rgba(79,142,247,0.12)',
    stroke: '#4f8ef7', strokeWidth: 1,
    rx: 4, ry: 4,
  });
  overlayCanvas.add(rect);
  overlayCanvas.setActiveObject(rect);
  overlayCanvas.renderAll();
}

// ── Toolbar commands for overlay objects ──────────────────────

function overlayGetActive() {
  return overlayCanvas ? overlayCanvas.getActiveObject() : null;
}

function overlayToggleText(prop, onVal, offVal) {
  const obj = overlayGetActive(); if (!obj) return;
  obj.set(prop, obj[prop] === onVal ? offVal : onVal);
  overlayCanvas.renderAll();
  onOverlaySelected();
}

function overlaySetFontSize(val) {
  if (!val) return;
  const obj = overlayGetActive(); if (!obj) return;
  obj.set('fontSize', val);
  overlayCanvas.renderAll();
}

function overlaySetProp(prop, val) {
  const obj = overlayGetActive(); if (!obj) return;
  obj.set(prop, val);
  overlayCanvas.renderAll();
}

function overlayBringForward() {
  const obj = overlayGetActive(); if (!obj) return;
  overlayCanvas.bringForward(obj);
  overlayCanvas.renderAll();
}

function overlaySendBackward() {
  const obj = overlayGetActive(); if (!obj) return;
  overlayCanvas.sendBackwards(obj);
  overlayCanvas.renderAll();
}

function overlayDelete() {
  const obj = overlayGetActive(); if (!obj) return;
  overlayCanvas.remove(obj);
  overlayCanvas.discardActiveObject();
  overlayCanvas.renderAll();
}

// ── Image insert ──────────────────────────────────────────────

function openImageModal() {
  if (!overlayCanvas) return;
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
  reader.onload = e => {
    pendingImage = e.target.result;
    const preview = document.getElementById('imagePreview');
    preview.src = pendingImage;
    preview.style.display = 'block';
    document.getElementById('insertImageBtn').disabled = false;
  };
  reader.readAsDataURL(file);
}

function insertOverlayImage() {
  if (!pendingImage || !overlayCanvas) return;
  fabric.Image.fromURL(pendingImage, img => {
    const maxW = CANVAS_W * 0.5;
    if (img.width > maxW) img.scale(maxW / img.width);
    img.set({ left: 80, top: getScrollTop() + 80 });
    overlayCanvas.add(img);
    overlayCanvas.setActiveObject(img);
    overlayCanvas.renderAll();
    closeImageModal();
  });
}

// Dropzone drag support
document.addEventListener('DOMContentLoaded', () => {
  const dz = document.getElementById('dropzone');
  dz.addEventListener('dragover',  e => { e.preventDefault(); dz.classList.add('dragover'); });
  dz.addEventListener('dragleave', ()  => dz.classList.remove('dragover'));
  dz.addEventListener('drop', e => {
    e.preventDefault(); dz.classList.remove('dragover');
    const f = e.dataTransfer.files[0];
    if (f && f.type.startsWith('image/')) handleImageFile(f);
  });
});

// ── Serialize overlay to HTML for PDF ────────────────────────
// Called by editor.js handleGeneratePDF

function getOverlayHtml() {
  if (!overlayCanvas) return '';
  const objects = overlayCanvas.getObjects().filter(o => o.name !== '__guide__');
  if (!objects.length) return '';

  let html = '';
  objects.forEach(obj => {
    const left   = Math.round(obj.left);
    const top    = Math.round(obj.top);
    const width  = Math.round(obj.getScaledWidth());
    const height = Math.round(obj.getScaledHeight());
    const base   = `position:absolute;left:${left}px;top:${top}px;`;

    if (obj.type === 'i-text' || obj.type === 'textbox') {
      const text = obj.text.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
      html += `<div style="${base}width:${width}px;font-size:${obj.fontSize || 14}px;`
            + `color:${obj.fill || '#333'};`
            + `font-family:${obj.fontFamily || 'Helvetica,Arial,sans-serif'};`
            + `font-weight:${obj.fontWeight || 'normal'};`
            + `font-style:${obj.fontStyle || 'normal'};`
            + `text-decoration:${obj.underline ? 'underline' : 'none'};`
            + `text-align:${obj.textAlign || 'left'};`
            + `line-height:${obj.lineHeight || 1.4};`
            + `word-wrap:break-word;">${text}</div>`;

    } else if (obj.type === 'image') {
      const src = obj.getSrc ? obj.getSrc() : '';
      html += `<img style="${base}width:${width}px;height:${height}px;object-fit:contain;" src="${src}">`;

    } else if (obj.type === 'rect') {
      html += `<div style="${base}width:${width}px;height:${height}px;`
            + `background:${obj.fill || 'transparent'};`
            + `border:${obj.strokeWidth || 0}px solid ${obj.stroke || 'transparent'};`
            + `border-radius:${obj.rx || 0}px;"></div>`;
    }
  });

  return html;
}
