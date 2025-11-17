const MAX_ELEMENTS = 4000;
const PICKER_Z_INDEX = 2_147_483_647; // Max z-index safeguard

const isTransparent = (color) => {
  if (!color) return true;
  return color === 'transparent' || color.endsWith(', 0)') || color.endsWith(', 0.0)');
};

const toHex = (color) => {
  if (!color) return null;
  if (color.startsWith('#')) {
    return color.length === 4
      ? '#' + [...color.slice(1)].map((c) => c + c).join('')
      : color.toUpperCase();
  }

  const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (!match) {
    return null;
  }

  return (
    '#' +
    match
      .slice(1, 4)
      .map((val) => {
        const hex = parseInt(val, 10).toString(16).padStart(2, '0');
        return hex;
      })
      .join('')
  ).toUpperCase();
};

const getReadableColor = (el) => {
  const style = window.getComputedStyle(el);
  const background = toHex(style.backgroundColor);
  if (background && !isTransparent(style.backgroundColor)) {
    return background;
  }

  const fallback = toHex(style.color);
  return fallback;
};

const buildPalette = () => {
  const gradients = [];
  const colors = [];
  const gradientSet = new Set();
  const colorSet = new Set();

  const walker = document.createTreeWalker(
    document.body || document.documentElement,
    NodeFilter.SHOW_ELEMENT,
  );

  let count = 0;
  while (walker.nextNode() && count < MAX_ELEMENTS) {
    const el = walker.currentNode;
    const style = window.getComputedStyle(el);

    const bgImage = style.backgroundImage;
    if (bgImage && bgImage.includes('gradient') && !gradientSet.has(bgImage)) {
      gradientSet.add(bgImage);
      gradients.push(bgImage);
    }

    const bgColor = style.backgroundColor;
    const hex = toHex(bgColor);
    if (hex && !isTransparent(bgColor) && !colorSet.has(hex)) {
      colorSet.add(hex);
      colors.push(hex);
    }

    count += 1;
  }

  return {
    gradients: gradients.slice(0, 3),
    colors: colors.slice(0, 6),
  };
};

const describeElement = (el) => {
  if (!el) return 'element';
  const tag = el.tagName?.toLowerCase() ?? 'element';
  if (el.id) return `${tag}#${el.id}`;
  const className = (el.className || '')
    .toString()
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((name) => `.${name}`)
    .join('');
  if (className) return `${tag}${className}`;
  return tag;
};

const createOutline = () => {
  const outline = document.createElement('div');
  outline.id = 'pge-picker-outline';
  outline.style.position = 'fixed';
  outline.style.pointerEvents = 'none';
  outline.style.border = '2px solid #6D93E2';
  outline.style.borderRadius = '12px';
  outline.style.boxShadow =
    '0 8px 20px rgba(15, 30, 52, 0.25), inset 0 0 0 1px rgba(255,255,255,0.4)';
  outline.style.zIndex = PICKER_Z_INDEX;
  outline.style.transition = 'all 50ms ease';
  outline.style.background = 'rgba(109, 147, 226, 0.08)';
  outline.style.opacity = '0';
  return outline;
};

const createTooltip = () => {
  const tooltip = document.createElement('div');
  tooltip.id = 'pge-picker-tooltip';
  tooltip.style.position = 'fixed';
  tooltip.style.pointerEvents = 'none';
  tooltip.style.padding = '6px 10px';
  tooltip.style.fontSize = '11px';
  tooltip.style.fontFamily =
    "SFMono-Regular, 'JetBrains Mono', Menlo, Consolas, monospace";
  tooltip.style.background = '#0F1E34';
  tooltip.style.color = '#FFFFFF';
  tooltip.style.borderRadius = '999px';
  tooltip.style.boxShadow = '0 6px 18px rgba(0,0,0,0.25)';
  tooltip.style.zIndex = PICKER_Z_INDEX;
  tooltip.style.transform = 'translate(-50%, -120%)';
  tooltip.style.opacity = '0';
  tooltip.textContent = 'Select element';
  return tooltip;
};

const pickerState = {
  active: false,
  outline: null,
  tooltip: null,
  listeners: [],
};

const removePickerArtifacts = () => {
  pickerState.active = false;
  pickerState.listeners.forEach(({ type, handler, options }) => {
    document.removeEventListener(type, handler, options);
  });
  pickerState.listeners = [];

  if (pickerState.outline?.parentNode) {
    pickerState.outline.parentNode.removeChild(pickerState.outline);
  }
  if (pickerState.tooltip?.parentNode) {
    pickerState.tooltip.parentNode.removeChild(pickerState.tooltip);
  }
  pickerState.outline = null;
  pickerState.tooltip = null;
};

const notify = (payload) => chrome.runtime.sendMessage(payload, () => void chrome.runtime.lastError);

const stopPicker = (notifyCancel = false) => {
  if (!pickerState.active) return;
  removePickerArtifacts();
  if (notifyCancel) {
    notify({ type: 'PICKER_CANCELLED' });
  }
};

const updateOverlayPosition = (el, event) => {
  if (!pickerState.outline || !pickerState.tooltip || !el) return;
  const rect = el.getBoundingClientRect();
  pickerState.outline.style.opacity = '1';
  pickerState.outline.style.top = `${rect.top - 4}px`;
  pickerState.outline.style.left = `${rect.left - 4}px`;
  pickerState.outline.style.width = `${rect.width + 8}px`;
  pickerState.outline.style.height = `${rect.height + 8}px`;

  pickerState.tooltip.style.opacity = '1';
  pickerState.tooltip.style.top = `${Math.max(rect.top - 8, 8)}px`;
  pickerState.tooltip.style.left = `${rect.left + rect.width / 2}px`;
  pickerState.tooltip.textContent = describeElement(el);
};

const handleHover = (event) => {
  event.preventDefault();
  event.stopImmediatePropagation();
  event.stopPropagation();

  const target = event.target;
  if (!target || target === document.documentElement || target === document.body) {
    return;
  }

  updateOverlayPosition(target, event);
};

const handleClick = (event) => {
  event.preventDefault();
  event.stopImmediatePropagation();
  event.stopPropagation();

  const target = event.target;
  const color = getReadableColor(target);
  stopPicker(false);

  if (!color) {
    notify({
      type: 'PICKER_ERROR',
      message: 'Không tìm thấy màu hợp lệ trên phần tử đã chọn.',
    });
    return;
  }

  notify({
    type: 'PICKER_RESULT',
    payload: {
      color,
      label: describeElement(target),
    },
  });
};

const handleKeydown = (event) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    stopPicker(true);
  }
};

const handleContextMenu = (event) => {
  event.preventDefault();
  stopPicker(true);
};

const startPicker = () => {
  if (pickerState.active) {
    return { ok: true, alreadyActive: true };
  }

  pickerState.outline = createOutline();
  pickerState.tooltip = createTooltip();
  document.body.appendChild(pickerState.outline);
  document.body.appendChild(pickerState.tooltip);

  const listeners = [
    { type: 'mousemove', handler: handleHover, options: true },
    { type: 'click', handler: handleClick, options: true },
    { type: 'mousedown', handler: (e) => e.preventDefault(), options: true },
    { type: 'contextmenu', handler: handleContextMenu, options: true },
    { type: 'keydown', handler: handleKeydown, options: true },
  ];

  listeners.forEach(({ type, handler, options }) => {
    document.addEventListener(type, handler, options);
  });

  pickerState.listeners = listeners;
  pickerState.active = true;

  notify({ type: 'PICKER_STARTED' });
  return { ok: true };
};

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'EXTRACT_GRADIENTS') {
    try {
      const palette = buildPalette();
      sendResponse({
        ok: true,
        palette,
        url: window.location.href,
      });
    } catch (error) {
      sendResponse({
        ok: false,
        error: error?.message ?? 'Unknown error when scanning the page.',
      });
    }
    return true;
  }

  if (message?.type === 'START_PICKER') {
    const result = startPicker();
    sendResponse(result);
    return true;
  }

  if (message?.type === 'CANCEL_PICKER') {
    stopPicker(true);
    sendResponse({ ok: true });
    return true;
  }

  return false;
});

