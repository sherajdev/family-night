// YouTube source for the Flashback video: the IFrame Player API, loaded only when a YouTube link is used.
// The video must be Public or Unlisted and allow embedding.
let apiP = null;
export function ytApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (!apiP) {
    apiP = new Promise((res, rej) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (prev) prev(); res(window.YT); };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.onerror = () => { apiP = null; rej(new Error('YouTube could not load')); };
      document.head.appendChild(s);
      setTimeout(() => rej(new Error('YouTube took too long to load')), 15000);
    });
  }
  return apiP;
}

// Accepts youtu.be/ID, youtube.com/watch?v=ID, /shorts/ID, /embed/ID, /live/ID or a bare 11-character ID.
export function ytId(text) {
  const s = String(text || '').trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  let u;
  try { u = new URL(/^https?:/i.test(s) ? s : 'https://' + s); } catch (e) { return null; }
  const host = u.hostname.replace(/^www\.|^m\.|^music\./, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    id = u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{11})/) || [])[1];
  }
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

export const YT_ERR = {
  2: 'the YouTube link is not valid',
  5: 'YouTube could not play it in this window',
  100: 'the video is private or was removed (set it to Unlisted)',
  101: 'the video does not allow embedding (turn on "Allow embedding" in YouTube Studio)',
  150: 'the video does not allow embedding (turn on "Allow embedding" in YouTube Studio)',
};

// Makes a player inside el (el is replaced by YouTube's iframe). Resolves when it is ready.
export async function ytPlayer(el, id, { onState, onError } = {}) {
  const YT = await ytApi();
  return new Promise((res) => {
    const p = new YT.Player(el, {
      videoId: id,
      width: '100%',
      height: '100%',
      playerVars: { controls: 0, rel: 0, playsinline: 1, modestbranding: 1, disablekb: 1, iv_load_policy: 3, fs: 0, origin: location.origin },
      events: {
        onReady: () => res(p),
        onStateChange: (e) => onState && onState(e.data),
        onError: (e) => { if (onError) onError(e.data); res(p); },
      },
    });
  });
}
export const ytThumb = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
