const DEMO_COLORS = [
  { name: 'Sky', hex: '#C0D8F4' },
  { name: 'Aqua', hex: '#A9CDEB' },
  { name: 'Indigo', hex: '#CDB8ED' },
  { name: 'Violet', hex: '#DCBEF2' },
  { name: 'Periwinkle', hex: '#B7C5F5' },
  { name: 'Moon', hex: '#F4E9FF' },
];

const DEMO_GRADIENT =
  'linear-gradient(135deg, #C0D8F4 0%, #A9CDEB 33%, #CDB8ED 66%, #DCBEF2 100%)';

const state = {
  colors: [...DEMO_COLORS],
  gradient: DEMO_GRADIENT,
  manualColor: '#C0D8F4',
  picking: false,
  highlightedColors: [...DEMO_COLORS.slice(0, 4)],
  siteName: 'demo site',
};

const supportsEyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window;

const dom = {
  highlightList: document.getElementById('highlightList'),
  configSnippet: document.getElementById('configSnippet'),
  toast: document.getElementById('toast'),
  openDocsBtn: document.getElementById('openDocsBtn'),
  eyedropperBtn: document.getElementById('eyedropperBtn'),
  scanScreenBtn: document.getElementById('scanScreenBtn'),
  manualColorInput: document.getElementById('manualColorInput'),
  tailwindSyntax: document.getElementById('tailwindSyntax'),
  copyTailwindBtnMain: document.getElementById('copyTailwindBtnMain'),
  copyHexBtn: document.getElementById('copyHexBtn'),
};

const buildTailwindConfig = (colors) => {
  const tokens = colors
    .map(
      ({ name, hex }) =>
        `    ${name.toLowerCase().replace(/\s+/g, '-')}: '${hex}',`,
    )
    .join('\n');

  return `colors: {
  brand: {
${tokens}
  }
}`;
};

const renderHighlights = (colors) => {
  if (!dom.highlightList) return;
  dom.highlightList.innerHTML = '';
  colors.slice(0, 6).forEach((color) => {
    const chip = document.createElement('button');
    chip.className = 'highlight-chip';
    chip.type = 'button';
    chip.dataset.hex = color.hex;
    if (color.hex === (state.manualColor || '').toUpperCase()) {
      chip.classList.add('selected');
    }

    const swatch = document.createElement('div');
    swatch.className = 'swatch';
    swatch.style.background = color.hex;

    const label = document.createElement('div');
    label.className = 'color-hex';
    label.textContent = color.hex.toUpperCase();

    chip.appendChild(swatch);
    chip.appendChild(label);
    dom.highlightList.appendChild(chip);
  });
};

const formatTailwindSyntax = (hex) => `bg-[${hex.toLowerCase()}]`;

const updateTailwindOutput = () => {
  if (!dom.tailwindSyntax) return;
  const hex = state.manualColor || state.colors[0]?.hex;
  if (!hex) {
    dom.tailwindSyntax.textContent = 'bg-[#000000]';
    return;
  }
  dom.tailwindSyntax.textContent = formatTailwindSyntax(hex);
};

const updateUI = () => {
  renderHighlights(state.highlightedColors);
  dom.configSnippet.textContent = buildTailwindConfig(state.colors.slice(0, 5));
  const siteNameEl = document.getElementById('siteName');
  if (siteNameEl) {
    siteNameEl.textContent = state.siteName || 'active site';
  }
  if (dom.manualColorInput && state.manualColor) {
    dom.manualColorInput.value = state.manualColor;
  }
  updateTailwindOutput();
  if (dom.copyHexBtn) {
    const hex = getCurrentHex();
    dom.copyHexBtn.innerHTML = `
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 6v12m6-6H6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      Copy ${hex.toUpperCase()}
    `;
  }
};

const getCurrentHex = () =>
  state.manualColor || state.highlightedColors[0]?.hex || '#C0D8F4';

let toastTimeout;
const showToast = (message, variant = 'info') => {
  if (!dom.toast) return;
  dom.toast.textContent = message;
  dom.toast.classList.remove('show', 'success', 'error');
  if (variant === 'success') dom.toast.classList.add('success');
  if (variant === 'error') dom.toast.classList.add('error');
  dom.toast.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    dom.toast.classList.remove('show');
  }, 1800);
};

const normalizeColor = (hex, index) => {
  const names = ['Sky', 'Aqua', 'Indigo', 'Violet', 'Lilac', 'Periwinkle'];
  return {
    name: names[index] || `Color ${index + 1}`,
    hex: hex?.toUpperCase() ?? '#FFFFFF',
  };
};

const buildGradientFromColors = (colors) => {
  if (!colors.length) {
    return state.gradient;
  }
  const stops = colors
    .slice(0, 4)
    .map((color, idx, arr) => {
      const pct = Math.round((idx / (arr.length - 1 || 1)) * 100);
      return `${color.hex} ${pct}%`;
    })
    .join(', ');
  return `linear-gradient(135deg, ${stops})`;
};

const applyPalette = ({ palette, url }) => {
  const colors = (palette?.colors || []).map(normalizeColor);
  if (!colors.length) {
    state.colors = [...DEMO_COLORS];
    state.gradient = DEMO_GRADIENT;
    state.siteName = 'demo site';
    updateUI();
    return;
  }

  state.colors = colors.slice(0, 6);
  state.gradient =
    palette.gradients?.[0] || buildGradientFromColors(state.colors);
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    state.siteName = host || 'current site';
  } catch (_error) {
    state.siteName = 'current site';
  }
  updateUI();
};

const messageActiveTab = (payload) =>
  new Promise((resolve, reject) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs.length) {
        reject(new Error('Không tìm thấy tab đang hoạt động.'));
        return;
      }
      chrome.tabs.sendMessage(tabs[0].id, payload, (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        resolve(response);
      });
    });
  });

const sendExtractRequest = async () => {
  const response = await messageActiveTab({ type: 'EXTRACT_GRADIENTS' });
  if (!response?.ok) {
    throw new Error(response?.error || 'Không thể quét trang.');
  }
  return response;
};

const rescan = async () => {
  showToast('Scanning current tab...', 'info');
  try {
    const result = await sendExtractRequest();
    applyPalette(result);
    showToast('Palette updated from active tab', 'success');
  } catch (error) {
    console.warn(error);
    state.colors = [...DEMO_COLORS];
    state.gradient = DEMO_GRADIENT;
    state.siteName = 'demo site';
    updateUI();
    showToast('Unable to scan this tab, showing demo palette', 'error');
  }
};

const copyToClipboard = async (text, successMessage) => {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMessage, 'success');
  } catch (error) {
    console.error(error);
    showToast('Clipboard unavailable in this context.', 'error');
  }
};

const insertPickedColor = (hex, label, persistHighlight = true) => {
  const formattedHex = hex?.toUpperCase();
  if (!formattedHex) return;
  const picked = {
    name: label ? `Picked ${label}` : 'Picked color',
    hex: formattedHex,
  };
  const filtered = state.colors.filter((color) => color.hex !== formattedHex);
  state.colors = [picked, ...filtered].slice(0, 6);
  state.gradient = buildGradientFromColors(state.colors);
  state.manualColor = formattedHex;
  if (persistHighlight) {
    const highlightFiltered = state.highlightedColors.filter(
      (color) => color.hex !== formattedHex,
    );
    state.highlightedColors = [picked, ...highlightFiltered].slice(0, 6);
  }
  updateUI();
  return formattedHex;
};

const openNativeColorPicker = () => {
  if (!dom.manualColorInput) return;
  if (typeof dom.manualColorInput.showPicker === 'function') {
    dom.manualColorInput.showPicker();
  } else {
    dom.manualColorInput.click();
  }
};

const handleManualColorChange = (event) => {
  const hex = event.target.value?.toUpperCase();
  if (!hex) return;
  insertPickedColor(hex, 'Color picker');
  showToast(`Picked ${hex} from color picker`, 'success');
};

const copyTailwindClass = () => {
  const hex = getCurrentHex();
  if (!hex) return;
  const token = formatTailwindSyntax(hex);
  copyToClipboard(token, `Copied ${token}`);
};

const copyCurrentHex = () => {
  const hex = getCurrentHex();
  if (!hex) return;
  copyToClipboard(hex.toUpperCase(), `Copied ${hex.toUpperCase()}`);
};

const rgbToHex = (r, g, b) =>
  `#${[r, g, b]
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;

const extractDominantColors = (dataUrl, count = 6) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxSize = 200;
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(img.width * scale));
      canvas.height = Math.max(1, Math.floor(img.height * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const buckets = new Map();
      for (let i = 0; i < data.length; i += 4) {
        const alpha = data[i + 3];
        if (alpha < 120) continue;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const key = `${r >> 4}-${g >> 4}-${b >> 4}`;
        const bucket = buckets.get(key) || { count: 0, r: 0, g: 0, b: 0 };
        bucket.count += 1;
        bucket.r += r;
        bucket.g += g;
        bucket.b += b;
        buckets.set(key, bucket);
      }
      const sorted = [...buckets.values()]
        .sort((a, b) => b.count - a.count)
        .slice(0, count)
        .map((bucket) => {
          const r = Math.round(bucket.r / bucket.count);
          const g = Math.round(bucket.g / bucket.count);
          const b = Math.round(bucket.b / bucket.count);
          return { name: 'Screen', hex: rgbToHex(r, g, b) };
        });
      resolve(sorted);
    };
    img.onerror = reject;
    img.src = dataUrl;
  });

const captureScreenColors = async () => {
  showToast('Scanning screen for dominant colors...', 'info');
  try {
    const dataUrl = await chrome.tabs.captureVisibleTab({ format: 'png' });
    const colors = await extractDominantColors(dataUrl, 6);
    if (colors.length) {
      state.highlightedColors = colors;
      state.manualColor = colors[0].hex;
      updateUI();
      showToast('Updated palette from screen', 'success');
    } else {
      showToast('No dominant colors detected', 'error');
    }
  } catch (error) {
    console.error(error);
    showToast('Unable to capture screen colors', 'error');
  }
};

const launchEyeDropper = async () => {
  if (state.picking) {
    showToast('Eyedropper already active', 'info');
    return;
  }

  if (!supportsEyeDropper) {
    openNativeColorPicker();
    return;
  }

  state.picking = true;
  showToast('Click anywhere to capture a color', 'info');

  try {
    const eyeDropper = new window.EyeDropper();
    const { sRGBHex } = await eyeDropper.open();
    const hex = insertPickedColor(sRGBHex, 'Eyedropper');
    showToast(`Picked ${hex} from screen`, 'success');
  } catch (error) {
    if (error?.name === 'AbortError') {
      showToast('Cancelled eyedropper', 'info');
    } else {
      console.error(error);
      showToast('Eyedropper unavailable, opening picker', 'error');
      openNativeColorPicker();
    }
  } finally {
    state.picking = false;
  }
};

dom.openDocsBtn.addEventListener('click', () => {
  chrome.tabs.create({
    url: 'https://tailwindcss.com/docs/gradient-color-stops',
  });
});

if (dom.manualColorInput) {
  dom.manualColorInput.addEventListener('change', handleManualColorChange);
}

if (dom.copyTailwindBtnMain) {
  dom.copyTailwindBtnMain.addEventListener('click', copyTailwindClass);
}

if (dom.copyHexBtn) {
  dom.copyHexBtn.addEventListener('click', copyCurrentHex);
}

if (dom.scanScreenBtn) {
  dom.scanScreenBtn.addEventListener('click', captureScreenColors);
}

if (dom.eyedropperBtn) {
  dom.eyedropperBtn.addEventListener('click', launchEyeDropper);
}

if (dom.highlightList) {
  dom.highlightList.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-hex]');
    if (!chip) return;
    const hex = chip.dataset.hex;
    insertPickedColor(hex, 'Palette', false);
    copyToClipboard(hex, `Copied ${hex.toUpperCase()}`);
  });
}

updateUI();
rescan();
captureScreenColors();
