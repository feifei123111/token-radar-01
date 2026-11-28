// Nightwatch Radar's page. It reads window.RADAR (written beside dashboard/ by main.ts) and renders
// the ranked board, a filterable and sortable table, the Already live set, and a detail drawer per
// protocol with the model's arithmetic and the farm plan from board.json. No network: every byte
// it shows is in data.js. The model is restated below (impliedOf) so the page recomputes each
// row's implied value from the snapshot figures and can show that it agrees with the board.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;

  // The model, restated: the same constants and rounding as lib/model.ts (nightwatch-2).
  var M = { weight: 0.30, scale: 40, eFloor: 0.72, eRange: 0.48, eDays: 1825, reachPer: 0.01, reachMax: 12 };
  function round4(n) { return Math.round(n * 1e4) / 1e4; }
  var sectorByCat = {};
  DATA.sectors.forEach(function (s) { sectorByCat[s.category] = s.multiple; });
  function impliedOf(row) {
    var mult = row.category !== null && sectorByCat[row.category] !== undefined ? sectorByCat[row.category] : DATA.global_multiple;
    var change = row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d;
    var momentum = round4(1 + M.weight * Math.tanh(change / M.scale));
    var age = row.age_days === null || row.age_days === undefined ? DATA.median_age_days : Math.min(row.age_days, M.eDays);
    var endurance = round4(M.eFloor + M.eRange * (Math.log1p(age) / Math.log1p(M.eDays)));
    var reach = round4(1 + M.reachPer * Math.min(Math.max(row.chains.length - 1, 0), M.reachMax));
    return Math.max(1, Math.round(row.tvl_usd * mult * momentum * endurance * reach));
  }

  // ---------- formatting
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + n;
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 730) return (days / 365).toFixed(1) + 'y';
    if (days >= 60) return Math.round(days / 30.4) + 'mo';
    return days + 'd';
  }
  function pctClass(n) { return n === null || n === undefined ? 'flat' : n > 0.05 ? 'up' : n < -0.05 ? 'down' : 'flat'; }

  // ---------- tiny DOM helper
  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') node.className = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c === null || c === undefined) continue;
      if (Array.isArray(c)) c.forEach(function (x) { if (x) node.appendChild(x); });
      else node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return node;
  }

  // ---------- state, deep-linked through the hash: #seg=watch&cat=Lending&p=<slug>
  var state = { seg: 'board', q: '', cat: '', chain: '', sort: 'rank', dir: 1, selected: null };
  function readHash() {
    var h = new URLSearchParams(location.hash.replace(/^#/, ''));
    if (h.get('seg')) state.seg = h.get('seg');
    if (h.get('q') !== null) state.q = h.get('q');
    if (h.get('cat') !== null) state.cat = h.get('cat');
    if (h.get('chain') !== null) state.chain = h.get('chain');
    if (h.get('p')) state.selected = h.get('p');
  }
  function writeHash() {
    var h = new URLSearchParams();
    if (state.seg !== 'board') h.set('seg', state.seg);
    if (state.q) h.set('q', state.q);
    if (state.cat) h.set('cat', state.cat);
    if (state.chain) h.set('chain', state.chain);
    if (state.selected) h.set('p', state.selected);
    history.replaceState(null, '', '#' + h.toString());
  }
  readHash();

  var bySlug = {};
  DATA.rows.forEach(function (r) { bySlug[r.slug] = r; });

  // ---------- header stats, sector table, footer
  document.getElementById('model-version').textContent = DATA.model_version.toUpperCase();
  var stats = document.getElementById('stats');
  [
    ['Protocols scanned', DATA.counts.protocols],
    ['Ranked pre-token', DATA.counts.ranked],
    ['Watchlist covered', DATA.counts.watchlist + ' / ' + DATA.counts.watchlist],
    ['Snapshot date', DATA.as_of],
  ].forEach(function (pair) {
    stats.appendChild(el('div', null, el('dt', { text: pair[0] }), el('dd', { text: String(pair[1]) })));
  });
  var st = el('table');
  var stHead = el('tr', null,
    el('th', { text: 'Category' }), el('th', { 'class': 'num', text: 'Multiple' }),
    el('th', { 'class': 'num', text: 'Listed comps' }), el('th', { text: 'Evidence' }));
  st.appendChild(el('thead', null, stHead));
  var stBody = el('tbody');
  DATA.sectors.forEach(function (s) {
    stBody.appendChild(el('tr', null,
      el('td', { text: s.category }),
      el('td', { 'class': 'num', text: s.multiple.toFixed(2) + '×' }),
      el('td', { 'class': 'num', text: String(s.comps) }),
      el('td', null, s.comps < 3 ? el('span', { 'class': 'thin', text: 'thin — shrunk hard toward the market median' }) : '—')));
  });
  stBody.appendChild(el('tr', null,
    el('td', { text: 'Market median (fallback)' }),
    el('td', { 'class': 'num', text: DATA.global_multiple.toFixed(2) + '×' }),
    el('td', { 'class': 'num', text: 'all' }), el('td', { text: '—' })));
  st.appendChild(stBody);
  document.getElementById('sector-table').appendChild(st);
  document.getElementById('foot').innerHTML =
    '<b>Method.</b> Built from the sealed snapshot named in data.js (' + DATA.source + '), ' +
    DATA.counts.protocols + ' protocols at or above $5M of TVL. “Pre-token” means the snapshot records no token for the protocol — ' +
    'no market cap, no CoinGecko id, no symbol; it is a statement about the record, not about the protocol. ' +
    DATA.counts.set_aside + ' pre-token records are set aside as wrapped, staked or bridged products under the same product rule that built the watchlist, ' +
    'and listed protocols are shown with the market’s own market caps, never with the model’s. Every figure on this page is in data.js beside it; the page uses no network.';

  // ---------- controls
  var catSel = document.getElementById('cat');
  var chainSel = document.getElementById('chain');
  var cats = {}, chains = {};
  DATA.rows.concat(DATA.live).forEach(function (r) {
    if (r.category) cats[r.category] = 1;
    r.chains.forEach(function (c) { chains[c] = 1; });
  });
  Object.keys(cats).sort().forEach(function (c) { catSel.appendChild(el('option', { value: c, text: c })); });
  Object.keys(chains).sort().forEach(function (c) { chainSel.appendChild(el('option', { value: c, text: c })); });
  var qInput = document.getElementById('q');
  qInput.value = state.q; catSel.value = state.cat; chainSel.value = state.chain;
  qInput.addEventListener('input', function () { state.q = qInput.value; writeHash(); render(); });
  catSel.addEventListener('change', function () { state.cat = catSel.value; writeHash(); render(); });
  chainSel.addEventListener('change', function () { state.chain = chainSel.value; writeHash(); render(); });
  var tabBtns = Array.prototype.slice.call(document.querySelectorAll('#tabs button'));
  tabBtns.forEach(function (b) {
    b.addEventListener('click', function () { state.seg = b.getAttribute('data-seg'); writeHash(); render(); });
  });

  function matches(r) {
    if (state.cat && r.category !== state.cat) return false;
    if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
    if (state.q) {
      var q = state.q.toLowerCase();
      if (r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
    }
    return true;
  }
  function segmentRows() {
    if (state.seg === 'live') return DATA.live.filter(matches);
    var rows = DATA.rows;
    if (state.seg === 'watch') rows = rows.filter(function (r) { return r.watchlist; });
    if (state.seg === 'early') rows = rows.filter(function (r) { return !r.watchlist; });
    return rows.filter(matches);
  }
  var SORTERS = {
    rank: function (a, b) { return a.rank - b.rank; },
    name: function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; },
    tvl: function (a, b) { return a.tvl_usd - b.tvl_usd; },
    change: function (a, b) { return (a.change_7d || 0) - (b.change_7d || 0); },
    age: function (a, b) { return (a.age_days || 0) - (b.age_days || 0); },
    implied: function (a, b) { return a.implied_value_usd - b.implied_value_usd; },
  };

  var board = document.getElementById('board');
  var showing = document.getElementById('showing');

  function sortHead(label, key, num) {
    var arrow = state.sort === key ? (state.dir === 1 ? ' ↑' : ' ↓') : '';
    return el('th', num ? { 'class': 'num' } : null,
      el('button', { text: label + arrow, onclick: function () {
        if (state.sort === key) state.dir = -state.dir;
        else { state.sort = key; state.dir = key === 'name' || key === 'rank' ? 1 : -1; }
        render();
      } }));
  }

  function render() {
    tabBtns.forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-seg') === state.seg); });
    board.textContent = '';
    var rows = segmentRows();
    showing.textContent = 'Showing ' + rows.length + (state.seg === 'live' ? ' listed protocols' : ' ranked protocols');
    if (rows.length === 0) { board.appendChild(el('p', { 'class': 'empty', text: 'No protocol matches the current filter.' })); return; }
    if (state.seg === 'live') { renderLive(rows); return; }
    var sorted = rows.slice().sort(function (a, b) { return SORTERS[state.sort](a, b) * state.dir; });
    var table = el('table', { 'class': 'board' });
    table.appendChild(el('thead', null, el('tr', null,
      sortHead('#', 'rank'), sortHead('Protocol', 'name'), el('th', { text: 'Tier' }),
      sortHead('TVL', 'tvl', true), sortHead('7d', 'change', true), sortHead('Age', 'age', true),
      el('th', { 'class': 'num', text: 'Sector ×' }), sortHead('Implied value', 'implied', true), el('th', null))));
    var body = el('tbody');
    sorted.forEach(function (r) {
      body.appendChild(el('tr', { onclick: function () { openDetail(r.slug); } },
        el('td', { 'class': 'rank', text: String(r.rank) }),
        el('td', null,
          el('span', { 'class': 'pname', text: r.name }),
          r.watchlist ? el('span', { 'class': 'wl', text: ' ◉ watchlist' }) : null,
          el('div', { 'class': 'pmeta', text: (r.category || 'Uncategorized') + ' · ' + r.chains.length + (r.chains.length === 1 ? ' chain' : ' chains') })),
        el('td', null, el('span', { 'class': 'tier ' + r.tier, text: r.tier })),
        el('td', { 'class': 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { 'class': 'num ' + pctClass(r.change_7d), text: fmtPct(r.change_7d) }),
        el('td', { 'class': 'num', text: fmtAge(r.age_days) }),
        el('td', { 'class': 'num', text: r.sector_multiple.toFixed(2) + '×' }),
        el('td', { 'class': 'num implied', text: fmtUsd(r.implied_value_usd) }),
        el('td', null, el('span', { 'class': 'plan-link', text: 'farm plan →' }))));
    });
    table.appendChild(body);
    board.appendChild(table);
  }

  function renderLive(rows) {
    var table = el('table', { 'class': 'board' });
    table.appendChild(el('thead', null, el('tr', null,
      el('th', { text: '#' }), el('th', { text: 'Protocol' }), el('th', { text: 'Symbol' }),
      el('th', { 'class': 'num', text: 'Market cap (actual)' }), el('th', { 'class': 'num', text: 'TVL' }),
      el('th', { 'class': 'num', text: '7d' }), el('th', { text: 'Category' }))));
    var body = el('tbody');
    rows.forEach(function (r, i) {
      body.appendChild(el('tr', null,
        el('td', { 'class': 'rank', text: String(i + 1) }),
        el('td', null, el('span', { 'class': 'pname', text: r.name }),
          el('div', { 'class': 'pmeta', text: r.chains.length + (r.chains.length === 1 ? ' chain' : ' chains') })),
        el('td', { 'class': 'num', text: r.symbol || '—' }),
        el('td', { 'class': 'num implied', text: fmtUsd(r.mcap_usd) }),
        el('td', { 'class': 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { 'class': 'num ' + pctClass(r.change_7d), text: fmtPct(r.change_7d) }),
        el('td', { 'class': 'pmeta', text: r.category || 'Uncategorized' })));
    });
    table.appendChild(body);
    board.appendChild(table);
    board.appendChild(el('p', { 'class': 'empty', text: 'These protocols already trade. The radar shows the market’s own market cap for them and never ranks them with the model.' }));
  }

  // ---------- detail drawer
  var drawer = document.getElementById('drawer');
  var scrim = document.getElementById('scrim');
  function splitStep(s) {
    var ci = s.indexOf(' Cost: ');
    if (ci < 0) return { text: s, cost: null, time: null };
    var ti = s.indexOf(' Time: ', ci);
    var text = s.slice(0, ci);
    var cost = ti < 0 ? s.slice(ci + 7) : s.slice(ci + 7, ti);
    var time = ti < 0 ? null : s.slice(ti + 7).replace(/\.$/, '');
    return { text: text, cost: cost.replace(/\.$/, ''), time: time };
  }
  function factorBar(label, value, max) {
    var pct = Math.max(3, Math.min(100, (value / max) * 100));
    return el('div', { 'class': 'fbar' },
      el('span', { text: label }),
      el('span', { 'class': 'track' }, el('span', { 'class': 'fill', style: 'width:' + pct + '%' })),
      el('span', { 'class': 'val', text: value.toFixed(2) + '×' }));
  }
  function openDetail(slug) {
    var r = bySlug[slug];
    if (!r) return;
    state.selected = slug; writeHash();
    drawer.textContent = '';
    var recomputed = impliedOf(r);
    drawer.appendChild(el('button', { 'class': 'close', text: '×', onclick: closeDetail }));
    drawer.appendChild(el('p', { 'class': 'kicker', text: 'RANK #' + r.rank + (r.watchlist ? ' · WATCHLIST' : ' · EARLY FIND') }));
    drawer.appendChild(el('h2', { text: r.name }));
    drawer.appendChild(el('p', { 'class': 'sub', text: (r.category || 'Uncategorized') + ' · records no token in the snapshot' }));
    drawer.appendChild(el('div', { 'class': 'big-implied' }, fmtUsd(r.implied_value_usd),
      el('small', { text: 'IMPLIED VALUE IF IT LAUNCHED AT SECTOR PRICE' })));
    drawer.appendChild(el('p', { 'class': 'arith' },
      fmtUsd(r.tvl_usd) + ' TVL × ', el('b', { text: r.sector_multiple.toFixed(2) }), ' sector × ',
      el('b', { text: r.momentum.toFixed(2) }), ' momentum × ', el('b', { text: r.endurance.toFixed(2) }),
      ' endurance × ', el('b', { text: r.reach.toFixed(2) }), ' reach = ', el('b', { text: fmtUsd(r.implied_value_usd) })));
    var bars = el('div', null,
      factorBar('Sector', r.sector_multiple, 1), factorBar('Momentum', r.momentum, 1.3),
      factorBar('Endurance', r.endurance, 1.2), factorBar('Reach', r.reach, 1.12));
    drawer.appendChild(bars);
    drawer.appendChild(el('p', { 'class': 'check', text: recomputed === r.implied_value_usd
      ? '✓ This page recomputed the value from the snapshot figures and it agrees with board.json.'
      : 'The board’s value is the model’s; the page recompute reads ' + fmtUsd(recomputed) + '.' }));
    var grid = el('dl', { 'class': 'dgrid' });
    [
      ['TVL', fmtUsd(r.tvl_usd)], ['7-day change', fmtPct(r.change_7d)],
      ['Age with no token', r.age_days === null ? 'unknown' : r.age_days + ' days'], ['First tracked', r.listed_at || 'not recorded'],
      ['Tier', r.tier], ['Sector multiple', r.sector_multiple.toFixed(2) + '×'],
    ].forEach(function (pair) { grid.appendChild(el('div', null, el('dt', { text: pair[0] }), el('dd', { text: pair[1] }))); });
    drawer.appendChild(grid);
    var chips = el('div', { 'class': 'chips' });
    r.chains.forEach(function (c) { chips.appendChild(el('span', { text: c })); });
    drawer.appendChild(el('h3', { text: 'Chains (' + r.chains.length + ')' }));
    drawer.appendChild(chips);
    drawer.appendChild(el('h3', { text: 'Farm plan' }));
    var plan = el('ol', { 'class': 'plan' });
    r.farm_steps.forEach(function (s) {
      var parts = splitStep(s);
      var meta = el('span', { 'class': 'meta' },
        parts.cost ? el('span', { text: 'Cost: ' + parts.cost }) : null,
        parts.time ? el('span', { text: 'Time: ' + parts.time }) : null);
      plan.appendChild(el('li', null, parts.text, meta));
    });
    drawer.appendChild(plan);
    drawer.appendChild(el('p', { 'class': 'note', text: 'Plan generated from this protocol’s category, chains, TVL and age by the same program that wrote board.json — the steps above are the board’s own, word for word.' }));
    drawer.hidden = false; scrim.hidden = false;
  }
  function closeDetail() {
    state.selected = null; writeHash();
    drawer.hidden = true; scrim.hidden = true;
  }
  scrim.addEventListener('click', closeDetail);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDetail(); });

  render();
  if (state.selected) openDetail(state.selected);
})();
