import React, { useState, useEffect, useMemo } from "react";

/**
 * Cycux Dashboard
 * Design language: "current" — payment streams read as flowing charge between
 * nodes (agents/APIs). Dark circuit-board base, single amber-current accent
 * reserved for active flow, cool slate for structure/chrome.
 */

const ACCENT = "#FFB454"; // current / active flow
const ACCENT_DIM = "#8A6A3C";
const BG = "#0B0E14";
const PANEL = "#12161F";
const LINE = "#1E2430";
const TEXT = "#E8EAED";
const SUBTEXT = "#7C8494";
const GOOD = "#5FD4A8";

const NAV_ITEMS = ["Home", "Streams", "Agents", "Analytics", "Settings"];

const MOCK_STREAMS = [
  { id: "0x01", from: "Coordinator", to: "Research Agent", rate: 0.00042, pct: 62, status: "Active" },
  { id: "0x02", from: "Research Agent", to: "Security Agent", rate: 0.00018, pct: 31, status: "Active" },
  { id: "0x03", from: "Coordinator", to: "Coding Agent", rate: 0.00095, pct: 88, status: "Active" },
  { id: "0x04", from: "User Wallet", to: "Dashboard API", rate: 0.00006, pct: 12, status: "Paused" },
];

function useTicker(intervalMs = 1400) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return tick;
}

function StatCard({ label, value, sub, accent }) {
  return (
    <div
      style={{
        background: PANEL,
        border: `1px solid ${LINE}`,
        borderRadius: 10,
        padding: "18px 20px",
        flex: "1 1 160px",
        minWidth: 150,
      }}
    >
      <div style={{ color: SUBTEXT, fontSize: 11, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 8 }}>
        {label}
      </div>
      <div style={{ color: accent || TEXT, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 26, fontWeight: 600 }}>
        {value}
      </div>
      {sub && <div style={{ color: SUBTEXT, fontSize: 12, marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

function FlowBar({ pct, status, tick }) {
  const animated = status === "Active";
  const displayPct = animated ? Math.min(100, pct + (tick % 3)) : pct;
  return (
    <div style={{ position: "relative", height: 6, background: "#1A2130", borderRadius: 3, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          width: `${displayPct}%`,
          background: animated ? `linear-gradient(90deg, ${ACCENT_DIM}, ${ACCENT})` : "#3A4152",
          borderRadius: 3,
          transition: "width 900ms linear",
        }}
      />
      {animated && (
        <div
          style={{
            position: "absolute",
            left: `${displayPct}%`,
            top: -2,
            width: 10,
            height: 10,
            marginLeft: -5,
            borderRadius: "50%",
            background: ACCENT,
            boxShadow: `0 0 8px 2px ${ACCENT}`,
            transition: "left 900ms linear",
          }}
        />
      )}
    </div>
  );
}

function StreamRow({ stream, tick }) {
  const isActive = stream.status === "Active";
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "90px 1fr 1fr 90px 70px",
        alignItems: "center",
        gap: 16,
        padding: "14px 20px",
        borderBottom: `1px solid ${LINE}`,
        fontSize: 13,
      }}
    >
      <div style={{ color: SUBTEXT, fontFamily: "ui-monospace, monospace" }}>{stream.id}</div>
      <div style={{ color: TEXT }}>
        {stream.from} <span style={{ color: SUBTEXT }}>&rarr;</span> {stream.to}
      </div>
      <FlowBar pct={stream.pct} status={stream.status} tick={tick} />
      <div style={{ color: SUBTEXT, fontFamily: "ui-monospace, monospace", textAlign: "right" }}>
        {stream.rate.toFixed(5)}/s
      </div>
      <div
        style={{
          textAlign: "center",
          fontSize: 11,
          letterSpacing: "0.04em",
          color: isActive ? GOOD : SUBTEXT,
          border: `1px solid ${isActive ? "#2B4A3E" : LINE}`,
          borderRadius: 999,
          padding: "3px 8px",
        }}
      >
        {stream.status}
      </div>
    </div>
  );
}

export default function App() {
  const [active, setActive] = useState("Home");
  const tick = useTicker();

  const totals = useMemo(() => {
    const activeStreams = MOCK_STREAMS.filter((s) => s.status === "Active");
    const spendPerSec = activeStreams.reduce((sum, s) => sum + s.rate, 0);
    return {
      openStreams: activeStreams.length,
      spendPerHour: (spendPerSec * 3600).toFixed(3),
      remaining: "18.42",
      activeAgents: 4,
      requestsToday: 1284,
      savings: "3.11",
    };
  }, []);

  return (
    <div
      style={{
        display: "flex",
        minHeight: "100vh",
        background: BG,
        color: TEXT,
        fontFamily: "'Inter', ui-sans-serif, system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Sidebar */}
      <div style={{ width: 190, borderRight: `1px solid ${LINE}`, padding: "24px 0", flexShrink: 0 }}>
        <div style={{ padding: "0 20px 24px", display: "flex", alignItems: "center", gap: 8 }}>
          <div
            style={{
              width: 22,
              height: 22,
              borderRadius: 6,
              background: `conic-gradient(${ACCENT}, ${ACCENT_DIM}, ${ACCENT})`,
            }}
          />
          <span style={{ fontWeight: 700, fontSize: 16, letterSpacing: "-0.01em" }}>Cycux</span>
        </div>
        <nav>
          {NAV_ITEMS.map((item) => (
            <div
              key={item}
              onClick={() => setActive(item)}
              style={{
                padding: "10px 20px",
                fontSize: 13,
                cursor: "pointer",
                color: active === item ? TEXT : SUBTEXT,
                borderLeft: `2px solid ${active === item ? ACCENT : "transparent"}`,
                background: active === item ? "rgba(255,180,84,0.06)" : "transparent",
              }}
            >
              {item}
            </div>
          ))}
        </nav>
        <div style={{ padding: "24px 20px 0", marginTop: 24, borderTop: `1px solid ${LINE}` }}>
          <div style={{ fontSize: 11, color: SUBTEXT, marginTop: 16 }}>ARC L1 Testnet</div>
          <div style={{ fontSize: 11, color: GOOD, marginTop: 4, display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: GOOD, display: "inline-block" }} />
            Connected
          </div>
        </div>
      </div>

      {/* Main */}
      <div style={{ flex: 1, padding: "28px 32px", overflow: "auto" }}>
        <div style={{ marginBottom: 22 }}>
          <h1 style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>{active}</h1>
          <p style={{ color: SUBTEXT, fontSize: 13, marginTop: 4 }}>
            Agent-to-agent payment streams on ARC L1.
          </p>
        </div>

        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginBottom: 28 }}>
          <StatCard label="Open Streams" value={totals.openStreams} accent={ACCENT} />
          <StatCard label="Spend / hr" value={`${totals.spendPerHour}`} sub="testnet units" />
          <StatCard label="Remaining Balance" value={totals.remaining} sub="testnet units" />
          <StatCard label="Active Agents" value={totals.activeAgents} />
          <StatCard label="Requests Today" value={totals.requestsToday.toLocaleString()} />
          <StatCard label="Gas Saved" value={totals.savings} accent={GOOD} sub="vs. per-request" />
        </div>

        <div style={{ background: PANEL, border: `1px solid ${LINE}`, borderRadius: 10, overflow: "hidden" }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "90px 1fr 1fr 90px 70px",
              gap: 16,
              padding: "12px 20px",
              fontSize: 11,
              color: SUBTEXT,
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              borderBottom: `1px solid ${LINE}`,
            }}
          >
            <div>ID</div>
            <div>Route</div>
            <div>Flow</div>
            <div style={{ textAlign: "right" }}>Rate</div>
            <div style={{ textAlign: "center" }}>Status</div>
          </div>
          {MOCK_STREAMS.map((s) => (
            <StreamRow key={s.id} stream={s} tick={tick} />
          ))}
        </div>

        <div style={{ marginTop: 16, fontSize: 12, color: SUBTEXT }}>
          Live data wires up to <code style={{ color: ACCENT }}>CycuxStream.getStream()</code> and{" "}
          <code style={{ color: ACCENT }}>getAvailableBalance()</code> once the SDK provider is connected.
        </div>
      </div>
    </div>
  );
}
