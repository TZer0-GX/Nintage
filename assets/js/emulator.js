(() => {
  const frame = document.getElementById('emulatorFrame');
  const host = document.getElementById('emulatorHost');
  const status = document.getElementById('emulatorStatus');
  const fullscreenBtn = document.getElementById('fullscreenEmulator');
  const muteBtn = document.getElementById('muteEmulator');
  const focusIndicator = document.getElementById('emulatorFocusStatus');
  if (!frame || !host) return;

  const DATA_PATH = 'https://cdn.emulatorjs.org/stable/data/';
  let started = false;
  let loading = false;
  let failed = false;
  let isMuted = false;
  let isGameFocused = false;
  let savedVolume = 1;

  function setStatus(msg) {
    if (status) status.textContent = msg;
  }

  function isFullscreenActive() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function updateFocusUI(focused) {
    isGameFocused = focused;
    const inFullscreen = isFullscreenActive();
    frame.classList.toggle('is-game-focused', focused && !inFullscreen);
    if (focusIndicator) {
      focusIndicator.textContent = focused
        ? 'FOCUS JEU : ACTIF (CLAVIER BLOQUÉ, MOLETTE LIBRE)'
        : 'FOCUS JEU : INACTIF (CLIQUEZ SUR LE JEU)';
      focusIndicator.classList.toggle('is-active', focused);
    }
  }

  function showMessage(title, detail) {
    host.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'emulator-placeholder';
    const strong = document.createElement('strong');
    strong.textContent = title;
    const span = document.createElement('span');
    span.textContent = detail;
    box.append(strong, span);
    host.appendChild(box);
  }

  function getEmulatorInstance() {
    return window.EJS_emulator || window.emulator || null;
  }

  function pauseEmulator(reasonText = 'Jeu mis en pause.') {
    if (!started) return;
    const emu = getEmulatorInstance();
    try {
      if (emu && typeof emu.pause === 'function') emu.pause();
      else if (typeof window.EJS_pause === 'function') window.EJS_pause();
    } catch (_) {}
    host.querySelectorAll('audio, video').forEach(m => { try { m.pause(); } catch (_) {} });
    if (reasonText) setStatus(reasonText);
  }

  function resumeEmulator(reasonText = '') {
    if (!started) return;
    const emu = getEmulatorInstance();
    try {
      if (emu && typeof emu.play === 'function') emu.play();
      else if (typeof window.EJS_play === 'function') window.EJS_play();
    } catch (_) {}
    if (!isMuted) {
      host.querySelectorAll('audio, video').forEach(m => { try { m.play().catch(() => {}); } catch (_) {} });
    }
    if (reasonText) setStatus(reasonText);
  }

  function applyMuteState(muted) {
    isMuted = muted;
    const emu = getEmulatorInstance();
    try {
      if (emu && typeof emu.setVolume === 'function') {
        if (muted) {
          savedVolume = typeof emu.getVolume === 'function' ? emu.getVolume() : savedVolume;
          emu.setVolume(0);
        } else {
          emu.setVolume(savedVolume > 0 ? savedVolume : 1);
        }
      } else if (emu && emu.gameManager && typeof emu.gameManager.setVolume === 'function') {
        emu.gameManager.setVolume(0, muted ? 0 : 1);
      }
    } catch (_) {}
    host.querySelectorAll('audio, video').forEach(m => { m.muted = muted; });
    if (muteBtn) {
      muteBtn.textContent = muted ? 'Réactiver le son' : 'Couper le son';
      muteBtn.setAttribute('aria-pressed', String(muted));
    }
    setStatus(muted ? 'Son coupé.' : 'Son activé.');
  }

  function start() {
    if (started || loading) return;
    const rom = frame.dataset.rom;
    const core = frame.dataset.core;
    const title = frame.dataset.title || 'Jeu rétro';
    if (!rom) {
      showMessage('ROM introuvable', 'Aucun fichier ROM n’est associé à ce jeu.');
      setStatus('ROM non configurée.');
      return;
    }
    if (!core) {
      showMessage('Plateforme non prise en charge', 'Aucun cœur d’émulation n’est configuré pour cette plateforme.');
      setStatus('Cœur indisponible.');
      return;
    }
    loading = true;
    setStatus('Chargement du moteur d’émulation…');
    showMessage('Chargement de l’émulateur…', 'Le premier lancement peut prendre un peu de temps.');

    window.EJS_player = '#emulatorPlayer';
    window.EJS_core = core;
    window.EJS_gameUrl = rom;
    window.EJS_gameName = title;
    window.EJS_pathtodata = DATA_PATH;
    window.EJS_startOnLoaded = true;
    window.EJS_color = '#ffeb00';
    window.EJS_backgroundColor = '#171717';
    window.EJS_language = 'fr-FR';
    window.EJS_onGameStart = () => {
      applyMuteState(isMuted);
      updateFocusUI(true);
    };

    host.innerHTML = '<div id="emulatorPlayer"></div>';

    const script = document.createElement('script');
    script.src = `${DATA_PATH}loader.js`;
    script.async = true;
    script.onload = () => {
      loading = false;
      started = true;
      updateFocusUI(true);
      applyMuteState(isMuted);
      setStatus(`Moteur ${core} chargé. Bon jeu !`);
    };
    script.onerror = () => {
      loading = false;
      failed = true;
      showMessage('Impossible de charger EmulatorJS', 'Vérifie ta connexion Internet ou l’accès au CDN EmulatorJS.');
      setStatus('Échec du chargement.');
    };
    document.body.appendChild(script);
  }

  window.addEventListener('keydown', event => {
    const playPanel = document.querySelector('[data-panel="play"]');
    const isPlayOpen = playPanel && !playPanel.hidden && playPanel.classList.contains('is-active');
    if (!isPlayOpen || !isGameFocused) return;
    const target = event.target;
    if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
    const blockedKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', ' ', 'PageUp', 'PageDown', 'Home', 'End'];
    if (blockedKeys.includes(event.key) || blockedKeys.includes(event.code)) {
      event.preventDefault();
    }
  }, { passive: false });

  frame.addEventListener('pointerdown', () => {
    updateFocusUI(true);
    if (started && !document.hidden) resumeEmulator();
  });

  document.addEventListener('pointerdown', event => {
    if (!frame.contains(event.target)) updateFocusUI(false);
  });

  window.addEventListener('nintage:emulator-tab-open', () => {
    start();
    updateFocusUI(true);
    if (started && !document.hidden) resumeEmulator('Jeu repris.');
  });

  window.addEventListener('nintage:emulator-tab-leave', () => {
    updateFocusUI(false);
    pauseEmulator('Jeu mis en pause (onglet secondaire ouvert). Le jeu n’a pas été coupé.');
  });

  window.addEventListener('blur', () => {
    updateFocusUI(false);
    pauseEmulator('Jeu mis en pause (fenêtre inactive).');
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      updateFocusUI(false);
      pauseEmulator('Jeu mis en pause (onglet masqué).');
    } else {
      const playPanel = document.querySelector('[data-panel="play"]');
      const isPlayOpen = playPanel && !playPanel.hidden && playPanel.classList.contains('is-active');
      if (isPlayOpen && started) {
        updateFocusUI(true);
        resumeEmulator('Fenêtre active : jeu repris.');
      }
    }
  });

  document.addEventListener('fullscreenchange', () => updateFocusUI(isGameFocused));
  document.addEventListener('webkitfullscreenchange', () => updateFocusUI(isGameFocused));

  muteBtn?.addEventListener('click', () => applyMuteState(!isMuted));

  fullscreenBtn?.addEventListener('click', async () => {
    try {
      updateFocusUI(true);
      if (document.fullscreenElement) await document.exitFullscreen();
      else await frame.requestFullscreen();
    } catch (_) {
      setStatus('Le navigateur a refusé le plein écran.');
    }
  });

  window.addEventListener('pageshow', () => {
    if (failed) setStatus('Échec du chargement. Recharge la page pour réessayer.');
  });
})();
