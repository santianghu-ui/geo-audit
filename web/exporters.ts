import type { AuditReportData, SwotCategory } from './types';

const SWOT_TITLES: Record<SwotCategory, string> = {
  strength: 'Strengths',
  weakness: 'Weaknesses',
  opportunity: 'Opportunities',
  threat: 'Threats',
};

const SWOT_ORDER: SwotCategory[] = ['strength', 'weakness', 'opportunity', 'threat'];

function fmtRank(rank: number | null): string {
  return rank == null ? '—' : `#${rank}`;
}

function fmtPct(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\n/g, ' ').trim();
}

export function formatReportAsMarkdown(report: AuditReportData): string {
  const lines: string[] = [
    `# GEO Brand Authority Audit: ${report.clientBrand}`,
    '',
    `- **Generated At:** \`${report.generatedAt}\``,
    `- **Schema Version:** \`${report.schemaVersion}\``,
    `- **Client Brand:** ${report.clientBrand}`,
    `- **Competitors Benchmarked:** ${report.competitors.join(', ')}`,
    `- **Generative Engines Probed:** ${report.enginesProbed.join(', ')}`,
    `- **Keywords Evaluated:** ${report.totalKeywords}`,
    '',
  ];

  if (report.keyInsights.length) {
    lines.push('## Executive Insights', '');
    for (const insight of report.keyInsights) {
      lines.push(`- ${insight}`);
    }
    lines.push('');
  }

  lines.push(
    '## Brand Authority Leaderboard',
    '',
    '| Rank | Brand | Authority Index | Citation Rate | Mention Rate | Prominence | Avg Sentiment | SERP Visibility | AI Overview Citations |',
    '| ---: | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |'
  );
  report.authorityScores.forEach((score, idx) => {
    const label = score.isClient ? `**${score.brand} (Client)**` : score.brand;
    const sent = `${score.avgSentimentScore >= 0 ? '+' : ''}${score.avgSentimentScore.toFixed(2)}`;
    lines.push(
      `| ${idx + 1} | ${escapeCell(label)} | **${score.authorityIndex.toFixed(1)}** | ${fmtPct(score.citationRate)} | ${fmtPct(score.mentionRate)} | ${score.avgProminenceScore.toFixed(1)} | ${sent} | ${score.serpVisibilityScore.toFixed(1)} | ${fmtPct(score.aiOverviewCitationRate)} |`
    );
  });
  lines.push('');

  const total = Math.max(1, report.totalKeywords);
  lines.push('## SWOT Distribution', '', '| Category | Keyword Count | Share |', '| :--- | ---: | ---: |');
  for (const cat of SWOT_ORDER) {
    const count = report.swotSummary[cat] ?? 0;
    const share = report.totalKeywords > 0 ? (count / total) * 100 : 0;
    lines.push(`| ${SWOT_TITLES[cat]} | ${count} | ${share.toFixed(1)}% |`);
  }
  lines.push('');

  lines.push(
    '## Comparative Keyword Positioning Matrix',
    '',
    '| Keyword | Cluster | Intent | Vol. | Client SERP | Client GEO | Top Rival | Rival GEO | Gap | SWOT |',
    '| :--- | :--- | :--- | ---: | ---: | ---: | :--- | ---: | ---: | :--- |'
  );
  for (const kp of report.keywordPositions) {
    const gapStr = `${kp.visibilityGap >= 0 ? '+' : ''}${kp.visibilityGap.toFixed(1)}`;
    lines.push(
      `| ${escapeCell(kp.keyword)} | ${escapeCell(kp.topicCluster)} | ${kp.intent} | ${kp.monthlySearchVolume.toLocaleString('en-US')} | ${fmtRank(kp.clientSerpRank)} | ${kp.clientLlmVisibility.toFixed(1)} | ${escapeCell(kp.topCompetitor || '—')} | ${kp.topCompetitorLlmVisibility.toFixed(1)} | ${gapStr} | **${kp.swotCategory.toUpperCase()}** |`
    );
  }
  lines.push('');

  lines.push('## SWOT Deep Dive & Recommended Actions', '');
  for (const cat of SWOT_ORDER) {
    const entries = report.keywordPositions.filter((kp) => kp.swotCategory === cat);
    lines.push(`### ${SWOT_TITLES[cat]} (${entries.length})`, '');
    if (!entries.length) {
      lines.push('_No keywords classified in this quadrant._', '');
      continue;
    }
    for (const kp of entries) {
      lines.push(
        `- **\`${kp.keyword}\`** (Client GEO: ${kp.clientLlmVisibility.toFixed(1)}, Top Rival: ${kp.topCompetitor || 'None'} at ${kp.topCompetitorLlmVisibility.toFixed(1)}, SERP: ${fmtRank(kp.clientSerpRank)}, GSC Clicks: ${kp.clientGscClicks.toLocaleString('en-US')})`,
        `  - *Rationale:* ${kp.rationale}`,
        `  - *Action:* ${kp.recommendedAction}`
      );
    }
    lines.push('');
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

export function formatReportAsJson(report: AuditReportData): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
