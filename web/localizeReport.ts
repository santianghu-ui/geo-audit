import type { UiLanguage } from './i18n';
import type { AuditReportData, KeywordPositioning } from './types';

export function localizeConsultantSwot(
  kp: KeywordPositioning,
  clientBrand: string,
  lang: UiLanguage
): { rationale: string; recommendedAction: string } {
  const isEs = lang === 'es';
  const gap = Math.round((kp.clientLlmVisibility - kp.topCompetitorLlmVisibility) * 10) / 10;
  const rival = kp.topCompetitor || (isEs ? 'la competencia' : 'competitors');
  const brand = clientBrand || (isEs ? 'el cliente' : 'the client');
  const hasStrongSerp = kp.clientSerpRank != null && kp.clientSerpRank <= 5;

  const intentEs: Record<string, string> = {
    commercial: 'comercial',
    informational: 'informativa',
    transactional: 'transaccional',
    navigational: 'de navegación',
  };

  if (kp.swotCategory === 'strength') {
    if (isEs) {
      const leadDesc =
        gap >= 0
          ? `superando a ${rival} por +${gap.toFixed(1)} pts`
          : `en paridad con ${rival} (${gap.toFixed(1)} pts)`;
      return {
        rationale: `Fuerte visibilidad GEO (${kp.clientLlmVisibility.toFixed(1)}/100) para ${brand}, ${leadDesc}.`,
        recommendedAction:
          'Recomienda al cliente defender su cuota de citas actualizando contenido propio, Schema estructurado y menciones en terceros de autoridad.',
      };
    }
    return { rationale: kp.rationale, recommendedAction: kp.recommendedAction };
  }

  if (kp.swotCategory === 'threat') {
    if (isEs) {
      if (hasStrongSerp && kp.clientLlmVisibility < 60) {
        return {
          rationale: `Erosión SERP-a-GEO: ${brand} posiciona #${kp.clientSerpRank} en Google, pero ${rival} domina las respuestas de IA (${kp.topCompetitorLlmVisibility.toFixed(1)} vs ${kp.clientLlmVisibility.toFixed(1)}).`,
          recommendedAction: `Audita las páginas citadas para ${rival}; propón bloques concisos de respuesta, tablas comparativas y cifras verificables para convertir el ranking orgánico del cliente en citas IA.`,
        };
      }
      return {
        rationale: `${rival} domina la visibilidad generativa (${kp.topCompetitorLlmVisibility.toFixed(1)}/100) con una ventaja de ${Math.abs(gap).toFixed(1)} pts sobre ${brand} (${kp.clientLlmVisibility.toFixed(1)}/100).`,
        recommendedAction: `Propón contraposicionamiento frente a ${rival}: publica evidencia comparativa, consigue citas externas de autoridad y optimiza para consultas de intención ${intentEs[kp.intent] || 'comercial'}.`,
      };
    }
    return { rationale: kp.rationale, recommendedAction: kp.recommendedAction };
  }

  if (kp.swotCategory === 'opportunity') {
    if (isEs) {
      const volNote =
        kp.monthlySearchVolume > 0
          ? ` (${kp.monthlySearchVolume.toLocaleString('es-ES')} búsquedas/mes)`
          : '';
      return {
        rationale: `Espacio generativo sin líder claro${volNote}: ${brand} (${kp.clientLlmVisibility.toFixed(1)}) y ${rival} (${kp.topCompetitorLlmVisibility.toFixed(1)}) están por debajo del umbral de autoridad.`,
        recommendedAction: `Prioriza una página pilar definitiva para "${kp.keyword}" con FAQ Schema, métricas propias y definiciones claras para que el cliente capture autoridad primero.`,
      };
    }
    return { rationale: kp.rationale, recommendedAction: kp.recommendedAction };
  }

  if (isEs) {
    return {
      rationale: `Presencia GEO por debajo del objetivo (${kp.clientLlmVisibility.toFixed(1)}/100), detrás de ${rival} (${kp.topCompetitorLlmVisibility.toFixed(1)}/100, brecha de ${gap >= 0 ? '+' : ''}${gap.toFixed(1)} pts).`,
      recommendedAction: `Cierra la brecha de contenido y entidad en "${kp.keyword}" mediante mayor profundidad técnica, reseñas externas y comparativas estructuradas.`,
    };
  }
  return { rationale: kp.rationale, recommendedAction: kp.recommendedAction };
}

export function localizeConsultantInsights(report: AuditReportData, lang: UiLanguage): string[] {
  if (lang !== 'es') return report.keyInsights;
  const insights: string[] = [];
  const clientScore = report.authorityScores.find((s) => s.isClient);
  if (clientScore && report.authorityScores.length > 0) {
    const rank = report.authorityScores.indexOf(clientScore) + 1;
    if (rank === 1 && report.authorityScores.length > 1) {
      const margin = clientScore.authorityIndex - report.authorityScores[1].authorityIndex;
      insights.push(
        `${clientScore.brand} lidera la autoridad de marca (#1 con ${clientScore.authorityIndex.toFixed(1)}/100), superando a ${report.authorityScores[1].brand} por ${margin.toFixed(1)} pts.`
      );
    } else if (rank > 1) {
      const leader = report.authorityScores[0];
      const deficit = leader.authorityIndex - clientScore.authorityIndex;
      insights.push(
        `${clientScore.brand} ocupa el puesto #${rank} en autoridad GEO (${clientScore.authorityIndex.toFixed(1)}/100), detrás de ${leader.brand} (${leader.authorityIndex.toFixed(1)}/100) por ${deficit.toFixed(1)} pts.`
      );
    }
  }
  const threats = report.keywordPositions.filter((kp) => kp.swotCategory === 'threat');
  if (threats.length > 0) {
    const sharpest = threats.reduce((best, cur) =>
      Math.abs(cur.visibilityGap) > Math.abs(best.visibilityGap) ? cur : best
    );
    insights.push(
      `Se identificaron ${report.swotSummary.threat} amenaza(s); la brecha más pronunciada está en "${sharpest.keyword}" (${sharpest.visibilityGap.toFixed(1)} pts vs ${sharpest.topCompetitor || 'competencia'}).`
    );
  }
  const opps = report.keywordPositions.filter((kp) => kp.swotCategory === 'opportunity');
  if (opps.length > 0) {
    const topOpp = opps.reduce((best, cur) =>
      cur.monthlySearchVolume > best.monthlySearchVolume ? cur : best
    );
    insights.push(
      `${report.swotSummary.opportunity} oportunidad(es) muestran espacio abierto en IA; el mayor volumen está en "${topOpp.keyword}" (${topOpp.monthlySearchVolume.toLocaleString('es-ES')} búsquedas/mes).`
    );
  }
  insights.push(
    `Balance FODA en ${report.keywordPositions.length} keywords: ${report.swotSummary.strength} Fortalezas, ${report.swotSummary.weakness} Debilidades, ${report.swotSummary.opportunity} Oportunidades y ${report.swotSummary.threat} Amenazas.`
  );
  return insights;
}
