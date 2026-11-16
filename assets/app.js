/* 首頁卡片、案例頁與流向圖。內容全部來自 cases/*.json(AGENTS.md §2),這裡不寫死任何案例。 */
const TAG_COLOR = {
  '拆批轉出': 'var(--teal)', '跨鏈': 'var(--violet)', '換成 BTC': 'var(--orange)', '市場賣出': 'var(--red)',
  '被擋 / 退款': 'var(--orange)', '同秒買入': 'var(--red)', '迷因幣上線': 'var(--blue)', '交易所兌現': 'var(--gold)'
};
const ROLE = {
  source: { zh: '起點', color: 'var(--red)' }, wallet: { zh: '錢包', color: 'var(--red)' }, group: { zh: '一群錢包', color: 'var(--red)' },
  service: { zh: '服務 / 協議', color: 'var(--violet)' }, btc: { zh: 'BTC 地址', color: 'var(--orange)' },
  exit: { zh: '兌現出口', color: 'var(--gold)' }, blocked: { zh: '被擋 / 退回', color: 'var(--red)' }
};
const EDGE = { flow: 'var(--teal)', sell: 'var(--red)', fail: 'var(--orange)', link: 'var(--muted)' };

const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const short = a => (a && a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a || '');
const explorer = (chain, a) => chain === 'btc' ? `https://mempool.space/address/${a}`
  : chain === 'eth' ? `https://etherscan.io/address/${a}` : `https://solscan.io/account/${a}`;
const textW = (s, size) => [...String(s)].reduce((w, ch) => w + (ch.charCodeAt(0) > 0x2e7f ? size : size * 0.58), 0);
const tagHtml = t => `<span class="tag" style="color:${TAG_COLOR[t] || 'var(--muted)'}">${esc(t)}</span>`;

async function getJSON(path) {
  const r = await fetch(path, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${path}:HTTP ${r.status}`);
  return r.json();
}

async function renderIndex() {
  const box = document.getElementById('cards');
  try {
    const { cases } = await getJSON('cases/index.json');
    box.innerHTML = cases.map(c => `<a class="card" href="case.html?c=${encodeURIComponent(c.slug)}">
      <div class="meta">${esc(c.date)} · <span class="status">${esc(c.status)}</span></div>
      <h3>${esc(c.title)}</h3><p>${esc(c.summary)}</p>
      <div class="tags">${(c.tags || []).map(tagHtml).join('')}</div></a>`).join('');
  } catch (e) {
    box.innerHTML = `<p class="err">讀不到案例清單(${esc(e.message)})。本機請用 python -m http.server 開啟。</p>`;
  }
}

/* 流向圖:每個點的欄位(col)由案例檔指定,錢往右流;同欄的點由上往下排、整欄置中 */
function drawGraph(c) {
  const R = 22, COLW = 220, ROWH = 116, PADX = 110, PADY = 46;
  const cols = {};
  c.nodes.forEach(n => (cols[n.col] = cols[n.col] || []).push(n));
  const maxCol = Math.max(...c.nodes.map(n => n.col));
  const maxRows = Math.max(...Object.values(cols).map(l => l.length));
  const pos = {};
  Object.entries(cols).forEach(([col, list]) => list.forEach((n, i) => {
    pos[n.id] = { x: PADX + col * COLW, y: PADY + (i + (maxRows - list.length) / 2) * ROWH, n };
  }));
  const W = PADX * 2 + maxCol * COLW, H = PADY + (maxRows - 1) * ROWH + 110;
  const placed = Object.values(pos).map(p => {
    const half = Math.max(R, textW(p.n.name, 13) / 2, textW(p.n.note || '', 11.5) / 2) + 4;
    return [p.x - half, p.y - R - 2, p.x + half, p.y + R + 58];
  });
  const hit = (r, s) => r[0] < s[2] && s[0] < r[2] && r[1] < s[3] && s[1] < r[3];
  const bez = (p0, p1, t) => {
    const g = (p1[0] - p0[0]) / 2, u = 1 - t;
    const P = [p0, [p0[0] + g, p0[1]], [p1[0] - g, p1[1]], p1];
    return [0, 1].map(k => u * u * u * P[0][k] + 3 * u * u * t * P[1][k] + 3 * u * t * t * P[2][k] + t * t * t * P[3][k]);
  };
  const colorOf = e => (e.kind && EDGE[e.kind]) || (pos[e.to].n.role === 'btc' || pos[e.from].n.role === 'btc' ? 'var(--orange)' : EDGE.flow);
  const markers = Object.entries({ ...EDGE, btc: 'var(--orange)' }).map(([k, col]) =>
    `<marker id="m-${k}" markerWidth="9" markerHeight="9" refX="7.5" refY="4" orient="auto"><path d="M0 0 8 4 0 8z" style="fill:${col}"/></marker>`).join('');
  let paths = '', pills = '';
  c.edges.forEach(e => {
    const a = pos[e.from], b = pos[e.to];
    const col = colorOf(e), mk = e.kind && EDGE[e.kind] ? e.kind : col === 'var(--orange)' ? 'btc' : 'flow';
    const dash = e.kind === 'fail' || e.kind === 'link' ? ' stroke-dasharray="5 5"' : '';
    let d, mid;
    if (b.x > a.x) {
      const p0 = [a.x + R + 3, a.y], p1 = [b.x - R - 7, b.y], g = (p1[0] - p0[0]) / 2;
      d = `M${p0[0]} ${p0[1]} C${p0[0] + g} ${p0[1]} ${p1[0] - g} ${p1[1]} ${p1[0]} ${p1[1]}`;
      mid = t => bez(p0, p1, t);
    } else {                                             // 同欄或往回:從右側繞過去
      const bend = Math.max(a.x, b.x) + R + 70;
      d = `M${a.x + R + 3} ${a.y} C${bend} ${a.y} ${bend} ${b.y} ${b.x + R + 7} ${b.y}`;
      mid = () => [bend - 18, (a.y + b.y) / 2];
    }
    paths += `<path d="${d}" fill="none" style="stroke:${col}" stroke-width="1.7" opacity=".8"${dash} marker-end="url(#m-${mk})"><title>${esc(e.label)}</title></path>`;
    if (!e.label) return;
    const w = textW(e.label, 12.5) + 16, h = 22;
    let spot = null;
    search: for (const off of [0, -24, 24, -48, 48]) {         // 先沿線找空位,找不到再上下錯開
      for (const t of [0.5, 0.4, 0.6, 0.3, 0.7, 0.22, 0.78]) {
        const [cx, y0] = mid(t), cy = y0 + off, r = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
        if (!placed.some(s => hit(r, s))) { spot = [cx, cy, r]; break search; }
      }
    }
    if (!spot) { const [cx, cy] = mid(0.5); spot = [cx, cy, [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2]]; }
    placed.push(spot[2]);
    pills += `<g><rect x="${spot[0] - w / 2}" y="${spot[1] - h / 2}" width="${w}" height="${h}" rx="11" style="fill:var(--panel);stroke:var(--line)"/>
      <text x="${spot[0]}" y="${spot[1] + 4.5}" text-anchor="middle" style="fill:${col};font:500 12.5px var(--mono)">${esc(e.label)}</text></g>`;
  });
  const nodes = Object.values(pos).map(({ x, y, n }) => {
    const role = ROLE[n.role] || ROLE.wallet;
    const ring = n.role === 'blocked' ? ' stroke-dasharray="4 3"' : '';
    const extra = n.role === 'group' || n.many ? `<circle cx="${x}" cy="${y}" r="${R + 5}" fill="none" style="stroke:${role.color}" stroke-width="1.2" opacity=".55"/>` : '';
    const lines = [`<text x="${x}" y="${y + R + 18}" text-anchor="middle" style="fill:var(--fg);font:700 13px var(--sans)">${esc(n.name)}</text>`];
    let ly = y + R + 35;
    if (n.addr) { lines.push(`<text x="${x}" y="${ly}" text-anchor="middle" style="fill:var(--muted);font:500 11.5px var(--mono)">${esc(short(n.addr))}</text>`); ly += 16; }
    if (n.note) lines.push(`<text x="${x}" y="${ly}" text-anchor="middle" style="fill:var(--fg);font:400 11.5px var(--sans)">${esc(n.note)}</text>`);
    const body = `${extra}<circle cx="${x}" cy="${y}" r="${R}" style="fill:var(--panel);stroke:${role.color}" stroke-width="2.4"${ring}/>
      <text x="${x}" y="${y + 5}" text-anchor="middle" style="fill:${role.color};font:700 12px var(--sans)">${esc(role.zh.slice(0, 2))}</text>${lines.join('')}`;
    return n.addr ? `<a href="${explorer(n.chain, n.addr)}" target="_blank" rel="noopener"><title>${esc(n.addr)}</title>${body}</a>` : `<g>${body}</g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(c.title)} 資金流向圖"><defs>${markers}</defs>${paths}${pills}${nodes}</svg>`;
}

async function renderCase() {
  const box = document.getElementById('case');
  const slug = new URLSearchParams(location.search).get('c') || '';
  if (!/^[a-z0-9-]+$/.test(slug)) { box.innerHTML = '<p class="err">網址少了案例代號,請從<a href="index.html">首頁</a>進入。</p>'; return; }
  let c;
  try { c = await getJSON(`cases/${slug}.json`); } catch (e) { box.innerHTML = `<p class="err">找不到這個案例(${esc(e.message)})。</p>`; return; }
  document.title = `${c.title}|鏈上資金追蹤案例庫`;
  const legend = Object.entries(ROLE).filter(([k]) => c.nodes.some(n => n.role === k))
    .map(([, r]) => `<span><i style="border-color:${r.color}"></i>${r.zh}</span>`).join('');
  box.innerHTML = `
    <div class="meta">${esc(c.date)} · <span class="status">${esc(c.status)}</span> · 資料截至 ${esc(c.asof)}(台灣時間)</div>
    <h1>${esc(c.title)}</h1>
    <p class="lead">${esc(c.summary)}</p>
    <div class="tags">${c.tags.map(tagHtml).join('')}</div>
    <div class="stats">${c.stats.map(s => `<div class="stat"><div class="k">${esc(s.label)}</div><div class="v">${esc(s.value)}</div>${s.note ? `<div class="n">${esc(s.note)}</div>` : ''}</div>`).join('')}</div>
    <h2>資金流向</h2>
    <div class="graph">${drawGraph(c)}</div>
    <div class="legend">${legend}<span>點圓圈開區塊瀏覽器</span></div>
    <h2>時間軸</h2>
    <div class="tbl"><table><thead><tr><th>時間</th><th>發生什麼</th></tr></thead><tbody>
      ${c.timeline.map(t => `<tr><td class="t">${esc(t.time)}</td><td class="${t.kind ? 'k-' + esc(t.kind) : ''}">${esc(t.text)}</td></tr>`).join('')}</tbody></table></div>
    <h2>發現</h2>
    <ul class="find">${c.findings.map(f => `<li class="${f.type === 'inference' ? 'inference' : 'fact'}"><b>${f.type === 'inference' ? '推論' : '鏈上事實'}</b>${esc(f.text)}</li>`).join('')}</ul>
    <h2>限制</h2>
    <ul class="plain">${c.caveats.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <h2>地址清單</h2>
    <div class="tbl"><table><thead><tr><th>名稱</th><th>角色</th><th>鏈</th><th>地址</th></tr></thead><tbody>
      ${c.nodes.flatMap(n => [n.addr, ...(n.members || [])].filter(Boolean).map(a => `<tr><td>${esc(n.name)}</td><td>${esc((ROLE[n.role] || {}).zh || n.role)}</td>
      <td>${esc((n.chain || '').toUpperCase())}</td><td class="addr"><a href="${explorer(n.chain, a)}" target="_blank" rel="noopener">${esc(a)}</a></td></tr>`)).join('')}</tbody></table></div>
    <h2>資料來源</h2>
    <ul class="plain">${c.sources.map(s => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a></li>`).join('')}</ul>`;
}

if (document.getElementById('cards')) renderIndex();
if (document.getElementById('case')) renderCase();
