// Launch Radar's dashboard. It reads window.RADAR (written beside dashboard/ by main.ts) and
// renders the ranked board, the radar sections, a per-protocol detail view with the model's own
// inputs and the protocol's farm plan, and a model sandbox that re-ranks the board live. No network:
// every byte it shows is in data.js. The farm plan and the implied value are the same derivation
// main.ts writes to board.json: category, chains, TVL, age and seven-day growth decide the action,
// the capital, the hold and every cost and time. No name is special-cased.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var DEFAULT_MODEL = DATA.model;
  var state = { q: '', category: 'all', chain: 'all', tab: 'board', sort: 'implied', dir: -1, selected: null, watchlistOnly: false, sandbox: null };
  var app = document.getElementById('board');
  var bySlug = {};
  DATA.rows.forEach(function (r) { bySlug[r.slug] = r; });
  var SECTION = {};
  DATA.sections.forEach(function (s) { SECTION[s.id] = s; });

  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(n);
  }
  function fmtSignedUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n >= 0 ? '+' : '-') + fmtUsd(Math.abs(n));
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  // The model in one function: the page recomputes a row from the snapshot figures, so the page's
  // code and the board's data are visibly the same arithmetic. The sandbox passes its own constants.
  function modelOf() { return state.sandbox || DEFAULT_MODEL; }
  function impliedOf(row, model) {
    var m = model || DEFAULT_MODEL;
    var growth = Math.min(m.growth_cap, Math.max(m.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * m.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? m.unknown_age_days : row.age_days;
    var maturity = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
    var damp = Math.pow(row.tvl_usd / m.size_reference, m.size_exponent - 1);
    damp = Math.min(m.size_dampener_max, Math.max(m.size_dampener_min, damp));
    return { implied: Math.max(1, Math.round(row.tvl_usd * m.base_multiple * damp * growthMult * maturity)), dampener: damp, growthMult: growthMult, maturity: maturity };
  }

  // Farm plans: the same derivation main.ts writes to board.json.
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function weeklyActionFor(p) {
    var c = (p.category || '').toLowerCase();
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'a supply, a borrow or a repayment';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('farm') >= 0 || c.indexOf('leveraged') >= 0) return 'a swap or a liquidity change';
    if (c.indexOf('bridge') >= 0) return 'a bridge or a swap on the destination chain';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'a stake, an unstake or a claim of rewards';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0) return 'a trade or a close of a position';
    if (c.indexOf('prediction') >= 0) return 'a market position or a settlement';
    if (c.indexOf('rwa') >= 0) return 'a mint, a hold check or a redemption';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('vault') >= 0) return 'a deposit or a rebalance check';
    return 'a deposit, a swap or a vote';
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0 || c.indexOf('uncollateralized') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0 || c.indexOf('liquidity manager') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0 || c.indexOf('options') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedged trade.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 || c.indexOf('onchain capital') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0 || c.indexOf('algo-stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    if (c.indexOf('launchpad') >= 0) return "Join " + name + "'s next sale on " + chain + ' with $' + capital + ' and hold the allocation.';
    if (c.indexOf('payment') >= 0) return 'Pay $' + capital + ' through ' + name + ' on ' + chain + ' and keep the receipt.';
    if (c.indexOf('privacy') >= 0) return 'Move $' + capital + " through " + name + "'s private pool on " + chain + ' and keep the note.';
    if (c.indexOf('ai agent') >= 0 || c.indexOf('decentralized ai') >= 0) return 'Run $' + capital + ' through ' + name + "'s agent task on " + chain + ' and keep the output.';
    if (c.indexOf('nft marketplace') >= 0) return 'List or buy one item on ' + name + ' with $' + capital + ' and keep the receipt.';
    if (c.indexOf('token locker') >= 0) return 'Lock $' + capital + ' of tokens in ' + name + ' on ' + chain + ' and keep the lock receipt.';
    if (c.indexOf('index') >= 0) return 'Buy $' + capital + ' of the ' + name + ' index on ' + chain + ' and hold the shares.';
    if (c.indexOf('governance') >= 0) return 'Deposit $' + capital + ' into ' + name + ' on ' + chain + ' and vote on one proposal.';
    if (c.indexOf('basis trad') >= 0) return 'Open $' + capital + ' of the basis position ' + name + ' runs on ' + chain + ' and hold it.';
    if (c.indexOf('synthetic') >= 0) return 'Mint $' + capital + ' of the synthetic asset on ' + name + ' and hold it.';
    if (c.indexOf('chain') >= 0) return 'Use $' + capital + ' of ' + name + "'s own app on " + chain + ' and keep the position open.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var weekly = weeklyActionFor(p);
    var growth = (p.change_7d === null || p.change_7d === undefined) ? 0 : p.change_7d;
    var riskStep = (p.change_7d !== null && growth <= -20)
      ? { text: 'Its TVL fell ' + Math.abs(growth).toFixed(1) + '% in seven days, so keep this first position small at $' + capital + " and check the protocol's own announcements before adding more.", cost: 'the $' + capital + ' stays in the position', time: '10 minutes to check' }
      : { text: "Check the protocol's own points or rewards page once a week and confirm your activity is counted.", cost: 'no fee to check', time: '10 minutes a week' };
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' },
      { text: 'Make one qualifying action each week, such as ' + weekly + ', so the position stays active.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      riskStep,
      { text: "Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
      { text: 'Set a calendar reminder for the claim window and write the wallet, the dates and every transaction in a farm log; unwind the position if its TVL falls another 20% in a week.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('wl') === '1') state.watchlistOnly = true;
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tab !== 'board') params.set('tab', state.tab);
    if (state.watchlistOnly) params.set('wl', '1');
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  // The rows the current tab and filters show, with the sandbox model applied when it is on.
  function viewRows() {
    var list;
    if (state.tab === 'board') list = DATA.rows.slice();
    else if (state.tab === 'live') list = [];
    else if (state.tab === 'setaside') list = [];
    else {
      var sec = SECTION[state.tab];
      list = sec ? sec.slugs.map(function (s) { return bySlug[s]; }).filter(Boolean) : DATA.rows.slice();
    }
    var q = state.q.trim().toLowerCase();
    list = list.filter(function (r) {
      if (state.watchlistOnly && !r.on_watchlist) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && !(r.chains || []).includes(state.chain)) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
    var m = modelOf();
    list = list.map(function (r) {
      var c = impliedOf(r, m);
      return { row: r, implied: c.implied };
    });
    return list;
  }
  function sortedView(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var ra = a.row, rb = b.row, av, bv;
      if (key === 'name') { av = ra.name.toLowerCase(); bv = rb.name.toLowerCase(); }
      else if (key === 'tvl') { av = ra.tvl_usd; bv = rb.tvl_usd; }
      else if (key === 'growth') { av = ra.change_7d === null ? -Infinity : ra.change_7d; bv = rb.change_7d === null ? -Infinity : rb.change_7d; }
      else if (key === 'age') { av = ra.age_days === null ? Infinity : ra.age_days; bv = rb.age_days === null ? Infinity : rb.age_days; }
      else { av = a.implied; bv = b.implied; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return ra.slug < rb.slug ? -1 : ra.slug > rb.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { text: 'Launch Radar' }), el('small', { text: 'token launch radar' })),
      el('div', { class: 'top-meta' },
        el('span', { class: 'pill' }, 'Snapshot ', el('b', { text: DATA.as_of })),
        el('span', { class: 'pill' }, 'DefiLlama protocol index'),
        el('span', { class: 'pill' }, el('b', { text: DATA.model_version }), ' model')
      )
    );
  }

  function ticker() {
    var sec = SECTION.flows;
    var items = (sec ? sec.slugs.slice(0, 6) : []).map(function (slug) {
      var r = bySlug[slug];
      if (!r) return null;
      // The dollar flow over seven days: TVL now minus TVL then, where TVL then is TVL now
      // divided by (1 + growth). TVL x growth alone overstates a huge rise.
      var g = r.change_7d === null ? 0 : r.change_7d / 100;
      var flow = (r.tvl_usd * g) / (1 + g);
      return el('div', { class: 'tick' },
        el('span', { class: 't-name', text: r.name }),
        el('span', { class: 't-flow num ' + (flow >= 0 ? 'pos' : 'neg'), text: fmtSignedUsd(flow) + ' in 7d' })
      );
    }).filter(Boolean);
    return el('div', { class: 'ticker' }, items);
  }

  function lede() {
    var newCount = SECTION.new ? SECTION.new.slugs.length : 0;
    var hotCount = SECTION.hot ? SECTION.hot.slugs.length : 0;
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', null, DATA.watchlist_size + ' watchlist protocols, ', el('span', { class: 'accent', text: 'ranked by implied value' })),
        el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The board adds every other protocol that may still launch a token, and sets aside the wrapped, staked and bridged products whose token already trades. Implied value is a model, not a promise.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) }), el('small', { text: DATA.early_size + ' below the floor' })),
        el('div', { class: 'fact' }, el('span', { text: 'Total implied value' }), el('b', { text: fmtUsd(DATA.total_implied_usd) }), el('small', { text: 'across the board' })),
        el('div', { class: 'fact' }, el('span', { text: 'New / hot' }), el('b', { text: newCount + ' / ' + hotCount }), el('small', { text: DATA.set_aside_size + ' set aside, ' + DATA.live_size + ' live' }))
      )
    );
  }

  function charts() {
    var top = DATA.rows.slice(0, 10);
    var max = top.length ? top[0].implied_value_usd : 1;
    var topChart = el('div', { class: 'chart' },
      el('h3', { text: 'Top 10 by implied value' }),
      el('p', { class: 'sub', text: 'The board\u2019s head: the ten protocols the model values most.' }),
      top.map(function (r) {
        return el('div', { class: 'bar-row' },
          el('span', { class: 'b-label', text: '#' + r.rank + ' ' + r.name }),
          el('div', { class: 'b-track' }, el('div', { class: 'b-fill', style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'b-val', text: fmtUsd(r.implied_value_usd) })
        );
      })
    );
    var catChart = el('div', { class: 'chart' },
      el('h3', { text: 'Where the TVL sits' }),
      el('p', { class: 'sub', text: 'Share of the ranked board\u2019s TVL by category.' }),
      DATA.category_share.map(function (b) {
        return el('div', { class: 'bar-row' },
          el('span', { class: 'b-label', text: b.label }),
          el('div', { class: 'b-track' }, el('div', { class: 'b-fill violet', style: 'width:' + Math.max(3, Math.round(b.share_pct)) + '%' })),
          el('span', { class: 'b-val', text: b.share_pct.toFixed(1) + '%' })
        );
      })
    );
    return el('div', { class: 'charts' }, topChart, catChart);
  }

  var TABS = [
    ['board', 'Board'], ['watchlist', 'Watchlist'], ['new', 'New'], ['hot', 'Hot'],
    ['nearing', 'Nearing launch'], ['flows', 'Flows'], ['risk', 'Risk watch'],
    ['live', 'Live token'], ['setaside', 'Set aside']
  ];

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var catSel = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    catSel.addEventListener('change', function () { state.category = catSel.value; writeHash(); render(); });
    var chainSel = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); })
    );
    chainSel.addEventListener('change', function () { state.chain = chainSel.value; writeHash(); render(); });
    var wl = el('label', { class: 'check' },
      el('input', { type: 'checkbox', checked: state.watchlistOnly ? 'checked' : null }),
      'Watchlist only'
    );
    wl.querySelector('input').addEventListener('change', function (e) { state.watchlistOnly = e.target.checked; writeHash(); render(); });
    var tabs = el('div', { class: 'tabs' }, TABS.map(function (t) {
      return el('button', { type: 'button', 'aria-pressed': state.tab === t[0] ? 'true' : 'false', text: t[1], onclick: function () { state.tab = t[0]; writeHash(); render(); } });
    }));
    var countText = state.tab === 'live' ? DATA.live.length + ' live-token protocols'
      : state.tab === 'setaside' ? DATA.set_aside.length + ' set aside'
      : viewRows().length + ' rows shown';
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), catSel),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSel),
      wl,
      tabs,
      el('span', { class: 'count', text: countText })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function isNew(r) {
    if (!r.listed_at) return false;
    var listed = Date.parse(r.listed_at + 'T00:00:00Z');
    var asOf = Date.parse(DATA.as_of + 'T00:00:00Z');
    return asOf - listed <= 180 * 86400000;
  }
  function isHot(r) { return r.change_7d !== null && r.change_7d >= 15; }

  function riskBadge(r) {
    if (r.risk_level === 'high') return el('span', { class: 'status high', text: 'high' });
    if (r.risk_level === 'watch') return el('span', { class: 'status watch', text: 'watch' });
    return el('span', { class: 'status', text: 'steady' });
  }

  function boardTable() {
    var list = sortedView(viewRows());
    var caption = state.tab === 'board'
      ? 'Pre-token protocols that may still launch a token, strongest implied value first. Select a row for its model and farm plan.'
      : (SECTION[state.tab] ? SECTION[state.tab].note + ' Select a row for its model and farm plan.' : '');
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.watchlistOnly = false; writeHash(); render(); } })
      ));
    }
    var max = 1;
    list.forEach(function (x) { if (x.implied > max) max = x.implied; });
    var tbody = el('tbody');
    list.forEach(function (x) {
      var r = x.row;
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        class: r.rank <= 3 && state.sort === 'implied' && state.dir === -1 ? 'top3' : null,
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', null, r.name,
            r.on_watchlist ? el('span', { class: 'tag wl', text: 'WATCHLIST' }) : null,
            isNew(r) ? el('span', { class: 'tag new', text: 'NEW' }) : null,
            isHot(r) ? el('span', { class: 'tag hot', text: 'HOT' }) : null
          ),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((x.implied / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(x.implied) })
        )),
        el('td', null, riskBadge(r)),
        el('td', null, el('span', { class: 'status pre', text: 'no token' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: caption }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: 'Risk' }),
            el('th', { scope: 'col', text: 'Token' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status live', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They are set aside from the pre-token ranking.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function setAsideTable() {
    var tbody = el('tbody');
    DATA.set_aside.forEach(function (r) {
      tbody.appendChild(el('tr', null,
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', null, el('span', { class: 'status set', text: r.reason }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Set aside from the ranking: wrapped, staked and bridged products of a token that already trades, centralised exchanges and versioned pools. They cannot launch a token of their own.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Why it is set aside' }))),
          tbody
        )
      )
    );
  }

  function slider(id, label, min, max, step, value, format) {
    var out = el('output', { for: id, text: format(value) });
    var input = el('input', { type: 'range', id: id, min: String(min), max: String(max), step: String(step), value: String(value), 'aria-label': label });
    input.addEventListener('input', function () { out.textContent = format(parseFloat(input.value)); });
    input.addEventListener('change', function () {
      var next = Object.assign({}, modelOf());
      next[id] = parseFloat(input.value);
      state.sandbox = next;
      render();
    });
    return el('div', null, el('label', { for: id }, label + ' ', out), input);
  }

  function modelPanel() {
    var m = DEFAULT_MODEL;
    var active = state.sandbox !== null;
    var sandbox = el('div', { class: 'sandbox' },
      slider('base_multiple', 'Base multiple', 0.1, 0.5, 0.05, (active ? state.sandbox.base_multiple : m.base_multiple), function (v) { return v.toFixed(2) + 'x TVL'; }),
      slider('growth_weight', 'Growth weight', 0, 1, 0.1, (active ? state.sandbox.growth_weight : m.growth_weight), function (v) { return v.toFixed(1); }),
      slider('size_exponent', 'Size exponent', 0.7, 1, 0.05, (active ? state.sandbox.size_exponent : m.size_exponent), function (v) { return v.toFixed(2); }),
      slider('maturity_range', 'Maturity range', 0, 0.8, 0.05, (active ? state.sandbox.maturity_range : m.maturity_range), function (v) { return v.toFixed(2); })
    );
    var reset = active
      ? el('button', { class: 'button', type: 'button', text: 'Reset to the submitted model', onclick: function () { state.sandbox = null; render(); } })
      : null;
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'Every row is scored by one function of the snapshot figures. No protocol name is special-cased, and no row is hand-picked.' }),
      el('div', { class: 'formula' },
        'implied = round( tvl_usd x ' + m.base_multiple + ' x (tvl_usd / $1B)^(' + (m.size_exponent - 1).toFixed(2) + ') x (1 + clamp(change_7d, ' + m.growth_floor + ', ' + m.growth_cap + ') / 100 x ' + m.growth_weight + ') x (' + m.maturity_floor + ' + min(age_days, ' + m.maturity_days + ') / ' + m.maturity_days + ' x ' + m.maturity_range + ') )'
      ),
      el('p', { class: 'sub', text: 'TVL and seven-day growth come from the snapshot. Age is the time since the protocol was first listed, the best record of how long it has run with no token; an unlisted age uses ' + m.unknown_age_days + ' days. The size dampener says a dollar of TVL is worth less in a giant protocol, because the launch is shared among more farmers. The early radar is every rankable pre-token protocol, below the watchlist floor or above it, and the live-token protocols are set aside with their market caps shown.' }),
      el('h2', { text: 'Model sandbox' }),
      el('p', { class: 'sub', text: 'Move a slider and the board re-ranks live. The sandbox changes this view only: the submitted board is the model above.' }),
      sandbox,
      reset,
      active ? el('p', { class: 'note', text: 'Sandbox active: the implied values on this page are recomputed with your settings, not the submitted model.' }) : null
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function openDetail(slug) {
    var row = bySlug[slug];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var c = impliedOf(row, DEFAULT_MODEL);
    var steps = farmSteps(row);
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + (row.on_watchlist ? '  ·  on the watchlist' : '') }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      row.risk_flags.length ? el('div', { class: 'flags' }, row.risk_flags.map(function (f) { return el('span', { class: 'flag', text: f }); })) : null,
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Size dampener' }), el('b', { class: 'num', text: String(row.size_dampener) })),
        el('div', null, el('span', { text: 'Growth multiplier' }), el('b', { class: 'num', text: String(row.growth_multiplier) })),
        el('div', null, el('span', { text: 'Maturity multiplier' }), el('b', { class: 'num', text: String(row.maturity_multiplier) })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) })),
        el('div', null, el('span', { text: 'Risk' }), el('b', { class: 'num', text: row.risk_level })),
        el('div', null, el('span', { text: 'Listed' }), el('b', { class: 'num', text: row.listed_at || 'unknown' }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the same function scores every protocol. The page recomputes this row as ' + fmtUsd(c.implied) + (c.implied === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board: the data would be stale.') + ' This is an estimate, not a price.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(ticker());
    shell.appendChild(lede());
    shell.appendChild(charts());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'live' ? liveTable() : state.tab === 'setaside' ? setAsideTable() : boardTable());
    if (state.tab === 'board' || (SECTION[state.tab] && state.tab !== 'live' && state.tab !== 'setaside')) shell.appendChild(modelPanel());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
