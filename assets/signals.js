/* 訊號成績頁:讀 data/signals.json(決策日誌匯出)與 data/trades.json(真金試跑彙總),全部在瀏覽器算 */
const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const pct = v => `${(v * 100).toFixed(1)}%`;
const usd = v => `$${Math.round(v).toLocaleString('en-US')}`;
const mc = v => v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : `$${(v / 1e3).toFixed(1)}K`;
const xf = v => v == null ? '–' : `${v.toFixed(2)}x`;
const twTime = ts => {
  const d = new Date((ts + 8 * 3600) * 1000);
  return `${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
};
const DEC = { skip: '略過', enter: '進場', ai_enter: 'AI 進場', ai_skip: 'AI 略過', hold_scout: '保留試單' };
const DEX = { sol: 'solana', rh: 'robinhood', bsc: 'bsc', base: 'base', eth: 'ethereum' };
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

function rate(list) {
  const n = list.length;
  return { n, r2: n ? list.filter(x => x.x >= 2).length / n : 0, r5: n ? list.filter(x => x.x >= 5).length / n : 0 };
}

function chart(title, note, groups) {
  const max = Math.max(...groups.map(g => g.r2), 0.01);
  return `<section class="chart"><h3>${esc(title)}</h3><p class="meta">${esc(note)}</p>${groups.map(g => `
    <div class="bar"><span class="bl">${esc(g.label)}</span>
      <span class="bt"><i style="width:${(g.r2 / max) * 100}%"></i></span>
      <span class="bv">${pct(g.r2)} <small>(5x ${pct(g.r5)} · ${g.n} 筆)</small></span></div>`).join('')}</section>`;
}

async function main() {
  const [sig, tr] = await Promise.all(['data/signals.json', 'data/trades.json'].map(p => fetch(p, { cache: 'no-store' }).then(r => r.json())));
  const F = sig.meta.fields;
  const rows = sig.rows.map(r => Object.fromEntries(F.map((k, i) => [k, r[i]])))
    .map(r => ({ ...r, x: r.max_x_72h }));
  document.getElementById('asof').textContent =
    `${twTime(rows[0].ts).slice(0, 5)} ~ ${twTime(rows[rows.length - 1].ts).slice(0, 5)} · 資料截至 ${sig.meta.asof}(台灣時間)· ${sig.meta.note}`;

  const all = rate(rows);
  const x24 = rows.map(r => r.x_24h).filter(v => v);
  document.getElementById('kpi').innerHTML = [
    ['記錄的訊號', `${rows.length.toLocaleString()} 筆`, '每個錢包第一次買進都記'],
    ['72h 內碰到 2 倍', pct(all.r2), `5 倍:${pct(all.r5)}`],
    ['24 小時後中位數', `${median(x24).toFixed(2)}x`, `只有 ${pct(x24.filter(v => v > 1).length / x24.length)} 還在成本以上`],
    ['試單進場的 2 倍率', pct(rate(rows.filter(r => r.kind === '試單' && r.decision === 'enter')).r2), '略過的只有 ' + pct(rate(rows.filter(r => r.kind === '試單' && r.decision === 'skip')).r2)]
  ].map(([k, v, n]) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div><div class="n">${n}</div></div>`).join('');

  const by = (label, f) => ({ label, ...rate(rows.filter(f)) });
  document.getElementById('charts').innerHTML = [
    chart('觸發錢包的分數(WQ)', '50~85 分略好;最高分那組沒有更好', [
      by('WQ < 30', r => r.wq < 30), by('30 ~ 49', r => r.wq >= 30 && r.wq < 50), by('50 ~ 69', r => r.wq >= 50 && r.wq < 70),
      by('70 ~ 84', r => r.wq >= 70 && r.wq < 85), by('85 以上', r => r.wq >= 85)]),
    chart('同時買進的獨立錢包數', '越多人一起買，反而越不準:等到 3 人都買，價格已經漲過一段', [
      by('1 個', r => r.n_wallets === 1), by('2 個', r => r.n_wallets === 2), by('3 個以上', r => r.n_wallets >= 3)]),
    chart('訊號當下的市值', '市值越小，越容易翻倍(也越容易歸零)', [
      by('< $50K', r => r.mc0 < 5e4), by('$50K ~ 150K', r => r.mc0 >= 5e4 && r.mc0 < 15e4), by('$150K ~ 400K', r => r.mc0 >= 15e4 && r.mc0 < 4e5),
      by('$400K ~ 2M', r => r.mc0 >= 4e5 && r.mc0 < 2e6), by('> $2M', r => r.mc0 >= 2e6)]),
    chart('系統的決定', '試單規則挑中的比略過的好;共識倉的 AI 判斷樣本太少，還看不出效果', [
      by('試單 · 進場', r => r.kind === '試單' && r.decision === 'enter'), by('試單 · 略過', r => r.kind === '試單' && r.decision === 'skip'),
      by('共識 · 進場', r => r.kind === '共識' && /enter/.test(r.decision)), by('共識 · 略過', r => r.kind === '共識' && /skip/.test(r.decision)),
      by('單一錢包 · 只記錄', r => r.kind === '單一錢包')])
  ].join('');

  const tot = tr.groups.reduce((a, g) => ({ n: a.n + g.n, cost: a.cost + g.cost, back: a.back + g.back, win: a.win + g.win }), { n: 0, cost: 0, back: 0, win: 0 });
  document.getElementById('tr-lead').textContent =
    `${tr.period}。成交速度中位數 ${(tr.latency_ms.median / 1000).toFixed(2)} 秒(p90 ${(tr.latency_ms.p90 / 1000).toFixed(2)} 秒),${tr.fails.total} 筆下單有 ${tr.fails.buy + tr.fails.sell} 筆失敗。最大贏家:${tr.top.map(t => `${t[0]} ${t[1]}x`).join('、')}。`;
  const line = g => `<tr><td>${esc(g.name)}</td><td class="t">${g.n}</td><td class="t">${usd(g.cost)}</td><td class="t">${usd(g.back)}</td>
    <td class="t ${g.back >= g.cost ? 'up' : 'k-sell'}">${g.back >= g.cost ? '+' : '−'}${usd(Math.abs(g.back - g.cost))}(${((g.back / g.cost - 1) * 100).toFixed(1)}%)</td><td class="t">${g.win} / ${g.n}</td></tr>`;
  document.getElementById('trades').innerHTML = `<tr><th>倉位類型</th><th>筆數</th><th>投入</th><th>拿回</th><th>損益</th><th>賺錢筆數</th></tr>`
    + tr.groups.map(line).join('') + line({ ...tot, name: '合計' });

  const kinds = [...new Set(rows.map(r => r.kind))], chains = [...new Set(rows.map(r => r.chain))];
  const fk = document.getElementById('f-kind'), fc = document.getElementById('f-chain'), fw = document.getElementById('f-wq'), f2 = document.getElementById('f-2x');
  kinds.forEach(k => fk.add(new Option(k, k))); chains.forEach(c => fc.add(new Option(c, c)));
  let limit = 100;
  const draw = () => {
    const list = rows.filter(r => (!fk.value || r.kind === fk.value) && (!fc.value || r.chain === fc.value)
      && r.wq >= (+fw.value || 0) && (!f2.checked || r.x >= 2)).reverse();
    document.getElementById('count').textContent = `符合 ${list.length.toLocaleString()} 筆,2 倍率 ${pct(rate(list).r2)},顯示最新 ${Math.min(limit, list.length)} 筆`;
    document.getElementById('rows').innerHTML = `<tr><th>時間</th><th>代幣</th><th>鏈</th><th>類型</th><th>決定</th><th>WQ</th><th>錢包數</th><th>市值</th><th>72h 最高</th><th>24h 後</th></tr>`
      + list.slice(0, limit).map(r => `<tr><td class="t">${twTime(r.ts)}</td>
        <td>${DEX[r.chain] ? `<a href="https://dexscreener.com/${DEX[r.chain]}/${encodeURIComponent(r.mint)}" target="_blank" rel="noopener">${esc(r.sym || '?')}</a>` : esc(r.sym)}${r.revived ? ' 🧟' : ''}</td>
        <td>${esc(r.chain)}</td><td>${esc(r.kind)}</td><td>${esc(DEC[r.decision] || r.decision)}</td><td class="t">${r.wq.toFixed(0)}</td><td class="t">${r.n_wallets}</td>
        <td class="t">${mc(r.mc0)}</td><td class="t ${r.x >= 2 ? 'up' : ''}">${xf(r.x)}</td><td class="t ${r.x_24h && r.x_24h < 1 ? 'k-sell' : ''}">${xf(r.x_24h)}</td></tr>`).join('');
    document.getElementById('more').hidden = list.length <= limit;
  };
  [fk, fc, fw, f2].forEach(el => el.addEventListener('input', () => { limit = 100; draw(); }));
  document.getElementById('more').addEventListener('click', () => { limit += 200; draw(); });
  draw();
}

main().catch(e => { document.querySelector('main').insertAdjacentHTML('afterbegin', `<p class="err">讀不到資料(${esc(e.message)})。本機請用 python -m http.server 開啟。</p>`); });
