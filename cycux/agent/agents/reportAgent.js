module.exports.formatReport = function formatReport(context) {
  const lines = [];
  if (context.walletSummary) {
    lines.push('Wallet Summary:');
    lines.push(JSON.stringify(context.walletSummary, null, 2));
  }
  if (context.webResults) {
    lines.push('Web Connector Results:');
    lines.push(JSON.stringify(context.webResults, null, 2));
  }
  if (context.osintOutput) {
    lines.push('OSINT Output:');
    lines.push(JSON.stringify(context.osintOutput, null, 2));
  }
  if (context.bridgeOutput) {
    lines.push('Bridge Analysis:');
    lines.push(JSON.stringify(context.bridgeOutput, null, 2));
  }
  if (context.socialOutput) {
    lines.push('Social Scan:');
    lines.push(JSON.stringify(context.socialOutput, null, 2));
  }
  if (context.openAI) {
    lines.push('\nAI Findings:');
    lines.push(context.openAI);
  }
  return lines.join('\n\n');
};
