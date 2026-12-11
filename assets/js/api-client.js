(() => {
  const DEFAULT_API_URL = 'https://tzer0-gx.infinityfree.io/api.php';
  const LEGACY_HOST_URL = 'https://tzer0-gx.infinityfree.io/';
  const TOKEN_KEY = 'nintage_auth_token';
  const USER_KEY = 'nintage_auth_user';

  const apiBase = (window.NINTAGE_CONFIG && window.NINTAGE_CONFIG.apiUrl) || DEFAULT_API_URL;
  const legacyOrigin = (window.NINTAGE_CONFIG && window.NINTAGE_CONFIG.legacyAssetOrigin) || LEGACY_HOST_URL;

  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || '';
  }

  function getUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function setSession(token, user) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  // Résout les chemins d'assets (ROMs, miniatures, manuels) :
  // - URL complète http(s)://... -> conservée telle quelle (ex. ROM hébergée sur GitHub)
  // - assets/... -> fichier local sur GitHub Pages
  // - uploads/... -> fichier historique encore présent sur InfinityFree
  function resolveMediaUrl(path) {
    if (!path) return '';
    if (/^https?:\/\//i.test(path)) return path;
    const clean = String(path).replace(/^\/+/, '');
    if (clean.startsWith('uploads/')) {
      return legacyOrigin.replace(/\/+$/, '') + '/' + clean;
    }
    return clean;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function tagClass(slug) {
    const map = {
      'difficile': 'tag-difficile',
      'classique': 'tag-classique',
      'mauvais': 'tag-mauvais',
      'sous-cote': 'tag-sous-cote',
      'sous-cotee': 'tag-sous-cote',
      'tres-difficile': 'tag-tres-difficile',
      'facile': 'tag-facile'
    };
    return map[slug] || 'tag-standard';
  }

  function renderInlineMarkdown(raw) {
    let text = escapeHtml(raw);
    text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, href) => {
      return `<a href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    });
    text = text.replace(/`([^`]+)`/g, '<code>$1</code>');
    text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/__(.+?)__/g, '<strong>$1</strong>');
    text = text.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    text = text.replace(/~~(.+?)~~/g, '<del>$1</del>');
    return text;
  }

  function renderMarkdown(md) {
    const clean = String(md ?? '').replace(/\r\n?/g, '\n').trim();
    if (!clean) return '<p class="markdown-empty">Aucune description disponible.</p>';
    const lines = clean.split('\n');
    const out = [];
    let paragraph = [];
    let listType = null;
    let inCode = false;
    let codeLines = [];

    const flushP = () => {
      if (paragraph.length) {
        out.push('<p>' + paragraph.map(renderInlineMarkdown).join('<br>\n') + '</p>');
        paragraph = [];
      }
    };
    const flushL = () => {
      if (listType) {
        out.push(`</${listType}>`);
        listType = null;
      }
    };

    for (const line of lines) {
      if (/^\s*```/.test(line)) {
        flushP(); flushL();
        if (!inCode) { inCode = true; codeLines = []; }
        else { out.push('<pre><code>' + escapeHtml(codeLines.join('\n')) + '</code></pre>'); inCode = false; }
        continue;
      }
      if (inCode) { codeLines.push(line); continue; }
      if (!line.trim()) { flushP(); flushL(); continue; }

      const hMatch = line.match(/^(#{1,6})\s+(.+)$/);
      if (hMatch) {
        flushP(); flushL();
        const lvl = hMatch[1].length;
        out.push(`<h${lvl}>${renderInlineMarkdown(hMatch[2])}</h${lvl}>`);
        continue;
      }
      if (/^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
        flushP(); flushL();
        out.push('<hr>');
        continue;
      }
      const bqMatch = line.match(/^>\s?(.*)$/);
      if (bqMatch) {
        flushP(); flushL();
        out.push(`<blockquote>${renderInlineMarkdown(bqMatch[1])}</blockquote>`);
        continue;
      }
      const ulMatch = line.match(/^\s*[-*+]\s+(.+)$/);
      if (ulMatch) {
        flushP();
        if (listType !== 'ul') { flushL(); out.push('<ul>'); listType = 'ul'; }
        out.push(`<li>${renderInlineMarkdown(ulMatch[1])}</li>`);
        continue;
      }
      const olMatch = line.match(/^\s*\d+[.)]\s+(.+)$/);
      if (olMatch) {
        flushP();
        if (listType !== 'ol') { flushL(); out.push('<ol>'); listType = 'ol'; }
        out.push(`<li>${renderInlineMarkdown(olMatch[1])}</li>`);
        continue;
      }
      flushL();
      paragraph.push(line);
    }
    if (inCode) out.push('<pre><code>' + escapeHtml(codeLines.join('\n')) + '</code></pre>');
    flushP(); flushL();
    return out.join('\n');
  }

  async function apiGet(action, params = {}) {
    const url = new URL(apiBase);
    url.searchParams.set('action', action);
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
    });
    const headers = {};
    const token = getToken();
    if (token) headers['Authorization'] = 'Bearer ' + token;

    const res = await fetch(url.toString(), { method: 'GET', headers });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || `Erreur HTTP ${res.status}`);
    }
    return data;
  }

  async function apiPost(action, payload = {}) {
    const headers = { 'Content-Type': 'application/json' };
    const token = getToken();
    if (token) headers['Authorization'] = 'Bearer ' + token;

    const res = await fetch(apiBase, {
      method: 'POST',
      headers,
      body: JSON.stringify({ action, ...payload })
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || `Erreur HTTP ${res.status}`);
    }
    return data;
  }

  function renderHeaderUserZone() {
    const zone = document.getElementById('userZone');
    if (!zone) return;
    const u = getUser();
    if (u) {
      const adminBtn = u.role === 'admin'
        ? `<a class="tiny-btn" href="admin.html">Admin</a>`
        : '';
      zone.innerHTML = `
        <span>${escapeHtml(u.username)}</span>
        <a class="tiny-btn" href="account.html">Compte</a>
        ${adminBtn}
        <button type="button" class="tiny-btn" id="globalLogoutBtn">Sortir</button>
      `;
      document.getElementById('globalLogoutBtn')?.addEventListener('click', () => {
        clearSession();
        location.href = 'index.html';
      });
    } else {
      zone.innerHTML = `
        <a class="tiny-btn" href="login.html">Connexion</a>
        <a class="tiny-btn" href="login.html?mode=register">Inscription</a>
      `;
    }
  }

  document.addEventListener('DOMContentLoaded', renderHeaderUserZone);

  window.NintageAPI = {
    get: apiGet,
    post: apiPost,
    getUser,
    getToken,
    setSession,
    clearSession,
    resolveMediaUrl,
    escapeHtml,
    tagClass,
    renderMarkdown,
    renderHeaderUserZone
  };
})();
