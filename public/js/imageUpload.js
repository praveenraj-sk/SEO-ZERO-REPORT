// ===== IMAGE UPLOAD & REPLACE =====
// Provides modal-based image upload with drag-and-drop and FileReader.

function openImageUpload() {
  const modal = document.getElementById('imageModal');
  if (!modal) return;
  modal.classList.add('active');
}

function closeImageModal() {
  const modal = document.getElementById('imageModal');
  if (!modal) return;
  modal.classList.remove('active');
  // Reset drop zone
  const dropZone = document.getElementById('imageDropZone');
  if (dropZone) {
    dropZone.innerHTML = '<p>Drop image here or click to browse</p>';
    dropZone.classList.remove('has-preview');
  }
}

// Drop zone setup
document.addEventListener('DOMContentLoaded', function () {
  const dropZone = document.getElementById('imageDropZone');
  const fileInput = document.getElementById('imageFileInput');
  if (!dropZone || !fileInput) return;

  dropZone.addEventListener('click', () => fileInput.click());

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('drag-over');
  });

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    const files = e.dataTransfer.files;
    if (files.length > 0) handleImageFile(files[0]);
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) handleImageFile(e.target.files[0]);
  });
});

function handleImageFile(file) {
  if (!file.type.startsWith('image/')) {
    updateStatus('Please select an image file');
    return;
  }

  if (file.size > 10 * 1024 * 1024) {
    updateStatus('Image too large (max 10MB)');
    return;
  }

  const reader = new FileReader();
  reader.onload = function (e) {
    const dataUrl = e.target.result;
    showImagePreview(dataUrl);
  };
  reader.readAsDataURL(file);
}

function showImagePreview(dataUrl) {
  const dropZone = document.getElementById('imageDropZone');
  dropZone.classList.add('has-preview');
  dropZone.innerHTML = `
    <img src="${dataUrl}" style="max-width:100%; max-height:200px; border-radius:4px;" />
    <p style="margin-top:8px; font-size:12px; color:var(--text-muted);">Click "Insert" or "Replace" below</p>
  `;
  dropZone.dataset.imageData = dataUrl;
}

function insertImage() {
  const dropZone = document.getElementById('imageDropZone');
  const dataUrl = dropZone.dataset.imageData;
  if (!dataUrl) {
    updateStatus('No image selected');
    return;
  }

  const doc = frame.contentDocument;
  const img = doc.createElement('img');
  img.src = dataUrl;
  img.style.maxWidth = '100%';
  img.style.height = 'auto';
  img.style.display = 'block';
  img.style.margin = '10px 0';

  // Insert at selected element or at end of first page
  if (selectedElement && selectedElement !== doc.body) {
    selectedElement.after(img);
  } else {
    const page = doc.querySelector('.page');
    if (page) page.appendChild(img);
  }

  // Make new image clickable/selectable
  img.addEventListener('click', function (e) {
    e.stopPropagation();
    if (selectedElement) selectedElement.classList.remove('editor-selected');
    selectedElement = img;
    img.classList.add('editor-selected');
    updateStatus('Image selected — use toolbar to replace or delete');
  });

  closeImageModal();
  resizeFrame();
  updateStatus('Image inserted');
}

function replaceImage() {
  const dropZone = document.getElementById('imageDropZone');
  const dataUrl = dropZone.dataset.imageData;
  if (!dataUrl) {
    updateStatus('No image selected');
    return;
  }

  if (!selectedElement || selectedElement.tagName !== 'IMG') {
    updateStatus('Select an image in the report first, then replace');
    return;
  }

  selectedElement.src = dataUrl;
  closeImageModal();
  updateStatus('Image replaced');
}

// URL-based image insert
function insertImageFromUrl() {
  const urlInput = document.getElementById('imageUrlInput');
  if (!urlInput) return;

  const url = urlInput.value.trim();
  if (!url) {
    updateStatus('Enter an image URL');
    return;
  }

  const doc = frame.contentDocument;
  const img = doc.createElement('img');
  img.src = url;
  img.style.maxWidth = '100%';
  img.style.height = 'auto';
  img.style.display = 'block';
  img.style.margin = '10px 0';

  img.onerror = function () {
    updateStatus('Failed to load image from URL');
    img.remove();
  };

  if (selectedElement && selectedElement !== doc.body) {
    selectedElement.after(img);
  } else {
    const page = doc.querySelector('.page');
    if (page) page.appendChild(img);
  }

  img.addEventListener('click', function (e) {
    e.stopPropagation();
    if (selectedElement) selectedElement.classList.remove('editor-selected');
    selectedElement = img;
    img.classList.add('editor-selected');
    updateStatus('Image selected');
  });

  urlInput.value = '';
  closeImageModal();
  resizeFrame();
  updateStatus('Image inserted from URL');
}
