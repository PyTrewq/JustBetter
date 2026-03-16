chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'fetchVideoInfo') {
    const pageUrl = encodeURIComponent(message.pageUrl);
    fetch(`https://www.pornhub.com/webmasters/video_by_url?url=${pageUrl}`)
      .then(r => r.json())
      .then(data => {
        if (!data?.video) return sendResponse({ error: 'No video in API response' });
        const v = data.video;
        const title = (v.title || 'video').replace(/[\\/:*?"<>|]/g, '_');
        const thumb = v.thumbs?.[0]?.src || '';
        const mp4s = (v.mediaDefinitions || [])
          .filter(m => m.videoUrl && m.format === 'mp4')
          .sort((a, b) => parseInt(b.quality) - parseInt(a.quality));
        if (!mp4s.length) return sendResponse({ error: 'No MP4 found' });
        const best = mp4s[0];
        sendResponse({ video: { title, thumb, videoUrl: best.videoUrl, quality: best.quality, isHLS: false } });
      })
      .catch(err => sendResponse({ error: err.message }));
    return true;
  }

  if (message.action === 'startDownload') {
    chrome.downloads.download({
      url: message.url,
      filename: message.filename,
      saveAs: true,
      conflictAction: 'uniquify'
    });
  }
});
