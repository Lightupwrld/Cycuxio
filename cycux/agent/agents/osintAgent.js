const intelx = require('../tools/intelx');
const snusbase = require('../tools/snusbase');
const github = require('../tools/github');

module.exports.runOSINT = async function runOSINT(query) {
  // Run OSINT connectors in parallel and normalize results
  const [i, s, g] = await Promise.allSettled([
    intelx.lookup(query),
    snusbase.search(query),
    github.search(query)
  ]);
  const out = {
    intelx: i.status === 'fulfilled' ? (i.value || { raw: null }) : { error: i.reason?.toString() },
    snusbase: s.status === 'fulfilled' ? (s.value || { raw: null }) : { error: s.reason?.toString() },
    github: g.status === 'fulfilled' ? (g.value || { items: [] }) : { error: g.reason?.toString() }
  };

  // Lightweight enrichment: count results where available
  try { out.intelx.count = out.intelx.raw ? (Array.isArray(out.intelx.raw) ? out.intelx.raw.length : Object.keys(out.intelx.raw).length) : 0; } catch (e) {}
  try { out.snusbase.count = out.snusbase.raw ? (out.snusbase.raw.total || 0) : 0; } catch (e) {}
  try { out.github.count = out.github.total_count || (out.github.items ? out.github.items.length : 0); } catch (e) {}

  return out;
};
