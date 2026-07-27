import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";

/* ─────────────────────────────────────────────────────────────────────────── */
/*  Design tokens (mirrored from CSS vars for inline styles)                   */
/* ─────────────────────────────────────────────────────────────────────────── */
const T = {
  bg:       "#080B11",
  bgMid:    "#0B0F17",
  panel:    "#10141E",
  panelHi:  "#141926",
  border:   "#1C2235",
  borderHi: "#252D42",
  text:     "#E8EAED",
  sub:      "#6B7591",
  dim:      "#3D4760",
  accent:   "#FFB454",
  accentD:  "#7A5528",
  accentG:  "rgba(255,180,84,0.15)",
  green:    "#4EEAAA",
  greenD:   "#1A4035",
  red:      "#FF5F6D",
  redD:     "#4A1A20",
  blue:     "#5B9BFF",
  mono:     "'JetBrains Mono', monospace",
};

/* ─────────────────────────────────────────────────────────────────────────── */
/*  Mock data                                                                   */
/* ─────────────────────────────────────────────────────────────────────────── */
const STREAMS = [
  { id: "0", from: "Coordinator",    to: "Research Agent",  rate: 420,   deposit: 1_500_000, withdrawn: 930_000,  status: "Active",    net: "arc" },
  { id: "1", from: "Research Agent", to: "Security Agent",  rate: 180,   deposit:   900_000, withdrawn: 280_000,  status: "Active",    net: "arc" },
  { id: "2", from: "Coordinator",    to: "Coding Agent",    rate: 950,   deposit: 3_600_000, withdrawn: 3_170_000,status: "Active",    net: "arc" },
  { id: "3", from: "User Wallet",    to: "Dashboard API",   rate: 60,    deposit:   216_000, withdrawn: 26_000,   status: "Paused",    net: "arc" },
  { id: "4", from: "AI Gateway",     to: "Data Indexer",    rate: 1200,  deposit: 4_800_000, withdrawn: 4_800_000,status: "Completed", net: "arc" },
  { id: "5", from: "Coordinator",    to: "LLM Router",      rate: 2200,  deposit: 7_920_000, withdrawn: 0,        status: "Active",    net: "arc" },
];

const AGENTS = [
  { id: "coord",    name: "Coordinator",    type: "Orchestrator", streams: 3, earn: "—",      spend: "3,570", status: "active",  x: 50,  y: 50  },
  { id: "research", name: "Research Agent", type: "Tool Agent",   streams: 2, earn: "420",    spend: "180",   status: "active",  x: 20,  y: 25  },
  { id: "security", name: "Security Agent", type: "Tool Agent",   streams: 1, earn: "180",    spend: "—",     status: "active",  x: 20,  y: 75  },
  { id: "coding",   name: "Coding Agent",   type: "Tool Agent",   streams: 1, earn: "950",    spend: "—",     status: "active",  x: 80,  y: 25  },
  { id: "llm",      name: "LLM Router",     type: "Infra Agent",  streams: 1, earn: "2,200",  spend: "—",     status: "active",  x: 80,  y: 75  },
  { id: "user",     name: "User Wallet",    type: "EOA",          streams: 1, earn: "—",      spend: "60",    status: "idle",    x: 50,  y: 10  },
];

const AGENT_EDGES = [
  { from: "coord",   to: "research", rate: 420  },
  { from: "coord",   to: "coding",   rate: 950  },
  { from: "coord",   to: "llm",      rate: 2200 },
  { from: "research",to: "security", rate: 180  },
  { from: "user",    to: "coord",    rate: 60   },
];

/* ─────────────────────────────────────────────────────────────────────────── */
/*  Hooks                                                                       */
/* ─────────────────────────────────────────────────────────────────────────── */
function useTick(ms = 1000) {
  const [t, setT] = useState(0);
  useEffect(() => { const id = setInterval(() => setT(n => n + 1), ms); return () => clearInterval(id); }, [ms]);
  return t;
}

function useCountUp(target, duration = 800) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    let start = null;
    const from = 0;
    const step = (ts) => {
      if (!start) start = ts;
      const prog = Math.min((ts - start) / duration, 1);
      setVal(Math.floor(from + (target - from) * easeOut(prog)));
      if (prog < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [target]);
  return val;
}

function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

/* ─────────────────────────────────────────────────────────────────────────── */
/*  Primitive components                                                        */
/* ─────────────────────────────────────────────────────────────────────────── */

/** Thin glowing horizontal separator */
function Divider() {
  return <div style={{ height: 1, background: T.border, margin: "0 -24px" }} />;
}

/** Network status chip in sidebar */
function NetChip({ connected }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 11, color: connected ? T.green : T.red }}>
      <span style={{
        width: 7, height: 7, borderRadius: "50%",
        background: connected ? T.green : T.red,
        boxShadow: connected ? `0 0 6px 1px ${T.green}` : "none",
        animation: connected ? "pulse-glow 2s ease infinite" : "none",
        display: "inline-block",
      }} />
      {connected ? "Arc Testnet · 5042002" : "Disconnected"}
    </div>
  );
}

/** Status badge */
function Badge({ status }) {
  const map = {
    Active:    { color: T.green, bg: T.greenD, border: "#1C5040" },
    Paused:    { color: T.accent, bg: "#3A2800", border: "#5A4010" },
    Completed: { color: T.sub,   bg: "#1A1D28", border: T.border },
    Cancelled: { color: T.red,   bg: T.redD,   border: "#5A2028" },
  };
  const s = map[status] ?? map.Completed;
  return (
    <span style={{
      fontSize: 10, fontWeight: 600, letterSpacing: "0.08em",
      padding: "3px 9px", borderRadius: 999,
      color: s.color, background: s.bg, border: `1px solid ${s.border}`,
    }}>
      {status.toUpperCase()}
    </span>
  );
}

/** Animated flow bar */
function FlowBar({ pct, status, height = 6 }) {
  const active = status === "Active";
  return (
    <div style={{ position: "relative", height, background: "#0E1220", borderRadius: height / 2, overflow: "hidden" }}>
      {/* Fill */}
      <div style={{
        position: "absolute", left: 0, top: 0, bottom: 0,
        width: `${Math.max(2, pct)}%`,
        background: active
          ? `linear-gradient(90deg, ${T.accentD} 0%, ${T.accent} 100%)`
          : status === "Paused" ? "#3A3020" : "#1E2435",
        borderRadius: height / 2,
        transition: "width 1.2s cubic-bezier(0.4,0,0.2,1)",
      }} />
      {/* Shimmer sweep */}
      {active && (
        <div style={{
          position: "absolute", inset: 0,
          background: "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.08) 50%, transparent 100%)",
          backgroundSize: "200% 100%",
          animation: "shimmer 2.4s linear infinite",
          borderRadius: height / 2,
        }} />
      )}
      {/* Glowing cursor dot */}
      {active && pct > 2 && pct < 98 && (
        <div style={{
          position: "absolute",
          left: `${pct}%`, top: "50%",
          transform: "translate(-50%, -50%)",
          width: height + 4, height: height + 4,
          borderRadius: "50%",
          background: T.accent,
          boxShadow: `0 0 8px 3px ${T.accent}80`,
          transition: "left 1.2s cubic-bezier(0.4,0,0.2,1)",
        }} />
      )}
    </div>
  );
}

/** Stat card with animated count-up */
function StatCard({ label, value, unit, accent, delta }) {
  const num = parseInt(String(value).replace(/[^0-9]/g, ""), 10) || 0;
  const displayed = useCountUp(num);
  const formatted = String(value).includes(",")
    ? displayed.toLocaleString()
    : String(value).replace(/[0-9,]+/, displayed.toLocaleString());

  return (
    <div className="fade-in" style={{
      background: T.panel,
      border: `1px solid ${T.border}`,
      borderRadius: 12,
      padding: "20px 22px",
      flex: "1 1 160px",
      minWidth: 155,
      position: "relative",
      overflow: "hidden",
    }}>
      {/* Top glow strip */}
      {accent && (
        <div style={{
          position: "absolute", top: 0, left: 0, right: 0, height: 2,
          background: `linear-gradient(90deg, transparent, ${accent}80, transparent)`,
        }} />
      )}
      <div style={{ color: T.sub, fontSize: 10, fontWeight: 600, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 10 }}>
        {label}
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
        <div style={{
          color: accent || T.text,
          fontFamily: T.mono,
          fontSize: 28,
          fontWeight: 700,
          lineHeight: 1,
          letterSpacing: "-0.02em",
        }}>
          {formatted}
        </div>
        {unit && <div style={{ color: T.sub, fontSize: 12 }}>{unit}</div>}
      </div>
      {delta != null && (
        <div style={{ marginTop: 8, fontSize: 11, color: delta >= 0 ? T.green : T.red }}>
          {delta >= 0 ? "↑" : "↓"} {Math.abs(delta)}% vs last hour
        </div>
      )}
    </div>
  );
}

/** Sparkline SVG (mini area chart) */
function Sparkline({ data, color, height = 40 }) {
  const w = 120, h = height;
  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * w;
    const y = h - ((v - min) / range) * (h - 4) - 2;
    return `${x},${y}`;
  });
  const polyline = pts.join(" ");
  const area = `0,${h} ${polyline} ${w},${h}`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} style={{ overflow: "visible" }}>
      <defs>
        <linearGradient id={`sg-${color}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={area} fill={`url(#sg-${color})`} />
      <polyline points={polyline} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ─────────────────────────────────────────────────────────────────────────── */
/*  Page: Home                                                                  */
/* ─────────────────────────────────────────────────────────────────────────── */
function HomePage({ tick }) {
  const activeStreams = STREAMS.filter(s => s.status === "Active");
  const spendPerSec = activeStreams.reduce((s, x) => s + x.rate, 0);
  const totalDeposit = STREAMS.reduce((s, x) => s + x.deposit, 0);
  const totalWithdrawn = STREAMS.reduce((s, x) => s + x.withdrawn, 0);
  const remaining = totalDeposit - totalWithdrawn;

  // Simulated realtime spend
  const liveSpend = (totalWithdrawn + tick * spendPerSec).toLocaleString();

  return (
    <div className="fade-in">
      {/* Hero headline */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em", margin: 0 }}>
          Stream Overview
        </h1>
        <p style={{ color: T.sub, fontSize: 13, marginTop: 5 }}>
          Agent-to-agent payment streams · Arc Testnet · Chain ID 5042002
        </p>
      </div>

      {/* Stats row */}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 28 }}>
        <StatCard label="Active Streams"  value={activeStreams.length} accent={T.accent} delta={12} />
        <StatCard label="Spend / sec"     value={spendPerSec} unit="µUSDC/s" />
        <StatCard label="Total Withdrawn" value={liveSpend} unit="µ" accent={T.green} />
        <StatCard label="Remaining"       value={remaining.toLocaleString()} unit="µUSDC" delta={-4} />
        <StatCard label="Active Agents"   value={AGENTS.filter(a => a.status === "active").length} />
        <StatCard label="Requests Today"  value={18_432} accent={T.blue} delta={23} />
      </div>

      {/* Recent streams panel */}
      <div style={{ background: T.panel, border: `1px solid ${T.border}`, borderRadius: 14, overflow: "hidden" }}>
        {/* Header */}
        <div style={{ padding: "16px 24px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>Live Streams</span>
          <span style={{ fontSize: 11, color: T.sub, fontFamily: T.mono }}>
            ↻ {tick % 60 === 0 ? "just now" : `${tick % 60}s ago`}
          </span>
        </div>
        <Divider />

        {/* Column headers */}
        <div style={{
          display: "grid", gridTemplateColumns: "60px 1fr 1fr 80px 90px 90px",
          gap: 16, padding: "10px 24px",
          fontSize: 10, color: T.sub, fontWeight: 600,
          letterSpacing: "0.09em", textTransform: "uppercase",
        }}>
          <div>ID</div><div>Route</div><div>Flow</div>
          <div style={{ textAlign: "right" }}>Rate</div>
          <div style={{ textAlign: "right" }}>Balance</div>
          <div style={{ textAlign: "center" }}>Status</div>
        </div>
        <Divider />

        {/* Rows */}
        {STREAMS.map((s, i) => {
          const pct = Math.round((s.withdrawn / s.deposit) * 100);
          const remaining = s.deposit - s.withdrawn;
          return (
            <div
              key={s.id}
              className="fade-in"
              style={{
                display: "grid", gridTemplateColumns: "60px 1fr 1fr 80px 90px 90px",
                gap: 16, padding: "14px 24px",
                borderBottom: i < STREAMS.length - 1 ? `1px solid ${T.border}` : "none",
                alignItems: "center", fontSize: 13,
                transition: "background 0.2s",
              }}
              onMouseEnter={e => e.currentTarget.style.background = T.panelHi}
              onMouseLeave={e => e.currentTarget.style.background = "transparent"}
            >
              <div style={{ fontFamily: T.mono, color: T.sub, fontSize: 12 }}>#{s.id}</div>
              <div style={{ color: T.text, fontSize: 12 }}>
                <span style={{ color: T.sub }}>{s.from}</span>
                <span style={{ color: T.dim, margin: "0 6px" }}>→</span>
                <span>{s.to}</span>
              </div>
              <FlowBar pct={pct} status={s.status} />
              <div style={{ fontFamily: T.mono, fontSize: 11, color: T.sub, textAlign: "right" }}>
                {s.rate.toLocaleString()}/s
              </div>
              <div style={{ fontFamily: T.mono, fontSize: 11, color: remaining > 0 ? T.text : T.dim, textAlign: "right" }}>
                {remaining.toLocaleString()}
              </div>
              <div style={{ textAlign: "center" }}><Badge status={s.status} /></div>
            </div>
          );
        })}
      </div>

      {/* Footer hint */}
      <div style={{ marginTop: 14, fontSize: 11, color: T.dim }}>
        Live data wires to{" "}
        <code style={{ color: T.accent, fontFamily: T.mono }}>CycuxStream.getAvailableBalance()</code>
        {" "}once your RPC provider is connected.
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────── */
/*  Page: Streams                                                               */
/* ─────────────────────────────────────────────────────────────────────────── */
function StreamsPage({ tick }) {
  const [expanded, setExpanded] = useState(null);
  const [filter, setFilter] = useState("All");
  const filters = ["All", "Active", "Paused", "Completed"];

  const visible = filter === "All" ? STREAMS : STREAMS.filter(s => s.status === filter);

  return (
    <div className="fade-in">
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em", margin: 0 }}>Streams</h1>
        <p style={{ color: T.sub, fontSize: 13, marginTop: 5 }}>All payment streams indexed on-chain</p>
      </div>

      {/* Filter tabs */}
      <div style={{ display: "flex", gap: 6, marginBottom: 20 }}>
        {filters.map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            style={{
              padding: "6px 16px", borderRadius: 8, fontSize: 12, fontWeight: 500, cursor: "pointer",
              border: `1px solid ${filter === f ? T.accent : T.border}`,
              background: filter === f ? T.accentG : "transparent",
              color: filter === f ? T.accent : T.sub,
              transition: "all 0.15s",
            }}
          >
            {f}
          </button>
        ))}
        <span style={{ marginLeft: "auto", fontSize: 12, color: T.sub, alignSelf: "center" }}>
          {visible.length} stream{visible.length !== 1 ? "s" : ""}
        </span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {visible.map(s => {
          const pct = Math.round((s.withdrawn / s.deposit) * 100);
          const isOpen = expanded === s.id;
          return (
            <div
              key={s.id}
              style={{
                background: T.panel,
                border: `1px solid ${isOpen ? T.borderHi : T.border}`,
                borderRadius: 12,
                overflow: "hidden",
                cursor: "pointer",
                transition: "border-color 0.15s",
              }}
              onClick={() => setExpanded(isOpen ? null : s.id)}
            >
              <div style={{ padding: "16px 20px", display: "grid", gridTemplateColumns: "60px 1fr auto auto auto", gap: 16, alignItems: "center" }}>
                <div style={{ fontFamily: T.mono, color: T.sub, fontSize: 12 }}>#{s.id}</div>
                <div>
                  <div style={{ fontSize: 13 }}>
                    <span style={{ color: T.sub }}>{s.from}</span>
                    <span style={{ color: T.dim, margin: "0 8px" }}>→</span>
                    <span style={{ fontWeight: 500 }}>{s.to}</span>
                  </div>
                  <div style={{ marginTop: 8 }}>
                    <FlowBar pct={pct} status={s.status} height={5} />
                  </div>
                </div>
                <div style={{ fontFamily: T.mono, fontSize: 11, color: T.sub }}>{s.rate.toLocaleString()}/s</div>
                <Badge status={s.status} />
                <div style={{ color: T.dim, fontSize: 16, transform: isOpen ? "rotate(180deg)" : "none", transition: "transform 0.2s" }}>▾</div>
              </div>

              {/* Expanded detail */}
              {isOpen && (
                <div style={{ borderTop: `1px solid ${T.border}`, padding: "16px 20px", background: T.bgMid }}>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 20, fontSize: 12 }}>
                    {[
                      ["Deposit",   s.deposit.toLocaleString() + " µUSDC"],
                      ["Withdrawn", s.withdrawn.toLocaleString() + " µUSDC"],
                      ["Remaining", (s.deposit - s.withdrawn).toLocaleString() + " µUSDC"],
                      ["Rate",      s.rate + " µUSDC/sec"],
                      ["Duration",  Math.round(s.deposit / s.rate) + "s total"],
                      ["Network",   "Arc Testnet (5042002)"],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <div style={{ color: T.sub, marginBottom: 4, fontSize: 10, textTransform: "uppercase", letterSpacing: "0.08em" }}>{k}</div>
                        <div style={{ fontFamily: T.mono, color: T.text }}>{v}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{ marginTop: 16, display: "flex", gap: 8 }}>
                    <ActionBtn label="Withdraw" accent={T.green} />
                    <ActionBtn label="Top Up" accent={T.accent} />
                    {s.status === "Active" && <ActionBtn label="Pause" />}
                    {s.status === "Paused" && <ActionBtn label="Resume" accent={T.accent} />}
                    <ActionBtn label="Cancel" accent={T.red} />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ActionBtn({ label, accent }) {
  const [hov, setHov] = useState(false);
  return (
    <button
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        padding: "6px 16px", borderRadius: 8, fontSize: 12, fontWeight: 500,
        border: `1px solid ${accent ? (hov ? accent : `${accent}60`) : T.border}`,
        background: hov ? (accent ? `${accent}18` : T.panelHi) : "transparent",
        color: accent || T.sub,
        cursor: "pointer", transition: "all 0.15s",
      }}
    >
      {label}
    </button>
  );
}

/* ─────────────────────────────────────────────────────────────────────────── */
/*  Page: Agents — SVG topology graph                                           */
/* ─────────────────────────────────────────────────────────────────────────── */
function AgentsPage({ tick }) {
  const W = 560, H = 320;
  // Convert % positions to px
  const pos = Object.fromEntries(AGENTS.map(a => [a.id, { x: a.x / 100 * W, y: a.y / 100 * H }]));
  const [hov, setHov] = useState(null);

  return (
    <div className="fade-in">
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em", margin: 0 }}>Agents</h1>
        <p style={{ color: T.sub, fontSize: 13, marginTop: 5 }}>Payment topology across active agents</p>
      </div>

      {/* SVG graph */}
      <div style={{ background: T.panel, border: `1px solid ${T.border}`, borderRadius: 14, overflow: "hidden", marginBottom: 20 }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }}>
          <defs>
            <marker id="arrow" markerWidth="8" markerHeight="6" refX="6" refY="3" orient="auto">
              <polygon points="0 0, 8 3, 0 6" fill={T.accentD} />
            </marker>
            <marker id="arrow-hi" markerWidth="8" markerHeight="6" refX="6" refY="3" orient="auto">
              <polygon points="0 0, 8 3, 0 6" fill={T.accent} />
            </marker>
            <filter id="glow">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>

          {/* Edges */}
          {AGENT_EDGES.map((e, i) => {
            const f = pos[e.from], t = pos[e.to];
            const isHi = hov === e.from || hov === e.to;
            // Bezier control point
            const cx = (f.x + t.x) / 2;
            const cy = (f.y + t.y) / 2 - 30;
            // Animated flow dot
            const phase = (tick * 0.07 + i * 0.3) % 1;
            // Quadratic bezier at t=phase
            const bx = (1 - phase) ** 2 * f.x + 2 * (1 - phase) * phase * cx + phase ** 2 * t.x;
            const by = (1 - phase) ** 2 * f.y + 2 * (1 - phase) * phase * cy + phase ** 2 * t.y;

            return (
              <g key={i}>
                <path
                  d={`M ${f.x} ${f.y} Q ${cx} ${cy} ${t.x} ${t.y}`}
                  fill="none"
                  stroke={isHi ? T.accent : T.accentD}
                  strokeWidth={isHi ? 1.5 : 1}
                  strokeDasharray="4 4"
                  markerEnd={isHi ? "url(#arrow-hi)" : "url(#arrow)"}
                  opacity={isHi ? 1 : 0.5}
                />
                {/* Flowing dot */}
                <circle
                  cx={bx} cy={by} r={isHi ? 4 : 2.5}
                  fill={T.accent}
                  filter="url(#glow)"
                  opacity={isHi ? 1 : 0.7}
                />
                {/* Rate label */}
                <text x={cx} y={cy - 6} textAnchor="middle" fontSize="9" fill={isHi ? T.accent : T.sub}
                  fontFamily="JetBrains Mono, monospace">
                  {e.rate}/s
                </text>
              </g>
            );
          })}

          {/* Nodes */}
          {AGENTS.map(a => {
            const p = pos[a.id];
            const isHi = hov === a.id;
            const color = a.status === "active" ? T.accent : T.sub;
            return (
              <g key={a.id}
                onMouseEnter={() => setHov(a.id)}
                onMouseLeave={() => setHov(null)}
                style={{ cursor: "pointer" }}
              >
                {/* Glow ring */}
                {isHi && (
                  <circle cx={p.x} cy={p.y} r={22}
                    fill="none" stroke={T.accent} strokeWidth={1.5} opacity={0.4}
                    style={{ animation: "pulse-glow 1.5s ease infinite" }}
                  />
                )}
                <circle cx={p.x} cy={p.y} r={16}
                  fill={T.panelHi}
                  stroke={isHi ? T.accent : T.borderHi}
                  strokeWidth={isHi ? 2 : 1}
                  filter={isHi ? "url(#glow)" : "none"}
                />
                {/* Type icon letter */}
                <text x={p.x} y={p.y + 1} textAnchor="middle" dominantBaseline="middle"
                  fontSize="11" fontWeight="700" fill={color} fontFamily="Inter, sans-serif">
                  {a.name[0]}
                </text>
                <text x={p.x} y={p.y + 28} textAnchor="middle" fontSize="9" fill={isHi ? T.text : T.sub}
                  fontFamily="Inter, sans-serif" fontWeight="500">
                  {a.name.length > 11 ? a.name.slice(0, 10) + "…" : a.name}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Agent cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12 }}>
        {AGENTS.map(a => (
          <div
            key={a.id}
            style={{
              background: T.panel,
              border: `1px solid ${hov === a.id ? T.borderHi : T.border}`,
              borderRadius: 12, padding: "16px 18px",
              cursor: "default",
              transition: "border-color 0.2s",
            }}
            onMouseEnter={() => setHov(a.id)}
            onMouseLeave={() => setHov(null)}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{a.name}</div>
                <div style={{ color: T.sub, fontSize: 11, marginTop: 2 }}>{a.type}</div>
              </div>
              <Badge status={a.status === "active" ? "Active" : "Paused"} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, fontSize: 11 }}>
              {[["Streams", a.streams], ["Earning", a.earn + "/s"], ["Spending", a.spend + "/s"]].map(([k, v]) => (
                <div key={k}>
                  <div style={{ color: T.sub, fontSize: 10, marginBottom: 3 }}>{k}</div>
                  <div style={{ fontFamily: T.mono, color: T.text }}>{v}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────── */
/*  Page: Analytics                                                             */
/* ─────────────────────────────────────────────────────────────────────────── */
const HOURS = Array.from({ length: 24 }, (_, i) => `${i}h`);
function randSeries(len, base, variance) {
  return Array.from({ length: len }, () => base + (Math.random() - 0.5) * variance);
}
const SPEND_SERIES    = randSeries(24, 3800, 800);
const REQUESTS_SERIES = randSeries(24, 750, 300);
const SAVINGS_SERIES  = randSeries(24, 120, 60);

function AnalyticsPage({ tick }) {
  return (
    <div className="fade-in">
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em", margin: 0 }}>Analytics</h1>
        <p style={{ color: T.sub, fontSize: 13, marginTop: 5 }}>24-hour stream economics</p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
        {[
          { label: "Spend Rate (µUSDC/s)", data: SPEND_SERIES, color: T.accent },
          { label: "Requests / hr",        data: REQUESTS_SERIES, color: T.blue  },
          { label: "Gas Saved (µUSDC)",    data: SAVINGS_SERIES, color: T.green  },
          { label: "Stream Opens",         data: randSeries(24, 3, 2), color: T.sub },
        ].map(({ label, data, color }) => (
          <div key={label} style={{ background: T.panel, border: `1px solid ${T.border}`, borderRadius: 12, padding: "18px 20px" }}>
            <div style={{ color: T.sub, fontSize: 10, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.09em", marginBottom: 6 }}>
              {label}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 12 }}>
              <div style={{ fontFamily: T.mono, fontSize: 24, fontWeight: 700, color }}>
                {Math.round(data.reduce((a, b) => a + b, 0) / data.length).toLocaleString()}
                <span style={{ fontSize: 12, color: T.sub, marginLeft: 4 }}>avg</span>
              </div>
              <Sparkline data={data} color={color} />
            </div>
            {/* Mini bar chart */}
            <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 30 }}>
              {data.map((v, i) => {
                const max = Math.max(...data);
                return (
                  <div
                    key={i}
                    style={{
                      flex: 1,
                      height: `${(v / max) * 100}%`,
                      background: i === tick % 24
                        ? color
                        : `${color}40`,
                      borderRadius: "2px 2px 0 0",
                      transition: "height 0.5s ease",
                      minHeight: 2,
                    }}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Optimizer decisions table */}
      <div style={{ background: T.panel, border: `1px solid ${T.border}`, borderRadius: 12, overflow: "hidden" }}>
        <div style={{ padding: "16px 20px", fontWeight: 600, fontSize: 14 }}>Optimizer Decisions</div>
        <Divider />
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ background: T.bgMid }}>
                {["Timestamp", "Agent", "Requests", "Decision", "Reason", "Savings"].map(h => (
                  <th key={h} style={{ padding: "10px 16px", textAlign: "left", color: T.sub, fontWeight: 600, fontSize: 10, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                ["12:04:22", "Coordinator",    42,  "stream",  "42 requests → stream saves 1,200 µ gas", "+1,200 µ"],
                ["11:58:01", "Research Agent", 3,   "direct",  "< 5 requests, stream overhead not worth it", "—"],
                ["11:52:44", "User Wallet",    120, "stream",  "120 requests → stream saves 8,400 µ gas", "+8,400 µ"],
                ["11:41:09", "AI Gateway",     7,   "stream",  "Balance sufficient, streaming preferred",  "+840 µ"],
                ["11:30:00", "LLM Router",     1,   "direct",  "Single request, no stream needed", "—"],
              ].map(([ts, ag, req, dec, reason, sav], i) => (
                <tr key={i} style={{ borderTop: `1px solid ${T.border}` }}
                  onMouseEnter={e => e.currentTarget.style.background = T.panelHi}
                  onMouseLeave={e => e.currentTarget.style.background = "transparent"}
                >
                  <td style={{ padding: "12px 16px", fontFamily: T.mono, color: T.sub }}>{ts}</td>
                  <td style={{ padding: "12px 16px" }}>{ag}</td>
                  <td style={{ padding: "12px 16px", fontFamily: T.mono }}>{req}</td>
                  <td style={{ padding: "12px 16px" }}>
                    <span style={{
                      padding: "2px 10px", borderRadius: 999, fontSize: 10, fontWeight: 700,
                      background: dec === "stream" ? T.accentG : "#1A1D28",
                      color: dec === "stream" ? T.accent : T.sub,
                      border: `1px solid ${dec === "stream" ? T.accentD : T.border}`,
                    }}>
                      {dec.toUpperCase()}
                    </span>
                  </td>
                  <td style={{ padding: "12px 16px", color: T.sub, fontSize: 11, maxWidth: 280 }}>{reason}</td>
                  <td style={{ padding: "12px 16px", fontFamily: T.mono, color: sav !== "—" ? T.green : T.dim }}>{sav}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────── */
/*  Page: Settings                                                              */
/* ─────────────────────────────────────────────────────────────────────────── */
function SettingsPage() {
  const [rpc, setRpc] = useState("https://rpc.testnet.arc.network");
  const [contract, setContract] = useState("");
  const [payout, setPayout] = useState("");
  const [cheapRate, setCheapRate] = useState("1000");
  const [premiumRate, setPremiumRate] = useState("10000");
  const [saved, setSaved] = useState(false);

  function save() { setSaved(true); setTimeout(() => setSaved(false), 2000); }

  return (
    <div className="fade-in">
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em", margin: 0 }}>Settings</h1>
        <p style={{ color: T.sub, fontSize: 13, marginTop: 5 }}>Configure your RPC endpoint, contract address, and payment rates</p>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 640 }}>
        {/* Network */}
        <Section title="Network" icon="🔗">
          <Field label="RPC URL" value={rpc} onChange={setRpc} mono />
          <InfoRow label="Chain ID" value="5042002" />
          <InfoRow label="Native Gas" value="USDC (6 decimals)" />
          <InfoRow label="Explorer" value="testnet.arcscan.app" link="https://testnet.arcscan.app" />
          <InfoRow label="Faucet" value="faucet.circle.com" link="https://faucet.circle.com" />
        </Section>

        {/* Contract */}
        <Section title="Contract" icon="📜">
          <Field label="CycuxStream Address" value={contract} onChange={setContract} placeholder="0x…" mono />
          <Field label="Payout Address" value={payout} onChange={setPayout} placeholder="0x…" mono />
        </Section>

        {/* Rates */}
        <Section title="Rate Configuration" icon="⚡">
          <Field label="Cheap Rate (µUSDC/sec)" value={cheapRate} onChange={setCheapRate} mono />
          <Field label="Premium Rate (µUSDC/sec)" value={premiumRate} onChange={setPremiumRate} mono />
          <div style={{ marginTop: 8, padding: 12, background: T.bgMid, borderRadius: 8, fontSize: 11, color: T.sub, fontFamily: T.mono }}>
            Cheap: {(Number(cheapRate) * 3600 / 1e6).toFixed(4)} USDC/hr ·
            Premium: {(Number(premiumRate) * 3600 / 1e6).toFixed(4)} USDC/hr
          </div>
        </Section>

        <button
          onClick={save}
          style={{
            padding: "10px 28px", borderRadius: 10, fontSize: 13, fontWeight: 600,
            background: saved ? T.green + "20" : T.accentG,
            color: saved ? T.green : T.accent,
            border: `1px solid ${saved ? T.green + "60" : T.accentD}`,
            cursor: "pointer", transition: "all 0.2s", alignSelf: "flex-start",
          }}
        >
          {saved ? "✓ Saved" : "Save Configuration"}
        </button>
      </div>
    </div>
  );
}

function Section({ title, icon, children }) {
  return (
    <div style={{ background: T.panel, border: `1px solid ${T.border}`, borderRadius: 12, overflow: "hidden" }}>
      <div style={{ padding: "14px 20px", fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}>
        <span>{icon}</span> {title}
      </div>
      <Divider />
      <div style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 14 }}>
        {children}
      </div>
    </div>
  );
}

function Field({ label, value, onChange, placeholder, mono }) {
  return (
    <div>
      <label style={{ display: "block", fontSize: 11, color: T.sub, marginBottom: 6, fontWeight: 500, letterSpacing: "0.05em" }}>
        {label}
      </label>
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder || label}
        style={{
          width: "100%", padding: "9px 12px", borderRadius: 8,
          background: T.bgMid, border: `1px solid ${T.border}`,
          color: T.text, fontSize: 12,
          fontFamily: mono ? T.mono : "inherit",
          outline: "none", transition: "border-color 0.15s",
        }}
        onFocus={e => e.target.style.borderColor = T.accentD}
        onBlur={e => e.target.style.borderColor = T.border}
      />
    </div>
  );
}

function InfoRow({ label, value, link }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12 }}>
      <span style={{ color: T.sub }}>{label}</span>
      {link
        ? <a href={link} target="_blank" rel="noopener noreferrer"
            style={{ color: T.accent, textDecoration: "none", fontFamily: T.mono }}>{value}</a>
        : <span style={{ fontFamily: T.mono, color: T.text }}>{value}</span>
      }
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────── */
/*  Sidebar Logo + Nav                                                          */
/* ─────────────────────────────────────────────────────────────────────────── */
/* ─────────────────────────────────────────────────────────────────────────── */
/*  Marketplace data                                                             */
/* ─────────────────────────────────────────────────────────────────────────── */
const CATEGORIES = ["All", "AI / LLM", "Data", "Security", "Infrastructure", "Analytics"];

const MARKETPLACE_AGENTS = [
  {
    id: "llm-router",
    name: "LLM Router Pro",
    description: "Intelligent model routing across GPT-4, Claude, Gemini with automatic failover and cost optimisation.",
    category: "AI / LLM",
    ratePerSec: 2200,
    rateLabel: "2,200 µUSDC/s",
    uptime: 99.98,
    latencyMs: 180,
    rating: 4.9,
    reviews: 312,
    author: "Inference Labs",
    authorAddr: "0xAb5...3F1",
    tags: ["GPT-4", "Claude", "Gemini", "Routing"],
    color: "#5B9BFF",
    featured: true,
    verified: true,
  },
  {
    id: "forensic-agent",
    name: "CYCUX Forensic",
    description: "Elite blockchain forensic investigator. Wallet tracing, bridge analysis, OSINT, risk scoring.",
    category: "Security",
    ratePerSec: 420,
    rateLabel: "420 µUSDC/s",
    uptime: 99.7,
    latencyMs: 320,
    rating: 4.8,
    reviews: 187,
    author: "Cycux Labs",
    authorAddr: "0x444...b1",
    tags: ["OSINT", "Bridge", "Risk", "Arc"],
    color: "#FFB454",
    featured: true,
    verified: true,
  },
  {
    id: "chain-indexer",
    name: "Arc Chain Indexer",
    description: "Real-time indexing of Arc Testnet blocks, transactions, USDC streams, and contract events.",
    category: "Data",
    ratePerSec: 1200,
    rateLabel: "1,200 µUSDC/s",
    uptime: 99.95,
    latencyMs: 45,
    rating: 4.7,
    reviews: 94,
    author: "DataStream Inc",
    authorAddr: "0x8F2...77c",
    tags: ["Indexing", "Arc", "Streams", "Events"],
    color: "#4EEAAA",
    featured: false,
    verified: true,
  },
  {
    id: "threat-intel",
    name: "Threat Intel Feed",
    description: "Live feed of flagged addresses, rug pulls, honeypots, and scam contracts across 10 chains.",
    category: "Security",
    ratePerSec: 180,
    rateLabel: "180 µUSDC/s",
    uptime: 98.5,
    latencyMs: 95,
    rating: 4.5,
    reviews: 56,
    author: "ShieldNet",
    authorAddr: "0xC11...f4A",
    tags: ["Threats", "Blacklist", "Scam", "DeFi"],
    color: "#FF5F6D",
    featured: false,
    verified: true,
  },
  {
    id: "price-oracle",
    name: "USDC Price Oracle",
    description: "Sub-second USDC price feeds from 12 DEX aggregators with TWAP and volatility metrics.",
    category: "Analytics",
    ratePerSec: 600,
    rateLabel: "600 µUSDC/s",
    uptime: 99.9,
    latencyMs: 22,
    rating: 4.9,
    reviews: 428,
    author: "OracleDAO",
    authorAddr: "0x2D8...B32",
    tags: ["Price", "TWAP", "DeFi", "Oracle"],
    color: "#B57BFF",
    featured: true,
    verified: true,
  },
  {
    id: "code-agent",
    name: "Solidity Code Agent",
    description: "Autonomous smart contract development agent. Writes, tests, and audits Solidity for EVM chains.",
    category: "Infrastructure",
    ratePerSec: 950,
    rateLabel: "950 µUSDC/s",
    uptime: 97.2,
    latencyMs: 1200,
    rating: 4.6,
    reviews: 73,
    author: "BuilderBot",
    authorAddr: "0x9A4...D10",
    tags: ["Solidity", "Audit", "Tests", "EVM"],
    color: "#FFB454",
    featured: false,
    verified: false,
  },
  {
    id: "graph-cluster",
    name: "Wallet Graph Cluster",
    description: "Neo4j-powered wallet cluster analysis. Detect connected entities, dust attacks, and mixing patterns.",
    category: "Analytics",
    ratePerSec: 780,
    rateLabel: "780 µUSDC/s",
    uptime: 99.1,
    latencyMs: 650,
    rating: 4.4,
    reviews: 38,
    author: "GraphTrace",
    authorAddr: "0x1BC...44E",
    tags: ["Graph", "Neo4j", "Clusters", "Mixing"],
    color: "#4EEAAA",
    featured: false,
    verified: true,
  },
  {
    id: "arc-rpc",
    name: "Arc RPC Gateway",
    description: "Premium Arc Testnet RPC with 1000 req/s rate limits, WebSocket subscriptions, and global PoPs.",
    category: "Infrastructure",
    ratePerSec: 300,
    rateLabel: "300 µUSDC/s",
    uptime: 99.99,
    latencyMs: 12,
    rating: 5.0,
    reviews: 201,
    author: "NodeNet",
    authorAddr: "0x7F0...9B2",
    tags: ["RPC", "Arc", "WebSocket", "Low-latency"],
    color: "#5B9BFF",
    featured: false,
    verified: true,
  },
];

/* ─────────────────────────────────────────────────────────────────────────── */
/*  Page: Marketplace                                                            */
/* ─────────────────────────────────────────────────────────────────────────── */
function StarRating({ value }) {
  const full = Math.floor(value);
  const half = value - full >= 0.5;
  return (
    <span style={{ color: T.accent, fontSize: 11, letterSpacing: 1 }}>
      {"★".repeat(full)}{half ? "½" : ""}{"☆".repeat(5 - full - (half ? 1 : 0))}
      <span style={{ color: T.sub, marginLeft: 4, fontSize: 10 }}>{value.toFixed(1)}</span>
    </span>
  );
}

function AgentCard({ agent, onOpen }) {
  const [hov, setHov] = useState(false);
  const hourlyUSDC = ((agent.ratePerSec * 3600) / 1e6).toFixed(4);
  return (
    <div
      className="fade-in"
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        background: T.panel,
        border: `1px solid ${hov ? agent.color + "60" : T.border}`,
        borderRadius: 14,
        padding: "22px",
        display: "flex",
        flexDirection: "column",
        gap: 14,
        cursor: "pointer",
        transition: "border-color 0.2s, box-shadow 0.2s",
        boxShadow: hov ? `0 4px 32px ${agent.color}18` : "none",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Color accent strip */}
      <div style={{
        position: "absolute", top: 0, left: 0, right: 0, height: 2,
        background: `linear-gradient(90deg, transparent, ${agent.color}90, transparent)`,
        opacity: hov ? 1 : 0.4,
        transition: "opacity 0.2s",
      }} />

      {/* Featured badge */}
      {agent.featured && (
        <div style={{
          position: "absolute", top: 14, right: 14,
          fontSize: 9, fontWeight: 700, letterSpacing: "0.1em",
          padding: "3px 8px", borderRadius: 999,
          background: `${agent.color}20`,
          color: agent.color,
          border: `1px solid ${agent.color}50`,
        }}>FEATURED</div>
      )}

      {/* Header */}
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
        <div style={{
          width: 44, height: 44, borderRadius: 12, flexShrink: 0,
          background: `${agent.color}18`,
          border: `1px solid ${agent.color}40`,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 20,
        }}>
          {agent.category === "AI / LLM" ? "🤖" :
           agent.category === "Security" ? "🛡" :
           agent.category === "Data" ? "📊" :
           agent.category === "Infrastructure" ? "⚙" :
           agent.category === "Analytics" ? "📈" : "◈"}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontWeight: 700, fontSize: 14 }}>{agent.name}</span>
            {agent.verified && <span style={{ fontSize: 12, color: T.blue }}>✓</span>}
          </div>
          <div style={{ fontSize: 11, color: T.sub, marginTop: 2 }}>
            by {agent.author} · <span style={{ fontFamily: T.mono, fontSize: 10 }}>{agent.authorAddr}</span>
          </div>
        </div>
      </div>

      {/* Description */}
      <p style={{ fontSize: 12, color: T.sub, lineHeight: 1.6, margin: 0 }}>
        {agent.description}
      </p>

      {/* Tags */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
        {agent.tags.map(tag => (
          <span key={tag} style={{
            fontSize: 10, padding: "3px 9px", borderRadius: 999,
            background: T.bgMid, border: `1px solid ${T.border}`,
            color: T.sub, fontWeight: 500,
          }}>{tag}</span>
        ))}
      </div>

      {/* Metrics row */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
        {[
          ["Uptime", agent.uptime + "%", agent.uptime > 99.5 ? T.green : T.accent],
          ["Latency", agent.latencyMs + "ms", T.blue],
          ["Reviews", agent.reviews, T.sub],
        ].map(([k, v, c]) => (
          <div key={k} style={{ background: T.bgMid, borderRadius: 8, padding: "8px 10px" }}>
            <div style={{ fontSize: 9, color: T.dim, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 3 }}>{k}</div>
            <div style={{ fontFamily: T.mono, fontSize: 12, color: c, fontWeight: 600 }}>{v}</div>
          </div>
        ))}
      </div>

      {/* Footer: rating + CTA */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 4 }}>
        <div>
          <StarRating value={agent.rating} />
          <div style={{ fontSize: 10, color: T.dim, marginTop: 3, fontFamily: T.mono }}>
            {agent.rateLabel} · {hourlyUSDC} USDC/hr
          </div>
        </div>
        <button
          onClick={(e) => { e.stopPropagation(); onOpen(agent); }}
          style={{
            padding: "8px 18px", borderRadius: 9, fontSize: 12, fontWeight: 600,
            background: hov ? agent.color : "transparent",
            color: hov ? "#000" : agent.color,
            border: `1px solid ${agent.color}60`,
            cursor: "pointer", transition: "all 0.15s",
          }}
        >
          Open Stream ⟶
        </button>
      </div>
    </div>
  );
}

function StreamModal({ agent, onClose }) {
  const [deposit, setDeposit] = useState("3600000");
  const [opened, setOpened] = useState(false);

  if (!agent) return null;

  const depNum = Number(deposit) || 0;
  const durationSec = agent.ratePerSec > 0 ? Math.floor(depNum / agent.ratePerSec) : 0;
  const durLabel = durationSec >= 3600
    ? `${(durationSec / 3600).toFixed(1)}h`
    : durationSec >= 60
      ? `${Math.floor(durationSec / 60)}m ${durationSec % 60}s`
      : `${durationSec}s`;

  function handleOpen() {
    setOpened(true);
    setTimeout(() => { setOpened(false); onClose(); }, 2000);
  }

  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.75)",
      display: "flex", alignItems: "center", justifyContent: "center",
      zIndex: 1000, backdropFilter: "blur(6px)",
      animation: "fadeIn 0.15s ease",
    }} onClick={onClose}>
      <div onClick={e => e.stopPropagation()} style={{
        background: T.panel,
        border: `1px solid ${agent.color}60`,
        borderRadius: 18,
        padding: "32px",
        width: 460,
        maxWidth: "calc(100vw - 40px)",
        boxShadow: `0 24px 80px ${agent.color}20, 0 0 0 1px ${T.border}`,
        position: "relative",
      }}>
        {/* Top accent */}
        <div style={{
          position: "absolute", top: 0, left: 0, right: 0, height: 2,
          background: `linear-gradient(90deg, transparent, ${agent.color}, transparent)`,
          borderRadius: "18px 18px 0 0",
        }} />

        {/* Close */}
        <button onClick={onClose} style={{
          position: "absolute", top: 16, right: 16,
          background: "transparent", border: "none", color: T.sub,
          fontSize: 18, cursor: "pointer", lineHeight: 1,
          padding: "4px 8px", borderRadius: 6,
        }}>✕</button>

        <div style={{ fontWeight: 700, fontSize: 18, marginBottom: 6 }}>Open Payment Stream</div>
        <div style={{ fontSize: 13, color: T.sub, marginBottom: 24 }}>
          Streaming USDC to <span style={{ color: agent.color, fontWeight: 600 }}>{agent.name}</span>
        </div>

        {/* Config rows */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Receiver */}
          <div>
            <label style={{ fontSize: 11, color: T.sub, display: "block", marginBottom: 6 }}>Receiver</label>
            <div style={{
              padding: "10px 14px", borderRadius: 8,
              background: T.bgMid, border: `1px solid ${T.border}`,
              fontFamily: T.mono, fontSize: 11, color: T.sub,
            }}>{agent.authorAddr} · {agent.author}</div>
          </div>

          {/* Rate */}
          <div>
            <label style={{ fontSize: 11, color: T.sub, display: "block", marginBottom: 6 }}>Rate (µUSDC/sec)</label>
            <div style={{
              padding: "10px 14px", borderRadius: 8,
              background: T.bgMid, border: `1px solid ${T.border}`,
              fontFamily: T.mono, fontSize: 13, color: agent.color, fontWeight: 600,
            }}>{agent.ratePerSec.toLocaleString()}</div>
          </div>

          {/* Deposit */}
          <div>
            <label style={{ fontSize: 11, color: T.sub, display: "block", marginBottom: 6 }}>
              Deposit (µUSDC) — stream duration: <span style={{ color: T.accent }}>{durLabel}</span>
            </label>
            <input
              value={deposit}
              onChange={e => setDeposit(e.target.value.replace(/[^0-9]/g, ""))}
              style={{
                width: "100%", padding: "10px 14px", borderRadius: 8,
                background: T.bgMid, border: `1px solid ${T.accentD}`,
                color: T.text, fontSize: 13, fontFamily: T.mono,
                outline: "none", boxSizing: "border-box",
              }}
            />
            <div style={{ marginTop: 6, fontSize: 10, color: T.dim, fontFamily: T.mono }}>
              ≈ {(depNum / 1e6).toFixed(4)} USDC ({durLabel} of streaming)
            </div>
          </div>

          {/* Network */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12 }}>
            <span style={{ color: T.sub }}>Network</span>
            <span style={{ fontFamily: T.mono, color: T.green }}>Arc Testnet · 5042002</span>
          </div>
        </div>

        <button
          onClick={handleOpen}
          style={{
            width: "100%", marginTop: 24, padding: "13px",
            borderRadius: 11, fontSize: 14, fontWeight: 700,
            background: opened ? T.green + "20" : `linear-gradient(135deg, ${agent.color}, ${agent.color}CC)`,
            color: opened ? T.green : "#000",
            border: `1px solid ${opened ? T.green + "60" : agent.color}`,
            cursor: "pointer", transition: "all 0.2s",
            boxShadow: `0 4px 20px ${agent.color}30`,
          }}
        >
          {opened ? "✓ Stream Opened!" : "Confirm & Open Stream"}
        </button>

        <div style={{ marginTop: 12, fontSize: 10, color: T.dim, textAlign: "center" }}>
          This will call <code style={{ color: T.accent, fontFamily: T.mono }}>CycuxStream.createStream()</code> on-chain.
          Gas is paid in USDC on Arc.
        </div>
      </div>
    </div>
  );
}

function MarketplacePage() {
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [modalAgent, setModalAgent] = useState(null);
  const [view, setView] = useState("grid"); // "grid" | "list"

  const filtered = MARKETPLACE_AGENTS.filter(a => {
    const matchCat = category === "All" || a.category === category;
    const q = search.toLowerCase();
    const matchSearch = !q ||
      a.name.toLowerCase().includes(q) ||
      a.description.toLowerCase().includes(q) ||
      a.tags.some(t => t.toLowerCase().includes(q)) ||
      a.category.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  const featured = filtered.filter(a => a.featured);
  const rest = filtered.filter(a => !a.featured);

  return (
    <div className="fade-in">
      {modalAgent && <StreamModal agent={modalAgent} onClose={() => setModalAgent(null)} />}

      {/* Header */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em", margin: 0 }}>
          Agent Marketplace
        </h1>
        <p style={{ color: T.sub, fontSize: 13, marginTop: 5 }}>
          Discover and stream payments to AI agents — no API keys, no billing setup
        </p>
      </div>

      {/* Stats strip */}
      <div style={{ display: "flex", gap: 12, marginBottom: 28, flexWrap: "wrap" }}>
        {[
          { label: "Listed Agents",    value: MARKETPLACE_AGENTS.length, color: T.accent },
          { label: "Verified",         value: MARKETPLACE_AGENTS.filter(a=>a.verified).length, color: T.green },
          { label: "Categories",       value: CATEGORIES.length - 1, color: T.blue },
          { label: "Avg Uptime",       value: (MARKETPLACE_AGENTS.reduce((s,a)=>s+a.uptime,0)/MARKETPLACE_AGENTS.length).toFixed(1)+"%", color: T.green },
        ].map(({ label, value, color }) => (
          <div key={label} style={{
            background: T.panel, border: `1px solid ${T.border}`,
            borderRadius: 10, padding: "12px 18px",
            flex: "1 1 120px",
          }}>
            <div style={{ fontSize: 10, color: T.sub, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 }}>{label}</div>
            <div style={{ fontFamily: T.mono, fontSize: 20, fontWeight: 700, color }}>{value}</div>
          </div>
        ))}
      </div>

      {/* Search + filter bar */}
      <div style={{ display: "flex", gap: 10, marginBottom: 22, flexWrap: "wrap" }}>
        <div style={{ position: "relative", flex: "1 1 220px" }}>
          <span style={{
            position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)",
            color: T.dim, fontSize: 13, pointerEvents: "none",
          }}>🔍</span>
          <input
            placeholder="Search agents, tags, categories…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{
              width: "100%", padding: "9px 12px 9px 34px",
              borderRadius: 8, background: T.panel,
              border: `1px solid ${T.border}`,
              color: T.text, fontSize: 13, outline: "none",
              boxSizing: "border-box",
              transition: "border-color 0.15s",
            }}
            onFocus={e => e.target.style.borderColor = T.accentD}
            onBlur={e => e.target.style.borderColor = T.border}
          />
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {CATEGORIES.map(c => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              style={{
                padding: "7px 14px", borderRadius: 8, fontSize: 12,
                border: `1px solid ${category === c ? T.accent : T.border}`,
                background: category === c ? T.accentG : "transparent",
                color: category === c ? T.accent : T.sub,
                cursor: "pointer", transition: "all 0.15s", fontWeight: 500,
              }}
            >{c}</button>
          ))}
        </div>

        <div style={{ marginLeft: "auto", fontSize: 12, color: T.sub, alignSelf: "center" }}>
          {filtered.length} agent{filtered.length !== 1 ? "s" : ""}
        </div>
      </div>

      {/* Featured section */}
      {featured.length > 0 && (
        <>
          <div style={{ fontSize: 11, color: T.accent, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 12 }}>
            ⭐ Featured
          </div>
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
            gap: 16, marginBottom: 32,
          }}>
            {featured.map(a => (
              <AgentCard key={a.id} agent={a} onOpen={setModalAgent} />
            ))}
          </div>
        </>
      )}

      {/* All agents */}
      {rest.length > 0 && (
        <>
          {featured.length > 0 && (
            <div style={{ fontSize: 11, color: T.sub, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: 12 }}>
              All Agents
            </div>
          )}
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
            gap: 16,
          }}>
            {rest.map(a => (
              <AgentCard key={a.id} agent={a} onOpen={setModalAgent} />
            ))}
          </div>
        </>
      )}

      {filtered.length === 0 && (
        <div style={{ textAlign: "center", padding: "60px 20px", color: T.sub }}>
          <div style={{ fontSize: 32, marginBottom: 12 }}>◈</div>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 6 }}>No agents found</div>
          <div style={{ fontSize: 13 }}>Try a different search or category filter</div>
        </div>
      )}

      {/* Register CTA */}
      <div style={{
        marginTop: 48, padding: "28px 32px",
        background: `linear-gradient(135deg, ${T.panel}, ${T.bgMid})`,
        border: `1px solid ${T.accentD}`,
        borderRadius: 16, textAlign: "center",
      }}>
        <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>List Your Agent</div>
        <div style={{ fontSize: 13, color: T.sub, marginBottom: 20, maxWidth: 500, margin: "0 auto 20px" }}>
          Deploy any AI service and start earning USDC per second. No API keys required — just set a rate and receiver address.
        </div>
        <button style={{
          padding: "11px 32px", borderRadius: 10, fontSize: 13, fontWeight: 700,
          background: T.accentG, color: T.accent,
          border: `1px solid ${T.accentD}`,
          cursor: "pointer", transition: "all 0.15s",
        }}>
          Register Agent ⟶
        </button>
      </div>
    </div>
  );
}

const NAV = [
  { id: "Home",        icon: "⬡",  label: "Home"        },
  { id: "Marketplace", icon: "◎",  label: "Marketplace" },
  { id: "Streams",     icon: "⟿",  label: "Streams"     },
  { id: "Agents",      icon: "◈",  label: "Agents"      },
  { id: "Analytics",   icon: "⎍",  label: "Analytics"   },
  { id: "Settings",    icon: "⎔",  label: "Settings"    },
];

function Logo() {
  return (
    <div style={{ padding: "20px 20px 24px", display: "flex", alignItems: "center", gap: 10 }}>
      {/* Animated diamond */}
      <div style={{
        width: 28, height: 28, position: "relative", flexShrink: 0,
        background: `conic-gradient(from 45deg, ${T.accentD}, ${T.accent}, ${T.accentD})`,
        clipPath: "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)",
      }} />
      <div>
        <div style={{ fontWeight: 800, fontSize: 17, letterSpacing: "-0.03em", color: T.text }}>Cycux</div>
        <div style={{ fontSize: 9, color: T.sub, letterSpacing: "0.12em", textTransform: "uppercase" }}>Stream Protocol</div>
      </div>
    </div>
  );
}

function NavItem({ item, active, onClick }) {
  const [hov, setHov] = useState(false);
  const isActive = active === item.id;
  return (
    <div
      onClick={() => onClick(item.id)}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "flex", alignItems: "center", gap: 10,
        padding: "9px 20px", fontSize: 13, cursor: "pointer",
        color: isActive ? T.text : hov ? T.text : T.sub,
        borderLeft: `2px solid ${isActive ? T.accent : "transparent"}`,
        background: isActive ? T.accentG : hov ? "#ffffff06" : "transparent",
        transition: "all 0.15s",
        userSelect: "none",
      }}
    >
      <span style={{ fontSize: 14, lineHeight: 1, color: isActive ? T.accent : "inherit" }}>{item.icon}</span>
      <span style={{ fontWeight: isActive ? 600 : 400 }}>{item.label}</span>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────── */
/*  Root App                                                                    */
/* ─────────────────────────────────────────────────────────────────────────── */
export default function App() {
  const [page, setPage] = useState("Home");
  const tick = useTick(900);

  const pageEl = (() => {
    switch (page) {
      case "Home":        return <HomePage tick={tick} />;
      case "Marketplace": return <MarketplacePage />;
      case "Streams":     return <StreamsPage tick={tick} />;
      case "Agents":      return <AgentsPage tick={tick} />;
      case "Analytics":   return <AnalyticsPage tick={tick} />;
      case "Settings":    return <SettingsPage />;
      default:            return <HomePage tick={tick} />;
    }
  })();

  return (
    <div style={{ display: "flex", height: "100vh", background: T.bg, color: T.text, fontFamily: "'Inter', sans-serif", overflow: "hidden" }}>
      {/* ── Sidebar ─────────────────────────────────────────────────────── */}
      <aside style={{
        width: 210, flexShrink: 0,
        borderRight: `1px solid ${T.border}`,
        display: "flex", flexDirection: "column",
        background: T.bgMid,
      }}>
        <Logo />
        <div style={{ height: 1, background: T.border, margin: "0 20px" }} />
        <nav style={{ marginTop: 10, flex: 1 }}>
          {NAV.map(item => (
            <NavItem key={item.id} item={item} active={page} onClick={setPage} />
          ))}
        </nav>

        {/* Bottom status */}
        <div style={{ padding: "16px 20px", borderTop: `1px solid ${T.border}` }}>
          <NetChip connected={true} />
          <div style={{ marginTop: 10, fontSize: 10, color: T.dim, fontFamily: T.mono }}>
            v0.1.0-testnet
          </div>
        </div>
      </aside>

      {/* ── Main content ─────────────────────────────────────────────────── */}
      <main style={{ flex: 1, overflowY: "auto", padding: "28px 32px" }}>
        {pageEl}
      </main>
    </div>
  );
}
