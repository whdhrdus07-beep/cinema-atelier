(function(){
'use strict';

/* ════════════════════════════════════════════════════════════
   🎬 시네마 아틀리에 — 앱 스크립트
   - 데이터: data/cinema-index.js (구조), data/deep/{pid}.js (레슨 본문, 지연 로드), data/curation.js
   - 저장: localStorage  cin.read.v1 · cin.notes.v1 · cin.prompts.v1 · cin.sim.v1 · cin.builder.v1
   ════════════════════════════════════════════════════════════ */
var INDEX = window.CINEMA_INDEX || { order: [], parts: {} };
var CUR = window.CINEMA_CURATION || {};
var PART_ORDER = INDEX.order || [];
var K_READ = 'cin.read.v1', K_NOTES = 'cin.notes.v1', K_PROMPTS = 'cin.prompts.v1', K_SIM = 'cin.sim.v1', K_BUILDER = 'cin.builder.v1';
var TOTAL = 0;
PART_ORDER.forEach(function(pid){ TOTAL += (INDEX.parts[pid].lessons || []).length; });

function $(id){ return document.getElementById(id); }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function pad2(n){ n = String(n); return n.length < 2 ? '0' + n : n; }
function ls(k, def){ try{ var v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); }catch(e){ return def; } }
function lset(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
function partOf(pid){ return INDEX.parts[pid]; }
function lkeyOf(l){ return String(l.key != null ? l.key : l.no); }
function lcodeOf(l){ return l.code ? l.code : ('L' + pad2(l.no)); }
function keyOf(pid, l){ return pid + ':' + lkeyOf(l); }

var readMap = ls(K_READ, {}) || {};
var notes = ls(K_NOTES, {}) || {};
var savedPrompts = ls(K_PROMPTS, []) || [];
var simStore = ls(K_SIM, {}) || {};

function countRead(pid){
  var p = partOf(pid), n = 0;
  (p.lessons || []).forEach(function(l){ if(readMap[keyOf(pid, l)]) n++; });
  return n;
}
function readTotal(){
  var n = 0; PART_ORDER.forEach(function(pid){ n += countRead(pid); });
  return n;
}
function noteCount(){ var n = 0; Object.keys(notes).forEach(function(k){ if(notes[k] && notes[k].t) n++; }); return n; }
function findLesson(pid, key){
  var p = partOf(pid); if(!p) return null;
  for(var i = 0; i < p.lessons.length; i++){ if(lkeyOf(p.lessons[i]) === String(key)) return { l: p.lessons[i], idx: i }; }
  return null;
}

/* ---------- 레슨 본문 지연 로드 ---------- */
var deepWaiters = {};
function loadDeep(pid, ok, fail){
  if(window.CINEMA_DEEP && window.CINEMA_DEEP[pid]){ ok(); return; }
  if(deepWaiters[pid]){ deepWaiters[pid].push({ok: ok, fail: fail}); return; }
  deepWaiters[pid] = [{ok: ok, fail: fail}];
  var s = document.createElement('script');
  s.src = 'data/deep/' + pid + '.js';
  s.async = true;
  s.onload = function(){
    var list = deepWaiters[pid] || []; delete deepWaiters[pid];
    list.forEach(function(w){ try{ w.ok(); }catch(e){ console.error(e); } });
  };
  s.onerror = function(){
    var list = deepWaiters[pid] || []; delete deepWaiters[pid];
    list.forEach(function(w){ if(w.fail) w.fail(); });
  };
  document.head.appendChild(s);
}

/* ════════════════ 탭 ════════════════ */
var TAB_NAMES = ['library', 'sim', 'builder', 'roadmap', 'my'];
function showTab(name){
  TAB_NAMES.forEach(function(t){
    var b = $('tab-' + t), p = $('panel-' + t);
    if(b){ b.classList.toggle('on', t === name); b.setAttribute('aria-selected', t === name ? 'true' : 'false'); }
    if(p){ p.hidden = (t !== name); }
  });
  if(name === 'my') renderMy();
  if(name === 'roadmap') renderRoadmap();
  if(name === 'builder'){ initBuilderOnce(); buildPrompt(); renderSavedPrompts(); }
  if(name === 'sim') simsInitOnce();
  try{ window.scrollTo(0, 0); }catch(e){}
}

/* ════════════════ 상단 통계 ════════════════ */
function updateTop(){
  var r = $('topRead'), n = $('topNotes');
  if(r) r.textContent = String(readTotal());
  if(n) n.textContent = String(noteCount());
}

/* ════════════════ 파트 도서관 ════════════════ */
var libState = { filter: 'all', q: '', part: null };

function renderPartGrid(){
  var grid = $('partGrid');
  if(!grid) return;
  var html = '';
  PART_ORDER.forEach(function(pid){
    var p = partOf(pid);
    if(libState.filter === 'core' && p.group !== 'core') return;
    if(libState.filter === 'special' && p.group !== 'special') return;
    var n = p.lessons.length, r = countRead(pid), pct = n ? Math.round(r / n * 100) : 0;
    html += '<button class="part-card" type="button" data-part="' + pid + '">'
      + '<div class="pc-top"><div class="pc-icon" aria-hidden="true">' + p.icon + '</div>'
      + '<div style="min-width:0"><div class="pc-no">PART ' + esc(p.no) + ' · ' + esc(String(p.slug || '').replace(/_/g, ' ')) + '</div>'
      + '<div class="pc-title">' + esc(p.title) + '</div><div class="pc-en">' + esc(p.titleEn) + '</div></div></div>'
      + '<div class="pc-short">' + esc(p.short) + '</div>'
      + '<div class="pc-meta"><span class="pc-badge' + (p.group === 'special' ? ' special' : '') + '">' + p.chapters.length + '장 · ' + n + '레슨</span>'
      + '<span class="bar"><i style="width:' + pct + '%"></i></span><span>' + r + '/' + n + '</span></div>'
      + '</button>';
  });
  grid.innerHTML = html;
  var cards = grid.querySelectorAll('.part-card');
  for(var i = 0; i < cards.length; i++){
    (function(c){ c.addEventListener('click', function(){ openPart(c.getAttribute('data-part')); }); })(cards[i]);
  }
  $('libCount').textContent = '파트 ' + cards.length + '개 · 전체 ' + TOTAL + '레슨 · 읽음 ' + readTotal() + '레슨 · 메모 ' + noteCount() + '개';
}

function renderList(items, emptyMsg){
  var box = $('searchResults');
  if(!items.length){
    box.innerHTML = '<div class="card sec"><div class="hint">' + esc(emptyMsg) + '</div></div>';
    return;
  }
  var html = '<div class="sr-list">';
  items.forEach(function(it){
    html += '<button class="sr-item" type="button" data-pid="' + it.pid + '" data-key="' + esc(it.key) + '">'
      + '<span class="sr-badge">' + esc(it.badge) + '</span>'
      + '<span style="min-width:0"><span class="sr-title">' + esc(it.title) + '</span><span class="sr-sub">' + esc(it.sub) + '</span></span>'
      + (it.read ? '<span class="sr-read">✓ 읽음</span>' : '')
      + '</button>';
  });
  html += '</div>';
  box.innerHTML = html;
  var els = box.querySelectorAll('.sr-item');
  for(var i = 0; i < els.length; i++){
    (function(el){ el.addEventListener('click', function(){ openLesson(el.getAttribute('data-pid'), el.getAttribute('data-key')); }); })(els[i]);
  }
}

function renderReadList(){
  var items = [];
  PART_ORDER.forEach(function(pid){
    var p = partOf(pid);
    p.lessons.forEach(function(l){ if(readMap[keyOf(pid, l)]) items.push({ pid: pid, key: lkeyOf(l), badge: 'P' + p.no + ' ' + lcodeOf(l), title: l.title, sub: p.title + ' · CH ' + pad2(l.ch), read: true }); });
  });
  $('partGrid').hidden = true;
  $('searchResults').hidden = false;
  renderList(items, '아직 읽음으로 표시한 레슨이 없어요. 레슨을 열어 [✓ 읽음으로 표시]를 눌러 보세요.');
  $('libCount').textContent = '읽은 레슨 ' + items.length + '개';
}

function runLibrarySearch(){
  var q = $('libSearch').value.trim();
  libState.q = q;
  $('libSearchClear').hidden = !q;
  if(!q){
    if(libState.filter === 'read'){ renderReadList(); return; }
    $('searchResults').hidden = true; $('partGrid').hidden = false;
    renderPartGrid();
    return;
  }
  var ql = q.toLowerCase();
  var items = [];
  PART_ORDER.forEach(function(pid){
    var p = partOf(pid);
    p.lessons.forEach(function(l){
      var hay = (l.title + ' ' + (l.code || '')).toLowerCase();
      if(hay.indexOf(ql) >= 0) items.push({ pid: pid, key: lkeyOf(l), badge: 'P' + p.no + ' ' + lcodeOf(l), title: l.title, sub: p.title + ' · CH ' + pad2(l.ch), read: !!readMap[keyOf(pid, l)] });
    });
  });
  var partHits = [];
  PART_ORDER.forEach(function(pid){
    var p = partOf(pid);
    if((p.title + ' ' + p.titleEn + ' ' + p.short).toLowerCase().indexOf(ql) >= 0) partHits.push({ pid: pid, key: '', badge: 'PART ' + p.no, title: p.icon + ' ' + p.title, sub: p.short, read: false, part: true });
  });
  var all = partHits.concat(items);
  $('partGrid').hidden = true;
  $('searchResults').hidden = false;
  if(!all.length){
    $('searchResults').innerHTML = '<div class="card sec"><div class="hint">"' + esc(q) + '"에 맞는 레슨 제목이 없어요. 본문 검색은 파트를 열어 레슨을 하나씩 확인해 주세요.</div></div>';
    $('libCount').textContent = '검색 결과 0개';
    return;
  }
  var shown = all.slice(0, 80);
  renderList(shown, '');
  // 파트 히트는 openPart로 연결
  var els = $('searchResults').querySelectorAll('.sr-item');
  partHits.slice(0, shown.length).forEach(function(ph, i){
    if(els[i]) els[i].addEventListener('click', function(ev){ ev.stopImmediatePropagation(); openPart(ph.pid); }, true);
  });
  $('libCount').textContent = '"' + q + '" 검색 결과 ' + all.length + '개' + (all.length > 80 ? ' (상위 80개 표시)' : '');
}

function openPart(pid){
  var p = partOf(pid);
  if(!p) return;
  libState.part = pid;
  $('libHome').hidden = true;
  $('partView').hidden = false;
  $('pvHead').innerHTML = '<div class="pc-icon" aria-hidden="true">' + p.icon + '</div>'
    + '<div style="min-width:0"><h2>PART ' + esc(p.no) + ' · ' + esc(p.title) + '</h2>'
    + '<div class="pv-en">' + esc(p.titleEn) + '</div>'
    + '<div class="pv-short">' + esc(p.short) + '</div>'
    + '<div class="pv-meta"><span>' + p.chapters.length + '개 장</span><span>' + p.lessons.length + '개 레슨</span><span>' + esc(p.titleKo) + '</span></div></div>';
  renderChapters(pid);
  updatePartProgress(pid);
  try{ window.scrollTo(0, 0); }catch(e){}
}

function renderChapters(pid){
  var p = partOf(pid);
  var byCh = {};
  p.lessons.forEach(function(l){ (byCh[l.ch] = byCh[l.ch] || []).push(l); });
  var html = '';
  (p.chapters || []).forEach(function(c, ci){
    var ls_ = byCh[c.no] || [];
    var readN = 0; ls_.forEach(function(l){ if(readMap[keyOf(pid, l)]) readN++; });
    html += '<details class="chap" data-ch="' + c.no + '"' + (ci === 0 ? ' open' : '') + '>'
      + '<summary><span class="chap-no">' + pad2(c.no) + '</span>'
      + '<div class="chap-t"><b>' + esc(c.title || ('Chapter ' + c.no)) + '</b><span>' + esc(c.titleEn || '') + '</span></div>'
      + '<span class="chap-prog" data-chprog="' + c.no + '">' + readN + '/' + ls_.length + '</span><span class="chap-caret" aria-hidden="true">▶</span></summary>'
      + '<div class="lesson-list">';
    ls_.forEach(function(l){
      var isRead = !!readMap[keyOf(pid, l)];
      html += '<button class="lesson-btn' + (isRead ? ' read' : '') + '" type="button" data-pid="' + pid + '" data-key="' + esc(lkeyOf(l)) + '">'
        + '<span class="lno">' + esc(lcodeOf(l)) + '</span><span class="ltitle">' + esc(l.title) + '</span><span class="lcheck">' + (isRead ? '✓' : '') + '</span></button>';
    });
    html += '</div></details>';
  });
  $('pvChapters').innerHTML = html;
}

function updatePartProgress(pid){
  var p = partOf(pid), n = p.lessons.length, r = countRead(pid), pct = n ? Math.round(r / n * 100) : 0;
  $('pvProgText').textContent = '읽음 ' + r + ' / ' + n + ' (' + pct + '%)';
  $('pvProgBar').style.width = pct + '%';
  var byCh = {}; p.lessons.forEach(function(l){ (byCh[l.ch] = byCh[l.ch] || []).push(l); });
  Object.keys(byCh).forEach(function(ch){
    var el = $('pvChapters').querySelector('[data-chprog="' + ch + '"]');
    if(el){ var rd = 0; byCh[ch].forEach(function(l){ if(readMap[keyOf(pid, l)]) rd++; }); el.textContent = rd + '/' + byCh[ch].length; }
  });
  // 목록의 버튼 상태 갱신
  var btns = $('pvChapters').querySelectorAll('.lesson-btn');
  for(var i = 0; i < btns.length; i++){
    var b = btns[i], isRead = !!readMap[b.getAttribute('data-pid') + ':' + b.getAttribute('data-key')];
    b.classList.toggle('read', isRead);
    var ck = b.querySelector('.lcheck'); if(ck) ck.textContent = isRead ? '✓' : '';
  }
}

/* ════════════════ 레슨 상세 모달 ════════════════ */
var curLesson = null;   // {pid, idx}
var noteTimer = null;

function openLesson(pid, key){
  var f = findLesson(pid, key);
  if(!f) return;
  curLesson = { pid: pid, idx: f.idx };
  $('lessonModal').hidden = false;
  document.body.style.overflow = 'hidden';
  renderLessonModal();
}
function closeLesson(){
  $('lessonModal').hidden = true;
  document.body.style.overflow = '';
  curLesson = null;
  refreshAfterChange();
}
function refreshAfterChange(){
  updateTop();
  if(libState.part && !$('partView').hidden) updatePartProgress(libState.part);
  if($('libHome') && !$('libHome').hidden) renderPartGrid();
  if(!$('panel-my').hidden) renderMy();
}

var PROMPT_RE = /프롬프트|PROMPT|복붙|재사용|AI 영상 구현|AI 영상 생성/i;

function fmtSecText(t){
  var lines = String(t || '').split('\n');
  return lines.map(function(ln){
    var e = esc(ln);
    if(/^\s*•/.test(ln)) return '<span class="bullet">' + e + '</span>';
    return e;
  }).join('\n');
}

function renderLessonModal(){
  if(!curLesson) return;
  var pid = curLesson.pid, p = partOf(pid), l = p.lessons[curLesson.idx];
  var key = lkeyOf(l), fullKey = keyOf(pid, l);
  var isRead = !!readMap[fullKey];
  $('lmMeta').textContent = 'PART ' + p.no + ' · ' + p.slug + ' · CH ' + pad2(l.ch) + ' · ' + (l.code ? l.code : 'LESSON ' + pad2(l.no));
  $('lmTitle').textContent = l.title;
  $('lmRead').textContent = isRead ? '✓ 읽음' : '읽음으로 표시';
  $('lmRead').classList.toggle('ok', isRead);
  $('lmPrev').disabled = curLesson.idx === 0;
  $('lmNext').disabled = curLesson.idx === p.lessons.length - 1;
  var nv = notes[fullKey];
  $('lmNote').value = (nv && nv.t) ? nv.t : '';
  $('lmNoteSaved').textContent = (nv && nv.at) ? ('저장됨 · ' + nv.at.slice(0, 16).replace('T', ' ')) : '';
  $('lmBody').innerHTML = '<div class="lm-loading">레슨 본문을 불러오는 중...</div>';

  loadDeep(pid, function(){
    if(!curLesson || curLesson.pid !== pid || lkeyOf(p.lessons[curLesson.idx]) !== key) return;
    var deep = window.CINEMA_DEEP[pid][key];
    var html = '';
    if(!deep || !deep.s || !deep.s.length){
      html = '<div class="lm-loading">이 레슨의 본문 데이터가 없어요. (구조 정보만 정리된 레슨입니다)</div>';
      $('lmBody').innerHTML = html;
      return;
    }
    if(deep.i) html += '<div class="lm-intro">' + esc(deep.i) + '</div>';
    deep.s.forEach(function(s, si){
      var isPrompt = PROMPT_RE.test(s.h || '') || PROMPT_RE.test((s.t || '').slice(0, 80));
      html += '<div class="sec-block' + (isPrompt ? ' is-prompt' : '') + '">'
        + '<div class="sec-h"><span class="sec-badge">' + esc(s.n) + '</span><span>' + esc(s.h || '') + '</span>'
        + (isPrompt ? '<button class="sec-send" type="button" data-send="' + si + '">🤖 빌더로</button>' : '')
        + '</div>'
        + '<div class="sec-text">' + fmtSecText(s.t) + '</div></div>';
    });
    $('lmBody').innerHTML = html;
    var sends = $('lmBody').querySelectorAll('.sec-send');
    for(var i = 0; i < sends.length; i++){
      (function(b){ b.addEventListener('click', function(){
        var si = +b.getAttribute('data-send');
        var s = window.CINEMA_DEEP[pid][key].s[si];
        attachPrompt({ pid: pid, key: key, title: l.title, heading: s.h, text: s.t });
        closeLesson();
        showTab('builder');
      }); })(sends[i]);
    }
  }, function(){
    $('lmBody').innerHTML = '<div class="lm-loading">본문 데이터를 불러오지 못했어요. 인터넷·파일 경로를 확인한 뒤 다시 열어 주세요.</div>';
  });
}

function toggleReadCurrent(){
  if(!curLesson) return;
  var pid = curLesson.pid, p = partOf(pid), l = p.lessons[curLesson.idx], k = keyOf(pid, l);
  if(readMap[k]) delete readMap[k]; else readMap[k] = 1;
  lset(K_READ, readMap);
  renderLessonModal();
  updateTop();
}

/* ════════════════ 시뮬레이터 ════════════════ */
var simsReady = false;
function simsInitOnce(){
  if(simsReady) return; simsReady = true;
  initSimTabs();
  initLens(); initLight(); initAxis(); initFrame();
}
function initSimTabs(){
  var tabs = document.querySelectorAll('#simTabs .subtab');
  for(var i = 0; i < tabs.length; i++){
    (function(t){ t.addEventListener('click', function(){
      var name = t.getAttribute('data-sim');
      for(var j = 0; j < tabs.length; j++) tabs[j].classList.toggle('on', tabs[j] === t);
      var panels = document.querySelectorAll('[data-simpanel]');
      for(var k = 0; k < panels.length; k++) panels[k].hidden = (panels[k].getAttribute('data-simpanel') !== name);
    }); })(tabs[i]);
  }
}
function saveSim(){
  lset(K_SIM, simStore);
}
function linkChipsHTML(links){
  var hide = {};
  return (links || []).map(function(lk){
    var p = partOf(lk.pid); if(!p) return '';
    var f = findLesson(lk.pid, lk.no);
    var t = f ? f.l.title : ('레슨 ' + lk.no);
    return '<button class="link-chip" type="button" data-lpid="' + lk.pid + '" data-lno="' + lk.no + '">' + p.icon + ' ' + esc(t) + '</button>';
  }).join('');
}
function bindLinkChips(root, pid){
  var chips = root.querySelectorAll('.link-chip');
  for(var i = 0; i < chips.length; i++){
    (function(c){ c.addEventListener('click', function(){ openLesson(c.getAttribute('data-lpid'), c.getAttribute('data-lno')); }); })(chips[i]);
  }
}
function explainHTML(cfg, title){
  var cards = (cfg.cards || []).map(function(c){ return '<div class="ex-card"><h4>' + esc(c.h) + '</h4><div>' + esc(c.p) + '</div></div>'; }).join('');
  return '<div class="sim-title small">' + esc(title) + '</div><div class="ex-grid">' + cards + '</div>'
    + '<div class="link-row"><span class="hint" style="align-self:center">관련 레슨 →</span>' + linkChipsHTML(cfg.links) + '</div>';
}

/* ---------- 시뮬 1 · 렌즈 ---------- */
var SENSORS = {
  FF: { w: 36, h: 24, label: '풀프레임 36×24mm', diag: Math.sqrt(36 * 36 + 24 * 24) },
  APSC: { w: 23.5, h: 15.6, label: 'APS-C 23.5×15.6mm', diag: Math.sqrt(23.5 * 23.5 + 15.6 * 15.6) },
  MFT: { w: 17.3, h: 13, label: '마이크로 포서드 17.3×13mm', diag: Math.sqrt(17.3 * 17.3 + 13 * 13) },
  ONE: { w: 13.2, h: 8.8, label: '1인치 13.2×8.8mm', diag: Math.sqrt(13.2 * 13.2 + 8.8 * 8.8) }
};
function lensDims(sensorKey, mode){
  var s = SENSORS[sensorKey] || SENSORS.FF, w = s.w, h = s.h;
  if(mode === '16:9'){ h = w * 9 / 16; }
  else if(mode === '9:16'){ w = h * 9 / 16; }
  return { w: w, h: h };
}
function lensCompute(v){
  var S = SENSORS[v.sensor] || SENSORS.FF, dims = lensDims(v.sensor, v.mode);
  var f = v.focal, dist = v.dist, N = v.aperture, bg = v.bg;
  var fovH = 2 * Math.atan(dims.w / (2 * f)) * 180 / Math.PI;
  var fovV = 2 * Math.atan(dims.h / (2 * f)) * 180 / Math.PI;
  var frameW = dims.w * dist / f, frameH = dims.h * dist / f;
  var coc = S.diag / 1500;
  var Hd = (f * f / (N * coc) + f) / 1000;
  var fm = f / 1000;
  var near = dist * (Hd - fm) / (Hd + dist - 2 * fm);
  var far = (dist < Hd) ? dist * (Hd - fm) / (Hd - dist) : Infinity;
  var bgDist = dist + bg;
  var blurMm = (f * f / N) * Math.abs(bgDist - dist) / ((bgDist * 1000) * (dist * 1000 - f));
  var blurPct = blurMm / dims.h * 100;
  var eq = f * (43.27 / S.diag);
  var ratio = (2.1 / 1.7) * (dist / bgDist);
  return { S: S, dims: dims, f: f, dist: dist, N: N, bg: bg, bgDist: bgDist, fovH: fovH, fovV: fovV, frameW: frameW, frameH: frameH, coc: coc, Hd: Hd, near: near, far: far, blurMm: blurMm, blurPct: blurPct, eq: eq, ratio: ratio };
}
function renderLensFrame(c){
  var svg = $('lensFrame'); if(!svg) return;
  var W = 480, H = 270, pad = 12;
  var aspect = c.dims.w / c.dims.h;
  var maxW = W - pad * 2, maxH = H - pad * 2;
  var fw = maxW, fh = fw / aspect;
  if(fh > maxH){ fh = maxH; fw = fh * aspect; }
  var fx = (W - fw) / 2, fy = (H - fh) / 2, cx = W / 2, cy = H / 2;
  function pxPerM(d){ return fh * c.f / (c.dims.h * d); }
  var pS = pxPerM(c.dist), pB = pxPerM(c.bgDist);
  var blurPx = Math.max(0, Math.min(12, c.blurPct / 100 * fh * 0.55));
  var doorW = 0.9 * pB, doorH = 2.1 * pB, doorX = cx + 0.95 * pB - doorW / 2, doorFloor = cy + 1.4 * pB, doorY = doorFloor - doorH;
  var bgFloor = cy + 1.4 * pB;
  var perH = 1.7 * pS, perFloor = cy + 1.4 * pS, perTop = perFloor - perH;
  var headR = Math.max(4, 0.13 * pS), bodyW = 0.46 * pS, bodyTop = perTop + headR * 2.1;
  var s = '';
  s += '<defs>'
    + '<clipPath id="lclip"><rect x="' + fx + '" y="' + fy + '" width="' + fw + '" height="' + fh + '" rx="6"/></clipPath>'
    + '<linearGradient id="lwall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2536"/><stop offset="1" stop-color="#232f44"/></linearGradient>'
    + '<linearGradient id="lfloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2f3a"/><stop offset="1" stop-color="#3a3b3f"/></linearGradient>'
    + '<filter id="lblur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="' + blurPx.toFixed(2) + '"/></filter>'
    + '</defs>';
  s += '<rect x="' + fx + '" y="' + fy + '" width="' + fw + '" height="' + fh + '" fill="#0a0d13" rx="6"/>';
  s += '<g clip-path="url(#lclip)">';
  s += '<rect x="' + fx + '" y="' + fy + '" width="' + fw + '" height="' + fh + '" fill="url(#lwall)"/>';
  // 배경 그룹 (문 + 바닥)
  s += '<g' + (blurPx > 0.15 ? ' filter="url(#lblur)"' : '') + '>';
  s += '<rect x="' + fx + '" y="' + bgFloor + '" width="' + fw + '" height="' + Math.max(0, fy + fh - bgFloor) + '" fill="url(#lfloor)"/>';
  s += '<rect x="' + doorX.toFixed(1) + '" y="' + doorY.toFixed(1) + '" width="' + doorW.toFixed(1) + '" height="' + doorH.toFixed(1) + '" rx="' + Math.max(2, doorW * 0.04).toFixed(1) + '" fill="#8a5a33" stroke="#c99560" stroke-width="1.5"/>';
  s += '<circle cx="' + (doorX + doorW * 0.82).toFixed(1) + '" cy="' + (doorY + doorH * 0.52).toFixed(1) + '" r="' + Math.max(1.5, doorW * 0.05).toFixed(1) + '" fill="#f2c66b"/>';
  s += '</g>';
  // 인물 (초점면)
  if(perTop < fy + fh){
    s += '<circle cx="' + cx + '" cy="' + perTop.toFixed(1) + '" r="' + headR.toFixed(1) + '" fill="#57c2b6"/>';
    s += '<rect x="' + (cx - bodyW / 2).toFixed(1) + '" y="' + bodyTop.toFixed(1) + '" width="' + bodyW.toFixed(1) + '" height="' + Math.max(0, perFloor - bodyTop).toFixed(1) + '" rx="' + (bodyW * 0.3).toFixed(1) + '" fill="#57c2b6" opacity=".92"/>';
  }
  s += '</g>';
  s += '<rect x="' + fx + '" y="' + fy + '" width="' + fw + '" height="' + fh + '" fill="none" stroke="rgba(242,184,75,.75)" stroke-width="1.5" rx="6"/>';
  // 캡션
  s += '<text x="' + (fx + 6) + '" y="' + (fy + fh + 11) + '" font-size="10.5" fill="#8793a8" font-family="ui-monospace,Menlo,monospace">화면 ' + c.dims.w.toFixed(1) + '×' + c.dims.h.toFixed(1) + 'mm 센서 · ' + c.f + 'mm · 피사체 거리에서 화면 ' + c.frameW.toFixed(2) + '×' + c.frameH.toFixed(2) + 'm</text>';
  svg.innerHTML = s;
}
function renderLensTop(c){
  var svg = $('lensTop'); if(!svg) return;
  var W = 480, H = 150, camX = 34, cy = 78;
  var span = c.dist + c.bg;
  var x0 = camX, x1 = W - 24;
  function xAt(m){ return x0 + (x1 - x0) * Math.min(1, m / span); }
  var xs = xAt(c.dist), xb = x1;
  var half = Math.min(87, c.fovH / 2) * Math.PI / 180;
  var dy = (x1 - x0) * Math.tan(half);
  var s = '';
  s += '<rect x="0" y="0" width="' + W + '" height="' + H + '" rx="12" fill="#0f1420"/>';
  // 화각 삼각형
  s += '<polygon points="' + camX + ',' + cy + ' ' + x1 + ',' + (cy - Math.min(cy - 4, dy)).toFixed(1) + ' ' + x1 + ',' + (cy + Math.min(H - 4 - cy, dy)).toFixed(1) + '" fill="rgba(87,194,182,.13)" stroke="rgba(87,194,182,.6)" stroke-width="1.2"/>';
  // 심도 밴드
  var xn = xAt(Math.max(0, c.near));
  var xf = isFinite(c.far) ? xAt(c.far) : x1;
  s += '<rect x="' + xn.toFixed(1) + '" y="' + (cy - 13) + '" width="' + Math.max(2, xf - xn).toFixed(1) + '" height="26" rx="5" fill="rgba(242,184,75,.28)" stroke="rgba(242,184,75,.8)" stroke-width="1"/>';
  // 피사체·배경 마커
  s += '<line x1="' + xs.toFixed(1) + '" y1="12" x2="' + xs.toFixed(1) + '" y2="' + (H - 12) + '" stroke="#57c2b6" stroke-width="1.6" stroke-dasharray="4 3"/>';
  s += '<line x1="' + xb.toFixed(1) + '" y1="12" x2="' + xb.toFixed(1) + '" y2="' + (H - 12) + '" stroke="#8793a8" stroke-width="1.4" stroke-dasharray="2 3"/>';
  // 카메라
  s += '<rect x="' + (camX - 18) + '" y="' + (cy - 9) + '" width="22" height="18" rx="4" fill="#f2b84b"/><polygon points="' + (camX + 4) + ',' + (cy - 6) + ' ' + (camX + 13) + ',' + (cy - 3) + ' ' + (camX + 13) + ',' + (cy + 3) + ' ' + (camX + 4) + ',' + (cy + 6) + '" fill="#f2b84b"/>';
  var fs = 'font-size="10.5" font-family="ui-monospace,Menlo,monospace"';
  s += '<text x="' + camX.toFixed(1) + '" y="' + (cy - 16) + '" fill="#f2d48a" ' + fs + ' text-anchor="middle">카메라</text>';
  s += '<text x="' + Math.min(xs + 4, W - 70).toFixed(1) + '" y="14" fill="#8fd8cf" ' + fs + '>피사체 ' + c.dist.toFixed(1) + 'm</text>';
  s += '<text x="' + (xb - 4).toFixed(1) + '" y="14" fill="#a9b3c4" ' + fs + ' text-anchor="end">배경 +' + c.bg.toFixed(1) + 'm</text>';
  s += '<text x="' + ((xn + xf) / 2).toFixed(1) + '" y="' + (cy + 26) + '" fill="#f2d48a" ' + fs + ' text-anchor="middle">심도 ' + c.near.toFixed(2) + 'm ~ ' + (isFinite(c.far) ? c.far.toFixed(2) + 'm' : '∞') + '</text>';
  s += '<text x="' + (x0 + 8) + '" y="' + (H - 8) + '" fill="#6e7b90" ' + fs + '>화각 ' + c.fovH.toFixed(1) + '°</text>';
  svg.innerHTML = s;
}
function lensUpdate(){
  if(!$('lensFocal')) return;
  var v = {
    focal: +$('lensFocal').value, sensor: $('lensSensor').value, mode: $('lensMode').value,
    dist: +$('lensDist').value, aperture: +$('lensAperture').value, bg: +$('lensBg').value
  };
  $('lensFocalVal').textContent = v.focal + 'mm';
  $('lensDistVal').textContent = v.dist.toFixed(1) + ' m';
  $('lensApertureVal').textContent = 'f/' + (v.aperture < 10 ? v.aperture.toFixed(1) : v.aperture.toFixed(0));
  $('lensBgVal').textContent = v.bg.toFixed(1) + ' m';
  var c = lensCompute(v);
  var farT = isFinite(c.far) ? c.far.toFixed(2) + ' m' : '∞';
  var dofT = isFinite(c.far) ? (c.far - c.near).toFixed(2) + ' m' : '∞';
  var blurWord = c.blurPct < 0.4 ? '거의 선명' : (c.blurPct < 1.5 ? '살짝 흐림' : (c.blurPct < 5 ? '흐림' : '많이 흐림'));
  var html = ''
    + '<div class="outcard"><span>수평 화각</span><b>' + c.fovH.toFixed(1) + '°</b></div>'
    + '<div class="outcard"><span>수직 화각</span><b>' + c.fovV.toFixed(1) + '°</b></div>'
    + '<div class="outcard"><span>피사체 거리에서 화면 크기</span><b>' + c.frameW.toFixed(2) + ' × ' + c.frameH.toFixed(2) + ' m</b></div>'
    + '<div class="outcard"><span>35mm 환산 초점거리</span><b>' + Math.round(c.eq) + 'mm</b></div>'
    + '<div class="outcard wide"><span>심도 (초점 맞는 거리)</span><b>' + c.near.toFixed(2) + ' m ~ ' + farT + '</b><span>총 심도 ' + dofT + ' · 과초점 거리 ' + c.Hd.toFixed(1) + ' m' + (c.dist >= c.Hd ? ' · 지금은 과초점 너머라 사실상 무한대까지 선명' : '') + '</span></div>'
    + '<div class="outcard' + (c.blurPct >= 1.5 ? ' good' : '') + '"><span>배경 흐림 (착란원)</span><b>' + c.blurPct.toFixed(2) + '% · ' + blurWord + '</b></div>'
    + '<div class="outcard"><span>인물 대비 배경 문 크기</span><b>×' + c.ratio.toFixed(2) + '</b><span>초점거리만 바꾸면 이 값은 그대로!</span></div>';
  $('lensOut').innerHTML = html;
  renderLensFrame(c);
  renderLensTop(c);
  simStore.lens = v; saveSimLater();
}
function initLens(){
  var keys = ['lensFocal', 'lensSensor', 'lensMode', 'lensDist', 'lensAperture', 'lensBg'];
  var sv = simStore.lens || {};
  if(sv.focal) $('lensFocal').value = sv.focal;
  if(sv.sensor) $('lensSensor').value = sv.sensor;
  if(sv.mode) $('lensMode').value = sv.mode;
  if(sv.dist) $('lensDist').value = sv.dist;
  if(sv.aperture) $('lensAperture').value = sv.aperture;
  if(sv.bg) $('lensBg').value = sv.bg;
  keys.forEach(function(k){ $(k).addEventListener('input', lensUpdate); $(k).addEventListener('change', lensUpdate); });
  var ps = $('lensPresets').querySelectorAll('button');
  for(var i = 0; i < ps.length; i++){
    (function(b){ b.addEventListener('click', function(){ $('lensFocal').value = b.getAttribute('data-mm'); lensUpdate(); }); })(ps[i]);
  }
  $('lensExplain').innerHTML = explainHTML(CUR.simLens || {}, '원리 한눈에 · PART 04 렌즈와 원근')
    + '<div class="sim-note">※ 화각·심도는 핀홀/원형 조리개 근사 계산이에요. 실제 렌즈는 초점 브리딩·수차·왜곡으로 달라질 수 있어요. AI 영상 모델은 mm를 광학 엔진처럼 계산한다고 보장하지 않으니 프레이밍 목표로 쓰세요.</div>';
  bindLinkChips($('lensExplain'));
  lensUpdate();
}

/* ---------- 시뮬 2 · 3점 조명 ---------- */
function mixc(base, k){
  k = Math.max(0, Math.min(1.25, k));
  return 'rgb(' + Math.round(Math.min(255, base[0] * k)) + ',' + Math.round(Math.min(255, base[1] * k)) + ',' + Math.round(Math.min(255, base[2] * k)) + ')';
}
function classifyLight(a, e){
  var aa = Math.abs(a), side = a > 2 ? '오른쪽' : (a < -2 ? '왼쪽' : '정면');
  var name, tip;
  if(aa >= 75){ name = '스플릿 라이팅 (Split)'; tip = '얼굴이 반으로 갈려 강한 대비·이중성·드라마를 만들어요. 필을 낮추면 더 하드해져요.'; }
  else if(aa >= 48){ name = '렘브란트 라이팅 (Rembrandt)'; tip = (e < 12 ? '높이가 낮아 그림자가 눈동자까지 닿지 않아요. 높이를 30~50°로 올려 보세요.' : '그림자 쪽 뺨에 삼각형 하이라이트가 남는 고전 인물 조명이에요.'); }
  else if(aa >= 18){ name = '루프 라이팅 (Loop)'; tip = '코 옆에 작은 고리 그림자가 생기는 가장 흔한 자연스러운 인물 조명이에요.'; }
  else if(e >= 30){ name = '버터플라이 라이팅 (Butterfly)'; tip = '정면 위에서 내려와 코 밑에 나비 날개 모양 그림자가 생겨요. 매거진·글래머 조명.'; }
  else { name = '플랫 / 프론탈 라이팅 (Flat)'; tip = '그림자가 거의 없어 정보가 또렷하고 피부가 균일해 보여요. 대신 입체감은 약해요.'; }
  return { name: name, side: side, tip: tip };
}
function renderLightFace(v, pat){
  var svg = $('lightFace'); if(!svg) return;
  var W = 480, H = 320, cx = 240, cy = 168;
  var ar = v.angle * Math.PI / 180, er = v.elev * Math.PI / 180;
  var front = Math.max(0.26, Math.cos(ar) * Math.cos(er));
  var skin = [214, 158, 120];
  var litF = 0.74 + 0.4 * front;
  var shadowF = 0.08 + 0.5 * (v.fill / 100) + 0.1 * front;
  var bgK = 0.05 + 0.5 * (v.bg / 100);
  // 빛 방향(화면 벡터): 각도 > 0 = 화면 오른쪽에서, 높이 > 0 = 위에서
  var ux = Math.sin(ar), uy = -Math.sin(er);
  var len = Math.hypot(ux, uy);
  if(len < 0.06){ ux = 0; uy = -0.12; len = 0.12; }
  ux /= len; uy /= len;
  var gx1 = cx - 120 * ux, gy1 = cy - 120 * uy, gx2 = cx + 120 * ux, gy2 = cy + 120 * uy;
  var s = '';
  s += '<defs>'
    + '<linearGradient id="lfbg" x1="' + (1 - ux).toFixed(2) + '" y1="' + ((1 - uy) / 2).toFixed(2) + '" x2="' + (1 + ux).toFixed(2) + '" y2="' + ((1 + uy) / 2).toFixed(2) + '">'
    + '<stop offset="0" stop-color="' + mixc([70, 84, 110], bgK * 0.55) + '"/><stop offset="1" stop-color="' + mixc([70, 84, 110], bgK * 1.5 + 0.05) + '"/></linearGradient>'
    + '<linearGradient id="lgrad" gradientUnits="userSpaceOnUse" x1="' + gx1.toFixed(1) + '" y1="' + gy1.toFixed(1) + '" x2="' + gx2.toFixed(1) + '" y2="' + gy2.toFixed(1) + '">'
    + '<stop offset="0" stop-color="' + mixc(skin, shadowF) + '"/>'
    + '<stop offset="0.5" stop-color="' + mixc(skin, shadowF + (litF - shadowF) * 0.42) + '"/>'
    + '<stop offset="1" stop-color="' + mixc(skin, litF) + '"/>'
    + '</linearGradient>'
    + '<radialGradient id="lrim" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="rgba(255,236,190,.95)"/><stop offset="1" stop-color="rgba(255,236,190,0)"/></radialGradient>'
    + '<filter id="lsoft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>'
    + '</defs>';
  s += '<rect x="0" y="0" width="' + W + '" height="' + H + '" rx="12" fill="url(#lfbg)"/>';
  // 림 라이트 (그림자 쪽 가장자리)
  if(v.rim > 0){
    var rx = cx - 78 * Math.sign(ux || 1), ry = cy;
    s += '<ellipse cx="' + rx.toFixed(1) + '" cy="' + ry + '" rx="30" ry="96" fill="url(#lrim)" opacity="' + (v.rim / 100 * 0.85).toFixed(2) + '" filter="url(#lsoft)"/>';
  }
  // 목
  s += '<rect x="' + (cx - 30) + '" y="' + (cy + 76) + '" width="60" height="52" rx="16" fill="' + mixc(skin, shadowF + 0.15) + '"/>';
  // 얼굴
  s += '<ellipse cx="' + cx + '" cy="' + cy + '" rx="80" ry="100" fill="url(#lgrad)" stroke="rgba(0,0,0,.25)" stroke-width="1.5"/>';
  // 그림자 패턴 (코·뺨)
  var aa = Math.abs(v.angle), shCol = 'rgba(20,14,10,' + (0.45 - 0.3 * (v.fill / 100)).toFixed(2) + ')';
  var shDx = (v.angle >= 0 ? 1 : -1);
  if(aa >= 48 && aa < 75 && v.elev >= 12){
    // 렘브란트 삼각 하이라이트: 그림자 쪽 뺨에 밝은 삼각형
    s += '<polygon points="' + (cx + shDx * 34) + ',' + (cy + 18) + ' ' + (cx + shDx * 60) + ',' + (cy - 22) + ' ' + (cx + shDx * 62) + ',' + (cy + 40) + '" fill="rgba(255,214,160,' + (0.55 * (1 - v.fill / 200)).toFixed(2) + ')" filter="url(#lsoft)"/>';
  }
  if(aa >= 18 && aa < 75){
    s += '<ellipse cx="' + (cx + shDx * 16) + '" cy="' + (cy + 28) + '" rx="' + (10 + aa * 0.12) + '" ry="' + (16 + aa * 0.1) + '" fill="' + shCol + '" filter="url(#lsoft)"/>';
  } else if(aa < 18 && v.elev >= 25){
    s += '<ellipse cx="' + cx + '" cy="' + (cy + 42) + '" rx="22" ry="10" fill="' + shCol + '" filter="url(#lsoft)"/>';
  }
  // 눈·눈썹·코·입
  var eyeY = cy - 12;
  s += '<ellipse cx="' + (cx - 30) + '" cy="' + eyeY + '" rx="13" ry="6" fill="#2a1a12"/><ellipse cx="' + (cx + 30) + '" cy="' + eyeY + '" rx="13" ry="6" fill="#2a1a12"/>';
  var cdx = -ux * 4, cdy = -uy * 4;
  s += '<circle cx="' + (cx - 30 + cdx).toFixed(1) + '" cy="' + (eyeY + cdy).toFixed(1) + '" r="2.2" fill="#fff3d6"/><circle cx="' + (cx + 30 + cdx).toFixed(1) + '" cy="' + (eyeY + cdy).toFixed(1) + '" r="2.2" fill="#fff3d6"/>';
  s += '<path d="M' + (cx - 48) + ' ' + (eyeY - 16) + ' Q' + (cx - 30) + ' ' + (eyeY - 22) + ' ' + (cx - 14) + ' ' + (eyeY - 15) + '" fill="none" stroke="rgba(60,38,24,.55)" stroke-width="3" stroke-linecap="round"/>';
  s += '<path d="M' + (cx + 14) + ' ' + (eyeY - 15) + ' Q' + (cx + 30) + ' ' + (eyeY - 22) + ' ' + (cx + 48) + ' ' + (eyeY - 16) + '" fill="none" stroke="rgba(60,38,24,.55)" stroke-width="3" stroke-linecap="round"/>';
  s += '<path d="M' + (cx - 6) + ' ' + (cy - 8) + ' L' + (cx + shDx * 6) + ' ' + (cy + 26) + ' L' + (cx - 10 * shDx) + ' ' + (cy + 28) + '" fill="none" stroke="rgba(90,52,32,.45)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>';
  s += '<path d="M' + (cx - 22) + ' ' + (cy + 62) + ' Q' + cx + ' ' + (cy + 70) + ' ' + (cx + 22) + ' ' + (cy + 62) + '" fill="none" stroke="rgba(120,60,50,.75)" stroke-width="3.5" stroke-linecap="round"/>';
  // 캡션
  s += '<text x="14" y="22" font-size="11" fill="#f2d48a" font-family="ui-monospace,Menlo,monospace">' + esc(pat.name) + ' · 키 ' + (v.angle > 0 ? '+' : '') + v.angle + '° (높이 ' + v.elev + '°)' + '</text>';
  svg.innerHTML = s;
}
function renderLightTop(v){
  var svg = $('lightTop'); if(!svg) return;
  var W = 480, H = 170, cx = 240, cy = 92;
  var ar = v.angle * Math.PI / 180;
  var s = '';
  s += '<rect x="0" y="0" width="' + W + '" height="' + H + '" rx="12" fill="#0f1420"/>';
  // 카메라 (아래) · 피사체(위) 기준: 위 = 인물이 보는 방향(정면)
  s += '<rect x="' + (cx - 14) + '" y="' + (H - 22) + '" width="28" height="14" rx="4" fill="#6aa2f2"/><text x="' + (cx + 22) + '" y="' + (H - 11) + '" font-size="10" fill="#8fb4ee" font-family="ui-monospace,Menlo,monospace">카메라</text>';
  // 피사체 원 + 코(정면 = 위)
  s += '<circle cx="' + cx + '" cy="' + cy + '" r="17" fill="#57c2b6"/><polygon points="' + (cx - 5) + ',' + (cy - 14) + ' ' + (cx + 5) + ',' + (cy - 14) + ' ' + cx + ',' + (cy - 26) + '" fill="#8fd8cf"/>';
  // 키 라이트: 각도 a (정면 기준), 높이에 따라 거리 축소
  var rk = 105 - v.elev * 0.9;
  var kx = cx + rk * Math.sin(ar), ky = cy - rk * Math.cos(ar);
  s += '<line x1="' + kx.toFixed(1) + '" y1="' + ky.toFixed(1) + '" x2="' + cx + '" y2="' + cy + '" stroke="rgba(242,184,75,.55)" stroke-width="1.5" stroke-dasharray="4 3"/>';
  s += '<circle cx="' + kx.toFixed(1) + '" cy="' + ky.toFixed(1) + '" r="11" fill="#f2b84b"/><text x="' + (kx + 14).toFixed(1) + '" y="' + (ky + 4).toFixed(1) + '" font-size="11" fill="#f2d48a" font-family="ui-monospace,Menlo,monospace">키</text>';
  // 필 라이트: 반대쪽(수평 반사) — 세기에 따라 투명도
  var fax = -ar;
  var fx = cx + 100 * Math.sin(fax) * 0.8, fy = cy + 54;
  var fo = 0.12 + 0.88 * (v.fill / 100);
  s += '<line x1="' + fx.toFixed(1) + '" y1="' + fy.toFixed(1) + '" x2="' + cx + '" y2="' + cy + '" stroke="rgba(106,162,242,' + (fo * 0.6).toFixed(2) + ')" stroke-width="1.5" stroke-dasharray="4 3"/>';
  s += '<circle cx="' + fx.toFixed(1) + '" cy="' + fy.toFixed(1) + '" r="10" fill="#6aa2f2" opacity="' + fo.toFixed(2) + '"/><text x="' + (fx + 13).toFixed(1) + '" y="' + (fy + 4).toFixed(1) + '" font-size="11" fill="#9cc0f5" font-family="ui-monospace,Menlo,monospace">필 ' + v.fill + '%</text>';
  // 림 라이트: 인물 뒤(도해에서는 위쪽 = 뒤)
  if(v.rim > 0){
    s += '<line x1="' + cx + '" y1="' + (cy - 30) + '" x2="' + cx + '" y2="' + (cy - 62) + '" stroke="rgba(255,236,190,.7)" stroke-width="1.5" stroke-dasharray="4 3"/>';
    s += '<circle cx="' + cx + '" cy="' + (cy - 72) + '" r="10" fill="#ffecbe" opacity="' + (0.15 + v.rim / 100 * 0.85).toFixed(2) + '"/><text x="' + (cx + 14) + '" y="' + (cy - 68) + '" font-size="11" fill="#ffe9c0" font-family="ui-monospace,Menlo,monospace">림 ' + v.rim + '%</text>';
  }
  s += '<text x="14" y="20" font-size="10.5" fill="#8793a8" font-family="ui-monospace,Menlo,monospace">위 = 인물 뒤(정면 반대) · 아래 = 카메라</text>';
  svg.innerHTML = s;
}
function lightUpdate(){
  if(!$('lightAngle')) return;
  var v = { angle: +$('lightAngle').value, elev: +$('lightElev').value, fill: +$('lightFill').value, rim: +$('lightRim').value, bg: +$('lightBg').value };
  $('lightAngleVal').textContent = (v.angle > 0 ? '+' : '') + v.angle + '°';
  $('lightElevVal').textContent = v.elev + '°';
  $('lightFillVal').textContent = v.fill + '%';
  $('lightRimVal').textContent = v.rim + '%';
  $('lightBgVal').textContent = v.bg + '%';
  var pat = classifyLight(v.angle, v.elev);
  var ratioText, stopText;
  if(v.fill <= 0){ ratioText = '1 : ∞ (필 없음)'; stopText = '6스톱 이상'; }
  else { var r = (100 / v.fill); ratioText = '1 : ' + r.toFixed(1); stopText = Math.max(0, Math.log2(r)).toFixed(1) + '스톱'; }
  var fillTip = v.fill >= 85 ? '필이 키와 거의 같아 플랫에 가까워요 — 입체감이 줄고 피부가 균일해 보여요.'
    : (v.fill <= 10 ? '필이 거의 없어 그림자가 깊어요 — 강한 대비·드라마.'
    : (v.fill < 30 ? '낮은 필(1:4~1:8) — 영화적 인물 조명의 흔한 명암비예요.' : '중간 필(1:2~1:3) — 부드럽고 자연스러운 인물 조명이에요.'));
  var html = ''
    + '<div class="outcard wide"><span>조명 패턴</span><b>' + esc(pat.name) + '</b><span>' + esc(pat.tip) + '</span></div>'
    + '<div class="outcard"><span>키 : 필 비</span><b>' + ratioText + '</b><span>' + stopText + '</span></div>'
    + '<div class="outcard"><span>키 방향</span><b>' + pat.side + ' · 높이 ' + v.elev + '°</b></div>'
    + '<div class="outcard wide"><span>해석</span><b>' + esc(fillTip) + '</b></div>';
  $('lightOut').innerHTML = html;
  renderLightFace(v, pat);
  renderLightTop(v);
  simStore.light = v; saveSimLater();
}
function initLight(){
  var keys = ['lightAngle', 'lightElev', 'lightFill', 'lightRim', 'lightBg'];
  var sv = simStore.light || {};
  if(sv.angle != null) $('lightAngle').value = sv.angle;
  if(sv.elev != null) $('lightElev').value = sv.elev;
  if(sv.fill != null) $('lightFill').value = sv.fill;
  if(sv.rim != null) $('lightRim').value = sv.rim;
  if(sv.bg != null) $('lightBg').value = sv.bg;
  keys.forEach(function(k){ $(k).addEventListener('input', lightUpdate); });
  var ps = $('lightPresets').querySelectorAll('button');
  for(var i = 0; i < ps.length; i++){
    (function(b){ b.addEventListener('click', function(){
      var a = b.getAttribute('data-set').split(',');
      $('lightAngle').value = a[0]; $('lightElev').value = a[1]; $('lightFill').value = a[2]; $('lightRim').value = a[3]; $('lightBg').value = a[4];
      lightUpdate();
    }); })(ps[i]);
  }
  $('lightExplain').innerHTML = explainHTML(CUR.simLight || {}, '원리 한눈에 · PART 07 키·필·분리광과 인물 조명 구조');
  bindLinkChips($('lightExplain'));
  lightUpdate();
}

/* ---------- 시뮬 3 · 180도 축 ---------- */
var axisPrevAngle = (simStore.axis && simStore.axis.prevAngle != null) ? simStore.axis.prevAngle : 250;
function renderAxisTop(th, R, crossing){
  var svg = $('axisTop'); if(!svg) return;
  var W = 480, H = 300, cx = 240, cy = 162;
  var ax = 112; // A·B 좌우 오프셋(px)
  var rad = th * Math.PI / 180;
  var sc = 40; // 1m = 40px
  var camX = cx + R * Math.cos(rad) * sc, camY = cy - R * Math.sin(rad) * sc;
  // 화면 밖으로 안 나가게 살짝 압축
  var maxR = 118, distPx = Math.hypot(camX - cx, camY - cy);
  if(distPx > maxR){ camX = cx + (camX - cx) * maxR / distPx; camY = cy + (camY - cy) * maxR / distPx; }
  var s = '';
  s += '<defs><marker id="axArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#f2b84b"/></marker></defs>';
  s += '<rect x="0" y="0" width="' + W + '" height="' + H + '" rx="12" fill="#0f1420"/>';
  // 반평면
  s += '<rect x="0" y="0" width="' + W + '" height="' + cy + '" fill="rgba(87,194,182,.08)"/>';
  s += '<rect x="0" y="' + cy + '" width="' + W + '" height="' + (H - cy) + '" fill="rgba(242,184,75,.09)"/>';
  s += '<text x="12" y="20" font-size="11" fill="#8fd8cf" font-family="ui-monospace,Menlo,monospace">위쪽 반평면 · A가 화면 오른쪽 · B가 왼쪽</text>';
  s += '<text x="12" y="' + (H - 12) + '" font-size="11" fill="#f2d48a" font-family="ui-monospace,Menlo,monospace">아래쪽 반평면(기본) · A가 왼쪽 · B가 오른쪽</text>';
  // 축
  s += '<line x1="40" y1="' + cy + '" x2="' + (W - 40) + '" y2="' + cy + '" stroke="#f2b84b" stroke-width="2" stroke-dasharray="8 5"/>';
  s += '<text x="' + (W - 12) + '" y="' + (cy + 20) + '" font-size="10.5" fill="#f2d48a" text-anchor="end" font-family="ui-monospace,Menlo,monospace">액션 축 (A ↔ B)</text>';
  // A · B
  s += '<circle cx="' + (cx - ax) + '" cy="' + cy + '" r="20" fill="#57c2b6"/><text x="' + (cx - ax) + '" y="' + (cy + 5) + '" font-size="15" font-weight="800" fill="#08221f" text-anchor="middle">A</text>';
  s += '<circle cx="' + (cx + ax) + '" cy="' + cy + '" r="20" fill="#e4572e"/><text x="' + (cx + ax) + '" y="' + (cy + 5) + '" font-size="15" font-weight="800" fill="#2b0d05" text-anchor="middle">B</text>';
  s += '<text x="' + (cx - ax) + '" y="' + (cy + 36) + '" font-size="10.5" fill="#8fd8cf" text-anchor="middle" font-family="ui-monospace,Menlo,monospace">직원 A</text>';
  s += '<text x="' + (cx + ax) + '" y="' + (cy + 36) + '" font-size="10.5" fill="#ff9a78" text-anchor="middle" font-family="ui-monospace,Menlo,monospace">직원 B</text>';
  // 시선 방향
  s += '<line x1="' + (cx - ax + 22) + '" y1="' + cy + '" x2="' + (cx + ax - 24) + '" y2="' + cy + '" stroke="rgba(87,194,182,.5)" stroke-width="1.4" marker-end="url(#axArrow)"/>';
  s += '<line x1="' + (cx + ax - 22) + '" y1="' + (cy + 4) + '" x2="' + (cx - ax + 24) + '" y2="' + (cy + 4) + '" stroke="rgba(228,87,46,.5)" stroke-width="1.4" marker-end="url(#axArrow)"/>';
  // 카메라 → 중심 시선
  s += '<line x1="' + camX.toFixed(1) + '" y1="' + camY.toFixed(1) + '" x2="' + cx + '" y2="' + cy + '" stroke="' + (crossing ? '#ff7c55' : '#f2b84b') + '" stroke-width="1.4" stroke-dasharray="3 4" opacity=".8"/>';
  // 카메라 아이콘
  var rot = Math.atan2(cy - camY, cx - camX) * 180 / Math.PI;
  var col = crossing ? '#ff7c55' : '#f2b84b';
  s += '<g transform="translate(' + camX.toFixed(1) + ',' + camY.toFixed(1) + ') rotate(' + rot.toFixed(1) + ')">'
    + '<rect x="-17" y="-11" width="26" height="22" rx="5" fill="' + col + '"/>'
    + '<polygon points="9,-7 21,0 9,7" fill="' + col + '"/>'
    + '<circle cx="-4" cy="0" r="6" fill="#0f1420" opacity=".75"/>'
    + '</g>';
  s += '<text x="' + camX.toFixed(1) + '" y="' + (camY - 20).toFixed(1) + '" font-size="10.5" fill="' + (crossing ? '#ff9a78' : '#f2d48a') + '" text-anchor="middle" font-family="ui-monospace,Menlo,monospace">카메라 ' + th + '°</text>';
  svg.innerHTML = s;
}
function renderAxisScreen(th, crossing){
  var svg = $('axisScreen'); if(!svg) return;
  var W = 480, H = 230;
  var rad = th * Math.PI / 180;
  // 수학 좌표: 카메라 C = R(cosθ, sinθ), A=(-1,0), B=(1,0), 화면 x = (P-C)·r, r=(-sinθ, cosθ) → A: sinθ, B: -sinθ
  var sA = Math.sin(rad), sB = -Math.sin(rad);
  var K = 95;
  var pxA = 240 + sA * K, pxB = 240 + sB * K;
  var s = '';
  s += '<defs><linearGradient id="axbg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#182133"/><stop offset="1" stop-color="#242d3f"/></linearGradient></defs>';
  s += '<rect x="0" y="0" width="' + W + '" height="' + H + '" rx="12" fill="#0b0f17"/>';
  s += '<rect x="20" y="12" width="440" height="182" rx="8" fill="url(#axbg)" stroke="rgba(242,184,75,.6)" stroke-width="1.5"/>';
  function person(x, col, letter, label){
    var o = '';
    o += '<circle cx="' + x.toFixed(1) + '" cy="96" r="17" fill="' + col + '"/>';
    o += '<path d="M' + (x - 26).toFixed(1) + ' 178 Q' + (x - 26).toFixed(1) + ' 118 ' + x.toFixed(1) + ' 118 Q' + (x + 26).toFixed(1) + ' 118 ' + (x + 26).toFixed(1) + ' 178 Z" fill="' + col + '" opacity=".9"/>';
    o += '<text x="' + x.toFixed(1) + '" y="101" font-size="14" font-weight="800" fill="#08131a" text-anchor="middle">' + letter + '</text>';
    o += '<text x="' + x.toFixed(1) + '" y="209" font-size="11" fill="#c5ccd9" text-anchor="middle" font-family="ui-monospace,Menlo,monospace">' + label + '</text>';
    return o;
  }
  var overlap = Math.abs(pxA - pxB) < 8;
  // 뒤에 있는 사람을 먼저 그린다 (카메라에서 먼 쪽)
  var distA = Math.hypot(-1 - Math.cos(rad) * 3, 0 - Math.sin(rad) * 3);
  var distB = Math.hypot(1 - Math.cos(rad) * 3, 0 - Math.sin(rad) * 3);
  var drawA = person(pxA, '#57c2b6', 'A', '직원 A');
  var drawB = person(pxB, '#e4572e', 'B', '직원 B');
  if(distA >= distB){ s += drawA + drawB; } else { s += drawB + drawA; }
  if(overlap){
    s += '<text x="240" y="46" font-size="12" fill="#ffd680" text-anchor="middle" font-family="ui-monospace,Menlo,monospace">중립샷 — A·B가 한 점에 겹침</text>';
  }
  s += '<text x="24" y="' + (H - 10) + '" font-size="10.5" fill="#8793a8" font-family="ui-monospace,Menlo,monospace">카메라 ' + th + '°에서 본 화면 (A·B 좌우 순서)</text>';
  svg.innerHTML = s;
}
function axisUpdate(){
  if(!$('axisAngle')) return;
  var th = +$('axisAngle').value, R = +$('axisRadius').value;
  $('axisAngleVal').textContent = th + '°';
  $('axisRadiusVal').textContent = R.toFixed(1) + ' m';
  var sinT = Math.sin(th * Math.PI / 180);
  var crossing = sinT > 0.17;
  var neutral = Math.abs(sinT) <= 0.17;
  var sideText = neutral ? '축 위 (중립샷)' : (crossing ? '위쪽 반평면 (반대편)' : '아래쪽 반평면 (기본)');
  // 화면 좌우
  var sA = Math.sin(th * Math.PI / 180), sB = -sA;
  var orderText;
  if(Math.abs(sA - sB) < 0.06) orderText = 'A·B가 화면 중앙에 겹침 (중립)';
  else if(sA < sB) orderText = '왼쪽 A → 오른쪽 B (기본 관계 유지)';
  else orderText = '왼쪽 B → 오른쪽 A (좌우 반전!)';
  // 30도 규칙
  var d = Math.abs(th - axisPrevAngle); d = Math.min(d, 360 - d);
  var deltaText, deltaCls;
  if(neutral){ deltaText = '중립샷 — 반평면 전환의 다리'; deltaCls = ''; }
  else if(crossing){ deltaText = '축 넘김 (반대편) — 재설정 필요'; deltaCls = 'warn'; }
  else if(d < 30){ deltaText = 'Δ ' + Math.round(d) + '° < 30° — 점프컷처럼 보일 수 있음'; deltaCls = 'warn'; }
  else { deltaText = 'Δ ' + Math.round(d) + '° ≥ 30° — OK'; deltaCls = 'good'; }
  var html = ''
    + '<div class="outcard' + (crossing ? ' warn' : (neutral ? '' : ' good')) + '"><span>카메라 반평면</span><b>' + sideText + '</b></div>'
    + '<div class="outcard' + (crossing ? ' warn' : '') + '"><span>화면 좌우</span><b>' + orderText + '</b></div>'
    + '<div class="outcard wide ' + deltaCls + '"><span>기준 컷(' + axisPrevAngle + '°) 대비 각도 변화 · 30° 규칙</span><b>' + deltaText + '</b></div>'
    + '<div class="outcard wide"><span>판정</span><b>' + (crossing ? '⚠️ 180도 축을 넘었어요 — 같은 사건인데 두 인물의 좌우가 뒤집혀 보여요' : (neutral ? '축 위 중립샷 — 다음 컷에서 반대편으로 넘어갈 다리가 돼요' : '✅ 같은 반평면 안 — 인물의 좌우 관계와 동작 방향이 유지돼요')) + '</b></div>';
  $('axisOut').innerHTML = html;
  $('axisPrevText').textContent = '기준 컷: ' + axisPrevAngle + '° → 지금 ' + th + '°';
  renderAxisTop(th, R, crossing);
  renderAxisScreen(th, crossing);
  simStore.axis = { angle: th, radius: R, prevAngle: axisPrevAngle }; saveSimLater();
}
function initAxis(){
  var sv = simStore.axis || {};
  if(sv.angle != null) $('axisAngle').value = sv.angle;
  if(sv.radius != null) $('axisRadius').value = sv.radius;
  $('axisAngle').addEventListener('input', axisUpdate);
  $('axisRadius').addEventListener('input', axisUpdate);
  $('axisSavePrev').addEventListener('click', function(){
    axisPrevAngle = +$('axisAngle').value;
    axisUpdate();
  });
  $('axisExplain').innerHTML = explainHTML(CUR.simAxis || {}, '원리 한눈에 · PART 10 축·반평면·의도적 축 전환');
  bindLinkChips($('axisExplain'));
  axisUpdate();
}

/* ---------- 시뮬 4 · 구도 그리드 ---------- */
var frameState = { x: 0.62, y: 0.4, horizon: 55, mode: '16:9', grid: 'thirds', gaze: 'front' };
var frameDrag = false;
function frameUpdate(){
  if(!$('frameSvg')) return;
  frameState.horizon = +$('frameHorizon').value;
  frameState.mode = $('frameMode').value;
  frameState.grid = $('frameGrid').value;
  frameState.gaze = $('frameGaze').value;
  $('frameHorizonVal').textContent = frameState.horizon + '%';
  var W = frameState.mode === '9:16' ? 270 : 480, H = frameState.mode === '9:16' ? 480 : 270;
  var svg = $('frameSvg');
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  var gx = frameState.x * W, gy = frameState.y * H;
  var hy = frameState.horizon / 100 * H;
  var s = '';
  s += '<defs>'
    + '<linearGradient id="frsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16233b"/><stop offset="1" stop-color="#3c4a63"/></linearGradient>'
    + '<linearGradient id="frground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3227"/><stop offset="1" stop-color="#1c1915"/></linearGradient>'
    + '<clipPath id="frclip"><rect x="0" y="0" width="' + W + '" height="' + H + '" rx="10"/></clipPath>'
    + '</defs>';
  s += '<g clip-path="url(#frclip)">';
  s += '<rect x="0" y="0" width="' + W + '" height="' + hy + '" fill="url(#frsky)"/>';
  s += '<rect x="0" y="' + hy + '" width="' + W + '" height="' + (H - hy) + '" fill="url(#frground)"/>';
  s += '<line x1="0" y1="' + hy + '" x2="' + W + '" y2="' + hy + '" stroke="rgba(242,184,75,.75)" stroke-width="1.5"/>';
  // 그리드
  var gl = 'stroke="rgba(242,184,75,.38)" stroke-width="1" stroke-dasharray="5 5"';
  if(frameState.grid === 'thirds'){
    [1/3, 2/3].forEach(function(k){ s += '<line x1="' + (W*k).toFixed(1) + '" y1="0" x2="' + (W*k).toFixed(1) + '" y2="' + H + '" ' + gl + '/><line x1="0" y1="' + (H*k).toFixed(1) + '" x2="' + W + '" y2="' + (H*k).toFixed(1) + '" ' + gl + '/>'; });
  } else if(frameState.grid === 'center'){
    s += '<line x1="' + (W/2) + '" y1="0" x2="' + (W/2) + '" y2="' + H + '" ' + gl + '/><line x1="0" y1="' + (H/2) + '" x2="' + W + '" y2="' + (H/2) + '" ' + gl + '/>';
  } else if(frameState.grid === 'phi'){
    [0.382, 0.618].forEach(function(k){ s += '<line x1="' + (W*k).toFixed(1) + '" y1="0" x2="' + (W*k).toFixed(1) + '" y2="' + H + '" ' + gl + '/><line x1="0" y1="' + (H*k).toFixed(1) + '" x2="' + W + '" y2="' + (H*k).toFixed(1) + '" ' + gl + '/>'; });
  } else if(frameState.grid === 'diag'){
    s += '<line x1="0" y1="0" x2="' + W + '" y2="' + H + '" ' + gl + '/><line x1="' + W + '" y1="0" x2="0" y2="' + H + '" ' + gl + '/>';
  }
  // 주제 실루엣
  s += '<circle cx="' + gx.toFixed(1) + '" cy="' + gy.toFixed(1) + '" r="16" fill="#57c2b6"/>';
  s += '<path d="M' + (gx - 26).toFixed(1) + ' ' + (gy + 58).toFixed(1) + ' Q' + (gx - 26).toFixed(1) + ' ' + (gy + 20).toFixed(1) + ' ' + gx.toFixed(1) + ' ' + (gy + 20).toFixed(1) + ' Q' + (gx + 26).toFixed(1) + ' ' + (gy + 20).toFixed(1) + ' ' + (gx + 26).toFixed(1) + ' ' + (gy + 58).toFixed(1) + ' Z" fill="#57c2b6" opacity=".85"/>';
  // 시선 화살표
  if(frameState.gaze !== 'front'){
    var dx = frameState.gaze === 'left' ? -46 : 46;
    s += '<line x1="' + (gx + dx * 0.25).toFixed(1) + '" y1="' + gy.toFixed(1) + '" x2="' + (gx + dx).toFixed(1) + '" y2="' + gy.toFixed(1) + '" stroke="#ffd680" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="6 4"/>';
    s += '<polygon points="' + (gx + dx + (dx > 0 ? 8 : -8)).toFixed(1) + ',' + gy.toFixed(1) + ' ' + (gx + dx + (dx > 0 ? -4 : 4)).toFixed(1) + ',' + (gy - 6).toFixed(1) + ' ' + (gx + dx + (dx > 0 ? -4 : 4)).toFixed(1) + ',' + (gy + 6).toFixed(1) + '" fill="#ffd680"/>';
  }
  s += '</g>';
  s += '<rect x="0.75" y="0.75" width="' + (W - 1.5) + '" height="' + (H - 1.5) + '" rx="10" fill="none" stroke="rgba(242,184,75,.8)" stroke-width="1.5"/>';
  svg.innerHTML = s;

  // 지표
  var x = frameState.x, y = frameState.y;
  function zone(v){ return v < 0.34 ? '왼쪽' : (v > 0.66 ? '오른쪽' : '중앙'); }
  function vzone(v){ return v < 0.34 ? '상단' : (v > 0.66 ? '하단' : '중단'); }
  var thirds = [1/3, 2/3], near = 9, np = null;
  thirds.forEach(function(tx){ thirds.forEach(function(ty){ var d = Math.hypot(x - tx, y - ty) * 100; if(d < near){ near = d; np = [tx, ty]; } }); });
  var headroom = y * 100;
  var lead = frameState.gaze === 'left' ? x * 100 : (frameState.gaze === 'right' ? (1 - x) * 100 : null);
  var hz = frameState.horizon;
  var hzTxt = hz < 33 ? '상단 (땅이 많음)' : (hz > 66 ? '하단 (하늘이 많음)' : '중간 부근');
  var fb = [];
  if(headroom < 10) fb.push('⚠ 상단 여백이 ' + Math.round(headroom) + '%로 작아 머리가 눌리거나 잘릴 수 있어요.');
  else if(y > 0.58) fb.push('인물이 아래쪽에 치우쳐 위 여백이 크고, 아래로 무게가 실려요.');
  else fb.push('상단 여백 ' + Math.round(headroom) + '% — 머리가 화면 경계에 닿지 않아 편안해요.');
  if(lead != null){
    if(lead < 20) fb.push('⚠ 보는 쪽 여백이 ' + Math.round(lead) + '%로 좁아 시선이 화면 밖으로 바로 잘려요.');
    else if(lead > 45) fb.push('보는 쪽 여백이 ' + Math.round(lead) + '%로 넓어 시선이 화면 밖으로 이어져요 (리드룸).');
    else fb.push('보는 쪽 여백 ' + Math.round(lead) + '% — 무난해요.');
  }
  if(near <= 6) fb.push('삼분할 교차점에 근접 (거리 ' + near.toFixed(1) + '%) — 안정적으로 읽혀요.');
  else if(Math.abs(x - 0.5) < 0.06 && Math.abs(y - 0.5) < 0.06) fb.push('정중앙 배치 — 질서·공식성·고립·압박의 느낌을 줄 수 있어요.');
  else if(near < 14) fb.push('삼분할 교차점과 ' + near.toFixed(1) + '% 거리 — 조금만 옮기면 교차점에 닿아요.');
  else fb.push('삼분할 교차점에서 ' + near.toFixed(1) + '% 떨어져 있어요 — 의도한 배치인지 한 번 더 생각해 보세요.');
  if(hz < 33) fb.push('수평선이 상단(위 1/3 위쪽) — 땅이 많아 무게·압박이 강해져요.');
  else if(hz > 66) fb.push('수평선이 하단(아래 1/3 아래쪽) — 하늘이 많아 개방감·작은 존재가 강해져요.');

  var html = ''
    + '<div class="outcard"><span>주제 위치</span><b>' + zone(x) + ' · ' + vzone(y) + '</b><span>가로 ' + Math.round(x * 100) + '% · 세로 ' + Math.round(y * 100) + '%</span></div>'
    + '<div class="outcard"><span>상단 여백 (머리 위)</span><b>' + Math.round(headroom) + '%</b></div>'
    + '<div class="outcard"><span>리드룸 (시선 여백)</span><b>' + (lead == null ? '— (정면)' : Math.round(lead) + '%') + '</b></div>'
    + '<div class="outcard"><span>수평선</span><b>' + Math.round(hz) + '% · ' + hzTxt + '</b></div>'
    + '<div class="outcard wide"><span>삼분할 교차점과 거리</span><b>' + near.toFixed(1) + '%</b>' + (np ? '<span>가장 가까운 교차점 (' + Math.round(np[0] * 100) + '%, ' + Math.round(np[1] * 100) + '%)</span>' : '') + '</div>'
    + '<div class="outcard wide"><span>구도 피드백</span><b style="font-weight:650;font-size:12.5px;line-height:1.6">' + fb.map(esc).join('<br>') + '</b></div>';
  $('frameOut').innerHTML = html;
  simStore.frame = { x: frameState.x, y: frameState.y, horizon: frameState.horizon, mode: frameState.mode, grid: frameState.grid, gaze: frameState.gaze };
  saveSimLater();
}
function initFrame(){
  var sv = simStore.frame || {};
  if(sv.x != null){ frameState.x = sv.x; frameState.y = sv.y; }
  if(sv.horizon != null) frameState.horizon = sv.horizon;
  if(sv.mode) frameState.mode = sv.mode;
  if(sv.grid) frameState.grid = sv.grid;
  if(sv.gaze) frameState.gaze = sv.gaze;
  $('frameHorizon').value = frameState.horizon;
  $('frameMode').value = frameState.mode;
  $('frameGrid').value = frameState.grid;
  $('frameGaze').value = frameState.gaze;
  ['frameHorizon', 'frameMode', 'frameGrid', 'frameGaze'].forEach(function(id){ $(id).addEventListener('input', frameUpdate); $(id).addEventListener('change', frameUpdate); });
  $('frameReset').addEventListener('click', function(){ frameState.x = 0.5; frameState.y = 0.42; frameUpdate(); });
  var svg = $('frameSvg');
  function ptFromEvent(ev){
    var r = svg.getBoundingClientRect();
    var cx = (ev.touches && ev.touches[0]) ? ev.touches[0].clientX : ev.clientX;
    var cy = (ev.touches && ev.touches[0]) ? ev.touches[0].clientY : ev.clientY;
    return { x: (cx - r.left) / r.width, y: (cy - r.top) / r.height };
  }
  function down(ev){ frameDrag = true; var p = ptFromEvent(ev); frameState.x = Math.min(0.96, Math.max(0.04, p.x)); frameState.y = Math.min(0.94, Math.max(0.06, p.y)); frameUpdate(); if(ev.cancelable) ev.preventDefault(); }
  function move(ev){ if(!frameDrag) return; var p = ptFromEvent(ev); frameState.x = Math.min(0.96, Math.max(0.04, p.x)); frameState.y = Math.min(0.94, Math.max(0.06, p.y)); frameUpdate(); if(ev.cancelable) ev.preventDefault(); }
  function up(){ frameDrag = false; }
  svg.addEventListener('pointerdown', down);
  svg.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  $('frameExplain').innerHTML = explainHTML(CUR.simFrame || {}, '원리 한눈에 · PART 02 화면 경계와 시각적 위계');
  bindLinkChips($('frameExplain'));
  frameUpdate();
}

var simSaveTimer = null;
function saveSimLater(){ if(simSaveTimer) return; simSaveTimer = setTimeout(function(){ simSaveTimer = null; saveSim(); }, 250); }

/* ════════════════ AI 프롬프트 빌더 ════════════════ */
var builderReady = false;
var attachedPrompt = null;   // {pid, key, title, heading, text}
var builderTimer = null;

function initBuilderOnce(){
  if(builderReady) return; builderReady = true;
  var B = CUR.builder || {};
  function fillSel(id, list){
    var el = $(id); if(!el) return;
    el.innerHTML = (list || []).map(function(o){ return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>'; }).join('');
  }
  fillSel('bAspect', B.aspect); fillSel('bDur', B.dur); fillSel('bShot', B.shot); fillSel('bAngle', B.angle);
  fillSel('bMove', B.move); fillSel('bLens', B.lens); fillSel('bLight', B.light); fillSel('bMood', B.mood);
  $('bAspect').value = '9:16'; $('bDur').value = '6';
  $('bLocks').innerHTML = (B.locks || []).map(function(o, i){ return '<label class="chk on"><input type="checkbox" data-lock="' + i + '" checked> ' + esc(o[0]) + '</label>'; }).join('');
  $('bNegs').innerHTML = (B.negs || []).map(function(o, i){ return '<label class="chk on"><input type="checkbox" data-neg="' + i + '" checked> ' + esc(o[0]) + '</label>'; }).join('');

  $('bPart').innerHTML = PART_ORDER.map(function(pid){ var p = partOf(pid); return '<option value="' + pid + '">PART ' + esc(p.no) + ' · ' + esc(p.title) + '</option>'; }).join('');
  fillBuilderLessons('p01');

  var sv = ls(K_BUILDER, null);
  if(sv){
    ['bAspect', 'bDur', 'bShot', 'bAngle', 'bMove', 'bLens', 'bLight', 'bMood'].forEach(function(id){ if(sv[id] != null) $(id).value = sv[id]; });
    if(sv.scene != null) $('bScene').value = sv.scene;
    if(sv.action != null) $('bAction').value = sv.action;
    if(sv.locks) applyChecks('lock', sv.locks);
    if(sv.negs) applyChecks('neg', sv.negs);
    if(sv.attached){ attachedPrompt = sv.attached; showAttached(); }
  }
  ['bAspect', 'bDur', 'bShot', 'bAngle', 'bMove', 'bLens', 'bLight', 'bMood', 'bScene', 'bAction'].forEach(function(id){ $(id).addEventListener('input', buildPrompt); $(id).addEventListener('change', buildPrompt); });
  var chk = document.querySelectorAll('#bLocks input, #bNegs input');
  for(var i = 0; i < chk.length; i++) chk[i].addEventListener('change', function(){ syncChkStyles(); buildPrompt(); });
  $('bAttach').addEventListener('change', buildPrompt);
  $('bPart').addEventListener('change', function(){ fillBuilderLessons($('bPart').value); $('bLessonMeta').textContent = ''; });
  $('bLoadLesson').addEventListener('click', loadLessonPromptIntoBuilder);
  $('bCopyTop').addEventListener('click', function(){ copyText($('bOutput').textContent, $('bCopyTop')); });
  $('bLessonCopy').addEventListener('click', function(){ if(attachedPrompt) copyText(attachedPrompt.text, $('bLessonCopy')); });
  $('bSave').addEventListener('click', savePromptToMine);
  $('bReset').addEventListener('click', function(){
    $('bScene').value = ''; $('bAction').value = ''; $('bAspect').value = '9:16'; $('bDur').value = '6';
    $('bShot').selectedIndex = 0; $('bAngle').selectedIndex = 0; $('bMove').selectedIndex = 0; $('bLens').selectedIndex = 0; $('bLight').selectedIndex = 0; $('bMood').selectedIndex = 0;
    applyChecks('lock', null); applyChecks('neg', null);
    attachedPrompt = null; $('bAttach').checked = false; showAttached();
    buildPrompt();
  });
  syncChkStyles();
}
function fillBuilderLessons(pid){
  var p = partOf(pid); if(!p) return;
  $('bLesson').innerHTML = p.lessons.map(function(l){ return '<option value="' + esc(lkeyOf(l)) + '">' + esc(lcodeOf(l) + ' · ' + l.title) + '</option>'; }).join('');
}
function applyChecks(kind, arr){
  var boxes = document.querySelectorAll('#bLocks input[data-lock], #bNegs input[data-neg]');
  var attr = kind === 'lock' ? 'data-lock' : 'data-neg';
  for(var i = 0; i < boxes.length; i++){
    var idx = +boxes[i].getAttribute(attr);
    boxes[i].checked = arr ? !!arr[idx] : true;
  }
  syncChkStyles();
}
function syncChkStyles(){
  var labels = document.querySelectorAll('#bLocks .chk, #bNegs .chk');
  for(var i = 0; i < labels.length; i++){
    var inp = labels[i].querySelector('input');
    labels[i].classList.toggle('on', !!(inp && inp.checked));
  }
}
function getBuilderState(){
  var B = CUR.builder || {};
  function val(id){ var el = $(id); return el ? el.value : ''; }
  var locks = [], negs = [];
  var lb = document.querySelectorAll('#bLocks input[data-lock]');
  for(var i = 0; i < lb.length; i++) if(lb[i].checked) locks.push((B.locks || [])[+lb[i].getAttribute('data-lock')] ? B.locks[+lb[i].getAttribute('data-lock')][1] : '');
  var nb = document.querySelectorAll('#bNegs input[data-neg]');
  for(var j = 0; j < nb.length; j++) if(nb[j].checked) negs.push((B.negs || [])[+nb[j].getAttribute('data-neg')] ? B.negs[+nb[j].getAttribute('data-neg')][1] : '');
  return {
    aspect: val('bAspect'), dur: val('bDur'), shot: val('bShot'), angle: val('bAngle'), move: val('bMove'), lens: val('bLens'), light: val('bLight'), mood: val('bMood'),
    scene: val('bScene').trim(), action: val('bAction').trim(), locks: locks, negs: negs,
    lockState: lb.length ? Array.prototype.map.call(lb, function(x){ return x.checked ? 1 : 0; }) : null,
    negState: nb.length ? Array.prototype.map.call(nb, function(x){ return x.checked ? 1 : 0; }) : null
  };
}
function buildPrompt(){
  if(!builderReady) return;
  var st = getBuilderState();
  var B = CUR.builder || {};
  function enOf(list, val){ for(var i = 0; i < (list || []).length; i++) if(list[i][0] === val) return list[i][1]; return val; }
  var aspectEn = enOf(B.aspect, st.aspect);
  var orient = st.aspect === '9:16' ? 'vertical' : (st.aspect === '16:9' ? 'horizontal' : (st.aspect === '2.39:1' ? 'cinemascope' : (st.aspect === '1:1' ? 'square' : 'vertical')));
  var lines = [];
  lines.push('[🎬 CINEMA ATELIER · AI SHOT PROMPT]');
  lines.push('FORMAT: ' + aspectEn + ' ' + orient + ', ' + st.dur + ' seconds, one continuous shot unless specified.');
  lines.push('SHOT: ' + enOf(B.shot, st.shot) + ', ' + enOf(B.angle, st.angle) + ', ' + enOf(B.lens, st.lens) + '.');
  lines.push('CAMERA MOVE: ' + enOf(B.move, st.move) + '.');
  lines.push('SCENE: ' + (st.scene || '(장면을 입력하세요)'));
  lines.push('ACTION: ' + (st.action || '(행동·연출 지시를 입력하세요)'));
  lines.push('LIGHT: ' + enOf(B.light, st.light) + '.');
  lines.push('COLOR / MOOD: ' + enOf(B.mood, st.mood) + '.');
  lines.push('LOCK: ' + (st.locks.length ? st.locks.join(', ') : 'same face and wardrobe') + '; fixed room geometry and object anchors.');
  lines.push('CAMERA PHYSICS: physically coherent camera position and path; no teleportation; no unintended cuts.');
  lines.push('NEGATIVE: ' + (st.negs.length ? st.negs.join(', ') : 'identity drift, spatial morphing') + '.');
  lines.push('DELIVER: readable opening state, continuous action, and a verifiable final frame.');
  var text = lines.join('\n');
  if($('bAttach').checked && attachedPrompt){
    var p = partOf(attachedPrompt.pid);
    text += '\n\n[교재 레슨 프롬프트 · PART ' + (p ? p.no : '') + ' · ' + attachedPrompt.title + ']\n' + attachedPrompt.text;
  }
  $('bOutput').textContent = text;
  $('bKor').textContent = '🇰🇷 ' + st.aspect + ' · ' + st.dur + '초 · ' + st.shot + ' · ' + st.angle + ' · ' + st.move + ' · ' + st.lens + ' · ' + st.light + (st.scene ? ' — ' + st.scene.slice(0, 60) : '');
  // 저장
  if(builderTimer) clearTimeout(builderTimer);
  builderTimer = setTimeout(function(){
    builderTimer = null;
    lset(K_BUILDER, {
      bAspect: st.aspect, bDur: st.dur, bShot: st.shot, bAngle: st.angle, bMove: st.move, bLens: st.lens, bLight: st.light, bMood: st.mood,
      scene: st.scene, action: st.action, locks: st.lockState, negs: st.negState, attached: attachedPrompt
    });
  }, 300);
}
function showAttached(){
  if(attachedPrompt){
    $('bLessonPrompt').hidden = false;
    $('bLessonPrompt').textContent = (attachedPrompt.heading ? '[' + attachedPrompt.heading + ']\n' : '') + attachedPrompt.text;
    $('bLessonCopyRow').hidden = false;
    var p = partOf(attachedPrompt.pid);
    $('bLessonMeta').textContent = 'PART ' + (p ? p.no : '') + ' · ' + attachedPrompt.title;
  } else {
    $('bLessonPrompt').hidden = true; $('bLessonCopyRow').hidden = true; $('bLessonMeta').textContent = '';
  }
}
function attachPrompt(obj){
  attachedPrompt = obj;
  initBuilderOnce();
  $('bAttach').checked = true;
  $('bPart').value = obj.pid; fillBuilderLessons(obj.pid); $('bLesson').value = obj.key;
  showAttached();
  buildPrompt();
}
function findPromptSection(pid, key){
  var d = window.CINEMA_DEEP && window.CINEMA_DEEP[pid] && window.CINEMA_DEEP[pid][key];
  if(!d || !d.s || !d.s.length) return null;
  var re = /프롬프트|PROMPT|복붙|재사용|AI 영상 구현|AI 영상 생성/i;
  for(var i = 0; i < d.s.length; i++){ var s = d.s[i]; if(re.test(s.h || '') || re.test((s.t || '').slice(0, 90))) return s; }
  for(var j = 0; j < d.s.length; j++){ var t = d.s[j].t || ''; if(/LOCK:|SCENE:|CAMERA:/.test(t)) return d.s[j]; }
  return null;
}
function loadLessonPromptIntoBuilder(){
  var pid = $('bPart').value, key = $('bLesson').value;
  var f = findLesson(pid, key); if(!f) return;
  $('bLessonMeta').textContent = '불러오는 중...';
  loadDeep(pid, function(){
    var s = findPromptSection(pid, key);
    if(!s){ $('bLessonMeta').textContent = '이 레슨에는 AI 프롬프트 섹션이 없어요. 다른 레슨을 골라 보세요.'; return; }
    attachedPrompt = { pid: pid, key: key, title: f.l.title, heading: s.h, text: s.t };
    $('bAttach').checked = true;
    showAttached();
    buildPrompt();
  }, function(){ $('bLessonMeta').textContent = '본문 데이터를 불러오지 못했어요.'; });
}
function copyText(t, btn){
  var done = function(){ if(!btn) return; var old = btn.textContent; btn.textContent = '✓ 복사됨'; setTimeout(function(){ btn.textContent = old; }, 1400); };
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(t).then(done, function(){ fallbackCopy(t); done(); });
  } else { fallbackCopy(t); done(); }
}
function fallbackCopy(t){
  try{
    var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
  }catch(e){}
}
function savePromptToMine(){
  var text = $('bOutput').textContent;
  var title = ($('bScene').value.trim() || $('bKor').textContent).slice(0, 60);
  savedPrompts.unshift({ id: Date.now(), title: title, text: text, at: new Date().toISOString() });
  if(savedPrompts.length > 30) savedPrompts = savedPrompts.slice(0, 30);
  lset(K_PROMPTS, savedPrompts);
  renderSavedPrompts();
  $('bSaveMsg').textContent = '저장했어요 (최대 30개)';
  setTimeout(function(){ $('bSaveMsg').textContent = ''; }, 2000);
}
function renderSavedPrompts(){
  var box = $('bSaved'); if(!box) return;
  $('bSavedCount').textContent = savedPrompts.length ? (savedPrompts.length + '개') : '';
  if(!savedPrompts.length){ box.innerHTML = '<div class="hint">아직 저장한 프롬프트가 없어요. 마음에 드는 프롬프트가 나오면 [💾 내 프롬프트에 저장]을 눌러 보세요.</div>'; return; }
  box.innerHTML = savedPrompts.map(function(p, i){
    return '<div class="saved-item"><span class="sv-t">' + esc(p.title) + '</span>'
      + '<button type="button" data-act="copy" data-i="' + i + '">복사</button>'
      + '<button type="button" data-act="del" data-i="' + i + '">삭제</button></div>';
  }).join('');
  var bs = box.querySelectorAll('button');
  for(var k = 0; k < bs.length; k++){
    (function(b){ b.addEventListener('click', function(){
      var i = +b.getAttribute('data-i');
      if(b.getAttribute('data-act') === 'copy'){ copyText(savedPrompts[i].text, b); }
      else { savedPrompts.splice(i, 1); lset(K_PROMPTS, savedPrompts); renderSavedPrompts(); }
    }); })(bs[k]);
  }
}

/* ════════════════ 로드맵 · 치트시트 ════════════════ */
var roadmapReady = false;
function renderRoadmap(){
  if(!$('pathGrid')) return;
  $('pathGrid').innerHTML = (CUR.learningPath || []).map(function(g){
    return '<div class="path-card"><b>' + esc(g.title) + '</b><div class="hint">' + esc(g.desc) + '</div><div class="pc-links" style="margin-top:7px">'
      + g.parts.map(function(pid){ var p = partOf(pid); return '<button class="pc-link" type="button" data-part="' + pid + '">' + p.icon + ' P' + esc(p.no) + ' ' + esc(p.title) + '</button>'; }).join('')
      + '</div></div>';
  }).join('');
  var pl = $('pathGrid').querySelectorAll('.pc-link');
  for(var i = 0; i < pl.length; i++){
    (function(b){ b.addEventListener('click', function(){ showTab('library'); openPart(b.getAttribute('data-part')); }); })(pl[i]);
  }
  $('cheatGrid').innerHTML = (CUR.cheatsheets || []).map(function(cs){
    var rows = (cs.rows || []).map(function(r){
      return '<div class="cs-row"><b>' + esc(r[0]) + '</b><span>' + esc(r[1]) + (r[2] ? '<small>' + esc(r[2]) + '</small>' : '') + '</span></div>';
    }).join('');
    return '<div class="cheat"><h3>' + cs.icon + ' ' + esc(cs.title) + '</h3><div class="cs-src">' + esc(cs.src) + '</div>'
      + (cs.desc ? '<div class="cs-desc">' + esc(cs.desc) + '</div>' : '') + rows + '</div>';
  }).join('');
}

/* ════════════════ 내 진도 · 메모 ════════════════ */
function renderMy(){
  var r = readTotal(), n = noteCount(), pct = TOTAL ? Math.round(r / TOTAL * 100) : 0;
  $('myStats').innerHTML = ''
    + '<div class="stat"><span>읽은 레슨</span><b>' + r + '</b><small>/ ' + TOTAL + ' (' + pct + '%)</small></div>'
    + '<div class="stat"><span>내 메모</span><b>' + n + '</b><small>레슨별 저장</small></div>'
    + '<div class="stat"><span>저장한 프롬프트</span><b>' + savedPrompts.length + '</b><small>최대 30개</small></div>'
    + '<div class="stat"><span>시뮬레이터</span><b>4</b><small>렌즈 · 조명 · 180도 축 · 구도</small></div>';
  var html = '';
  PART_ORDER.forEach(function(pid){
    var p = partOf(pid), n2 = p.lessons.length, rd = countRead(pid), pc = n2 ? Math.round(rd / n2 * 100) : 0;
    html += '<div class="my-part-row"><span class="mp-i">' + p.icon + '</span>'
      + '<button class="mp-t" type="button" data-part="' + pid + '">PART ' + esc(p.no) + ' · ' + esc(p.title) + '</button>'
      + '<span class="bar"><i style="width:' + pc + '%"></i></span><span class="mp-n">' + rd + '/' + n2 + '</span></div>';
  });
  $('myParts').innerHTML = html;
  var pt = $('myParts').querySelectorAll('.mp-t');
  for(var i = 0; i < pt.length; i++){
    (function(b){ b.addEventListener('click', function(){ showTab('library'); openPart(b.getAttribute('data-part')); }); })(pt[i]);
  }
  var items = [];
  Object.keys(notes).forEach(function(k){
    var nv = notes[k]; if(!nv || !nv.t) return;
    var pid = k.split(':')[0], key = k.slice(pid.length + 1);
    var p = partOf(pid); if(!p) return;
    var f = findLesson(pid, key);
    items.push({ pid: pid, key: key, at: nv.at || '', text: nv.t, title: p.icon + ' PART ' + p.no + ' · ' + (f ? lcodeOf(f.l) + ' ' + f.l.title : key) });
  });
  items.sort(function(a, b){ return a.at < b.at ? 1 : -1; });
  $('myNotesCount').textContent = items.length ? (items.length + '개') : '';
  if(!items.length){
    $('myNotes').innerHTML = '<div class="hint">아직 메모가 없어요. 레슨을 열어 맨 아래 [이 레슨 메모]에 적어 보세요.</div>';
  } else {
    $('myNotes').innerHTML = items.map(function(it){
      return '<button class="note-item" type="button" data-pid="' + it.pid + '" data-key="' + esc(it.key) + '"><b>' + esc(it.title) + '</b><span>' + esc(it.text.slice(0, 220)) + (it.text.length > 220 ? '…' : '') + '</span><small>' + esc((it.at || '').slice(0, 16).replace('T', ' ')) + '</small></button>';
    }).join('');
    var ns = $('myNotes').querySelectorAll('.note-item');
    for(var j = 0; j < ns.length; j++){
      (function(b){ b.addEventListener('click', function(){ openLesson(b.getAttribute('data-pid'), b.getAttribute('data-key')); }); })(ns[j]);
    }
  }
}

/* ════════════════ JSON 백업 (동기화 모달의 버튼이 호출) ════════════════ */
window.cinExportJson = function(){
  var out = { app: 'cinema-atelier', exportedAt: new Date().toISOString(), keys: {} };
  for(var i = 0; i < localStorage.length; i++){
    var k = localStorage.key(i);
    if(k && k.indexOf('cin.') === 0) out.keys[k] = localStorage.getItem(k);
  }
  var blob = new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'cinema-atelier-backup-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '.json';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function(){ URL.revokeObjectURL(a.href); }, 2000);
};
window.cinImportJson = function(){
  var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
  inp.addEventListener('change', function(){
    var f = inp.files && inp.files[0]; if(!f) return;
    var rd = new FileReader();
    rd.onload = function(){
      try{
        var d = JSON.parse(String(rd.result)); var keys = d.keys || d; var n = 0;
        Object.keys(keys).forEach(function(k){
          if(k.indexOf('cin.') === 0 && typeof keys[k] === 'string'){ localStorage.setItem(k, keys[k]); n++; }
        });
        if(n) alert('시네마 아틀리에 데이터 ' + n + '개 항목을 불러왔어요. 새로고침합니다.');
        else alert('불러올 cin.* 항목이 없어요.');
        location.reload();
      }catch(e){ alert('JSON 파일을 읽지 못했어요: ' + e.message); }
    };
    rd.readAsText(f);
  });
  inp.click();
};

/* ════════════════ 이벤트 연결 & 부팅 ════════════════ */
function boot(){
  // 탭
  var tabs = document.querySelectorAll('.tab[data-tab]');
  for(var i = 0; i < tabs.length; i++){
    (function(t){ t.addEventListener('click', function(){ showTab(t.getAttribute('data-tab')); }); })(tabs[i]);
  }
  // 도서관
  $('libSearch').addEventListener('input', runLibrarySearch);
  $('libSearchClear').addEventListener('click', function(){ $('libSearch').value = ''; runLibrarySearch(); $('libSearch').focus(); });
  var chips = $('libFilters').querySelectorAll('.chip');
  for(var j = 0; j < chips.length; j++){
    (function(c){ c.addEventListener('click', function(){
      for(var k = 0; k < chips.length; k++) chips[k].classList.toggle('on', chips[k] === c);
      libState.filter = c.getAttribute('data-filter');
      if(libState.filter === 'read'){ renderReadList(); }
      else { $('searchResults').hidden = true; $('partGrid').hidden = false; renderPartGrid(); }
      runLibrarySearch2();
    }); })(chips[j]);
  }
  $('pvBack').addEventListener('click', function(){
    libState.part = null; $('partView').hidden = true; $('libHome').hidden = false; renderPartGrid();
  });
  $('pvChapters').addEventListener('click', function(ev){
    var el = ev.target;
    while(el && el !== this && !(el.classList && el.classList.contains('lesson-btn'))) el = el.parentNode;
    if(el && el !== this && el.classList.contains('lesson-btn')){
      openLesson(el.getAttribute('data-pid'), el.getAttribute('data-key'));
    }
  });
  // 모달
  $('lmClose').addEventListener('click', closeLesson);
  $('lessonModal').addEventListener('click', function(ev){ if(ev.target === this) closeLesson(); });
  document.addEventListener('keydown', function(ev){
    if($('lessonModal').hidden) return;
    if(ev.key === 'Escape') closeLesson();
    else if(ev.key === 'ArrowLeft' && !$('lmPrev').disabled){ curLesson.idx--; renderLessonModal(); }
    else if(ev.key === 'ArrowRight' && !$('lmNext').disabled){ curLesson.idx++; renderLessonModal(); }
  });
  $('lmRead').addEventListener('click', toggleReadCurrent);
  $('lmPrev').addEventListener('click', function(){ if(curLesson && curLesson.idx > 0){ curLesson.idx--; renderLessonModal(); } });
  $('lmNext').addEventListener('click', function(){ if(curLesson && curLesson.idx < partOf(curLesson.pid).lessons.length - 1){ curLesson.idx++; renderLessonModal(); } });
  $('lmNote').addEventListener('input', function(){
    if(!curLesson) return;
    var pid = curLesson.pid, l = partOf(pid).lessons[curLesson.idx], k = keyOf(pid, l);
    var v = $('lmNote').value;
    if(noteTimer) clearTimeout(noteTimer);
    noteTimer = setTimeout(function(){
      noteTimer = null;
      if(v.trim()){ notes[k] = { t: v, at: new Date().toISOString() }; $('lmNoteSaved').textContent = '저장됨 · ' + notes[k].at.slice(0, 16).replace('T', ' '); }
      else { delete notes[k]; $('lmNoteSaved').textContent = ''; }
      lset(K_NOTES, notes); updateTop();
    }, 350);
  });
  // 다른 탭에서 hwaniowner 이벤트가 오면 통계 갱신
  window.addEventListener('hwaniowner', function(){ updateTop(); });

  renderPartGrid();
  updateTop();
  initSimTabs();
  // 시뮬레이터는 탭을 처음 열 때 초기화되지만, DOM 초기 상태도 채워 둔다
  simsInitOnce();
}
function runLibrarySearch2(){
  if($('libSearch').value.trim()) runLibrarySearch();
}

if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
})();
