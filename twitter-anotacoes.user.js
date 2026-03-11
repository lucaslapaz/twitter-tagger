// ==UserScript==
// @name         Twitter — Anotações de Usuários
// @namespace    http://tampermonkey.net/
// @version      4.0.0
// @description  Anotações pessoais em usuários do Twitter/X com título visível, tooltip flutuante, exportação e importação de dados.
// @author       LucasLapaz
// @match        https://twitter.com/*
// @match        https://x.com/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addStyle
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  // ─── SELETORES ── Atualize aqui se o Twitter mudar os data-testid ───────────
  //
  // Se alguma funcionalidade parar de funcionar após uma atualização do Twitter,
  // inspecione o elemento com as ferramentas do navegador (F12) e atualize o
  // seletor correspondente abaixo.

  const SEL = {
    // Bloco de nome+@handle dentro de tweets e respostas (contém <a> links)
    tweetUserName:   '[data-testid="User-Name"]',

    // Bloco de nome+@handle na página de perfil (contém apenas <span>, sem <a>)
    profileUserName: '[data-testid="UserName"]',

    // Linha de sugestão de usuário (ex: "Quem seguir")
    userCell:        '[data-testid="UserCell"]',

    // Hover card que aparece ao passar o mouse sobre um nome
    hoverCard:       '[data-testid="HoverCard"]',

    // Link "Home" na barra de navegação lateral (usado como âncora para inserir o botão)
    navHomeLink:     '[data-testid="AppTabBar_Home_Link"]',
  };

  // ─── STORAGE ────────────────────────────────────────────────────────────────

  function getAll() {
    const raw = GM_getValue('anotacoes', '{}');
    try { return JSON.parse(raw); } catch { return {}; }
  }

  function saveAll(data) {
    GM_setValue('anotacoes', JSON.stringify(data));
  }

  function getNote(username) {
    return getAll()[username.toLowerCase()] || null;
  }

  function setNote(username, title, text, color) {
    const data = getAll();
    data[username.toLowerCase()] = {
      title: title || '',
      text:  text  || '',
      color: color || '#1d9bf0',
      updatedAt: new Date().toISOString()
    };
    saveAll(data);
  }

  function removeNote(username) {
    const data = getAll();
    delete data[username.toLowerCase()];
    saveAll(data);
  }

  // ─── REFRESH GLOBAL ──────────────────────────────────────────────────────────

  function refreshAllWidgets(username) {
    document.querySelectorAll(`[data-xt-widget="${username.toLowerCase()}"]`).forEach(el => {
      el.replaceWith(buildElement(username));
    });
  }

  // ─── DETECTA TEMA (claro/escuro) DO TWITTER ──────────────────────────────────

  function isDark() {
    const bg = getComputedStyle(document.body).backgroundColor;
    const m  = bg.match(/\d+/g);
    if (!m) return true;
    const [r, g, b] = m.map(Number);
    return (r + g + b) / 3 < 128;
  }

  function tv(dark, light) { return isDark() ? dark : light; }

  // ─── ESTILOS ─────────────────────────────────────────────────────────────────

  GM_addStyle(`
    /* ── Badge (título visível ao lado do nome — inalterado) ── */
    .xt-badge {
      display: inline-flex; align-items: center; gap: 5px;
      padding: 2px 8px 2px 5px; border-radius: 20px; border: none;
      cursor: pointer; font-size: 11px; font-weight: 600; line-height: 1.4;
      margin-left: 6px; vertical-align: middle; flex-shrink: 0;
      transition: filter .15s, transform .15s;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      max-width: 160px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      color: #fff; background: var(--xt-color, #1d9bf0);
      box-shadow: 0 1px 4px rgba(0,0,0,.25);
    }
    .xt-badge:hover { filter: brightness(1.12); transform: scale(1.04); }
    .xt-badge-dot {
      width: 6px; height: 6px; border-radius: 50%;
      background: rgba(255,255,255,.6); flex-shrink: 0;
    }

    /* ── Botão + ── */
    .xt-btn-add {
      display: inline-flex; align-items: center; justify-content: center;
      width: 18px; height: 18px; border-radius: 50%; border: none;
      cursor: pointer; font-size: 14px; font-weight: bold; line-height: 1;
      margin-left: 5px; vertical-align: middle; flex-shrink: 0;
      transition: transform .15s, background .15s;
      background: rgba(29,155,240,.15); color: #1d9bf0;
    }
    .xt-btn-add:hover { transform: scale(1.2); background: rgba(29,155,240,.3); }

    /* ── Tooltip flutuante ── */
    .xt-tooltip {
      position: fixed; z-index: 2147483647;
      max-width: 300px; min-width: 220px;
      border-radius: 16px;
      padding: 14px 16px;
      pointer-events: none; opacity: 0;
      transform: translateY(6px) scale(.97);
      transition: opacity .16s, transform .16s;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }
    .xt-tooltip.xt-dark  { background: #000; border: 1px solid #2f3336; box-shadow: 0 8px 32px rgba(255,255,255,.06); }
    .xt-tooltip.xt-light { background: #fff; border: 1px solid #cfd9de; box-shadow: 0 8px 32px rgba(0,0,0,.12); }
    .xt-tooltip.visible  { opacity: 1; transform: translateY(0) scale(1); pointer-events: auto; }

    .xt-tooltip-header { display: flex; align-items: center; gap: 8px; }
    .xt-tooltip-bar { width: 3px; height: 34px; border-radius: 3px; flex-shrink: 0; }
    .xt-tooltip-meta { display: flex; flex-direction: column; gap: 1px; }
    .xt-dark  .xt-tooltip-title { font-size: 14px; font-weight: 700; color: #e7e9ea; }
    .xt-light .xt-tooltip-title { font-size: 14px; font-weight: 700; color: #0f1419; }
    .xt-dark  .xt-tooltip-user  { font-size: 12px; color: #71767b; }
    .xt-light .xt-tooltip-user  { font-size: 12px; color: #536471; }
    .xt-dark  .xt-tooltip-divider { height: 1px; background: #2f3336; margin: 10px 0; }
    .xt-light .xt-tooltip-divider { height: 1px; background: #eff3f4; margin: 10px 0; }
    .xt-dark  .xt-tooltip-text { font-size: 13px; color: #d0d7de; line-height: 1.5; word-break: break-word; }
    .xt-light .xt-tooltip-text { font-size: 13px; color: #2c3e50; line-height: 1.5; word-break: break-word; }

    /* ── Overlay base ── */
    .xt-overlay {
      position: fixed; inset: 0; z-index: 2147483646;
      display: flex; align-items: center; justify-content: center;
      backdrop-filter: blur(0px);
      animation: xt-fade-in .18s ease;
    }
    .xt-dark-overlay  { background: rgba(91,112,131,.4); }
    .xt-light-overlay { background: rgba(0,0,0,.4); }
    @keyframes xt-fade-in  { from { opacity: 0; } to { opacity: 1; } }
    @keyframes xt-slide-up { from { transform: translateY(14px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }

    /* ── Modal de edição ── */
    .xt-modal {
      border-radius: 16px; padding: 20px;
      width: 400px; max-width: 94vw;
      animation: xt-slide-up .2s ease;
    }
    .xt-dark-modal  { background: #000; border: 1px solid #2f3336; box-shadow: 0 8px 40px rgba(255,255,255,.06); }
    .xt-light-modal { background: #fff; border: 1px solid #cfd9de; box-shadow: 0 8px 40px rgba(0,0,0,.15); }

    .xt-modal-title {
      font-size: 20px; font-weight: 700; margin: 0 0 2px 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }
    .xt-dark-modal  .xt-modal-title { color: #e7e9ea; }
    .xt-light-modal .xt-modal-title { color: #0f1419; }

    .xt-modal-sub {
      font-size: 13px; margin-bottom: 20px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }
    .xt-dark-modal  .xt-modal-sub { color: #71767b; }
    .xt-light-modal .xt-modal-sub { color: #536471; }

    .xt-modal-label {
      display: block; font-size: 12px; font-weight: 600;
      letter-spacing: .03em; margin-bottom: 6px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }
    .xt-dark-modal  .xt-modal-label { color: #71767b; }
    .xt-light-modal .xt-modal-label { color: #536471; }

    .xt-modal input[type="text"],
    .xt-modal textarea {
      width: 100%; border-radius: 8px;
      padding: 10px 12px; font-size: 14px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      outline: none; transition: border-color .15s; box-sizing: border-box;
    }
    .xt-dark-modal input[type="text"],
    .xt-dark-modal textarea {
      background: #16181c; border: 1px solid #2f3336; color: #e7e9ea;
    }
    .xt-light-modal input[type="text"],
    .xt-light-modal textarea {
      background: #f7f9f9; border: 1px solid #cfd9de; color: #0f1419;
    }
    .xt-modal input[type="text"]:focus,
    .xt-modal textarea:focus { border-color: #1d9bf0 !important; }
    .xt-modal input[type="text"] { margin-bottom: 16px; }
    .xt-modal textarea { resize: vertical; min-height: 80px; }

    .xt-modal-hint {
      font-size: 11px; margin: 5px 0 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }
    .xt-dark-modal  .xt-modal-hint { color: #2f3336; }
    .xt-light-modal .xt-modal-hint { color: #cfd9de; }

    .xt-modal-colors { display: flex; gap: 8px; margin: 16px 0 0; align-items: center; }
    .xt-modal-colors-label {
      font-size: 12px; font-weight: 600;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }
    .xt-dark-modal  .xt-modal-colors-label { color: #71767b; }
    .xt-light-modal .xt-modal-colors-label { color: #536471; }

    .xt-color-dot {
      width: 20px; height: 20px; border-radius: 50%; cursor: pointer;
      border: none; transition: transform .12s, box-shadow .12s;
    }
    .xt-color-dot:hover { transform: scale(1.2); }
    .xt-color-dot.selected { transform: scale(1.2); }
    .xt-dark-modal  .xt-color-dot.selected { box-shadow: 0 0 0 2px #fff; }
    .xt-light-modal .xt-color-dot.selected { box-shadow: 0 0 0 2px #0f1419; }

    /* Botões do modal */
    .xt-modal-btns { display: flex; gap: 8px; margin-top: 20px; }
    .xt-modal-btns button {
      flex: 1; padding: 9px 16px; border-radius: 9999px; border: none;
      font-size: 14px; font-weight: 700; cursor: pointer;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      transition: background .15s;
    }
    .xt-mb-save   { background: #e7e9ea; color: #0f1419; }
    .xt-mb-save:hover   { background: #d7d9da; }
    .xt-mb-cancel {  }
    .xt-dark-modal  .xt-mb-cancel { background: transparent; color: #e7e9ea; border: 1px solid #2f3336; }
    .xt-dark-modal  .xt-mb-cancel:hover { background: rgba(239,243,244,.1); }
    .xt-light-modal .xt-mb-cancel { background: transparent; color: #0f1419; border: 1px solid #cfd9de; }
    .xt-light-modal .xt-mb-cancel:hover { background: rgba(15,20,25,.06); }
    .xt-mb-remove { background: transparent; color: #f4212e; }
    .xt-dark-modal  .xt-mb-remove { border: 1px solid rgba(244,33,46,.4); }
    .xt-dark-modal  .xt-mb-remove:hover { background: rgba(244,33,46,.1); }
    .xt-light-modal .xt-mb-remove { border: 1px solid rgba(244,33,46,.3); }
    .xt-light-modal .xt-mb-remove:hover { background: rgba(244,33,46,.08); }

    /* ── Painel de gerenciamento ── */
    .xt-panel {
      border-radius: 16px; width: 500px; max-width: 96vw; max-height: 85vh;
      display: flex; flex-direction: column; overflow: hidden;
      animation: xt-slide-up .22s ease;
    }
    .xt-dark-panel  { background: #000; border: 1px solid #2f3336; box-shadow: 0 8px 40px rgba(255,255,255,.06); }
    .xt-light-panel { background: #fff; border: 1px solid #cfd9de; box-shadow: 0 8px 40px rgba(0,0,0,.15); }

    .xt-panel-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 16px 20px; flex-shrink: 0;
    }
    .xt-dark-panel  .xt-panel-header { border-bottom: 1px solid #2f3336; }
    .xt-light-panel .xt-panel-header { border-bottom: 1px solid #eff3f4; }

    .xt-panel-header-left { display: flex; align-items: center; gap: 12px; }
    .xt-panel-header-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }

    .xt-pa-export, .xt-pa-import {
      display: flex; align-items: center; gap: 4px;
      padding: 6px 12px; border-radius: 9999px; border: none;
      font-size: 13px; font-weight: 700; cursor: pointer;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      transition: background .15s; white-space: nowrap;
    }
    .xt-dark-panel  .xt-pa-export,
    .xt-dark-panel  .xt-pa-import  { background: transparent; color: #e7e9ea; border: 1px solid #2f3336; }
    .xt-dark-panel  .xt-pa-export:hover,
    .xt-dark-panel  .xt-pa-import:hover { background: rgba(239,243,244,.1); }
    .xt-light-panel .xt-pa-export,
    .xt-light-panel .xt-pa-import  { background: transparent; color: #0f1419; border: 1px solid #cfd9de; }
    .xt-light-panel .xt-pa-export:hover,
    .xt-light-panel .xt-pa-import:hover { background: rgba(15,20,25,.06); }
    .xt-panel-close-btn {
      width: 34px; height: 34px; border-radius: 50%; border: none;
      display: flex; align-items: center; justify-content: center;
      cursor: pointer; font-size: 18px; transition: background .15s;
    }
    .xt-dark-panel  .xt-panel-close-btn { background: transparent; color: #e7e9ea; }
    .xt-dark-panel  .xt-panel-close-btn:hover { background: rgba(239,243,244,.1); }
    .xt-light-panel .xt-panel-close-btn { background: transparent; color: #0f1419; }
    .xt-light-panel .xt-panel-close-btn:hover { background: rgba(15,20,25,.06); }

    .xt-panel-h2 {
      font-size: 20px; font-weight: 700; margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }
    .xt-dark-panel  .xt-panel-h2 { color: #e7e9ea; }
    .xt-light-panel .xt-panel-h2 { color: #0f1419; }

    .xt-panel-count {
      font-size: 13px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }
    .xt-dark-panel  .xt-panel-count { color: #71767b; }
    .xt-light-panel .xt-panel-count { color: #536471; }

    /* ── Campo de busca no painel ── */
    .xt-panel-search-wrap {
      padding: 10px 16px; flex-shrink: 0;
    }
    .xt-dark-panel  .xt-panel-search-wrap { border-bottom: 1px solid #2f3336; }
    .xt-light-panel .xt-panel-search-wrap { border-bottom: 1px solid #eff3f4; }
    .xt-panel-search {
      width: 100%; border-radius: 9999px;
      padding: 9px 16px; font-size: 15px; box-sizing: border-box;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      outline: none; transition: border-color .15s;
    }
    .xt-dark-panel  .xt-panel-search {
      background: #16181c; border: 1px solid #2f3336; color: #e7e9ea;
    }
    .xt-dark-panel  .xt-panel-search::placeholder { color: #536471; }
    .xt-dark-panel  .xt-panel-search:focus { border-color: #1d9bf0; background: #000; }
    .xt-light-panel .xt-panel-search {
      background: #eff3f4; border: 1px solid transparent; color: #0f1419;
    }
    .xt-light-panel .xt-panel-search::placeholder { color: #8899a6; }
    .xt-light-panel .xt-panel-search:focus { border-color: #1d9bf0; background: #fff; }

    .xt-panel-list { overflow-y: auto; flex: 1; padding: 8px 0; }
    .xt-panel-empty {
      text-align: center; padding: 48px 20px;
      font-size: 14px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }
    .xt-dark-panel  .xt-panel-empty { color: #71767b; }
    .xt-light-panel .xt-panel-empty { color: #536471; }

    .xt-panel-item {
      display: flex; align-items: center; gap: 12px;
      padding: 12px 20px; cursor: default;
      transition: background .15s;
    }
    .xt-dark-panel  .xt-panel-item:hover { background: rgba(239,243,244,.03); }
    .xt-light-panel .xt-panel-item:hover { background: rgba(0,0,0,.03); }

    .xt-pi-bar { width: 3px; height: 40px; border-radius: 3px; flex-shrink: 0; }
    .xt-pi-info { flex: 1; min-width: 0; }
    .xt-pi-title {
      font-size: 15px; font-weight: 700;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }
    .xt-dark-panel  .xt-pi-title { color: #e7e9ea; }
    .xt-light-panel .xt-pi-title { color: #0f1419; }

    .xt-pi-user {
      font-size: 13px; margin-top: 1px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }
    .xt-dark-panel  .xt-pi-user { color: #71767b; }
    .xt-light-panel .xt-pi-user { color: #536471; }

    .xt-pi-text {
      font-size: 13px; margin-top: 3px;
      overflow: hidden; display: -webkit-box;
      -webkit-line-clamp: 2; -webkit-box-orient: vertical;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }
    .xt-dark-panel  .xt-pi-text { color: #8b98a5; }
    .xt-light-panel .xt-pi-text { color: #536471; }

    .xt-pi-btns { display: flex; gap: 6px; flex-shrink: 0; }
    .xt-pi-btns button {
      padding: 5px 12px; border-radius: 9999px; border: none;
      font-size: 13px; font-weight: 700; cursor: pointer;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      transition: background .15s;
    }
    .xt-dark-panel  .xt-pie-edit { background: transparent; color: #e7e9ea; border: 1px solid #2f3336; }
    .xt-dark-panel  .xt-pie-edit:hover { background: rgba(239,243,244,.1); }
    .xt-light-panel .xt-pie-edit { background: transparent; color: #0f1419; border: 1px solid #cfd9de; }
    .xt-light-panel .xt-pie-edit:hover { background: rgba(15,20,25,.06); }
    .xt-pie-del { background: transparent; color: #f4212e; }
    .xt-dark-panel  .xt-pie-del { border: 1px solid rgba(244,33,46,.4); }
    .xt-dark-panel  .xt-pie-del:hover { background: rgba(244,33,46,.1); }
    .xt-light-panel .xt-pie-del { border: 1px solid rgba(244,33,46,.3); }
    .xt-light-panel .xt-pie-del:hover { background: rgba(244,33,46,.08); }

    /* ── Item na nav lateral — segue estrutura e estilo nativos do Twitter ── */
    .xt-nav-btn {
      display: flex; align-items: center; gap: 20px;
      padding: 12px; border-radius: 9999px; border: none;
      background: transparent; cursor: pointer; width: 100%;
      text-align: left; transition: background .2s;
      color: inherit;
    }
    .xt-nav-btn:hover { background: rgba(239,243,244,.1); }
    .xt-light-nav .xt-nav-btn:hover { background: rgba(15,20,25,.07); }

    /* Ícone SVG — mesmo tamanho e cor dos ícones nativos */
    .xt-nav-svg {
      width: 26px; height: 26px; flex-shrink: 0;
    }
    .xt-dark-nav  .xt-nav-svg { color: #e7e9ea; }
    .xt-light-nav .xt-nav-svg { color: #0f1419; }

    /* Label — mesma fonte, peso e tamanho dos itens nativos */
    .xt-nav-label {
      font-size: 20px; font-weight: 400; white-space: nowrap;
      font-family: TwitterChirp, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }
    .xt-dark-nav  .xt-nav-label { color: #e7e9ea; }
    .xt-light-nav .xt-nav-label { color: #0f1419; }

    /* Esconde o label quando a sidebar encolhe (mesma breakpoint do Twitter) */
    @media (max-width: 1279px) { .xt-nav-label { display: none; } }
    @media (min-width: 1280px) { .xt-nav-label { display: inline; } }
  `);

  // ─── HELPERS DE CLASSE ────────────────────────────────────────────────────────

  function themeClass(prefix) {
    return isDark() ? `${prefix}-dark` : `${prefix}-light`;
  }

  // ─── TOOLTIP ─────────────────────────────────────────────────────────────────

  const tooltip = document.createElement('div');
  tooltip.className = 'xt-tooltip';
  document.documentElement.appendChild(tooltip);

  let ttTimeout = null;

  function showTooltip(anchor, username) {
    clearTimeout(ttTimeout);
    const note = getNote(username);
    if (!note) return;

    // Ajusta tema
    tooltip.classList.remove('xt-dark', 'xt-light');
    tooltip.classList.add(isDark() ? 'xt-dark' : 'xt-light');

    tooltip.innerHTML = `
      <div class="xt-tooltip-header">
        <div class="xt-tooltip-bar" style="background:${note.color}"></div>
        <div class="xt-tooltip-meta">
          <div class="xt-tooltip-title">${escapeHtml(note.title || '(sem título)')}</div>
          <div class="xt-tooltip-user">@${username}</div>
        </div>
      </div>
      ${note.text ? `<div class="xt-tooltip-divider"></div><div class="xt-tooltip-text">${escapeHtml(note.text).replace(/\n/g, '<br>')}</div>` : ''}
    `;

    tooltip.style.left = '0px'; tooltip.style.top = '0px';
    tooltip.classList.add('visible');

    const r = anchor.getBoundingClientRect();
    const tw = tooltip.offsetWidth, th = tooltip.offsetHeight;
    const vw = window.innerWidth,   vh = window.innerHeight;
    let left = r.left + r.width / 2 - tw / 2;
    let top  = r.bottom + 8;
    if (left + tw > vw - 8) left = vw - tw - 8;
    if (left < 8) left = 8;
    if (top + th > vh - 8) top = r.top - th - 8;
    tooltip.style.left = left + 'px'; tooltip.style.top = top + 'px';
  }

  function hideTooltip(delay = 0) {
    clearTimeout(ttTimeout);
    ttTimeout = setTimeout(() => tooltip.classList.remove('visible'), delay);
  }

  tooltip.addEventListener('mouseenter', () => clearTimeout(ttTimeout));
  tooltip.addEventListener('mouseleave', () => hideTooltip(150));

  // ─── MODAL DE EDIÇÃO ─────────────────────────────────────────────────────────

  const COLORS = ['#1d9bf0','#f59e0b','#ef4444','#10b981','#8b5cf6','#ec4899','#71767b'];

  function openModal(username, onSave) {
    const existing = getNote(username);
    let selectedColor = existing?.color || COLORS[0];
    const dark = isDark();
    const mc   = dark ? 'xt-dark-modal'   : 'xt-light-modal';
    const oc   = dark ? 'xt-dark-overlay' : 'xt-light-overlay';

    const overlay = document.createElement('div');
    overlay.className = `xt-overlay ${oc}`;
    overlay.innerHTML = `
      <div class="xt-modal ${mc}">
        <p class="xt-modal-title">${existing ? 'Editar' : 'Adicionar'} anotação</p>
        <p class="xt-modal-sub">@${username}</p>

        <label class="xt-modal-label">Título <span style="font-weight:400;text-transform:none">(visível ao lado do nome)</span></label>
        <input type="text" class="xt-input-title" maxlength="40"
          placeholder="ex: Bot, Troll, Jornalista..."
          value="${existing ? escapeHtml(existing.title || '') : ''}">

        <label class="xt-modal-label">Anotação <span style="font-weight:400;text-transform:none">(aparece ao passar o mouse)</span></label>
        <textarea class="xt-input-text"
          placeholder="Descreva o contexto, o que essa pessoa fez...">${existing ? escapeHtml(existing.text || '') : ''}</textarea>
        <p class="xt-modal-hint">Ao menos um dos campos é obrigatório.</p>

        <div class="xt-modal-colors">
          <span class="xt-modal-colors-label">Cor:</span>
          ${COLORS.map(c => `<div class="xt-color-dot ${c === selectedColor ? 'selected' : ''}" data-c="${c}" style="background:${c}"></div>`).join('')}
        </div>
        <div class="xt-modal-btns">
          ${existing ? `<button class="xt-mb-remove">Remover</button>` : ''}
          <button class="xt-mb-cancel">Cancelar</button>
          <button class="xt-mb-save">Salvar</button>
        </div>
      </div>
    `;

    document.documentElement.appendChild(overlay);
    const titleInput = overlay.querySelector('.xt-input-title');
    const textArea   = overlay.querySelector('.xt-input-text');
    titleInput.focus();

    overlay.querySelectorAll('.xt-color-dot').forEach(dot =>
      dot.addEventListener('click', () => {
        overlay.querySelectorAll('.xt-color-dot').forEach(d => d.classList.remove('selected'));
        dot.classList.add('selected');
        selectedColor = dot.dataset.c;
      })
    );

    overlay.querySelector('.xt-mb-cancel').onclick = () => overlay.remove();
    overlay.querySelector('.xt-mb-save').onclick = () => {
      const title = titleInput.value.trim();
      const text  = textArea.value.trim();
      if (!title && !text) {
        titleInput.style.borderColor = '#f4212e';
        textArea.style.borderColor   = '#f4212e';
        titleInput.focus(); return;
      }
      setNote(username, title, text, selectedColor);
      overlay.remove();
      if (onSave) onSave();
    };
    const removeBtn = overlay.querySelector('.xt-mb-remove');
    if (removeBtn) removeBtn.onclick = () => {
      overlay.remove();
      removeNote(username);
      refreshAllWidgets(username);
    };
    overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove(); });
    overlay.addEventListener('keydown', e => { if (e.key === 'Escape') overlay.remove(); });
  }

  // ─── PAINEL DE GERENCIAMENTO ──────────────────────────────────────────────────

  function openPanel() {
    const dark = isDark();
    const pc   = dark ? 'xt-dark-panel' : 'xt-light-panel';
    const oc   = dark ? 'xt-dark-overlay' : 'xt-light-overlay';

    const overlay = document.createElement('div');
    overlay.className = `xt-overlay ${oc}`;

    // Renderiza a estrutura fixa uma única vez
    overlay.innerHTML = `
      <div class="xt-panel ${pc}">
        <div class="xt-panel-header">
          <div class="xt-panel-header-left">
            <button class="xt-panel-close-btn">✕</button>
            <h2 class="xt-panel-h2">Anotações</h2>
          </div>
          <div class="xt-panel-header-right">
            <span class="xt-panel-count"></span>
            <button class="xt-pa-export">⬇ Exportar</button>
            <button class="xt-pa-import">⬆ Importar</button>
          </div>
        </div>
        <div class="xt-panel-search-wrap">
          <input type="text" class="xt-panel-search" placeholder="Buscar por @usuário, título ou anotação...">
        </div>
        <div class="xt-panel-list"></div>
      </div>
    `;

    const countEl  = overlay.querySelector('.xt-panel-count');
    const searchEl = overlay.querySelector('.xt-panel-search');
    const listEl   = overlay.querySelector('.xt-panel-list');

    // Renderiza apenas a lista (chamado no load e após edições/remoções)
    const renderList = (query = '') => {
      const q       = query.toLowerCase().trim();
      const data    = getAll();
      const entries = Object.entries(data)
        .sort((a, b) => (b[1].updatedAt||'').localeCompare(a[1].updatedAt||''))
        .filter(([u, note]) =>
          !q ||
          u.includes(q) ||
          (note.title || '').toLowerCase().includes(q) ||
          (note.text  || '').toLowerCase().includes(q)
        );

      const total    = Object.keys(data).length;
      const filtered = entries.length;
      countEl.textContent = q
        ? `${filtered} de ${total}`
        : `${total} usuário${total !== 1 ? 's' : ''}`;

      if (total === 0) {
        listEl.innerHTML = `<div class="xt-panel-empty">Nenhuma anotação ainda.<br>Clique no <strong>+</strong> ao lado de qualquer usuário para começar.</div>`;
        return;
      }
      if (filtered === 0) {
        listEl.innerHTML = `<div class="xt-panel-empty">Nenhum resultado para "<strong>${escapeHtml(q)}</strong>".</div>`;
        return;
      }

      listEl.innerHTML = entries.map(([u, note]) => `
        <div class="xt-panel-item">
          <div class="xt-pi-bar" style="background:${note.color}"></div>
          <div class="xt-pi-info">
            <div class="xt-pi-title">${escapeHtml(note.title || '(sem título)')}</div>
            <div class="xt-pi-user">@${u}</div>
            ${note.text ? `<div class="xt-pi-text">${escapeHtml(note.text)}</div>` : ''}
          </div>
          <div class="xt-pi-btns">
            <button class="xt-pie-edit" data-u="${u}">Editar</button>
            <button class="xt-pie-del"  data-u="${u}">Remover</button>
          </div>
        </div>`).join('');

      listEl.querySelectorAll('.xt-pie-edit').forEach(btn => {
        btn.onclick = e => {
          e.stopPropagation();
          const u = btn.dataset.u;
          overlay.remove();
          openModal(u, () => { refreshAllWidgets(u); openPanel(); });
        };
      });
      listEl.querySelectorAll('.xt-pie-del').forEach(btn => {
        btn.onclick = e => {
          e.stopPropagation();
          removeNote(btn.dataset.u);
          refreshAllWidgets(btn.dataset.u);
          renderList(searchEl.value);
        };
      });
    };

    // Filtro em tempo real
    searchEl.addEventListener('input', () => renderList(searchEl.value));

    overlay.querySelector('.xt-panel-close-btn').onclick = () => overlay.remove();

    overlay.querySelector('.xt-pa-export').onclick = () => {
      const json = JSON.stringify(getAll(), null, 2);
      const a = Object.assign(document.createElement('a'), {
        href: URL.createObjectURL(new Blob([json], { type: 'application/json' })),
        download: `twitter-anotacoes-${new Date().toISOString().slice(0,10)}.json`
      });
      a.click(); URL.revokeObjectURL(a.href);
    };

    overlay.querySelector('.xt-pa-import').onclick = () => {
      const input = document.createElement('input');
      input.type = 'file'; input.accept = '.json,application/json';
      input.onchange = e => {
        const file = e.target.files[0]; if (!file) return;
        const reader = new FileReader();
        reader.onload = ev => {
          try {
            const imported = JSON.parse(ev.target.result);
            if (typeof imported !== 'object' || Array.isArray(imported)) throw new Error();
            saveAll({ ...getAll(), ...imported });
            Object.keys(imported).forEach(u => refreshAllWidgets(u));
            renderList(searchEl.value);
            showNotification(`✅ ${Object.keys(imported).length} anotações importadas!`);
          } catch { showNotification('❌ Arquivo JSON inválido.', true); }
        };
        reader.readAsText(file);
      };
      input.click();
    };

    overlay.onclick = e => { if (e.target === overlay) overlay.remove(); };
    overlay.onkeydown = e => { if (e.key === 'Escape') overlay.remove(); };

    renderList();
    document.documentElement.appendChild(overlay);
    searchEl.focus();
  }

  // ─── BOTÃO NA NAV LATERAL ────────────────────────────────────────────────────

  let navInjected = false;

  function injectNavButton() {
    if (navInjected) return;
    const homeLink = document.querySelector(SEL.navHomeLink);
    if (!homeLink) return;

    const homeItem = homeLink.closest('li') || homeLink.parentElement;
    if (!homeItem) return;

    navInjected = true;

    const dark = isDark();
    const li   = document.createElement('li');
    li.style.listStyle = 'none';
    li.className = dark ? 'xt-dark-nav' : 'xt-light-nav';

    const btn = document.createElement('button');
    btn.className = 'xt-nav-btn';
    // SVG de etiqueta/tag — diretamente relacionado à funcionalidade de marcar usuários
    btn.innerHTML = `
      <svg class="xt-nav-svg" viewBox="0 0 24 24" aria-hidden="true">
        <g><path d="M21.7 13.35l-9.36 9.36a1.98 1.98 0 01-2.81 0L2.3 15.47a1.98 1.98 0 010-2.81l9.36-9.36A1.98 1.98 0 0113.07 2.7L20.3 3.7a1.98 1.98 0 011.7 1.7l1 7.24a1.98 1.98 0 01-.3 1.71zM17 8a2 2 0 100-4 2 2 0 000 4z" fill="currentColor"/></g>
      </svg>
      <span class="xt-nav-label">Anotações</span>
    `;
    btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openPanel(); });

    li.appendChild(btn);
    homeItem.parentElement?.insertBefore(li, homeItem.nextSibling);
  }

  const navObserver = new MutationObserver(() => { if (!navInjected) injectNavButton(); });
  navObserver.observe(document.body, { childList: true, subtree: true });
  injectNavButton();

  // ─── BADGE / BOTÃO ───────────────────────────────────────────────────────────

  function buildElement(username) {
    const note = getNote(username);
    const key  = username.toLowerCase();

    if (note) {
      const badge = document.createElement('button');
      badge.className = 'xt-badge';
      badge.style.setProperty('--xt-color', note.color);
      badge.dataset.xtWidget = key;
      badge.innerHTML = `<span class="xt-badge-dot"></span>${escapeHtml(note.title || '★')}`;
      badge.addEventListener('mouseenter', () => showTooltip(badge, username));
      badge.addEventListener('mouseleave', () => hideTooltip(200));
      badge.addEventListener('click', e => {
        e.preventDefault(); e.stopPropagation(); hideTooltip();
        openModal(username, () => refreshAllWidgets(username));
      });
      return badge;
    } else {
      const btn = document.createElement('button');
      btn.className = 'xt-btn-add';
      btn.title = 'Adicionar anotação para @' + username;
      btn.dataset.xtWidget = key;
      btn.textContent = '+';
      btn.addEventListener('click', e => {
        e.preventDefault(); e.stopPropagation();
        openModal(username, () => refreshAllWidgets(username));
      });
      return btn;
    }
  }

  // ─── INJEÇÃO NO DOM ───────────────────────────────────────────────────────────

  function extractUsername(anchor) {
    const href = anchor.getAttribute('href') || '';
    const m = href.match(/^\/([A-Za-z0-9_]{1,15})\/?$/);
    return m ? m[1] : null;
  }

  // Tweets / respostas
  function processUserNameBlock(block) {
    if (block.dataset.xtDone) return;
    let username = null;
    for (const a of block.querySelectorAll('a[href^="/"][role="link"]')) {
      const u = extractUsername(a);
      if (u && u.toLowerCase() !== 'i') { username = u; break; }
    }
    if (!username) return;
    block.dataset.xtDone = '1';
    block.appendChild(buildElement(username));
  }

  // Linhas de sugestão de usuário
  function processUserCell(cell) {
    if (cell.dataset.xtDone) return;
    let username = null;
    for (const a of cell.querySelectorAll('a[href^="/"][role="link"]')) {
      const u = extractUsername(a);
      if (u && u.toLowerCase() !== 'i') { username = u; break; }
    }
    if (!username) return;
    cell.dataset.xtDone = '1';
    const el = buildElement(username);
    const handleSpan = [...cell.querySelectorAll('span')].find(s => s.textContent.trim().startsWith('@'));
    if (handleSpan) handleSpan.insertAdjacentElement('afterend', el);
    else cell.appendChild(el);
  }

  // Página de perfil — cabeçalho (foto, bio, seguidores, etc.)
  // No perfil, o testid é "UserName" (sem hífen), diferente dos tweets ("User-Name").
  // Dentro do bloco NÃO há <a> links — o @handle é um <span> com texto "@handle".
  function processProfileNameBlock(block) {
    if (block.dataset.xtDone) return;

    // Busca span cujo texto seja exatamente "@handle"
    const handleSpan = [...block.querySelectorAll('span')].find(
      s => /^@[A-Za-z0-9_]{1,15}$/.test(s.textContent.trim())
    );
    if (!handleSpan) return;

    const username = handleSpan.textContent.trim().slice(1);
    if (!username) return;

    block.dataset.xtDone = '1';

    const el = buildElement(username);
    // Insere o badge na mesma linha do @handle, logo após o span
    handleSpan.insertAdjacentElement('afterend', el);
  }

  // Hover card — balão ao passar o mouse sobre um nome em qualquer lugar
  function processHoverCard(card) {
    if (card.dataset.xtDone) return;

    let username = null;

    // Tenta achar o @handle dentro do hover card
    const span = [...card.querySelectorAll('span')].find(s => /^@[A-Za-z0-9_]{1,15}$/.test(s.textContent.trim()));
    if (span) username = span.textContent.trim().slice(1);

    if (!username) {
      for (const a of card.querySelectorAll('a[href^="/"][role="link"]')) {
        const u = extractUsername(a);
        if (u && u.toLowerCase() !== 'i') { username = u; break; }
      }
    }

    if (!username) return;
    card.dataset.xtDone = '1';

    const el = buildElement(username);
    if (span) span.insertAdjacentElement('afterend', el);
    else card.appendChild(el);
  }

  function scanPage() {
    // Tweets e respostas: testid com hífen "User-Name"
    document.querySelectorAll(`${SEL.tweetUserName}:not([data-xt-done])`).forEach(processUserNameBlock);
    // Células de sugestão
    document.querySelectorAll(`${SEL.userCell}:not([data-xt-done])`).forEach(processUserCell);
    // Perfil: testid sem hífen "UserName" — NÃO está dentro de article
    document.querySelectorAll(`${SEL.profileUserName}:not([data-xt-done])`).forEach(block => {
      if (!block.closest('article')) processProfileNameBlock(block);
    });
    // Hover cards
    document.querySelectorAll(`${SEL.hoverCard}:not([data-xt-done])`).forEach(processHoverCard);
  }

  const observer = new MutationObserver(() => requestAnimationFrame(scanPage));
  observer.observe(document.body, { childList: true, subtree: true });
  scanPage();

  // ─── NOTIFICAÇÃO ─────────────────────────────────────────────────────────────

  function showNotification(msg, isError = false) {
    const dark = isDark();
    const n = document.createElement('div');
    Object.assign(n.style, {
      position: 'fixed', bottom: '24px', left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '2147483647',
      background: isError
        ? (dark ? '#450a0a' : '#fff0f0')
        : (dark ? '#052e16' : '#f0fff4'),
      color: isError ? '#f4212e' : '#00ba7c',
      border: `1px solid ${isError ? (dark ? '#7f1d1d' : '#fca5a5') : (dark ? '#14532d' : '#86efac')}`,
      borderRadius: '9999px', padding: '10px 20px',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      fontSize: '14px', fontWeight: '700',
      boxShadow: '0 4px 20px rgba(0,0,0,.3)',
      whiteSpace: 'nowrap', pointerEvents: 'none'
    });
    n.textContent = msg;
    document.documentElement.appendChild(n);
    setTimeout(() => n.remove(), 3500);
  }

  // ─── UTIL ─────────────────────────────────────────────────────────────────────

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function updateCount() {} // mantido por compatibilidade

})();