// ===== FREE-MOVE DRAG & DROP ENGINE =====
// Allows any element inside the report iframe to be freely repositioned
// within its page or moved to another page via absolute positioning.

let moveMode = false;
let dragState = null;

function toggleMoveMode() {
  moveMode = !moveMode;
  const btn = document.getElementById('moveToggle');
  btn.classList.toggle('active', moveMode);

  const doc = frame.contentDocument;
  if (!doc) return;

  if (moveMode) {
    enableMoveMode(doc);
    updateStatus('Move mode ON — drag any element');
  } else {
    disableMoveMode(doc);
    updateStatus('Move mode OFF');
  }
}

function enableMoveMode(doc) {
  doc.body.classList.add('move-mode-active');

  // Inject move-mode styles once
  if (!doc.getElementById('move-mode-styles')) {
    const style = doc.createElement('style');
    style.id = 'move-mode-styles';
    style.textContent = `
      .move-mode-active * { cursor: move !important; }
      .move-mode-active [contenteditable] { cursor: move !important; -webkit-user-select: none; user-select: none; }
      .drag-ghost {
        position: absolute !important;
        z-index: 9999;
        opacity: 0.7;
        pointer-events: none;
        box-shadow: 0 8px 32px rgba(0,0,0,0.25);
        transition: none;
      }
      .drag-placeholder {
        outline: 2px dashed rgba(0,0,0,0.3) !important;
        outline-offset: 2px;
        min-height: 20px;
      }
      .page.drop-target {
        outline: 3px solid #000 !important;
        outline-offset: -3px;
      }
    `;
    doc.head.appendChild(style);
  }

  // Disable contenteditable in move mode
  doc.querySelectorAll('[contenteditable="true"]').forEach((el) => {
    el.dataset.wasEditable = 'true';
    el.setAttribute('contenteditable', 'false');
  });

  // Attach listeners
  doc.addEventListener('mousedown', onMoveMouseDown, true);
  doc.addEventListener('mousemove', onMoveMouseMove, true);
  doc.addEventListener('mouseup', onMoveMouseUp, true);
}

function disableMoveMode(doc) {
  doc.body.classList.remove('move-mode-active');

  // Restore contenteditable
  doc.querySelectorAll('[data-was-editable="true"]').forEach((el) => {
    el.setAttribute('contenteditable', 'true');
    delete el.dataset.wasEditable;
  });

  // Remove listeners
  doc.removeEventListener('mousedown', onMoveMouseDown, true);
  doc.removeEventListener('mousemove', onMoveMouseMove, true);
  doc.removeEventListener('mouseup', onMoveMouseUp, true);

  // Clean up any leftover state
  if (dragState) cleanupDrag(doc);
}

function onMoveMouseDown(e) {
  const doc = frame.contentDocument;
  const target = findDraggableTarget(e.target, doc);
  if (!target) return;

  e.preventDefault();
  e.stopPropagation();

  const page = target.closest('.page');
  if (!page) return;

  const rect = target.getBoundingClientRect();
  const pageRect = page.getBoundingClientRect();

  // Create placeholder
  const placeholder = doc.createElement('div');
  placeholder.className = 'drag-placeholder';
  placeholder.style.height = rect.height + 'px';
  placeholder.style.width = rect.width + 'px';
  target.parentNode.insertBefore(placeholder, target);

  // Position the element as ghost
  target.classList.add('drag-ghost');
  target.style.width = rect.width + 'px';
  target.style.left = (rect.left + doc.documentElement.scrollLeft) + 'px';
  target.style.top = (rect.top + doc.documentElement.scrollTop) + 'px';

  // Move to body for free positioning
  doc.body.appendChild(target);

  dragState = {
    element: target,
    placeholder: placeholder,
    sourcePage: page,
    offsetX: e.clientX - rect.left,
    offsetY: e.clientY - rect.top,
    startX: e.clientX,
    startY: e.clientY,
  };
}

function onMoveMouseMove(e) {
  if (!dragState) return;
  e.preventDefault();

  const doc = frame.contentDocument;
  const { element, offsetX, offsetY } = dragState;

  const x = e.clientX - offsetX + doc.documentElement.scrollLeft;
  const y = e.clientY - offsetY + doc.documentElement.scrollTop;

  element.style.left = x + 'px';
  element.style.top = y + 'px';

  // Highlight drop target page
  const pages = doc.querySelectorAll('.page');
  pages.forEach((p) => p.classList.remove('drop-target'));

  const targetPage = getPageUnderCursor(doc, e.clientX, e.clientY);
  if (targetPage) targetPage.classList.add('drop-target');
}

function onMoveMouseUp(e) {
  if (!dragState) return;
  e.preventDefault();

  const doc = frame.contentDocument;
  const { element, placeholder, sourcePage } = dragState;

  // Find target page
  let targetPage = getPageUnderCursor(doc, e.clientX, e.clientY);
  if (!targetPage) targetPage = sourcePage;

  // Remove ghost styling
  element.classList.remove('drag-ghost');
  element.style.width = '';

  // Calculate position relative to the target page
  const pageRect = targetPage.getBoundingClientRect();
  const elemRect = element.getBoundingClientRect();
  const relativeTop = elemRect.top - pageRect.top;

  // Find the insertion point — closest sibling in target page
  const siblings = Array.from(targetPage.children).filter(
    (c) => !c.classList.contains('drag-placeholder') && c !== element
  );

  let insertBefore = null;
  for (const sib of siblings) {
    const sibRect = sib.getBoundingClientRect();
    const sibMid = sibRect.top + sibRect.height / 2;
    if (e.clientY < sibMid) {
      insertBefore = sib;
      break;
    }
  }

  // Remove from body, insert into target page
  element.style.position = '';
  element.style.left = '';
  element.style.top = '';
  element.style.zIndex = '';

  if (insertBefore) {
    targetPage.insertBefore(element, insertBefore);
  } else {
    targetPage.appendChild(element);
  }

  // Remove placeholder and drop highlights
  placeholder.remove();
  doc.querySelectorAll('.page').forEach((p) => p.classList.remove('drop-target'));

  const movedTo = targetPage === sourcePage ? 'same page' : 'different page';
  updateStatus(`Element moved (${movedTo})`);

  dragState = null;
  resizeFrame();
  buildSectionList();
}

function findDraggableTarget(el, doc) {
  // Walk up to find a meaningful draggable element (not body/page)
  let current = el;
  while (current && current !== doc.body) {
    if (current.classList && current.classList.contains('page')) return null;
    const tag = current.tagName;
    // Drag block-level or significant elements
    if (['H1','H2','H3','H4','P','DIV','TABLE','IMG','UL','OL','SECTION','FIGURE','BLOCKQUOTE'].includes(tag)) {
      // Don't drag the page itself
      if (!current.classList.contains('page')) return current;
    }
    // For inline elements inside a block, grab the parent block
    if (['SPAN','STRONG','EM','A','B','I'].includes(tag)) {
      const parent = current.parentElement;
      if (parent && !parent.classList.contains('page') && parent !== doc.body) {
        return parent;
      }
    }
    current = current.parentElement;
  }
  return null;
}

function getPageUnderCursor(doc, clientX, clientY) {
  const pages = doc.querySelectorAll('.page');
  for (const page of pages) {
    const rect = page.getBoundingClientRect();
    // Expand hit area vertically for easier dropping
    if (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top - 20 &&
      clientY <= rect.bottom + 20
    ) {
      return page;
    }
  }
  return null;
}

function cleanupDrag(doc) {
  if (!dragState) return;
  const { element, placeholder } = dragState;
  element.classList.remove('drag-ghost');
  element.style.position = '';
  element.style.left = '';
  element.style.top = '';
  element.style.width = '';
  element.style.zIndex = '';
  if (placeholder && placeholder.parentNode) placeholder.remove();
  doc.querySelectorAll('.page').forEach((p) => p.classList.remove('drop-target'));
  dragState = null;
}
