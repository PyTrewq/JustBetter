document.addEventListener('DOMContentLoaded', () => {
  const checkboxes = document.querySelectorAll('input[type="checkbox"]');
  const tagList = document.getElementById('tagList');
  const keywordInput = document.getElementById('keywordInput');
  const addBtn = document.getElementById('addBtn');
  const avatarInput = document.getElementById('avatarInput');
  const uploadBtn = document.getElementById('uploadBtn');
  const avatarPreview = document.getElementById('avatarPreview');
  const resetAvatar = document.getElementById('resetAvatar');
  const themeSelector = document.getElementById('themeSelector');
  
  // Downloader elements
  const noVideoMsg = document.getElementById('no-video-msg');
  const videoDetected = document.getElementById('video-detected');
  const dlThumb = document.getElementById('dl-thumb');
  const dlTitle = document.getElementById('dl-title');
  const btnDownloadHls = document.getElementById('btn-download-hls');

  const DEFAULT_KEYWORDS = ['lgbtq'];

  // --- UI Update Helper ---
  function updateUI(checkboxId, isChecked) {
    const toggle = document.getElementById('toggle-' + checkboxId);
    if (toggle) {
      toggle.classList.toggle('checked', isChecked);
    }
  }

  // --- Collapsible Logic ---
  document.querySelectorAll('.category-header').forEach(header => {
    header.addEventListener('click', () => {
      const cat = header.parentElement;
      cat.classList.toggle('collapsed');
      
      const collapsedStates = {};
      document.querySelectorAll('.category').forEach(c => {
        collapsedStates[c.id] = c.classList.contains('collapsed');
      });
      chrome.storage.local.set({ collapsedStates });
    });
  });

  function renderTags(keywords) {
    tagList.innerHTML = '';
    keywords.forEach(kw => {
      const tag = document.createElement('div');
      tag.className = 'tag';
      tag.innerHTML = `<span>${kw}</span><span class="remove" data-word="${kw}">&times;</span>`;
      tagList.appendChild(tag);
    });

    document.querySelectorAll('.tag .remove').forEach(btn => {
      btn.onclick = () => {
        const word = btn.getAttribute('data-word');
        chrome.storage.sync.get(['blockedKeywords'], (data) => {
          const updated = (data.blockedKeywords || DEFAULT_KEYWORDS).filter(k => k !== word);
          chrome.storage.sync.set({ blockedKeywords: updated }, () => renderTags(updated));
        });
      };
    });
  }

  function addKeyword() {
    const val = keywordInput.value.trim().toLowerCase();
    if (!val) return;
    chrome.storage.sync.get(['blockedKeywords'], (data) => {
      const keywords = data.blockedKeywords || DEFAULT_KEYWORDS;
      if (!keywords.includes(val)) {
        const updated = [...keywords, val];
        chrome.storage.sync.set({ blockedKeywords: updated }, () => {
          renderTags(updated);
          keywordInput.value = '';
        });
      }
    });
  }

  // --- Avatar Logic ---
  uploadBtn.onclick = () => avatarInput.click();

  avatarInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target.result;
      avatarPreview.innerHTML = `<img src="${dataUrl}">`;
      chrome.storage.local.set({ customAvatar: dataUrl });
    };
    reader.readAsDataURL(file);
  });

  resetAvatar.onclick = () => {
    chrome.storage.local.remove('customAvatar', () => {
      avatarPreview.innerHTML = `<span style="color: #444; font-size: 20px;">+</span>`;
    });
  };

  // --- Initial Load ---
  let activeTabId = null;

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs[0]) return;
    activeTabId = tabs[0].id;

    chrome.tabs.sendMessage(activeTabId, { action: 'getPageUrl' }, (res) => {
      if (chrome.runtime.lastError || !res?.pageUrl?.includes('viewkey')) return;

      noVideoMsg.textContent = '⏳ Loading...';
      chrome.runtime.sendMessage({ action: 'fetchVideoInfo', pageUrl: res.pageUrl }, (response) => {
        if (!response?.video) {
          noVideoMsg.textContent = 'No video detected on this page.';
          return;
        }
        const video = response.video;
        noVideoMsg.style.display = 'none';
        videoDetected.style.display = 'block';
        dlThumb.src = video.thumb;
        dlTitle.textContent = video.title;
        btnDownloadHls.textContent = `Download MP4 (${video.quality}p)`;
        btnDownloadHls.disabled = false;
        document.getElementById('cat-downloader').classList.remove('collapsed');

        btnDownloadHls.onclick = () => {
          btnDownloadHls.textContent = '⏳ Downloading...';
          btnDownloadHls.disabled = true;
          chrome.runtime.sendMessage({ action: 'startDownload', url: video.videoUrl, filename: `${video.title}.mp4` });
          setTimeout(() => {
            btnDownloadHls.textContent = `Download MP4 (${video.quality}p)`;
            btnDownloadHls.disabled = false;
          }, 4000);
        };
      });
    });
  });

  chrome.storage.sync.get(['hideWatched', 'blockedKeywords', 'spectatorMode', 'stickyNavbar', 'currentTheme', 'hideTitles', 'hideViews', 'hideComments'], (data) => {

    themeSelector.value = data.currentTheme || 'Default';
    
    checkboxes.forEach(cb => {
      let val;
      if (cb.id === 'hideWatched') val = data.hideWatched ?? true;
      else if (cb.id === 'spectatorMode') val = data.spectatorMode ?? false;
      else if (cb.id === 'stickyNavbar') val = data.stickyNavbar ?? false;
      else if (cb.id === 'hideTitles') val = data.hideTitles ?? false;
      else if (cb.id === 'hideViews') val = data.hideViews ?? false;
      else if (cb.id === 'hideComments') val = data.hideComments ?? false;
      else val = data[cb.id] ?? false;
      
      cb.checked = val;
      updateUI(cb.id, val);
    });
    renderTags(data.blockedKeywords || DEFAULT_KEYWORDS);
  });

  chrome.storage.local.get(['customAvatar', 'collapsedStates'], (data) => {
    if (data.customAvatar) {
      avatarPreview.innerHTML = `<img src="${data.customAvatar}">`;
    }
    if (data.collapsedStates) {
      Object.entries(data.collapsedStates).forEach(([id, isCollapsed]) => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('collapsed', isCollapsed);
      });
    }
  });

  // --- Statistics ---
  function formatTime(seconds) {
    if (seconds < 60) return `${seconds}s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return `${h}h ${m}m`;
  }

  function loadStats() {
    chrome.storage.local.get(['statsVideosWatched', 'statsWatchTime'], (data) => {
      document.getElementById('stat-videos').textContent = data.statsVideosWatched || 0;
      document.getElementById('stat-time').textContent = formatTime(data.statsWatchTime || 0);
    });
  }

  document.getElementById('resetStats').onclick = () => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) chrome.tabs.sendMessage(tabs[0].id, { action: 'resetStats' });
    });
    chrome.storage.local.remove(['statsWatchTime', 'statsVideosWatched'], loadStats);
  };

  loadStats();

  // --- Manage Website ---
  const pinEnabledCb = document.getElementById('pinEnabled');
  const pinSetup = document.getElementById('pin-setup');
  const savePinBtn = document.getElementById('savePin');
  const pinStatus = document.getElementById('pinStatus');
  const pinDigits = document.querySelectorAll('.pin-digit');
  const pinCacheInput = document.getElementById('pinCacheDuration');
  const blockWebsiteCb = document.getElementById('blockWebsite');

  function getPinValue() {
    return Array.from(pinDigits).map(i => i.value).join('');
  }

  pinDigits.forEach((input, idx) => {
    input.addEventListener('input', () => {
      input.value = input.value.replace(/\D/, '');
      if (input.value && idx < 3) pinDigits[idx + 1].focus();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !input.value && idx > 0) pinDigits[idx - 1].focus();
    });
  });

  savePinBtn.onclick = () => {
    const pin = getPinValue();
    if (pin.length !== 4) { pinStatus.textContent = 'Enter a 4-digit PIN.'; return; }
    chrome.storage.local.get(['userPin'], (data) => {
      if (data.userPin) {
        const entered = prompt('Enter your current PIN to continue:');
        if (entered !== data.userPin) {
          pinStatus.textContent = 'Wrong PIN.';
          setTimeout(() => { pinStatus.textContent = ''; }, 2000);
          return;
        }
      }
      chrome.storage.local.set({ userPin: pin }, () => {
        pinStatus.textContent = 'PIN saved!';
        setTimeout(() => { pinStatus.textContent = ''; }, 2000);
      });
    });
  };

  pinCacheInput.addEventListener('change', () => {
    const val = Math.max(1, Math.min(1440, parseInt(pinCacheInput.value) || 15));
    pinCacheInput.value = val;
    chrome.storage.local.set({ pinCacheDuration: val });
  });

  chrome.storage.local.get(['pinEnabled', 'blockWebsite', 'pinCacheDuration', 'userPin'], (data) => {
    const pinOn = data.pinEnabled ?? false;
    pinEnabledCb.checked = pinOn;
    updateUI('pinEnabled', pinOn);
    pinSetup.style.display = pinOn ? 'block' : 'none';

    const blockOn = data.blockWebsite ?? false;
    blockWebsiteCb.checked = blockOn;
    updateUI('blockWebsite', blockOn);

    pinCacheInput.value = data.pinCacheDuration ?? 15;
  });

  pinEnabledCb.addEventListener('change', () => {
    const enabling = pinEnabledCb.checked;
    pinEnabledCb.checked = !enabling;
    updateUI('pinEnabled', !enabling);
    chrome.storage.local.get(['userPin'], (data) => {
      if (!data.userPin) {
        pinEnabledCb.checked = enabling;
        updateUI('pinEnabled', enabling);
        chrome.storage.local.set({ pinEnabled: enabling });
        pinSetup.style.display = enabling ? 'block' : 'none';
        return;
      }
      const entered = prompt('Enter your current PIN to continue:');
      if (entered === data.userPin) {
        pinEnabledCb.checked = enabling;
        updateUI('pinEnabled', enabling);
        chrome.storage.local.set({ pinEnabled: enabling });
        if (!enabling) chrome.storage.local.remove('userPin');
        pinSetup.style.display = enabling ? 'block' : 'none';
      } else {
        pinStatus.textContent = 'Wrong PIN.';
        setTimeout(() => { pinStatus.textContent = ''; }, 2000);
      }
    });
  });

  blockWebsiteCb.addEventListener('change', () => {
    updateUI('blockWebsite', blockWebsiteCb.checked);
    chrome.storage.local.set({ blockWebsite: blockWebsiteCb.checked });
  });

  // --- Events ---
  checkboxes.forEach(cb => {
    if (['pinEnabled', 'blockWebsite'].includes(cb.id)) return;
    cb.addEventListener('change', () => {
      updateUI(cb.id, cb.checked);
      chrome.storage.sync.set({ [cb.id]: cb.checked });
    });
  });

  themeSelector.addEventListener('change', () => {
    chrome.storage.sync.set({ currentTheme: themeSelector.value });
  });


  addBtn.onclick = addKeyword;
  keywordInput.onkeypress = (e) => { if (e.key === 'Enter') addKeyword(); };
});