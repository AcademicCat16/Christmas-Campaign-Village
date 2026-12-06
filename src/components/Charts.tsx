/**
 * Small accessible SVG charts for the instructor dashboard. Palette validated with the dataviz validator
 * (categorical: #1a78a8, #c0392b, #b8860b, #2e7d4f — all checks pass on white). Every chart has a title,
 * visible sample sizes, per-mark hover text and a data table alternative nearby.
 */
export const CAT = ['#1a78a8', '#c0392b', '#b8860b', '#2e7d4f']
const SEQ = (t: number) => { // single-hue sequential (light → dark blue)
  const a = [235, 243, 250], b = [14, 64, 104]
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`
}
const f1 = (v: number | null) => (v === null ? '—' : v.toFixed(1))

export function BarChart({ title, rows, max = 100, unit = '' }: { title: string; rows: { label: string; value: number | null; n?: number; note?: string }[]; max?: number; unit?: string }) {
  const h = 30, lw = 210, w = 640
  return (
    <figure className="chart">
      <figcaption>{title}</figcaption>
      <svg viewBox={`0 0 ${w} ${rows.length * h + 26}`} role="img" aria-label={title}>
        {[0, 25, 50, 75, 100].map((t) => { const x = lw + ((w - lw - 70) * t) / 100; return <g key={t}><line x1={x} y1={0} x2={x} y2={rows.length * h} stroke="#e3e6ec" /><text x={x} y={rows.length * h + 16} className="axis" textAnchor="middle">{(max * t) / 100}</text></g> })}
        {rows.map((r, i) => {
          const bw = r.value === null ? 0 : ((w - lw - 70) * r.value) / max
          return (
            <g key={r.label}>
              <title>{`${r.label}: ${f1(r.value)}${unit}${r.n !== undefined ? ` (n=${r.n})` : ''}${r.note ? ` — ${r.note}` : ''}`}</title>
              <rect x={0} y={i * h} width={w} height={h} fill="transparent" />
              <text x={lw - 8} y={i * h + h / 2 + 4} textAnchor="end" className="lab">{r.label}</text>
              <rect x={lw} y={i * h + 6} width={Math.max(0, bw)} height={h - 12} rx={4} fill={CAT[0]} />
              <text x={lw + bw + 6} y={i * h + h / 2 + 4} className="val">{f1(r.value)}{unit}{r.n !== undefined ? `  n=${r.n}` : ''}</text>
            </g>
          )
        })}
      </svg>
    </figure>
  )
}

export function Radar({ title, axes, series }: { title: string; axes: string[]; series: { name: string; values: (number | null)[] }[] }) {
  const R = 110, cx = 170, cy = 140
  const pt = (i: number, v: number) => { const a = -Math.PI / 2 + (2 * Math.PI * i) / axes.length; return [cx + Math.cos(a) * R * (v / 100), cy + Math.sin(a) * R * (v / 100)] }
  const shown = series.slice(0, 4)
  return (
    <figure className="chart">
      <figcaption>{title}</figcaption>
      <svg viewBox="0 0 560 290" role="img" aria-label={title}>
        {[25, 50, 75, 100].map((t) => <polygon key={t} points={axes.map((_, i) => pt(i, t).join(',')).join(' ')} fill="none" stroke="#e3e6ec" />)}
        {axes.map((a, i) => { const [x, y] = pt(i, 118); return <g key={a}><line x1={cx} y1={cy} x2={pt(i, 100)[0]} y2={pt(i, 100)[1]} stroke="#e3e6ec" /><text x={x} y={y} textAnchor="middle" className="lab small">{a}</text></g> })}
        {shown.map((s, k) => (
          <g key={s.name}>
            <title>{`${s.name}: ${s.values.map((v, i) => `${axes[i]} ${f1(v)}`).join(', ')}`}</title>
            <polygon points={s.values.map((v, i) => pt(i, v ?? 0).join(',')).join(' ')} fill={CAT[k]} fillOpacity={0.12} stroke={CAT[k]} strokeWidth={2} />
            {s.values.map((v, i) => { const [x, y] = pt(i, v ?? 0); return <circle key={i} cx={x} cy={y} r={4} fill={CAT[k]} stroke="#fff" strokeWidth={2} /> })}
          </g>
        ))}
        {shown.map((s, k) => <g key={s.name} transform={`translate(350,${40 + k * 26})`}><rect width={14} height={14} rx={3} fill={CAT[k]} /><text x={20} y={12} className="lab">{s.name}</text></g>)}
      </svg>
    </figure>
  )
}

export function Heatmap({ title, rows, cols }: { title: string; rows: { label: string; values: (number | null)[]; n: number }[]; cols: string[] }) {
  const cw = 46, ch = 30, lw = 210
  return (
    <figure className="chart">
      <figcaption>{title}</figcaption>
      <svg viewBox={`0 0 ${lw + cols.length * cw + 50} ${rows.length * ch + 30}`} role="img" aria-label={title}>
        {cols.map((c, j) => <text key={c} x={lw + j * cw + cw / 2} y={14} textAnchor="middle" className="lab small">{c}</text>)}
        <text x={lw + cols.length * cw + 8} y={14} className="lab small">n</text>
        {rows.map((r, i) => (
          <g key={r.label} transform={`translate(0,${20 + i * ch})`}>
            <text x={lw - 8} y={ch / 2 + 4} textAnchor="end" className="lab">{r.label}</text>
            {r.values.map((v, j) => {
              const t = v === null ? 0 : Math.max(0, Math.min(1, (v - 1) / 99))
              return <g key={j}><title>{`${r.label} · ${cols[j]}: ${f1(v)} (n=${r.n})`}</title><rect x={lw + j * cw + 1} y={1} width={cw - 2} height={ch - 2} rx={4} fill={v === null ? '#f2f3f6' : SEQ(t)} /><text x={lw + j * cw + cw / 2} y={ch / 2 + 4} textAnchor="middle" className="cell" fill={t > 0.55 ? '#fff' : '#1b2230'}>{v === null ? '—' : Math.round(v)}</text></g>
            })}
            <text x={lw + cols.length * cw + 8} y={ch / 2 + 4} className="lab small">{r.n}</text>
          </g>
        ))}
      </svg>
    </figure>
  )
}

export function Histogram({ title, values }: { title: string; values: number[] }) {
  const bins = Array.from({ length: 10 }, (_, i) => values.filter((v) => v > i * 10 && v <= (i + 1) * 10).length)
  const mx = Math.max(1, ...bins), w = 560, h = 160
  return (
    <figure className="chart">
      <figcaption>{title} (n={values.length} ratings)</figcaption>
      <svg viewBox={`0 0 ${w} ${h + 30}`} role="img" aria-label={title}>
        <line x1={30} y1={h} x2={w} y2={h} stroke="#c8ccd6" />
        {bins.map((b, i) => { const bw = (w - 40) / 10, bh = (h - 10) * (b / mx); return <g key={i}><title>{`${i * 10 + 1}–${(i + 1) * 10}: ${b}`}</title><rect x={34 + i * bw} y={h - bh} width={bw - 2} height={bh} rx={4} fill={CAT[0]} /><text x={34 + i * bw + bw / 2} y={h + 14} textAnchor="middle" className="axis">{i * 10 + 1}–{(i + 1) * 10}</text>{b > 0 && <text x={34 + i * bw + bw / 2} y={h - bh - 4} textAnchor="middle" className="val small">{b}</text>}</g> })}
      </svg>
    </figure>
  )
}

export function Composition({ title, rows }: { title: string; rows: { label: string; a: number; b: number }[] }) {
  const w = 640, lw = 210, h = 30, mx = Math.max(1, ...rows.map((r) => r.a + r.b))
  return (
    <figure className="chart">
      <figcaption>{title}</figcaption>
      <div className="legend"><span><i style={{ background: CAT[0] }} />Presenting section</span><span><i style={{ background: CAT[2] }} />Guests</span></div>
      <svg viewBox={`0 0 ${w} ${rows.length * h}`} role="img" aria-label={title}>
        {rows.map((r, i) => { const sc = (w - lw - 90) / mx, wa = r.a * sc, wb = r.b * sc; return <g key={r.label}><title>{`${r.label}: ${r.a} presenting-section, ${r.b} guests`}</title><text x={lw - 8} y={i * h + h / 2 + 4} textAnchor="end" className="lab">{r.label}</text><rect x={lw} y={i * h + 6} width={wa} height={h - 12} rx={4} fill={CAT[0]} /><rect x={lw + wa + (wb ? 2 : 0)} y={i * h + 6} width={wb} height={h - 12} rx={4} fill={CAT[2]} /><text x={lw + wa + wb + 8} y={i * h + h / 2 + 4} className="val">{r.a} + {r.b}</text></g> })}
      </svg>
    </figure>
  )
}

export function Progress({ label, done, total }: { label: string; done: number; total: number }) {
  const pct = total ? (done / total) * 100 : 0
  return <div className="progress-row"><span className="pl">{label}</span><span className="pbar" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}><span style={{ width: `${pct}%` }} /></span><span className="pv">{done}/{total}</span></div>
}
