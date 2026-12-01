/**
 * ==========================================================================
 * BGClear Studio - Professional AI Vision Suite
 * Client-Side Application Logic (Apple / Google / Visa Professional Standard)
 * ==========================================================================
 */

(function () {
  'use strict';

  // State Management
  const state = {
    currentImageFile: null,
    isDraggingSplit: false,
    splitPercent: 50,
    isProcessing: false,
    pendingHistoryReset: true,
    baseCutoutB64: null,
    selectedOutputMode: 'REMOVE_BG',
    pendingPassportCrop: null,
    passportBgColor: 'TRANSPARENT',
    visaPreset: 'US_2X2',
    passportMaxKb: false,
    lastOperation: 'INITIAL_SAMPLE',
    selectedModel: 'birefnet-general-lite',
    activeBackdrop: 'transparent',
    backdropMode: 'alpha', // 'alpha', 'color', 'gradient', 'image'
    customColor: '#FFFFFF',
    customGradient: 'linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)',
    customGradientKey: 'slate',
    customBgImageSrc: null,
    customBgName: null,
    bgBlur: 0,
    stageZoom: 1,
    stagePanX: 0,
    stagePanY: 0,
    isPanningStage: false,
    panStartX: 0,
    panStartY: 0,
    panOrigX: 0,
    panOrigY: 0,
  };

  // DOM Elements
  const DOM = {
    // Stage & Split Slider
    splitStageWrapper: document.getElementById('splitStageWrapper'),
    stageBackdropLayer: document.getElementById('stageBackdropLayer'),
    afterStageLayer: document.getElementById('afterStageLayer'),
    beforeStageLayer: document.getElementById('beforeStageLayer'),
    imgBefore: document.getElementById('imgBefore'),
    imgAfter: document.getElementById('imgAfter'),
    sliderDivider: document.getElementById('sliderDivider'),
    sliderKnob: document.getElementById('sliderKnob'),
    loadingOverlay: document.getElementById('loadingOverlay'),
    loadingText: document.getElementById('loadingText'),
    currentFileLabel: document.getElementById('currentFileLabel'),
    stageViewport: document.getElementById('stageViewport'),
    stageRightBadge: document.getElementById('stageRightBadge'),
    studioToast: document.getElementById('studioToast'),
    studioToastText: document.getElementById('studioToastText'),

    // Custom Backdrop Studio
    btnTopCustomBackdrop: document.getElementById('btnTopCustomBackdrop'),
    customBackdropPopover: document.getElementById('customBackdropPopover'),
    customBackdropArrow: document.getElementById('customBackdropArrow'),
    btnCloseCustomBackdrop: document.getElementById('btnCloseCustomBackdrop'),
    badgeActiveBackdrop: document.getElementById('badgeActiveBackdrop'),
    backdropTabs: document.querySelectorAll('.backdrop-tab'),
    backdropColorPanel: document.getElementById('backdropColorPanel'),
    backdropGradientPanel: document.getElementById('backdropGradientPanel'),
    backdropImagePanel: document.getElementById('backdropImagePanel'),
    customColorPicker: document.getElementById('customColorPicker'),
    customColorHex: document.getElementById('customColorHex'),
    customColorSwatch: document.getElementById('customColorSwatch'),
    colorPresetButtons: document.querySelectorAll('.color-preset-btn'),
    gradientPresetButtons: document.querySelectorAll('.gradient-preset-btn'),
    customBgUploadInput: document.getElementById('customBgUploadInput'),
    customBgUploadLabel: document.getElementById('customBgUploadLabel'),
    sceneryButtons: document.querySelectorAll('.scenery-btn'),
    inputBgBlur: document.getElementById('inputBgBlur'),
    labelBgBlur: document.getElementById('labelBgBlur'),

    // Action Buttons
    btnBrandReset: document.getElementById('btnBrandReset'),
    imageUploadInput: document.getElementById('imageUploadInput'),
    btnLoadSample: document.getElementById('btnLoadSample'),
    btnOpRemoveBg: document.getElementById('btnOpRemoveBg'),
    btnOpRemoveBgLabel: document.getElementById('btnOpRemoveBgLabel'),
    outputModeRadios: document.querySelectorAll('input[name="output_mode"]'),
    labelPassportFraming: document.getElementById('labelPassportFraming'),
    visaPresetBtns: document.querySelectorAll('.visa-preset-btn'),
    chkPassportMaxKb: document.getElementById('chkPassportMaxKb'),
    passportBgSwatches: document.querySelectorAll('.passport-bg-swatch'),
    passportCustomColor: document.getElementById('passportCustomColor'),
    btnAdjustPassportCrop: document.getElementById('btnAdjustPassportCrop'),

    // Interactive Passport Crop Modal
    passportCropModal: document.getElementById('passportCropModal'),
    cropModalTitle: document.getElementById('cropModalTitle'),
    btnCloseCropModal: document.getElementById('btnCloseCropModal'),
    cropStageWrapper: document.getElementById('cropStageWrapper'),
    cropPreviewImg: document.getElementById('cropPreviewImg'),
    cropSelectionBox: document.getElementById('cropSelectionBox'),
    inputCropZoom: document.getElementById('inputCropZoom'),
    labelCropDims: document.getElementById('labelCropDims'),
    btnResetCropBox: document.getElementById('btnResetCropBox'),
    btnCancelCrop: document.getElementById('btnCancelCrop'),
    btnApplyCrop: document.getElementById('btnApplyCrop'),
    btnApplyCropLabel: document.getElementById('btnApplyCropLabel'),
    btnUndo: document.getElementById('btnUndo'),
    btnRedo: document.getElementById('btnRedo'),
    btnDownloadProcessed: document.getElementById('btnDownloadProcessed'),
    exportBtnLabel: document.getElementById('exportBtnLabel'),
    btnExportFormatMenu: document.getElementById('btnExportFormatMenu'),
    exportFormatPopover: document.getElementById('exportFormatPopover'),
    exportFormatOptions: document.querySelectorAll('.export-format-option'),
    batchZipInput: document.getElementById('batchZipInput'),
    batchResultsModal: document.getElementById('batchResultsModal'),
    btnCloseBatchModal: document.getElementById('btnCloseBatchModal'),
    btnBatchFooterClose: document.getElementById('btnBatchFooterClose'),
    btnBatchDownloadZip: document.getElementById('btnBatchDownloadZip'),
    btnBatchDownloadLabel: document.getElementById('btnBatchDownloadLabel'),
    batchCountBadge: document.getElementById('batchCountBadge'),
    batchResultsGrid: document.getElementById('batchResultsGrid'),
    batchBackdropBtns: document.querySelectorAll('.batch-bg-btn'),
    batchFormatBtns: document.querySelectorAll('.batch-fmt-btn'),

    // Backdrop Controls
    backdropButtons: document.querySelectorAll('.btn-backdrop'),

    // Asset Properties
    propDimensions: document.getElementById('propDimensions'),
    propAspectRatio: document.getElementById('propAspectRatio'),

    // Revision History Panel
    historyDepthBadge: document.getElementById('historyDepthBadge'),
    undoCountText: document.getElementById('undoCountText'),
    undoStackFrames: document.getElementById('undoStackFrames'),

    // View Mode Buttons
    btnViewCutout: document.getElementById('btnViewCutout'),
    btnViewSplit: document.getElementById('btnViewSplit'),
    btnViewOriginal: document.getElementById('btnViewOriginal'),

    // Theme Switcher & Stage Zoom
    btnThemeToggle: document.getElementById('btnThemeToggle'),
    themeToggleIcon: document.getElementById('themeToggleIcon'),
    stageZoomBar: document.getElementById('stageZoomBar'),
    btnZoomOut: document.getElementById('btnZoomOut'),
    btnZoomIn: document.getElementById('btnZoomIn'),
    btnZoomReset: document.getElementById('btnZoomReset'),
    labelStageZoom: document.getElementById('labelStageZoom'),

    // Touch-Up Brush Modal
    btnOpenBrushModal: document.getElementById('btnOpenBrushModal'),
    touchUpModal: document.getElementById('touchUpModal'),
    btnCloseBrushModal: document.getElementById('btnCloseBrushModal'),
    btnBrushErase: document.getElementById('btnBrushErase'),
    btnBrushRestore: document.getElementById('btnBrushRestore'),
    brushBgBtns: document.querySelectorAll('.brush-bg-btn'),
    brushCanvasStage: document.getElementById('brushCanvasStage'),
    brushDisplayCanvas: document.getElementById('brushDisplayCanvas'),
    brushCursorRing: document.getElementById('brushCursorRing'),
    inputBrushSize: document.getElementById('inputBrushSize'),
    labelBrushSize: document.getElementById('labelBrushSize'),
    brushZoomBtns: document.querySelectorAll('.brush-zoom-btn'),
    btnBrushUndo: document.getElementById('btnBrushUndo'),
    btnBrushCancel: document.getElementById('btnBrushCancel'),
    btnBrushApply: document.getElementById('btnBrushApply'),
  };

  // ==========================================================================
  // THEME ENGINE (LIGHT MODE DEFAULT / DARK MODE ADAPTIVE)
  // ==========================================================================
  function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    if (isDark) {
      document.documentElement.classList.add('dark');
      if (DOM.themeToggleIcon) DOM.themeToggleIcon.textContent = 'light_mode';
      if (DOM.btnThemeToggle) DOM.btnThemeToggle.setAttribute('title', 'Switch to Light Mode');
    } else {
      document.documentElement.classList.remove('dark');
      if (DOM.themeToggleIcon) DOM.themeToggleIcon.textContent = 'dark_mode';
      if (DOM.btnThemeToggle) DOM.btnThemeToggle.setAttribute('title', 'Switch to Dark Mode');
    }
    localStorage.setItem('bgclear_theme', theme);
  }

  // Initialize theme (Defaults to Light Mode per specification)
  const savedTheme = localStorage.getItem('bgclear_theme') || 'light';
  applyTheme(savedTheme);

  if (DOM.btnThemeToggle) {
    DOM.btnThemeToggle.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme') || 'light';
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });
  }

  // ==========================================================================
  // 1. BEFORE / AFTER SPLIT-SCREEN SLIDER
  // ==========================================================================
  function updateSplitSlider(percent) {
    state.splitPercent = Math.max(0, Math.min(100, percent));
    DOM.sliderDivider.style.left = `${state.splitPercent}%`;
    DOM.sliderDivider.setAttribute('aria-valuenow', Math.round(state.splitPercent));

    const showStandaloneOriginal = state.splitPercent === 100 && !state.isDraggingSplit;

    if (DOM.beforeStageLayer && DOM.afterStageLayer) {
      if (showStandaloneOriginal) {
        DOM.afterStageLayer.className = 'absolute inset-0 z-10 flex items-center justify-center pointer-events-none opacity-0';
        DOM.afterStageLayer.style.clipPath = 'inset(0 0 0 100%)';
        DOM.beforeStageLayer.className = 'relative z-20 flex items-center justify-center pointer-events-none';
        DOM.beforeStageLayer.style.clipPath = 'none';
        DOM.imgBefore.className = 'block max-w-full max-h-[560px] w-auto h-auto object-contain pointer-events-none';
        DOM.imgBefore.style.clipPath = 'none';
        if (DOM.stageBackdropLayer) {
          DOM.stageBackdropLayer.style.opacity = '0';
        }
      } else {
        DOM.afterStageLayer.className = 'relative z-10 flex items-center justify-center pointer-events-none';
        DOM.afterStageLayer.style.clipPath = `inset(0 0 0 ${state.splitPercent}%)`;
        DOM.beforeStageLayer.className = 'absolute inset-0 z-20 flex items-center justify-center pointer-events-none';
        DOM.beforeStageLayer.style.clipPath = `inset(0 ${100 - state.splitPercent}% 0 0)`;
        DOM.imgBefore.className = 'block max-w-full max-h-full w-auto h-auto object-contain pointer-events-none';
        DOM.imgBefore.style.clipPath = 'none';
        if (DOM.stageBackdropLayer) {
          DOM.stageBackdropLayer.style.opacity = '1';
          DOM.stageBackdropLayer.style.clipPath = `inset(0 0 0 ${state.splitPercent}%)`;
        }
      }
    } else {
      // Fallback clip path
      DOM.imgBefore.style.clipPath = `inset(0 ${100 - state.splitPercent}% 0 0)`;
    }

    // Update View Mode segmented button active styling and ARIA states
    if (DOM.btnViewCutout && DOM.btnViewSplit && DOM.btnViewOriginal) {
      DOM.btnViewCutout.classList.toggle('active', state.splitPercent === 0);
      DOM.btnViewCutout.setAttribute('aria-selected', state.splitPercent === 0);

      DOM.btnViewSplit.classList.toggle('active', state.splitPercent > 0 && state.splitPercent < 100);
      DOM.btnViewSplit.setAttribute('aria-selected', state.splitPercent > 0 && state.splitPercent < 100);

      DOM.btnViewOriginal.classList.toggle('active', state.splitPercent === 100);
      DOM.btnViewOriginal.setAttribute('aria-selected', state.splitPercent === 100);
    }
  }

  // Keyboard navigation for split slider (Arrow Left / Arrow Right / Home / End)
  if (DOM.sliderDivider) {
    DOM.sliderDivider.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        updateSplitSlider(state.splitPercent - 5);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        updateSplitSlider(state.splitPercent + 5);
      } else if (e.key === 'Home') {
        e.preventDefault();
        updateSplitSlider(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        updateSplitSlider(100);
      }
    });
  }

  if (DOM.btnViewCutout) {
    DOM.btnViewCutout.addEventListener('click', () => updateSplitSlider(0));
  }
  if (DOM.btnViewSplit) {
    DOM.btnViewSplit.addEventListener('click', () => updateSplitSlider(50));
  }
  if (DOM.btnViewOriginal) {
    DOM.btnViewOriginal.addEventListener('click', () => updateSplitSlider(100));
  }

  function handleSplitDrag(clientX) {
    const rect = DOM.splitStageWrapper.getBoundingClientRect();
    const offsetX = clientX - rect.left;
    const p = (offsetX / rect.width) * 100;
    updateSplitSlider(p);
  }

  DOM.sliderKnob.addEventListener('mousedown', (e) => {
    e.preventDefault();
    state.isDraggingSplit = true;
  });
  DOM.sliderDivider.addEventListener('mousedown', (e) => {
    e.preventDefault();
    state.isDraggingSplit = true;
  });

  window.addEventListener('mousemove', (e) => {
    if (state.isDraggingSplit) {
      handleSplitDrag(e.clientX);
    } else if (state.isPanningStage) {
      state.stagePanX = state.panOrigX + (e.clientX - state.panStartX);
      state.stagePanY = state.panOrigY + (e.clientY - state.panStartY);
      applyStageTransform();
    }
  });

  window.addEventListener('mouseup', () => {
    const wasDragging = state.isDraggingSplit;
    state.isDraggingSplit = false;
    state.isPanningStage = false;
    applyStageTransform();
    if (wasDragging && state.splitPercent === 100) {
      updateSplitSlider(100);
    }
  });

  // ==========================================================================
  // STAGE ZOOM & PAN CONTROLLER
  // ==========================================================================
  function applyStageTransform() {
    if (state.stageZoom <= 1) {
      state.stageZoom = 1;
      state.stagePanX = 0;
      state.stagePanY = 0;
    }
    if (DOM.splitStageWrapper) {
      DOM.splitStageWrapper.style.transform =
        state.stageZoom === 1 ? '' : `translate(${state.stagePanX}px, ${state.stagePanY}px) scale(${state.stageZoom})`;
      DOM.splitStageWrapper.style.transformOrigin = 'center center';
    }
    if (DOM.labelStageZoom) {
      DOM.labelStageZoom.textContent = `${Math.round(state.stageZoom * 100)}%`;
    }
    if (DOM.stageViewport) {
      DOM.stageViewport.style.cursor = state.stageZoom > 1 ? (state.isPanningStage ? 'grabbing' : 'grab') : '';
    }
  }

  function setStageZoom(nextZoom) {
    state.stageZoom = Math.max(1, Math.min(4, Math.round(nextZoom * 100) / 100));
    applyStageTransform();
  }

  if (DOM.btnZoomIn) DOM.btnZoomIn.addEventListener('click', () => setStageZoom(state.stageZoom + 0.25));
  if (DOM.btnZoomOut) DOM.btnZoomOut.addEventListener('click', () => setStageZoom(state.stageZoom - 0.25));
  if (DOM.btnZoomReset) DOM.btnZoomReset.addEventListener('click', () => setStageZoom(1));

  if (DOM.stageViewport) {
    DOM.stageViewport.addEventListener('wheel', (e) => {
      e.preventDefault();
      const step = e.deltaY < 0 ? 0.25 : -0.25;
      setStageZoom(state.stageZoom + step);
    }, { passive: false });

    DOM.stageViewport.addEventListener('mousedown', (e) => {
      if (state.stageZoom <= 1 || state.isDraggingSplit) return;
      if (DOM.sliderDivider?.contains(e.target) || DOM.stageZoomBar?.contains(e.target)) return;
      e.preventDefault();
      state.isPanningStage = true;
      state.panStartX = e.clientX;
      state.panStartY = e.clientY;
      state.panOrigX = state.stagePanX;
      state.panOrigY = state.stagePanY;
      applyStageTransform();
    });

    DOM.stageViewport.addEventListener('dblclick', (e) => {
      if (DOM.stageZoomBar?.contains(e.target)) return;
      setStageZoom(1);
    });
  }

  // Touch Support
  DOM.sliderKnob.addEventListener('touchstart', (e) => {
    state.isDraggingSplit = true;
  });

  window.addEventListener('touchmove', (e) => {
    if (state.isDraggingSplit && e.touches[0]) {
      handleSplitDrag(e.touches[0].clientX);
    }
  });

  window.addEventListener('touchend', () => {
    const wasDragging = state.isDraggingSplit;
    state.isDraggingSplit = false;
    if (wasDragging && state.splitPercent === 100) {
      updateSplitSlider(100);
    }
  });

  // Dynamic Asset Property Calculations
  function updateAssetProperties() {
    const img = (DOM.imgAfter && DOM.imgAfter.naturalWidth) ? DOM.imgAfter : DOM.imgBefore;
    if (!img) return;
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (w && h) {
      if (DOM.propDimensions) {
        DOM.propDimensions.textContent = `${w} × ${h} px`;
      }
      if (DOM.propAspectRatio) {
        const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
        const divisor = gcd(w, h);
        const aspectW = Math.round(w / divisor);
        const aspectH = Math.round(h / divisor);
        let ratioName = `${aspectW}:${aspectH}`;
        if (Math.abs(w / h - 16 / 9) < 0.05) ratioName = '16:9 Landscape';
        else if (Math.abs(w / h - 4 / 3) < 0.05) ratioName = '4:3 Standard';
        else if (Math.abs(w / h - 1) < 0.05) ratioName = '1:1 Square';
        else if (Math.abs(w / h - 9 / 16) < 0.05) ratioName = '9:16 Portrait';
        else if (Math.abs(w / h - 3 / 4) < 0.05) ratioName = '3:4 Portrait';
        DOM.propAspectRatio.textContent = ratioName;
      }
    }
  }

  DOM.imgBefore.addEventListener('load', updateAssetProperties);
  DOM.imgAfter.addEventListener('load', updateAssetProperties);

  // Helper: Format Operation Names Cleanly
  function formatOp(op, isBase = false) {
    if (!op) return '';
    const upper = op.toUpperCase();
    if (upper === 'ORIGINAL' || (isBase && upper === 'REMOVE_BG')) return 'Original (BG Cleaned)';
    if (upper === 'REMOVE_BG') return 'Remove Background';
    if (upper === 'STICKER') return 'Die-Cut Outline';
    if (upper === 'SHADOW') return 'Ground Shadow';
    if (upper === 'PASSPORT') return 'Visa & Passport ID';
    if (upper === 'ECOMMERCE') return 'E-Commerce Preset';
    if (upper === 'TOUCHUP') return 'Brush Touch-Up';
    return op.replace(/_/g, ' ');
  }

  // Helper: Dynamically Update Split Viewport Badge
  function updateRightBadge(operation) {
    if (!DOM.stageRightBadge) return;
    const op = (operation || '').toUpperCase();
    if (op === 'ORIGINAL') {
      DOM.stageRightBadge.textContent = 'Preview';
    } else if (op === 'REMOVE_BG') {
      DOM.stageRightBadge.textContent = 'Segmented Cutout';
    } else if (op === 'TOUCHUP') {
      DOM.stageRightBadge.textContent = 'Touch-Up Cutout';
    } else if (op === 'STICKER') {
      DOM.stageRightBadge.textContent = 'Product Outline';
    } else if (op === 'SHADOW') {
      DOM.stageRightBadge.textContent = 'Ground Shadow';
    } else if (op === 'PASSPORT') {
      DOM.stageRightBadge.textContent = 'Official ID Preset';
    } else if (op === 'ECOMMERCE') {
      DOM.stageRightBadge.textContent = 'E-Commerce Preset';
    } else {
      DOM.stageRightBadge.textContent = 'Segmented Cutout';
    }
  }

  let _toastTimer = null;
  function showStudioNotice(msg) {
    if (DOM.studioToast && DOM.studioToastText) {
      DOM.studioToastText.textContent = msg;
      DOM.studioToast.classList.remove('opacity-0', 'translate-y-2');
      clearTimeout(_toastTimer);
      _toastTimer = setTimeout(() => {
        DOM.studioToast.classList.add('opacity-0', 'translate-y-2');
      }, 2800);
    }
    if (DOM.btnOpRemoveBg) {
      DOM.btnOpRemoveBg.classList.add('ring-4', 'ring-blue-500/40', 'scale-[1.02]');
      setTimeout(() => {
        DOM.btnOpRemoveBg.classList.remove('ring-4', 'ring-blue-500/40', 'scale-[1.02]');
      }, 750);
    }
  }

  // ==========================================================================
  // 2. SERVER OPERATION DISPATCHER
  // ==========================================================================
  async function executeOperation(operationName, extraParams = {}) {
    if (state.isProcessing) return;

    const isSilentInit = Boolean(extraParams._silentInit);

    if ((operationName === 'STICKER' || operationName === 'SHADOW') && !state.baseCutoutB64) {
      showStudioNotice('Click "Remove Background" first before applying Edge & Shadow finishing.');
      return;
    }

    state.isProcessing = true;

    // Show loading indicator unless syncing precomputed initial cutout
    if (!isSilentInit) {
      DOM.loadingOverlay.classList.remove('opacity-0', 'pointer-events-none');
      DOM.loadingText.textContent = `Processing ${formatOp(operationName)}...`;
    }

    const formData = new FormData();
    formData.append('operation', operationName);
    formData.append('model', state.selectedModel);

    if (state.currentImageFile) {
      formData.append('image', state.currentImageFile);
      formData.append('filename', state.currentImageFile.name);
    } else {
      formData.append('filename', 'portrait.jpg');
      if (!extraParams.use_sample) {
        formData.append('use_sample', 'true');
      }
    }

    if (state.pendingHistoryReset && !extraParams.reset_history) {
      formData.append('reset_history', 'true');
    }

    if (operationName === 'PASSPORT') {
      if (!('visa_preset' in extraParams)) {
        formData.append('visa_preset', state.visaPreset || 'US_2X2');
      }
      if (!('passport_bg' in extraParams)) {
        formData.append('passport_bg', state.passportBgColor || 'TRANSPARENT');
      }
      if (state.pendingPassportCrop && !('crop_x' in extraParams)) {
        formData.append('crop_x', state.pendingPassportCrop.crop_x);
        formData.append('crop_y', state.pendingPassportCrop.crop_y);
        if (state.pendingPassportCrop.crop_w && state.pendingPassportCrop.crop_h) {
          formData.append('crop_w', state.pendingPassportCrop.crop_w);
          formData.append('crop_h', state.pendingPassportCrop.crop_h);
        } else if (state.pendingPassportCrop.crop_size) {
          formData.append('crop_size', state.pendingPassportCrop.crop_size);
        }
      }
    }

    // Merge any extra params (e.g. use_sample, reset_history)
    Object.keys(extraParams).forEach((k) => {
      if (!k.startsWith('_')) {
        formData.append(k, extraParams[k]);
      }
    });

    try {
      const response = await fetch('/api/process', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Server returned status ${response.status}`);
      }

      const data = await response.json();
      if (data.requires_remove_bg) {
        showStudioNotice(data.message || 'Click "Remove Background" first.');
        return;
      }
      state.pendingHistoryReset = false;

      if ((operationName === 'REMOVE_BG' || operationName === 'PASSPORT' || operationName === 'ECOMMERCE') && !state.baseCutoutB64 && data.success) {
        // For PASSPORT/ECOMMERCE ran directly from initial image, full cutout now exists on backend
        if (operationName === 'REMOVE_BG' && data.image_b64) {
          state.baseCutoutB64 = data.image_b64;
        } else {
          // Fetch cached uncropped cutout lazily if needed later
          state.baseCutoutB64 = 'BACKEND_READY';
        }
      }
      if (operationName === 'REMOVE_BG' && data.image_b64) {
        state.baseCutoutB64 = data.image_b64;
      }

      // 1. Update both before and after views to lock the active asset
      DOM.imgAfter.src = data.image_b64;
      if (data.source_b64) {
        DOM.imgBefore.src = data.source_b64;
      }
      if (data.filename) {
        DOM.currentFileLabel.textContent = data.filename;
      }
      updateRightBadge(data.operation);

      // 2. Track active operation & render revision history
      state.lastOperation = data.operation;
      if (data.dsa) {
        renderDsaVisualizer(data.dsa);
      }

      // Position split slider at 50% for optimal before/after comparison
      updateSplitSlider(50);
      updateAssetProperties();
    } catch (err) {
      alert('Error during processing: ' + err.message);
    } finally {
      state.isProcessing = false;
      DOM.loadingOverlay.classList.add('opacity-0', 'pointer-events-none');
    }
  }

  // ==========================================================================
  // 3. REVISION HISTORY (UNDO / REDO / TIMELINE JUMP)
  // ==========================================================================
  function applyRestoredHistoryState(data) {
    DOM.imgAfter.src = data.image_b64;
    if (data.source_b64) {
      DOM.imgBefore.src = data.source_b64;
    }
    if (data.filename) {
      DOM.currentFileLabel.textContent = data.filename;
    }
    if (data.operation) {
      state.lastOperation = data.operation;
    }
    updateRightBadge(data.operation);
    renderDsaVisualizer(data.dsa);
    updateAssetProperties();
  }

  async function performUndo() {
    if (state.isProcessing) return;
    try {
      const res = await fetch('/api/undo', { method: 'POST' });
      const data = await res.json();
      if (!data.success) return;
      applyRestoredHistoryState(data);
    } catch (err) {
      console.error(err);
    }
  }

  async function performRedo() {
    if (state.isProcessing) return;
    try {
      const res = await fetch('/api/redo', { method: 'POST' });
      const data = await res.json();
      if (!data.success) return;
      applyRestoredHistoryState(data);
    } catch (err) {
      console.error(err);
    }
  }

  async function jumpToHistory(stateId) {
    if (state.isProcessing) return;
    state.isProcessing = true;
    DOM.loadingOverlay.classList.remove('opacity-0', 'pointer-events-none');
    DOM.loadingText.textContent = 'Navigating history...';

    try {
      const res = await fetch('/api/history/jump', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state_id: stateId }),
      });
      const data = await res.json();
      if (!data.success) return;
      applyRestoredHistoryState(data);
    } catch (err) {
      console.error(err);
    } finally {
      state.isProcessing = false;
      DOM.loadingOverlay.classList.add('opacity-0', 'pointer-events-none');
    }
  }

  DOM.btnUndo.addEventListener('click', performUndo);
  DOM.btnRedo.addEventListener('click', performRedo);

  // Keyboard Shortcuts (Ctrl+Z / Ctrl+Y)
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault();
      performUndo();
    }
    if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
      e.preventDefault();
      performRedo();
    }
  });

  // ==========================================================================
  // 4. OUTPUT MODE SELECTOR & INTERACTION BUTTONS
  // ==========================================================================
  function selectOutputMode(mode) {
    state.selectedOutputMode = mode;
    if (DOM.outputModeRadios) {
      DOM.outputModeRadios.forEach((radio) => {
        const isMatch = radio.value === mode;
        radio.checked = isMatch;
        const card = radio.closest('.output-mode-option');
        if (card) {
          if (isMatch) {
            card.style.borderColor = 'var(--accent-primary)';
            card.style.backgroundColor = 'var(--accent-tint)';
            card.classList.add('ring-1', 'ring-blue-500/20');
          } else {
            card.style.borderColor = 'var(--border-subtle)';
            card.style.backgroundColor = 'var(--bg-card)';
            card.classList.remove('ring-1', 'ring-blue-500/20');
          }
        }
      });
    }
    if (DOM.btnOpRemoveBgLabel) {
      if (mode === 'PASSPORT') DOM.btnOpRemoveBgLabel.textContent = 'Remove BG • Passport ID';
      else if (mode === 'ECOMMERCE') DOM.btnOpRemoveBgLabel.textContent = 'Remove BG • E-Commerce';
      else DOM.btnOpRemoveBgLabel.textContent = 'Remove Background';
    }
  }

  if (DOM.outputModeRadios) {
    DOM.outputModeRadios.forEach((radio) => {
      radio.addEventListener('change', (e) => {
        if (e.target.checked) selectOutputMode(e.target.value);
      });
    });
  }

  function selectPassportBgColor(bgColor, autoReapply = true) {
    const normalized = (bgColor || 'TRANSPARENT').toUpperCase();
    state.passportBgColor = normalized;

    let matchedSwatch = false;
    if (DOM.passportBgSwatches) {
      DOM.passportBgSwatches.forEach((swatch) => {
        const isMatch = (swatch.dataset.bg || '').toUpperCase() === normalized;
        if (isMatch) matchedSwatch = true;
        swatch.classList.toggle('ring-2', isMatch);
        swatch.classList.toggle('ring-blue-500', isMatch);
      });
    }
    if (DOM.passportCustomColor) {
      const isCustom = !matchedSwatch && normalized !== 'TRANSPARENT';
      DOM.passportCustomColor.classList.toggle('ring-2', isCustom);
      DOM.passportCustomColor.classList.toggle('ring-blue-500', isCustom);
    }

    if (autoReapply) {
      selectOutputMode('PASSPORT');
      if (state.baseCutoutB64 && state.lastOperation === 'PASSPORT') {
        executeOperation('PASSPORT');
      }
    }
  }

  if (DOM.passportBgSwatches) {
    DOM.passportBgSwatches.forEach((swatch) => {
      swatch.addEventListener('click', (e) => {
        e.stopPropagation();
        selectPassportBgColor(swatch.dataset.bg || 'TRANSPARENT', true);
      });
    });
  }

  const VISA_PRESETS = {
    US_2X2: { short: '2×2', aspect: 1.0, outW: 600, outH: 600 },
    UK_35X45: { short: '35×45', aspect: 413 / 531, outW: 413, outH: 531 },
    CA_50X70: { short: '50×70', aspect: 591 / 827, outW: 591, outH: 827 },
  };

  function getActiveVisaSpec() {
    return VISA_PRESETS[state.visaPreset] || VISA_PRESETS.US_2X2;
  }

  function updatePassportFramingUI(customSet = false) {
    const spec = getActiveVisaSpec();
    if (DOM.labelPassportFraming) {
      DOM.labelPassportFraming.textContent = customSet
        ? `Custom ${spec.short} crop set`
        : `Auto ${spec.short} framing`;
    }
    if (DOM.cropModalTitle) {
      DOM.cropModalTitle.textContent = `Adjust ${spec.short} Passport Crop`;
    }
    if (DOM.btnApplyCropLabel) {
      DOM.btnApplyCropLabel.textContent = `Apply ${spec.short} Crop`;
    }
  }

  function selectVisaPreset(presetKey, autoReapply = true) {
    const key = VISA_PRESETS[presetKey] ? presetKey : 'US_2X2';
    const changed = state.visaPreset !== key;
    state.visaPreset = key;
    if (changed) {
      state.pendingPassportCrop = null;
    }

    if (DOM.visaPresetBtns) {
      DOM.visaPresetBtns.forEach((btn) => {
        const isActive = btn.dataset.visaPreset === key;
        btn.classList.toggle('app-card', isActive);
        btn.classList.toggle('ring-1', isActive);
        btn.classList.toggle('ring-blue-500', isActive);
        btn.classList.toggle('text-blue-600', isActive);
        btn.classList.toggle('dark:text-blue-400', isActive);
        btn.classList.toggle('opacity-80', !isActive);
        btn.style.color = isActive ? '' : 'var(--text-secondary)';
      });
    }

    updatePassportFramingUI(Boolean(state.pendingPassportCrop));

    if (autoReapply) {
      selectOutputMode('PASSPORT');
      if (state.baseCutoutB64 && state.lastOperation === 'PASSPORT') {
        executeOperation('PASSPORT');
      }
    }
  }

  if (DOM.visaPresetBtns) {
    DOM.visaPresetBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectVisaPreset(btn.dataset.visaPreset || 'US_2X2', true);
      });
    });
  }

  if (DOM.chkPassportMaxKb) {
    DOM.chkPassportMaxKb.addEventListener('change', (e) => {
      state.passportMaxKb = Boolean(e.target.checked);
      if (state.passportMaxKb) {
        selectOutputMode('PASSPORT');
      }
    });
  }

  if (DOM.passportCustomColor) {
    DOM.passportCustomColor.addEventListener('change', (e) => {
      selectPassportBgColor(e.target.value, true);
    });
  }

  DOM.btnOpRemoveBg.addEventListener('click', () => {
    const mode = state.selectedOutputMode || 'REMOVE_BG';
    const extra = {};
    if (mode === 'PASSPORT' && state.pendingPassportCrop) {
      extra.crop_x = state.pendingPassportCrop.crop_x;
      extra.crop_y = state.pendingPassportCrop.crop_y;
      if (state.pendingPassportCrop.crop_w && state.pendingPassportCrop.crop_h) {
        extra.crop_w = state.pendingPassportCrop.crop_w;
        extra.crop_h = state.pendingPassportCrop.crop_h;
      } else if (state.pendingPassportCrop.crop_size) {
        extra.crop_size = state.pendingPassportCrop.crop_size;
      }
    }
    executeOperation(mode, extra);
  });

  // ==========================================================================
  // INTERACTIVE PASSPORT CROP CONTROLLER
  // ==========================================================================
  const cropState = {
    x: 0,
    y: 0,
    boxW: 100,
    boxH: 100,
    zoom: 100,
    dispW: 0,
    dispH: 0,
    dragging: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  };

  function computeMaxCropDims(dispW, dispH, aspect) {
    const maxW = Math.min(dispW, dispH * aspect);
    const maxH = maxW / aspect;
    return { maxW, maxH };
  }

  function renderCropBox() {
    if (!DOM.cropSelectionBox || !cropState.dispW || !cropState.dispH) return;
    const spec = getActiveVisaSpec();
    const { maxW } = computeMaxCropDims(cropState.dispW, cropState.dispH, spec.aspect);
    const w = Math.max(32, Math.round(maxW * (cropState.zoom / 100)));
    const h = Math.max(32, Math.round(w / spec.aspect));
    cropState.boxW = Math.min(cropState.dispW, w);
    cropState.boxH = Math.min(cropState.dispH, h);
    cropState.x = Math.max(0, Math.min(cropState.dispW - cropState.boxW, cropState.x));
    cropState.y = Math.max(0, Math.min(cropState.dispH - cropState.boxH, cropState.y));

    DOM.cropSelectionBox.style.left = `${cropState.x}px`;
    DOM.cropSelectionBox.style.top = `${cropState.y}px`;
    DOM.cropSelectionBox.style.width = `${cropState.boxW}px`;
    DOM.cropSelectionBox.style.height = `${cropState.boxH}px`;

    if (DOM.labelCropDims) {
      DOM.labelCropDims.textContent = `${spec.outW}×${spec.outH}px (${cropState.zoom}%)`;
    }
  }

  function resetCropBoxToCenter() {
    if (!DOM.cropPreviewImg) return;
    cropState.dispW = DOM.cropPreviewImg.clientWidth;
    cropState.dispH = DOM.cropPreviewImg.clientHeight;
    cropState.zoom = 100;
    if (DOM.inputCropZoom) DOM.inputCropZoom.value = 100;

    const spec = getActiveVisaSpec();
    const { maxW } = computeMaxCropDims(cropState.dispW, cropState.dispH, spec.aspect);
    cropState.x = Math.round((cropState.dispW - maxW) / 2);
    cropState.y = 0;
    renderCropBox();
  }

  function closePassportCropModal() {
    if (DOM.passportCropModal) DOM.passportCropModal.classList.add('hidden');
    cropState.dragging = false;
  }

  async function ensureResolvedCutout(errorContext = 'adjustment') {
    if (state.baseCutoutB64 === 'BACKEND_READY') {
      const res = await fetch('/api/cutout', { method: 'POST' });
      const data = await res.json();
      const resolved = data.image_b64 || data.cutout_b64;
      if (!res.ok || !resolved) {
        throw new Error(data.error || `Could not load cutout for ${errorContext}.`);
      }
      state.baseCutoutB64 = resolved;
      return resolved;
    }
    return state.baseCutoutB64 || null;
  }

  async function openPassportCropModal() {
    if (state.isProcessing || !DOM.passportCropModal || !DOM.cropPreviewImg) return;

    selectOutputMode('PASSPORT');

    let cutoutSrc = DOM.imgBefore.src;
    if (state.baseCutoutB64 === 'BACKEND_READY') {
      try {
        cutoutSrc = await ensureResolvedCutout('crop adjustment');
      } catch (err) {
        console.error(err);
        showStudioNotice(err.message || 'Failed to load cutout for crop adjustment.');
        return;
      }
    } else if (state.baseCutoutB64) {
      cutoutSrc = state.baseCutoutB64;
    }

    DOM.passportCropModal.classList.remove('hidden');
    DOM.cropPreviewImg.onload = () => {
      requestAnimationFrame(resetCropBoxToCenter);
    };
    DOM.cropPreviewImg.src = cutoutSrc;
    if (DOM.cropPreviewImg.complete && DOM.cropPreviewImg.naturalWidth > 0) {
      requestAnimationFrame(resetCropBoxToCenter);
    }
  }

  if (DOM.btnAdjustPassportCrop) {
    DOM.btnAdjustPassportCrop.addEventListener('click', openPassportCropModal);
  }
  if (DOM.btnCloseCropModal) DOM.btnCloseCropModal.addEventListener('click', closePassportCropModal);
  if (DOM.btnCancelCrop) DOM.btnCancelCrop.addEventListener('click', closePassportCropModal);
  if (DOM.btnResetCropBox) DOM.btnResetCropBox.addEventListener('click', resetCropBoxToCenter);

  if (DOM.passportCropModal) {
    DOM.passportCropModal.addEventListener('click', (e) => {
      if (e.target === DOM.passportCropModal) closePassportCropModal();
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && DOM.passportCropModal && !DOM.passportCropModal.classList.contains('hidden')) {
      closePassportCropModal();
    }
  });

  if (DOM.inputCropZoom) {
    DOM.inputCropZoom.addEventListener('input', (e) => {
      const spec = getActiveVisaSpec();
      const cx = cropState.x + cropState.boxW / 2;
      const cy = cropState.y + cropState.boxH / 2;
      cropState.zoom = parseInt(e.target.value, 10);
      const { maxW } = computeMaxCropDims(cropState.dispW, cropState.dispH, spec.aspect);
      const nextW = Math.max(32, Math.round(maxW * (cropState.zoom / 100)));
      const nextH = Math.max(32, Math.round(nextW / spec.aspect));
      cropState.x = Math.round(cx - nextW / 2);
      cropState.y = Math.round(cy - nextH / 2);
      renderCropBox();
    });
  }

  function startCropDrag(clientX, clientY) {
    cropState.dragging = true;
    cropState.startX = clientX;
    cropState.startY = clientY;
    cropState.origX = cropState.x;
    cropState.origY = cropState.y;
  }

  function moveCropDrag(clientX, clientY) {
    if (!cropState.dragging) return;
    cropState.x = cropState.origX + (clientX - cropState.startX);
    cropState.y = cropState.origY + (clientY - cropState.startY);
    renderCropBox();
  }

  if (DOM.cropSelectionBox) {
    DOM.cropSelectionBox.addEventListener('mousedown', (e) => {
      e.preventDefault();
      startCropDrag(e.clientX, e.clientY);
    });
    DOM.cropSelectionBox.addEventListener('touchstart', (e) => {
      if (e.touches[0]) {
        e.preventDefault();
        startCropDrag(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: false });
  }

  window.addEventListener('mousemove', (e) => moveCropDrag(e.clientX, e.clientY));
  window.addEventListener('touchmove', (e) => {
    if (cropState.dragging && e.touches[0]) moveCropDrag(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: false });
  window.addEventListener('mouseup', () => { cropState.dragging = false; });
  window.addEventListener('touchend', () => { cropState.dragging = false; });

  if (DOM.btnApplyCrop) {
    DOM.btnApplyCrop.addEventListener('click', () => {
      if (!cropState.dispW || !cropState.dispH) return;
      const spec = getActiveVisaSpec();
      const customCrop = {
        crop_x: (cropState.x / cropState.dispW).toFixed(4),
        crop_y: (cropState.y / cropState.dispH).toFixed(4),
        crop_w: (cropState.boxW / cropState.dispW).toFixed(4),
        crop_h: (cropState.boxH / cropState.dispH).toFixed(4),
      };
      state.pendingPassportCrop = customCrop;
      updatePassportFramingUI(true);
      selectOutputMode('PASSPORT');
      closePassportCropModal();
      if (!state.baseCutoutB64) {
        showStudioNotice(`Custom ${spec.short} crop saved — click "Remove Background" to process.`);
        return;
      }
      executeOperation('PASSPORT', customCrop);
    });
  }

  // ==========================================================================
  // CUSTOM BACKDROP & SCENERY STUDIO CONTROLLER
  // ==========================================================================
  function updateBackdropLayer() {
    if (!DOM.stageBackdropLayer) return;

    if (state.backdropMode === 'alpha') {
      DOM.stageBackdropLayer.className = 'absolute inset-0 z-0 bg-checkerboard pointer-events-none transition-all';
      DOM.stageBackdropLayer.style.background = '';
      DOM.stageBackdropLayer.style.backgroundImage = '';
      DOM.stageBackdropLayer.style.filter = '';
      DOM.stageBackdropLayer.style.transform = '';
      if (DOM.badgeActiveBackdrop) DOM.badgeActiveBackdrop.textContent = 'Alpha';
    } else if (state.backdropMode === 'color') {
      DOM.stageBackdropLayer.className = 'absolute inset-0 z-0 pointer-events-none transition-all';
      DOM.stageBackdropLayer.style.backgroundImage = '';
      DOM.stageBackdropLayer.style.background = state.customColor;
      DOM.stageBackdropLayer.style.filter = '';
      DOM.stageBackdropLayer.style.transform = '';
      if (DOM.badgeActiveBackdrop) DOM.badgeActiveBackdrop.textContent = state.customColor.toUpperCase();
    } else if (state.backdropMode === 'gradient') {
      DOM.stageBackdropLayer.className = 'absolute inset-0 z-0 pointer-events-none transition-all';
      DOM.stageBackdropLayer.style.background = state.customGradient;
      DOM.stageBackdropLayer.style.filter = '';
      DOM.stageBackdropLayer.style.transform = '';
      if (DOM.badgeActiveBackdrop) DOM.badgeActiveBackdrop.textContent = 'Gradient';
    } else if (state.backdropMode === 'image') {
      DOM.stageBackdropLayer.className = 'absolute inset-0 z-0 pointer-events-none bg-cover bg-center transition-all';
      if (state.customBgImageSrc) {
        DOM.stageBackdropLayer.style.backgroundImage = `url('${state.customBgImageSrc}')`;
        DOM.stageBackdropLayer.style.backgroundSize = 'cover';
        DOM.stageBackdropLayer.style.backgroundPosition = 'center';
      }
      if (state.bgBlur > 0) {
        DOM.stageBackdropLayer.style.filter = `blur(${state.bgBlur}px)`;
        DOM.stageBackdropLayer.style.transform = 'scale(1.08)'; // Prevent blurred edges from vignette clipping
      } else {
        DOM.stageBackdropLayer.style.filter = 'none';
        DOM.stageBackdropLayer.style.transform = 'none';
      }
      if (DOM.badgeActiveBackdrop) DOM.badgeActiveBackdrop.textContent = state.customBgName || 'Image';
    }

    // Sync header backdrop swatches active states
    DOM.backdropButtons.forEach((b) => {
      const bg = b.dataset.bg;
      if (state.backdropMode === 'alpha' && bg === 'transparent') {
        b.classList.add('active');
      } else if (state.backdropMode === 'color' && bg === 'white' && state.customColor.toLowerCase() === '#ffffff') {
        b.classList.add('active');
      } else if (state.backdropMode === 'color' && bg === 'gray' && state.customColor.toLowerCase() === '#e5e5ea') {
        b.classList.add('active');
      } else if (state.backdropMode === 'color' && bg === 'dark' && state.customColor.toLowerCase() === '#121316') {
        b.classList.add('active');
      } else if (bg === 'custom' && (state.backdropMode !== 'alpha' && !(state.backdropMode === 'color' && ['#ffffff', '#e5e5ea', '#121316'].includes(state.customColor.toLowerCase())))) {
        b.classList.add('active');
      } else {
        b.classList.remove('active');
      }
    });
  }

  function switchBackdropTab(tabName) {
    state.backdropMode = tabName;

    DOM.backdropTabs.forEach((tab) => {
      const active = tab.dataset.tab === tabName;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', active);
    });

    if (DOM.backdropColorPanel) DOM.backdropColorPanel.classList.toggle('hidden', tabName !== 'color');
    if (DOM.backdropGradientPanel) DOM.backdropGradientPanel.classList.toggle('hidden', tabName !== 'gradient');
    if (DOM.backdropImagePanel) DOM.backdropImagePanel.classList.toggle('hidden', tabName !== 'image');

    // If switching to image mode and no image loaded yet, default to office scenery
    if (tabName === 'image' && !state.customBgImageSrc) {
      state.customBgImageSrc = '/static/backdrops/office.jpg';
      state.customBgName = 'Office';
      const firstScenery = document.querySelector('.scenery-btn[data-name="Office"]');
      if (firstScenery) firstScenery.classList.add('active');
    }

    updateBackdropLayer();
  }

  // Backdrop Tabs Click
  DOM.backdropTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      switchBackdropTab(tab.dataset.tab);
    });
  });

  // Color Picker & Hex Input
  if (DOM.customColorPicker) {
    DOM.customColorPicker.addEventListener('input', (e) => {
      state.customColor = e.target.value;
      if (DOM.customColorHex) DOM.customColorHex.value = e.target.value.toUpperCase();
      if (DOM.customColorSwatch) DOM.customColorSwatch.style.backgroundColor = e.target.value;
      switchBackdropTab('color');
    });
  }

  if (DOM.customColorHex) {
    DOM.customColorHex.addEventListener('input', (e) => {
      let val = e.target.value.trim();
      if (!val.startsWith('#')) val = '#' + val;
      if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
        state.customColor = val;
        if (DOM.customColorPicker) DOM.customColorPicker.value = val;
        if (DOM.customColorSwatch) DOM.customColorSwatch.style.backgroundColor = val;
        switchBackdropTab('color');
      }
    });
  }

  // Color Preset Buttons
  DOM.colorPresetButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.customColor = btn.dataset.color;
      if (DOM.customColorPicker) DOM.customColorPicker.value = state.customColor;
      if (DOM.customColorHex) DOM.customColorHex.value = state.customColor.toUpperCase();
      if (DOM.customColorSwatch) DOM.customColorSwatch.style.backgroundColor = state.customColor;
      DOM.colorPresetButtons.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      switchBackdropTab('color');
    });
  });

  // Gradient Preset Buttons
  DOM.gradientPresetButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.customGradient = btn.dataset.gradient;
      state.customGradientKey = btn.dataset.key;
      DOM.gradientPresetButtons.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      switchBackdropTab('gradient');
    });
  });

  // Upload Custom Background Image
  if (DOM.customBgUploadInput) {
    DOM.customBgUploadInput.addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) {
        const file = e.target.files[0];
        const reader = new FileReader();
        reader.onload = (ev) => {
          state.customBgImageSrc = ev.target.result;
          state.customBgName = file.name;
          if (DOM.customBgUploadLabel) DOM.customBgUploadLabel.textContent = file.name;
          DOM.sceneryButtons.forEach((b) => b.classList.remove('active'));
          switchBackdropTab('image');
        };
        reader.readAsDataURL(file);
      }
    });
  }

  // Curated Scenery Buttons
  DOM.sceneryButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.customBgImageSrc = btn.dataset.scenery;
      state.customBgName = btn.dataset.name;
      DOM.sceneryButtons.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      if (DOM.customBgUploadLabel) DOM.customBgUploadLabel.textContent = 'Upload Any Image...';
      switchBackdropTab('image');
    });
  });

  // Background Blur Slider
  if (DOM.inputBgBlur) {
    DOM.inputBgBlur.addEventListener('input', (e) => {
      state.bgBlur = parseInt(e.target.value, 10);
      if (DOM.labelBgBlur) DOM.labelBgBlur.textContent = `${state.bgBlur}px`;
      updateBackdropLayer();
    });
  }

  // Custom Backdrop Popover Controls (Top Navigation Bar)
  function toggleCustomBackdropPopover(forceOpen) {
    if (!DOM.customBackdropPopover) return;
    const isCurrentlyHidden = DOM.customBackdropPopover.classList.contains('hidden');
    const shouldOpen = forceOpen !== undefined ? forceOpen : isCurrentlyHidden;

    if (shouldOpen) {
      DOM.customBackdropPopover.classList.remove('hidden');
      if (DOM.btnTopCustomBackdrop) {
        DOM.btnTopCustomBackdrop.setAttribute('aria-expanded', 'true');
        DOM.btnTopCustomBackdrop.classList.add('active');
      }
      if (DOM.customBackdropArrow) {
        DOM.customBackdropArrow.style.transform = 'rotate(180deg)';
      }
      // If currently on alpha, switch to color mode by default
      if (state.backdropMode === 'alpha') {
        switchBackdropTab('color');
      }
    } else {
      DOM.customBackdropPopover.classList.add('hidden');
      if (DOM.btnTopCustomBackdrop) {
        DOM.btnTopCustomBackdrop.setAttribute('aria-expanded', 'false');
        if (state.backdropMode === 'alpha' || (state.backdropMode === 'color' && ['#ffffff', '#e5e5ea', '#121316'].includes(state.customColor.toLowerCase()))) {
          DOM.btnTopCustomBackdrop.classList.remove('active');
        }
      }
      if (DOM.customBackdropArrow) {
        DOM.customBackdropArrow.style.transform = 'rotate(0deg)';
      }
    }
  }

  function closeCustomBackdropPopover() {
    toggleCustomBackdropPopover(false);
  }

  if (DOM.btnCloseCustomBackdrop) {
    DOM.btnCloseCustomBackdrop.addEventListener('click', (e) => {
      e.stopPropagation();
      closeCustomBackdropPopover();
    });
  }

  // Close popover when clicking outside
  document.addEventListener('click', (e) => {
    if (
      DOM.customBackdropPopover &&
      !DOM.customBackdropPopover.classList.contains('hidden') &&
      !DOM.customBackdropPopover.contains(e.target) &&
      !DOM.btnTopCustomBackdrop?.contains(e.target)
    ) {
      closeCustomBackdropPopover();
    }
  });

  // Close popover on Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && DOM.customBackdropPopover && !DOM.customBackdropPopover.classList.contains('hidden')) {
      closeCustomBackdropPopover();
    }
  });

  // Top Header Quick Backdrop Swatches
  DOM.backdropButtons.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const bgType = btn.dataset.bg;
      if (bgType === 'custom') {
        e.stopPropagation();
        toggleCustomBackdropPopover();
        return;
      }

      // Close popover when choosing quick presets
      closeCustomBackdropPopover();

      if (bgType === 'transparent') {
        switchBackdropTab('alpha');
      } else if (bgType === 'white') {
        state.customColor = '#FFFFFF';
        if (DOM.customColorPicker) DOM.customColorPicker.value = '#FFFFFF';
        if (DOM.customColorHex) DOM.customColorHex.value = '#FFFFFF';
        if (DOM.customColorSwatch) DOM.customColorSwatch.style.backgroundColor = '#FFFFFF';
        switchBackdropTab('color');
      } else if (bgType === 'gray') {
        state.customColor = '#E5E5EA';
        if (DOM.customColorPicker) DOM.customColorPicker.value = '#E5E5EA';
        if (DOM.customColorHex) DOM.customColorHex.value = '#E5E5EA';
        if (DOM.customColorSwatch) DOM.customColorSwatch.style.backgroundColor = '#E5E5EA';
        switchBackdropTab('color');
      } else if (bgType === 'dark') {
        state.customColor = '#121316';
        if (DOM.customColorPicker) DOM.customColorPicker.value = '#121316';
        if (DOM.customColorHex) DOM.customColorHex.value = '#121316';
        if (DOM.customColorSwatch) DOM.customColorSwatch.style.backgroundColor = '#121316';
        switchBackdropTab('color');
      }
    });
  });

  // Shared Helper: Stage Source Image Without Triggering Background Removal
  async function stageSourceImage(srcUrl, labelText, fileObj = null) {
    state.currentImageFile = fileObj;
    state.pendingHistoryReset = true;
    state.baseCutoutB64 = null;
    state.pendingPassportCrop = null;
    updatePassportFramingUI(false);
    DOM.imgBefore.src = srcUrl;
    DOM.imgAfter.src = srcUrl;
    DOM.currentFileLabel.textContent = labelText;
    updateRightBadge('ORIGINAL');
    updateSplitSlider(50);
    setStageZoom(1);

    try {
      const res = await fetch('/api/session/reset', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        renderDsaVisualizer(data.dsa);
      }
    } catch {}
  }

  // Brand Logo Reset Workspace ("Start Fresh")
  function resetWorkspaceHome() {
    if (state.isProcessing) return;

    closeCustomBackdropPopover();

    // Reset backdrop and blur state
    state.bgBlur = 0;
    if (DOM.inputBgBlur) DOM.inputBgBlur.value = 0;
    if (DOM.labelBgBlur) DOM.labelBgBlur.textContent = '0px';
    state.customBgImageSrc = null;
    state.customBgName = null;
    if (DOM.customBgUploadInput) DOM.customBgUploadInput.value = '';
    if (DOM.customBgUploadLabel) DOM.customBgUploadLabel.textContent = 'Upload Any Image...';
    DOM.colorPresetButtons.forEach((b) => b.classList.remove('active'));
    DOM.gradientPresetButtons.forEach((b) => b.classList.remove('active'));
    DOM.sceneryButtons.forEach((b) => b.classList.remove('active'));
    switchBackdropTab('alpha');

    if (DOM.imageUploadInput) DOM.imageUploadInput.value = '';
    state.passportMaxKb = false;
    if (DOM.chkPassportMaxKb) DOM.chkPassportMaxKb.checked = false;
    selectVisaPreset('US_2X2', false);
    selectPassportBgColor('TRANSPARENT', false);
    selectOutputMode('REMOVE_BG');
    stageSourceImage('/api/sample', 'portrait.jpg', null);
  }

  if (DOM.btnBrandReset) {
    DOM.btnBrandReset.addEventListener('click', resetWorkspaceHome);
  }

  // Sample Photo Loader (preview only; runs AI only when user clicks Remove Background)
  DOM.btnLoadSample.addEventListener('click', () => {
    if (state.isProcessing) return;
    if (DOM.imageUploadInput) DOM.imageUploadInput.value = '';
    state.passportMaxKb = false;
    if (DOM.chkPassportMaxKb) DOM.chkPassportMaxKb.checked = false;
    selectVisaPreset('US_2X2', false);
    selectPassportBgColor('TRANSPARENT', false);
    selectOutputMode('REMOVE_BG');
    stageSourceImage('/api/sample', 'portrait.jpg', null);
  });

  // Universal Image File Loader (preview only; runs AI only when user clicks Remove Background)
  function loadSelectedFile(file) {
    if (!file || !file.type.startsWith('image/') || state.isProcessing) return;

    const label = `${file.name} (${Math.round(file.size / 1024)} KB)`;
    const reader = new FileReader();
    reader.onload = (ev) => {
      stageSourceImage(ev.target.result, label, file);
    };
    reader.readAsDataURL(file);
  }

  // Custom Image Upload
  DOM.imageUploadInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      loadSelectedFile(e.target.files[0]);
    }
  });

  // Drag-and-drop onto main viewport
  if (DOM.stageViewport) {
    DOM.stageViewport.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.stopPropagation();
      DOM.stageViewport.classList.add('ring-1', 'ring-[#0066cc]', 'ring-inset');
    });

    ['dragleave', 'dragend'].forEach((type) => {
      DOM.stageViewport.addEventListener(type, (e) => {
        e.preventDefault();
        e.stopPropagation();
        DOM.stageViewport.classList.remove('ring-1', 'ring-[#0066cc]', 'ring-inset');
      });
    });

    DOM.stageViewport.addEventListener('drop', (e) => {
      e.preventDefault();
      e.stopPropagation();
      DOM.stageViewport.classList.remove('ring-1', 'ring-[#0066cc]', 'ring-inset');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
        loadSelectedFile(e.dataTransfer.files[0]);
      }
    });
  }

  // Paste image directly from clipboard (Ctrl+V)
  window.addEventListener('paste', (e) => {
    const items = (e.clipboardData || window.clipboardData)?.items;
    if (!items) return;
    for (let item of items) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          loadSelectedFile(file);
          break;
        }
      }
    }
  });

  // Helper: Trigger browser download from Blob
  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Helper: Render current stage cutout + active backdrop onto an offscreen Canvas
  async function buildSoloExportCanvas(flattenOpaque = false) {
    const cutoutImg = new Image();
    cutoutImg.crossOrigin = 'anonymous';
    await new Promise((resolve, reject) => {
      cutoutImg.onload = resolve;
      cutoutImg.onerror = reject;
      cutoutImg.src = DOM.imgAfter.src;
    });

    const width = cutoutImg.naturalWidth || cutoutImg.width || 1200;
    const height = cutoutImg.naturalHeight || cutoutImg.height || 800;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    if (state.backdropMode === 'alpha') {
      if (flattenOpaque) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
      }
    } else if (state.backdropMode === 'color') {
      ctx.fillStyle = state.customColor || '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
    } else if (state.backdropMode === 'gradient') {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      if (state.customGradientKey === 'sunset') {
        grad.addColorStop(0, '#f6d365');
        grad.addColorStop(1, '#fda085');
      } else if (state.customGradientKey === 'lavender') {
        grad.addColorStop(0, '#e0c3fc');
        grad.addColorStop(1, '#8ec5fc');
      } else if (state.customGradientKey === 'midnight') {
        grad.addColorStop(0, '#09203f');
        grad.addColorStop(1, '#537895');
      } else {
        grad.addColorStop(0, '#f5f7fa');
        grad.addColorStop(1, '#c3cfe2');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    } else if (state.backdropMode === 'image') {
      if (state.customBgImageSrc) {
        const bgImg = new Image();
        bgImg.crossOrigin = 'anonymous';
        await new Promise((resolve, reject) => {
          bgImg.onload = resolve;
          bgImg.onerror = reject;
          bgImg.src = state.customBgImageSrc;
        });

        const bgRatio = bgImg.naturalWidth / bgImg.naturalHeight;
        const canvasRatio = width / height;
        const scale = state.bgBlur > 0 ? 1.08 : 1.0;
        let drawW, drawH;

        if (bgRatio > canvasRatio) {
          drawH = height * scale;
          drawW = drawH * bgRatio;
        } else {
          drawW = width * scale;
          drawH = drawW / bgRatio;
        }
        const drawX = (width - drawW) / 2;
        const drawY = (height - drawH) / 2;

        if (state.bgBlur > 0) {
          const blurPx = Math.round(state.bgBlur * (Math.max(width, height) / 800));
          ctx.filter = `blur(${blurPx}px)`;
        }

        ctx.drawImage(bgImg, drawX, drawY, drawW, drawH);
        ctx.filter = 'none';
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
      }
    }

    ctx.drawImage(cutoutImg, 0, 0, width, height);
    return canvas;
  }

  // High-Resolution Solo Export (PNG / WEBP / JPG / PDF)
  let soloExportFormat = 'PNG';

  function setSoloExportFormat(fmt) {
    soloExportFormat = (fmt || 'PNG').toUpperCase();
    if (DOM.exportBtnLabel) {
      DOM.exportBtnLabel.textContent = `Export ${soloExportFormat === 'WEBP' ? 'WebP' : soloExportFormat}`;
    }
    if (DOM.exportFormatOptions) {
      DOM.exportFormatOptions.forEach((opt) => {
        const isActive = (opt.dataset.format || '').toUpperCase() === soloExportFormat;
        opt.style.backgroundColor = isActive ? 'var(--accent-tint)' : '';
      });
    }
  }

  function closeExportFormatMenu() {
    if (DOM.exportFormatPopover) DOM.exportFormatPopover.classList.add('hidden');
    if (DOM.btnExportFormatMenu) DOM.btnExportFormatMenu.setAttribute('aria-expanded', 'false');
  }

  async function exportProcessedImage(requestedFmt = soloExportFormat) {
    if (!DOM.imgAfter || !DOM.imgAfter.src) return;
    const fmt = (requestedFmt || 'PNG').toUpperCase();

    // Fast path for raw PNG in alpha mode
    if (fmt === 'PNG' && state.backdropMode === 'alpha') {
      const a = document.createElement('a');
      a.href = DOM.imgAfter.src;
      a.download = `bgclear_cutout_${Date.now()}.png`;
      a.click();
      return;
    }

    DOM.loadingOverlay.classList.remove('opacity-0', 'pointer-events-none');
    DOM.loadingText.textContent = `Exporting high-resolution ${fmt}...`;

    try {
      const needsOpaque = fmt === 'JPG' || fmt === 'PDF';
      const canvas = await buildSoloExportCanvas(needsOpaque);

      if (fmt === 'PDF') {
        const layout = state.lastOperation === 'PASSPORT' ? 'passport_sheet' : 'single';
        const res = await fetch('/api/export-pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            image_b64: canvas.toDataURL('image/png'),
            layout,
          }),
        });
        if (!res.ok) throw new Error(`PDF export failed (${res.status})`);
        const pdfBlob = await res.blob();
        const prefix = layout === 'passport_sheet' ? 'bgclear_passport_sheet' : 'bgclear_export';
        triggerBlobDownload(pdfBlob, `${prefix}_${Date.now()}.pdf`);
        return;
      }

      if (fmt === 'JPG' && state.passportMaxKb) {
        const res = await fetch('/api/export-jpg', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            image_b64: canvas.toDataURL('image/png'),
            max_kb: 240,
          }),
        });
        if (!res.ok) throw new Error(`JPG export failed (${res.status})`);
        const jpgBlob = await res.blob();
        triggerBlobDownload(jpgBlob, `bgclear_visa_240kb_${Date.now()}.jpg`);
        return;
      }

      const mimeMap = {
        PNG: ['image/png', 1.0, 'png'],
        WEBP: ['image/webp', 0.92, 'webp'],
        JPG: ['image/jpeg', 0.94, 'jpg'],
      };
      const [mime, quality, ext] = mimeMap[fmt] || mimeMap.PNG;
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
      if (!blob) throw new Error(`${fmt} encoding failed`);
      const prefix = state.backdropMode === 'alpha' ? 'bgclear_cutout' : 'bgclear_composite';
      triggerBlobDownload(blob, `${prefix}_${Date.now()}.${ext}`);
    } catch (err) {
      console.error('Export failed:', err);
      showStudioNotice(`Export failed: ${err.message}`);
    } finally {
      DOM.loadingOverlay.classList.add('opacity-0', 'pointer-events-none');
    }
  }

  // Solo Export Split Button + Format Menu
  DOM.btnDownloadProcessed.addEventListener('click', () => exportProcessedImage(soloExportFormat));
  if (DOM.btnExportFormatMenu && DOM.exportFormatPopover) {
    DOM.btnExportFormatMenu.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = DOM.exportFormatPopover.classList.contains('hidden');
      DOM.exportFormatPopover.classList.toggle('hidden', !willOpen);
      DOM.btnExportFormatMenu.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    });
    DOM.exportFormatOptions.forEach((opt) => {
      opt.addEventListener('click', (e) => {
        e.stopPropagation();
        const chosen = opt.dataset.format || 'PNG';
        setSoloExportFormat(chosen);
        closeExportFormatMenu();
        exportProcessedImage(chosen);
      });
    });
    document.addEventListener('click', (e) => {
      if (!DOM.exportFormatPopover.contains(e.target) && !DOM.btnExportFormatMenu.contains(e.target)) {
        closeExportFormatMenu();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeExportFormatMenu();
    });
  }

  // Batch Gallery Preview & Multi-Format Export (PNG / WEBP / JPG / PDF)
  let batchPreviewBackdrop = 'alpha';
  let batchExportFormat = 'PNG';

  function closeBatchResultsModal() {
    if (DOM.batchResultsModal) DOM.batchResultsModal.classList.add('hidden');
  }

  function updateBatchExportControls() {
    if (DOM.batchFormatBtns) {
      DOM.batchFormatBtns.forEach((b) => {
        b.classList.toggle('active', (b.dataset.batchFmt || '').toUpperCase() === batchExportFormat);
      });
    }
    const displayFmt = batchExportFormat === 'WEBP' ? 'WebP' : batchExportFormat;
    if (DOM.btnBatchDownloadLabel) {
      DOM.btnBatchDownloadLabel.textContent =
        batchExportFormat === 'PDF' ? 'Download Combined PDF' : `Download All ZIP (${displayFmt})`;
    }
    if (DOM.batchResultsGrid) {
      DOM.batchResultsGrid.querySelectorAll('.batch-item-fmt-label').forEach((el) => {
        el.textContent = displayFmt;
      });
    }
  }

  async function downloadSingleBatchItem(item) {
    const fmt = batchExportFormat;
    const base = item.base_name || 'cutout';

    if (fmt === 'PNG' && batchPreviewBackdrop === 'alpha') {
      const a = document.createElement('a');
      a.href = item.image_b64;
      a.download = `${base}.png`;
      a.click();
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = item.image_b64;
    });

    const w = img.naturalWidth || item.width || 800;
    const h = img.naturalHeight || item.height || 800;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    if (batchPreviewBackdrop === 'white' || ((fmt === 'JPG' || fmt === 'PDF') && batchPreviewBackdrop === 'alpha')) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
    } else if (batchPreviewBackdrop === 'dark') {
      ctx.fillStyle = '#121316';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);

    if (fmt === 'PDF') {
      const res = await fetch('/api/export-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image_b64: canvas.toDataURL('image/png'), layout: 'single' }),
      });
      if (!res.ok) throw new Error(`PDF export error ${res.status}`);
      const pdfBlob = await res.blob();
      triggerBlobDownload(pdfBlob, `${base}.pdf`);
      return;
    }

    const mimeMap = {
      PNG: ['image/png', 1.0, 'png'],
      WEBP: ['image/webp', 0.92, 'webp'],
      JPG: ['image/jpeg', 0.94, 'jpg'],
    };
    const [mime, quality, ext] = mimeMap[fmt] || mimeMap.PNG;
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
    if (blob) triggerBlobDownload(blob, `${base}.${ext}`);
  }

  function applyBatchPreviewBackdrop(mode) {
    batchPreviewBackdrop = mode;
    if (DOM.batchBackdropBtns) {
      DOM.batchBackdropBtns.forEach((b) => {
        b.classList.toggle('active', b.dataset.batchBg === mode);
      });
    }
    if (!DOM.batchResultsGrid) return;
    DOM.batchResultsGrid.querySelectorAll('.batch-preview-surface').forEach((surface) => {
      surface.classList.remove('bg-checkerboard');
      surface.style.backgroundColor = '';
      if (mode === 'white') {
        surface.style.backgroundColor = '#ffffff';
      } else if (mode === 'dark') {
        surface.style.backgroundColor = '#121316';
      } else {
        surface.classList.add('bg-checkerboard');
      }
    });
  }

  function renderBatchResultsModal(data) {
    if (!DOM.batchResultsModal || !DOM.batchResultsGrid) return;
    const items = data.items || [];

    if (DOM.batchCountBadge) {
      DOM.batchCountBadge.textContent = `${items.length} image${items.length !== 1 ? 's' : ''} processed (transparent PNG)`;
    }

    DOM.batchResultsGrid.innerHTML = '';
    items.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'rounded-xl app-card overflow-hidden flex flex-col';

      const surface = document.createElement('div');
      surface.className = 'batch-preview-surface relative h-44 flex items-center justify-center p-2 bg-checkerboard';

      const img = document.createElement('img');
      img.src = item.image_b64;
      img.alt = item.original_filename || item.output_filename || 'Batch cutout';
      img.className = 'max-w-full max-h-full w-auto h-auto object-contain';
      surface.appendChild(img);

      const meta = document.createElement('div');
      meta.className = 'px-3 py-2.5 border-t flex items-center justify-between gap-2';
      meta.style.borderColor = 'var(--border-subtle)';

      const textWrap = document.createElement('div');
      textWrap.className = 'min-w-0 flex-1';

      const title = document.createElement('div');
      title.className = 'text-xs font-medium truncate';
      title.style.color = 'var(--text-primary)';
      title.textContent = item.original_filename || item.output_filename || 'Cutout';

      const dims = document.createElement('div');
      dims.className = 'text-[10px] font-mono';
      dims.style.color = 'var(--text-tertiary)';
      dims.textContent = `${item.width} × ${item.height} px`;

      textWrap.appendChild(title);
      textWrap.appendChild(dims);

      const dlBtn = document.createElement('button');
      dlBtn.type = 'button';
      dlBtn.className = 'h-7 px-2.5 rounded-lg btn-secondary text-[11px] flex items-center gap-1 shrink-0 cursor-pointer';
      dlBtn.title = `Download ${item.base_name || 'cutout'}`;
      dlBtn.innerHTML = '<span class="material-symbols-outlined text-[14px] text-blue-500">download</span><span class="batch-item-fmt-label">PNG</span>';
      dlBtn.addEventListener('click', () => {
        downloadSingleBatchItem(item).catch((err) => showStudioNotice(`Download error: ${err.message}`));
      });

      meta.appendChild(textWrap);
      meta.appendChild(dlBtn);

      card.appendChild(surface);
      card.appendChild(meta);
      DOM.batchResultsGrid.appendChild(card);
    });

    applyBatchPreviewBackdrop(batchPreviewBackdrop);
    updateBatchExportControls();
    DOM.batchResultsModal.classList.remove('hidden');
  }

  if (DOM.btnCloseBatchModal) DOM.btnCloseBatchModal.addEventListener('click', closeBatchResultsModal);
  if (DOM.btnBatchFooterClose) DOM.btnBatchFooterClose.addEventListener('click', closeBatchResultsModal);
  if (DOM.batchResultsModal) {
    DOM.batchResultsModal.addEventListener('click', (e) => {
      if (e.target === DOM.batchResultsModal) closeBatchResultsModal();
    });
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && DOM.batchResultsModal && !DOM.batchResultsModal.classList.contains('hidden')) {
      closeBatchResultsModal();
    }
  });
  if (DOM.batchBackdropBtns) {
    DOM.batchBackdropBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        applyBatchPreviewBackdrop(btn.dataset.batchBg || 'alpha');
      });
    });
  }
  if (DOM.batchFormatBtns) {
    DOM.batchFormatBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        batchExportFormat = (btn.dataset.batchFmt || 'PNG').toUpperCase();
        updateBatchExportControls();
      });
    });
  }
  if (DOM.btnBatchDownloadZip) {
    DOM.btnBatchDownloadZip.addEventListener('click', () => {
      const fmt = batchExportFormat.toLowerCase();
      const url = `/api/batch-export?fmt=${encodeURIComponent(fmt)}&bg=${encodeURIComponent(batchPreviewBackdrop)}`;
      const a = document.createElement('a');
      a.href = url;
      a.download = fmt === 'pdf' ? `bgclear_batch_${Date.now()}.pdf` : `bgclear_batch_${fmt}_${Date.now()}.zip`;
      a.click();
    });
  }

  // Batch Remove BG & Preview Gallery
  DOM.batchZipInput.addEventListener('change', async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const count = Math.min(files.length, 10);
    DOM.loadingOverlay.classList.remove('opacity-0', 'pointer-events-none');
    DOM.loadingText.textContent = `Removing background from ${count} image${count !== 1 ? 's' : ''}...`;

    const formData = new FormData();
    formData.append('model', state.selectedModel);
    formData.append('return_preview', 'true');
    for (let i = 0; i < count; i++) {
      formData.append('images', files[i]);
    }
    e.target.value = '';

    try {
      const res = await fetch('/api/batch-zip', {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) throw new Error(`Batch processing error ${res.status}`);

      const data = await res.json();
      if (!data.success || !data.items) {
        throw new Error(data.error || 'Batch processing failed');
      }
      renderBatchResultsModal(data);
    } catch (err) {
      alert('Batch processing error: ' + err.message);
    } finally {
      DOM.loadingOverlay.classList.add('opacity-0', 'pointer-events-none');
    }
  });

  // ==========================================================================
  // 5. INTERACTIVE TOUCH-UP BRUSH (ERASE / RESTORE)
  // ==========================================================================
  const brushState = {
    mode: 'erase', // 'erase' | 'restore'
    size: 28,
    zoom: 1,
    backdrop: 'alpha',
    painting: false,
    lastX: 0,
    lastY: 0,
    undoStack: [],
    sourceCanvas: null,
  };

  function updateBrushUndoBtn() {
    if (DOM.btnBrushUndo) {
      DOM.btnBrushUndo.disabled = brushState.undoStack.length === 0;
    }
  }

  function setBrushMode(mode) {
    brushState.mode = mode === 'restore' ? 'restore' : 'erase';
    if (DOM.btnBrushErase) DOM.btnBrushErase.classList.toggle('active', brushState.mode === 'erase');
    if (DOM.btnBrushRestore) DOM.btnBrushRestore.classList.toggle('active', brushState.mode === 'restore');
  }

  function applyBrushBackdrop(bgMode) {
    brushState.backdrop = bgMode;
    if (DOM.brushBgBtns) {
      DOM.brushBgBtns.forEach((b) => b.classList.toggle('active', b.dataset.brushBg === bgMode));
    }
    if (!DOM.brushCanvasStage) return;
    DOM.brushCanvasStage.classList.remove('bg-checkerboard');
    DOM.brushCanvasStage.style.backgroundColor = '';
    if (bgMode === 'white') DOM.brushCanvasStage.style.backgroundColor = '#ffffff';
    else if (bgMode === 'dark') DOM.brushCanvasStage.style.backgroundColor = '#121316';
    else DOM.brushCanvasStage.classList.add('bg-checkerboard');
  }

  function applyBrushZoom(z) {
    brushState.zoom = z;
    if (DOM.brushZoomBtns) {
      DOM.brushZoomBtns.forEach((b) => b.classList.toggle('active', parseFloat(b.dataset.brushZoom) === z));
    }
    if (DOM.brushDisplayCanvas) {
      DOM.brushDisplayCanvas.style.transform = z === 1 ? '' : `scale(${z})`;
      DOM.brushDisplayCanvas.style.transformOrigin = 'top left';
      if (DOM.brushCanvasStage) {
        const baseW = DOM.brushDisplayCanvas.clientWidth;
        const baseH = DOM.brushDisplayCanvas.clientHeight;
        if (z === 1) {
          DOM.brushCanvasStage.style.width = '';
          DOM.brushCanvasStage.style.height = '';
        } else if (baseW && baseH) {
          DOM.brushCanvasStage.style.width = `${Math.round(baseW * z)}px`;
          DOM.brushCanvasStage.style.height = `${Math.round(baseH * z)}px`;
        }
      }
    }
  }

  function closeTouchUpModal() {
    if (DOM.touchUpModal) DOM.touchUpModal.classList.add('hidden');
    if (DOM.brushCursorRing) DOM.brushCursorRing.classList.add('hidden');
    brushState.painting = false;
  }

  function loadHtmlImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  async function openTouchUpModal() {
    if (state.isProcessing || !DOM.touchUpModal || !DOM.brushDisplayCanvas) return;
    if (!state.baseCutoutB64) {
      showStudioNotice('Click "Remove Background" first before using Touch-Up Brush.');
      return;
    }

    let cutoutSrc;
    try {
      cutoutSrc = await ensureResolvedCutout('touch-up brush');
    } catch (err) {
      showStudioNotice(err.message || 'Could not load cutout for touch-up.');
      return;
    }
    if (!cutoutSrc) return;

    try {
      const [cutImg, origImg] = await Promise.all([
        loadHtmlImage(cutoutSrc),
        loadHtmlImage(DOM.imgBefore.src),
      ]);

      const w = cutImg.naturalWidth || cutImg.width;
      const h = cutImg.naturalHeight || cutImg.height;
      DOM.brushDisplayCanvas.width = w;
      DOM.brushDisplayCanvas.height = h;
      const ctx = DOM.brushDisplayCanvas.getContext('2d', { willReadFrequently: true });
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(cutImg, 0, 0, w, h);

      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = w;
      srcCanvas.height = h;
      srcCanvas.getContext('2d').drawImage(origImg, 0, 0, w, h);
      brushState.sourceCanvas = srcCanvas;

      brushState.undoStack = [];
      updateBrushUndoBtn();
      setBrushMode('erase');
      applyBrushBackdrop('alpha');
      if (DOM.brushCanvasStage) {
        DOM.brushCanvasStage.style.width = '';
        DOM.brushCanvasStage.style.height = '';
      }
      applyBrushZoom(1);
      DOM.touchUpModal.classList.remove('hidden');
    } catch (err) {
      console.error(err);
      showStudioNotice('Failed to initialize Touch-Up Brush.');
    }
  }

  function getBrushCanvasPoint(clientX, clientY) {
    const rect = DOM.brushDisplayCanvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * DOM.brushDisplayCanvas.width,
      y: ((clientY - rect.top) / rect.height) * DOM.brushDisplayCanvas.height,
      scaleX: rect.width / DOM.brushDisplayCanvas.width,
    };
  }

  function paintBrushDab(ctx, px, py) {
    const r = Math.max(2, (brushState.size / 2) * (DOM.brushDisplayCanvas.width / Math.max(1, DOM.brushDisplayCanvas.clientWidth)));
    if (brushState.mode === 'erase') {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      const grad = ctx.createRadialGradient(px, py, r * 0.45, px, py, r);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (brushState.sourceCanvas) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.clip();
      const sx = Math.max(0, px - r);
      const sy = Math.max(0, py - r);
      const sw = Math.min(DOM.brushDisplayCanvas.width - sx, r * 2);
      const sh = Math.min(DOM.brushDisplayCanvas.height - sy, r * 2);
      if (sw > 0 && sh > 0) {
        ctx.drawImage(brushState.sourceCanvas, sx, sy, sw, sh, sx, sy, sw, sh);
      }
      ctx.restore();
    }
  }

  function paintBrushStroke(clientX, clientY, isStart = false) {
    const ctx = DOM.brushDisplayCanvas.getContext('2d', { willReadFrequently: true });
    const pt = getBrushCanvasPoint(clientX, clientY);
    if (isStart) {
      const snap = ctx.getImageData(0, 0, DOM.brushDisplayCanvas.width, DOM.brushDisplayCanvas.height);
      brushState.undoStack.push(snap);
      if (brushState.undoStack.length > 15) brushState.undoStack.shift();
      updateBrushUndoBtn();
      paintBrushDab(ctx, pt.x, pt.y);
    } else {
      const dx = pt.x - brushState.lastX;
      const dy = pt.y - brushState.lastY;
      const dist = Math.hypot(dx, dy);
      const step = Math.max(1, (brushState.size * 0.25) / Math.max(0.1, pt.scaleX));
      const steps = Math.max(1, Math.ceil(dist / step));
      for (let i = 1; i <= steps; i++) {
        paintBrushDab(ctx, brushState.lastX + (dx * i) / steps, brushState.lastY + (dy * i) / steps);
      }
    }
    brushState.lastX = pt.x;
    brushState.lastY = pt.y;
  }

  if (DOM.btnOpenBrushModal) DOM.btnOpenBrushModal.addEventListener('click', openTouchUpModal);
  if (DOM.btnCloseBrushModal) DOM.btnCloseBrushModal.addEventListener('click', closeTouchUpModal);
  if (DOM.btnBrushCancel) DOM.btnBrushCancel.addEventListener('click', closeTouchUpModal);
  if (DOM.btnBrushErase) DOM.btnBrushErase.addEventListener('click', () => setBrushMode('erase'));
  if (DOM.btnBrushRestore) DOM.btnBrushRestore.addEventListener('click', () => setBrushMode('restore'));
  if (DOM.brushBgBtns) {
    DOM.brushBgBtns.forEach((btn) => btn.addEventListener('click', () => applyBrushBackdrop(btn.dataset.brushBg || 'alpha')));
  }
  if (DOM.brushZoomBtns) {
    DOM.brushZoomBtns.forEach((btn) => btn.addEventListener('click', () => applyBrushZoom(parseFloat(btn.dataset.brushZoom) || 1)));
  }
  if (DOM.inputBrushSize) {
    DOM.inputBrushSize.addEventListener('input', (e) => {
      brushState.size = parseInt(e.target.value, 10);
      if (DOM.labelBrushSize) DOM.labelBrushSize.textContent = `${brushState.size}px`;
    });
  }
  if (DOM.btnBrushUndo) {
    DOM.btnBrushUndo.addEventListener('click', () => {
      if (!brushState.undoStack.length || !DOM.brushDisplayCanvas) return;
      const prev = brushState.undoStack.pop();
      DOM.brushDisplayCanvas.getContext('2d', { willReadFrequently: true }).putImageData(prev, 0, 0);
      updateBrushUndoBtn();
    });
  }
  if (DOM.brushDisplayCanvas) {
    DOM.brushDisplayCanvas.addEventListener('mousedown', (e) => {
      e.preventDefault();
      brushState.painting = true;
      paintBrushStroke(e.clientX, e.clientY, true);
    });
    DOM.brushDisplayCanvas.addEventListener('mousemove', (e) => {
      if (DOM.brushCursorRing && DOM.brushCanvasStage) {
        const stageRect = DOM.brushCanvasStage.getBoundingClientRect();
        const pxSize = Math.round(brushState.size * brushState.zoom);
        DOM.brushCursorRing.style.width = `${pxSize}px`;
        DOM.brushCursorRing.style.height = `${pxSize}px`;
        DOM.brushCursorRing.style.left = `${e.clientX - stageRect.left}px`;
        DOM.brushCursorRing.style.top = `${e.clientY - stageRect.top}px`;
        DOM.brushCursorRing.classList.remove('hidden');
      }
      if (brushState.painting) paintBrushStroke(e.clientX, e.clientY, false);
    });
    DOM.brushDisplayCanvas.addEventListener('mouseleave', () => {
      if (DOM.brushCursorRing) DOM.brushCursorRing.classList.add('hidden');
    });
    DOM.brushDisplayCanvas.addEventListener('touchstart', (e) => {
      if (e.touches[0]) {
        e.preventDefault();
        brushState.painting = true;
        paintBrushStroke(e.touches[0].clientX, e.touches[0].clientY, true);
      }
    }, { passive: false });
    DOM.brushDisplayCanvas.addEventListener('touchmove', (e) => {
      if (brushState.painting && e.touches[0]) {
        e.preventDefault();
        paintBrushStroke(e.touches[0].clientX, e.touches[0].clientY, false);
      }
    }, { passive: false });
  }
  window.addEventListener('mouseup', () => { brushState.painting = false; });
  window.addEventListener('touchend', () => { brushState.painting = false; });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && DOM.touchUpModal && !DOM.touchUpModal.classList.contains('hidden')) {
      closeTouchUpModal();
    }
  });
  if (DOM.btnBrushApply) {
    DOM.btnBrushApply.addEventListener('click', async () => {
      if (!DOM.brushDisplayCanvas || state.isProcessing) return;
      state.isProcessing = true;
      DOM.loadingOverlay.classList.remove('opacity-0', 'pointer-events-none');
      DOM.loadingText.textContent = 'Applying brush touch-up...';
      try {
        const res = await fetch('/api/touchup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            image_b64: DOM.brushDisplayCanvas.toDataURL('image/png'),
            active_op: state.lastOperation,
            visa_preset: state.visaPreset,
            passport_bg: state.passportBgColor,
            crop: state.pendingPassportCrop,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'Touch-up save failed');
        state.baseCutoutB64 = data.cutout_b64 || state.baseCutoutB64;
        DOM.imgAfter.src = data.image_b64;
        state.lastOperation = data.operation;
        updateRightBadge(data.operation);
        renderDsaVisualizer(data.dsa);
        updateAssetProperties();
        closeTouchUpModal();
      } catch (err) {
        showStudioNotice(err.message || 'Failed to apply brush touch-up.');
      } finally {
        state.isProcessing = false;
        DOM.loadingOverlay.classList.add('opacity-0', 'pointer-events-none');
      }
    });
  }

  // ==========================================================================
  // 6. REVISION HISTORY RENDERER
  // ==========================================================================
  function renderDsaVisualizer(dsa) {
    if (!dsa) return;

    const hist = dsa.history;
    if (hist) {
      DOM.historyDepthBadge.textContent = `${hist.undo_depth} / ${hist.max_capacity}`;
      DOM.undoCountText.textContent = `${hist.undo_depth} Version${hist.undo_depth !== 1 ? 's' : ''}`;

      // Render History stack
      DOM.undoStackFrames.innerHTML = '';

      // 1. Redo operations (future actions that can be restored)
      if (hist.redo_operations && hist.redo_operations.length > 0) {
        hist.redo_operations.forEach((frame) => {
          const isBase = frame.is_base || frame.op === 'ORIGINAL';
          const label = formatOp(frame.op, isBase);
          const div = document.createElement('div');
          div.className = 'stack-frame-card redo-item';
          div.title = `Click to restore ${label}`;
          div.innerHTML = `
            <div class="flex items-center gap-2">
              <span class="w-1.5 h-1.5 rounded-full opacity-40" style="background-color: var(--text-secondary);"></span>
              <span style="color: var(--text-secondary);">${label}</span>
              <span class="text-[9px] px-1.5 py-0.2 rounded app-well font-mono" style="color: var(--text-tertiary);">REDO</span>
            </div>
            <span class="text-[10px] font-mono" style="color: var(--text-tertiary);">${frame.time}</span>
          `;
          div.addEventListener('click', () => jumpToHistory(frame.id));
          DOM.undoStackFrames.appendChild(div);
        });
      }

      // 2. Undo operations (rendered top to bottom: active state on top, past states below)
      if (hist.undo_operations && hist.undo_operations.length > 0) {
        const reversedUndo = [...hist.undo_operations].reverse();
        reversedUndo.forEach((frame, idx) => {
          const isTop = idx === 0;
          const isBase = frame.is_base || frame.op === 'ORIGINAL';
          const label = formatOp(frame.op, isBase);
          const div = document.createElement('div');
          div.className = `stack-frame-card ${isTop ? 'top' : ''}`;
          div.title = isTop ? 'Current active state' : `Click to revert to ${label}`;
          div.innerHTML = `
            <div class="flex items-center gap-2">
              <span class="w-1.5 h-1.5 rounded-full ${isTop ? 'bg-blue-600 dark:bg-blue-400' : 'opacity-40'}" ${!isTop ? 'style="background-color: var(--text-secondary);"' : ''}></span>
              <span class="${isTop ? 'font-semibold' : 'font-medium'}" style="color: var(--text-primary);">${label}</span>
              ${isTop ? '<span class="text-[9px] px-1.5 py-0.2 rounded font-semibold" style="background-color: var(--accent-tint); color: var(--accent-primary);">ACTIVE</span>' : ''}
              ${!isTop && isBase ? '<span class="text-[9px] px-1.5 py-0.2 rounded font-mono" style="background-color: var(--accent-success-tint); color: var(--accent-success);">BASE</span>' : ''}
            </div>
            <span class="text-[10px] font-mono" style="color: var(--text-tertiary);">${frame.time}</span>
          `;
          div.addEventListener('click', () => jumpToHistory(frame.id));
          DOM.undoStackFrames.appendChild(div);
        });
      }

      // Empty state before user triggers Remove Background
      if ((!hist.undo_operations || hist.undo_operations.length === 0) && (!hist.redo_operations || hist.redo_operations.length === 0)) {
        DOM.undoStackFrames.innerHTML = `<div class="p-2.5 rounded-lg app-well text-[10px] text-center font-sans" style="color: var(--text-tertiary);">Ready — click <strong>Remove Background</strong> to begin.</div>`;
      }

      // Update button enabled states
      DOM.btnUndo.disabled = hist.undo_depth <= 1;
      DOM.btnRedo.disabled = hist.redo_depth === 0;
    }
  }

  // ==========================================================================
  // 6. INITIAL STARTUP BOOTSTRAP
  // ==========================================================================
  window.addEventListener('DOMContentLoaded', async () => {
    // Initialize split slider & open directly with the background-removed sample portrait
    updateSplitSlider(50);
    updateRightBadge('REMOVE_BG');
    updateAssetProperties();
    state.currentImageFile = null;
    state.pendingHistoryReset = true;
    state.pendingPassportCrop = null;
    updatePassportFramingUI(false);
    DOM.currentFileLabel.textContent = 'portrait.jpg';
    await executeOperation('REMOVE_BG', {
      use_sample: 'true',
      reset_history: 'true',
      _silentInit: true,
    });
  });

})();
