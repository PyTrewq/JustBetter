const SELECTORS = {
  VIDEO_CONTAINERS: 'ul.videos, ul.video-thumbs, .videoList, .thumbsList, .sectionWrapper, .pcContainer, .video-list, .videos, .video-thumbs, .videoWrapper, .video-grid, .grid, .video-section',
  VIDEO_ITEMS: 'li.pcVideoListItem, li.videoblock, li.videoThumb, li.thumbListItem, .thumbnail, .videoBlock, .thumb-video, .pcVideoThumb, [data-video-id], .video-item, .thumb, .video, .video-thumb, .grid-item, .video-card',
  WATCHED_INDICATORS: '.watchedVideoOverlay, .viewed, .progress, .progressBar, .watchedOverlay, .videoWatched, .watchedVideo, .watchedVideoText, .watched, .video-viewed',
  TITLE_SELECTORS: '.title a, .videoTitle, .thumbnail-info .title, p.title, .video-title, .title'
};

const DEFAULT_KEYWORDS = ['lgbtq'];

let settings = { 
  hideWatched: true, 
  blockedKeywords: DEFAULT_KEYWORDS,
  spectatorMode: false,
  stickyNavbar: false,
  currentTheme: 'Default',
  hideTitles: false,
  hideViews: false
};

// --- Storage Logic ---
chrome.storage.sync.get(['hideWatched', 'blockedKeywords', 'spectatorMode', 'stickyNavbar', 'currentTheme', 'hideTitles', 'hideViews', 'hideComments'], (data) => {
  if (data.hideWatched !== undefined) settings.hideWatched = data.hideWatched;
  if (data.blockedKeywords) settings.blockedKeywords = data.blockedKeywords;
  
  if (data.spectatorMode !== undefined) {
    settings.spectatorMode = data.spectatorMode;
    toggleStyleFile('elements', 'spectator', data.spectatorMode);
  }
  
  if (data.stickyNavbar !== undefined) {
    settings.stickyNavbar = data.stickyNavbar;
    toggleStyleFile('elements', 'navbar', data.stickyNavbar);
  }

  if (data.hideTitles !== undefined) {
    settings.hideTitles = data.hideTitles;
    toggleStyleFile('elements', 'hide-title', data.hideTitles);
  }

  if (data.hideViews !== undefined) {
    settings.hideViews = data.hideViews;
    toggleStyleFile('elements', 'hide-views', data.hideViews);
  }

  if (data.hideComments !== undefined) {
    settings.hideComments = data.hideComments;
    toggleStyleFile('elements', 'hide-comments', data.hideComments);
  }

  const theme = data.currentTheme !== undefined ? data.currentTheme : 'Default';
  settings.currentTheme = theme;
  toggleStyleFile('themes', theme, !!theme);

  // Toujours activer le nettoyage
  toggleStyleFile('elements', 'clean', true);
  
  applyFilters();
});

chrome.storage.local.get(['customAvatar'], (data) => {
  if (data.customAvatar) applyCustomAvatar(data.customAvatar);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync') {
    // Toujours s'assurer que clean est là même après un changement de settings
    toggleStyleFile('elements', 'clean', true);

    if (changes.hideWatched !== undefined) settings.hideWatched = changes.hideWatched.newValue;
    if (changes.blockedKeywords) settings.blockedKeywords = changes.blockedKeywords.newValue;
    
    if (changes.spectatorMode !== undefined) {
      settings.spectatorMode = changes.spectatorMode.newValue;
      toggleStyleFile('elements', 'spectator', settings.spectatorMode);
    }
    
    if (changes.stickyNavbar !== undefined) {
      settings.stickyNavbar = changes.stickyNavbar.newValue;
      toggleStyleFile('elements', 'navbar', settings.stickyNavbar);
    }

    if (changes.hideTitles !== undefined) {
      settings.hideTitles = changes.hideTitles.newValue;
      toggleStyleFile('elements', 'hide-title', settings.hideTitles);
    }

    if (changes.hideViews !== undefined) {
      settings.hideViews = changes.hideViews.newValue;
      toggleStyleFile('elements', 'hide-views', settings.hideViews);
    }

    if (changes.hideComments !== undefined) {
      settings.hideComments = changes.hideComments.newValue;
      toggleStyleFile('elements', 'hide-comments', settings.hideComments);
    }

    if (changes.currentTheme !== undefined) {
      settings.currentTheme = changes.currentTheme.newValue;
      toggleStyleFile('themes', settings.currentTheme, !!settings.currentTheme);
    }
    
    applyFilters();
  }
  if (area === 'local' && changes.customAvatar) {
    applyCustomAvatar(changes.customAvatar.newValue);
  }
});


// --- Style Injection Logic ---

async function toggleStyleFile(folder, id, enabled) {
  // Pour les thèmes, on veut un ID unique par dossier pour qu'ils se remplacent
  // Pour les éléments, on veut un ID par item pour qu'ils se cumulent
  const elementId = (folder === 'themes') 
    ? `ph-filter-style-${folder}` 
    : `ph-filter-style-${folder}-${id}`;
    
  let styleEl = document.getElementById(elementId);

  // Si on change de thème, on dégage l'ancien d'abord
  if (styleEl && (folder === 'themes' || !enabled)) {
    styleEl.remove();
    styleEl = null;
  }

  if (!enabled || !id) return;

  if (!styleEl) {
    styleEl = document.createElement('link');
    styleEl.id = elementId;
    styleEl.rel = 'stylesheet';
    styleEl.href = chrome.runtime.getURL(`style/site/${folder}/${id}.css`);
    document.head.appendChild(styleEl);
  }
}



function applyCustomAvatar(dataUrl) {
  let styleEl = document.getElementById('ph-filter-custom-avatar');
  if (!dataUrl) {
    if (styleEl) styleEl.remove();
    return;
  }
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'ph-filter-custom-avatar';
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = `
    /* Header Avatar */
    #header #headerContainer #topRightProfileMenu #profileMenuWrapper .dropdownTrigger {
        cursor: pointer !important;
        width: 37px !important;
        height: 37px !important;
        content: url(${dataUrl}) !important;
        border-radius: 30px !important;
    }

    /* Comments Avatar */
    #cmtWrapper.videoViewPage .cmtHeader .commentsSection .enterCommentBlock .boxUserComments a img:not(.avatarCover) {
        width: 60px !important;
        height: 60px !important;
        content: url(${dataUrl}) !important;
        border-radius: 50% !important;
    }

    #topProfileHeader #avatarPicture img {
            content: url(${dataUrl}) !important;

  }
  `;
}

// --- Filtering Logic ---

function isWatched(item) {
  const watchedClasses = ['watchedVideo', 'viewed', 'watched', 'bgShadeEffect'];
  if (watchedClasses.some(cls => item.classList.contains(cls))) return true;

  const indicators = item.querySelectorAll(SELECTORS.WATCHED_INDICATORS);
  for (const el of indicators) {
    if (el) {
      const text = el.textContent.toLowerCase();
      const isVisible = (el.offsetWidth > 0 || el.offsetHeight > 0);
      if (isVisible || text.length > 0) {
        if (text.includes('vu') || text.includes('regardé') || text.includes('watched') || text.includes('viewed')) return true;
        
        const progress = el.querySelector('.progress, .percentage, [style*="width"]');
        if (progress && parseInt(progress.style.width || '0') > 5) return true;
        if (el.classList.contains('watchedVideoText')) return true;
      }
    }
  }
  const fullText = item.textContent.toLowerCase();
  if (fullText.includes('regardé') || fullText.includes('déjà vu')) return true;
  return false;
}

function hasBlockedKeyword(item) {
  const textParts = [
    item.textContent.toLowerCase(),
    item.querySelector(SELECTORS.TITLE_SELECTORS)?.textContent?.toLowerCase() || ''
  ].join(' ');

  return settings.blockedKeywords.some(kw => {
    const k = kw.trim().toLowerCase();
    return k && textParts.includes(k);
  });
}

function shouldHide(item) {
  if (settings.hideWatched && isWatched(item)) return true;
  if (settings.blockedKeywords.length > 0 && hasBlockedKeyword(item)) return true;
  return false;
}

function applyFilters() {
  const items = document.querySelectorAll(SELECTORS.VIDEO_ITEMS);
  items.forEach(item => {
    if (shouldHide(item)) {
      item.style.setProperty('display', 'none', 'important');
      item.style.setProperty('visibility', 'hidden', 'important');
      item.style.setProperty('opacity', '0', 'important');
      item.style.setProperty('pointerEvents', 'none', 'important');
      item.setAttribute('data-ph-filtered', 'true');
    } else if (item.getAttribute('data-ph-filtered') === 'true') {
      item.style.display = '';
      item.style.visibility = '';
      item.style.opacity = '';
      item.style.pointerEvents = '';
      item.removeAttribute('data-ph-filtered');
    }
  });
}

// --- PIN & Block Overlay ---

function showBlockOverlay() {
  document.documentElement.style.overflow = 'hidden';
  const overlay = document.createElement('div');
  overlay.id = 'ph-block-overlay';
  overlay.innerHTML = `
    <div style="
      position:fixed;inset:0;z-index:2147483647;background:#0a0a0a;
      display:flex;flex-direction:column;align-items:center;justify-content:center;
      font-family:'Segoe UI',system-ui,sans-serif;color:#fff;
    ">
      <div style="font-size:52px;margin-bottom:20px;">🌱</div>
      <h1 style="font-size:26px;font-weight:800;margin:0 0 12px;letter-spacing:-0.5px;">You deserve better.</h1>
      <p style="font-size:15px;color:#888;max-width:340px;text-align:center;line-height:1.6;margin:0 0 32px;">
        Pornography rewires your brain and drains your energy.<br>
        Every time you resist, you grow stronger.
      </p>
      <p style="font-size:13px;color:#555;margin:0 0 28px;">You've got this. Close this tab and do something great.</p>
      <button id="ph-block-proceed" style="
        background:transparent;border:1px solid #333;color:#555;
        padding:8px 20px;border-radius:8px;cursor:pointer;font-size:12px;
      ">Access anyway</button>
    </div>
  `;
  document.documentElement.appendChild(overlay);
  document.getElementById('ph-block-proceed').onclick = () => {
    overlay.remove();
    document.documentElement.style.overflow = '';
  };
}

function showPinOverlay(correctPin, onSuccess) {
  document.documentElement.style.overflow = 'hidden';
  const overlay = document.createElement('div');
  overlay.id = 'ph-pin-overlay';
  overlay.innerHTML = `
    <div style="
      position:fixed;inset:0;z-index:2147483647;background:#0a0a0a;
      display:flex;flex-direction:column;align-items:center;justify-content:center;
      font-family:'Segoe UI',system-ui,sans-serif;color:#fff;
    ">
      <div style="font-size:40px;margin-bottom:16px;">🔒</div>
      <h2 style="font-size:20px;font-weight:700;margin:0 0 8px;">Enter your PIN</h2>
      <p style="font-size:13px;color:#666;margin:0 0 28px;">This site is PIN protected.</p>
      <div style="display:flex;gap:12px;margin-bottom:20px;" id="ph-pin-boxes">
        ${[0,1,2,3].map(i => `
          <div id="ph-pin-box-${i}" style="
            width:52px;height:64px;background:#1a1a1a;border:2px solid #333;
            border-radius:12px;display:flex;align-items:center;justify-content:center;
            font-size:28px;font-weight:700;color:#fff;transition:border-color 0.2s;
          "></div>
        `).join('')}
      </div>
      <p id="ph-pin-error" style="color:#ff4d4d;font-size:13px;margin-top:16px;min-height:18px;"></p>
    </div>
  `;
  document.documentElement.appendChild(overlay);

  let entered = [];

  function updateBoxes() {
    [0,1,2,3].forEach(i => {
      const box = document.getElementById(`ph-pin-box-${i}`);
      box.textContent = entered[i] !== undefined ? '●' : '';
      box.style.borderColor = entered[i] !== undefined ? '#f7971e' : '#333';
    });
  }

  function check(key) {
    if (/^[0-9]$/.test(key) && entered.length < 4) {
      entered.push(key);
    } else if (key === 'Backspace' || key === '⌫') {
      entered.pop();
      document.getElementById('ph-pin-error').textContent = '';
    } else return;
    updateBoxes();
    if (entered.length === 4) {
      if (entered.join('') === correctPin) {
        document.removeEventListener('keydown', kbHandler);
        overlay.remove();
        document.documentElement.style.overflow = '';
        chrome.storage.local.set({ pinUnlockedAt: Date.now() });
        onSuccess();
      } else {
        document.getElementById('ph-pin-error').textContent = 'Wrong PIN. Try again.';
        entered = [];
        updateBoxes();
      }
    }
  }

  function kbHandler(e) { if (/^[0-9]$/.test(e.key) || e.key === 'Backspace') { e.preventDefault(); check(e.key); } }
  document.addEventListener('keydown', kbHandler);

  overlay.querySelectorAll('#ph-pin-pad button').forEach(btn => {
    btn.addEventListener('click', () => check(btn.getAttribute('data-key')));
  });
}

chrome.storage.local.get(['blockWebsite', 'pinEnabled', 'userPin', 'pinUnlockedAt', 'pinCacheDuration'], (data) => {
  if (data.blockWebsite) {
    showBlockOverlay();
    return;
  }
  if (data.pinEnabled && data.userPin) {
    const cacheDuration = (data.pinCacheDuration ?? 15) * 60 * 1000;
    const lastUnlock = data.pinUnlockedAt || 0;
    if (Date.now() - lastUnlock > cacheDuration) {
      showPinOverlay(data.userPin, () => {});
    }
  }
});

// --- Statistics Tracking ---

function attachVideoTracking(video) {
  let tracked = false;
  let startTime = null;

  video.addEventListener('play', () => { startTime = Date.now(); });

  video.addEventListener('pause', () => {
    if (startTime) {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      chrome.storage.local.get(['statsWatchTime'], (data) => {
        chrome.storage.local.set({ statsWatchTime: (data.statsWatchTime || 0) + elapsed });
      });
      startTime = null;
    }
  });

  video.addEventListener('ended', () => {
    if (startTime) {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      startTime = null;
      chrome.storage.local.get(['statsWatchTime'], (data) => {
        chrome.storage.local.set({ statsWatchTime: (data.statsWatchTime || 0) + elapsed });
      });
    }
    if (!tracked) {
      tracked = true;
      chrome.storage.local.get(['statsVideosWatched'], (data) => {
        chrome.storage.local.set({ statsVideosWatched: (data.statsVideosWatched || 0) + 1 });
      });
    }
  });

  setTimeout(() => {
    if (!tracked && !video.paused) {
      tracked = true;
      chrome.storage.local.get(['statsVideosWatched'], (data) => {
        chrome.storage.local.set({ statsVideosWatched: (data.statsVideosWatched || 0) + 1 });
      });
    }
  }, 30000);
}

if (window.location.href.includes('viewkey')) {
  const videoObserver = new MutationObserver(() => {
    const video = document.querySelector('video');
    if (video) {
      videoObserver.disconnect();
      attachVideoTracking(video);
    }
  });
  const waitForBody = setInterval(() => {
    if (document.body) {
      clearInterval(waitForBody);
      const video = document.querySelector('video');
      if (video) {
        attachVideoTracking(video);
      } else {
        videoObserver.observe(document.body, { childList: true, subtree: true });
      }
    }
  }, 100);
}

// --- Video Downloader ---

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'getPageUrl') {
    sendResponse({ pageUrl: window.location.href });
  }
  if (message.action === 'resetStats') {
    chrome.storage.local.remove(['statsWatchTime', 'statsVideosWatched']);
  }
  return true;
});

// --- Observer & Initialization ---

const observer = new MutationObserver(() => applyFilters());

function startObserver() {
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
    applyFilters();
    
    // Détection initiale (résultat non utilisé ici, la popup demandera elle-même)
    // detectVideo(); // Fonction supprimée car non définie
  } else {
    setTimeout(startObserver, 100);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startObserver);
} else {
  startObserver();
}

[400, 1000, 2500, 5000].forEach(delay => setTimeout(applyFilters, delay));