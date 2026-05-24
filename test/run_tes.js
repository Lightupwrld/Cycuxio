// Typo-tolerant shim: some workflows call `node test/run_tes.js` by mistake.
// This file forwards to the real test runner `run_tests.js`.
try {
  require('./run_tests.js');
} catch (e) {
  console.error('Failed to run tests via run_tes.js:', e && e.stack ? e.stack : e);
  process.exit(1);
}
