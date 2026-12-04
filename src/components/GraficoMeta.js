import React from 'react';
import './PainelInicio.css';

const NOMES_MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const formatarPct = (v) => `${Math.round(v)}%`;

// Mês atual + os 4 anteriores, do mais antigo pro atual: [{ chave: '2026-12', rotulo: 'dez/26' }]
export const ultimosMeses = (hoje = new Date()) => {
  const meses = [];
  for (let i = 4; i >= 0; i -= 1) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
    meses.push({
      chave: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      rotulo: `${NOMES_MES[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`,
    });
  }
  return meses;
};

// Barras = % da meta atingido em cada mês; linha tracejada = 100%.
// barras: [{ chave, rotulo, pct (null = sem meta), dica?, legenda? }] — `legenda` aparece embaixo
// do mês (no admin é o valor em R$; no PCP fica vazio).
const GraficoMeta = ({ barras, mesAtual }) => {
  // 100% da meta fica a ~75% da altura; se algum mês passou muito, a escala cresce.
  const escala = Math.max(130, ...barras.map((b) => (b.pct || 0) + 10));
  return (
    <div className="inicio-grafico-meta" role="img" aria-label="Percentual da meta de faturamento atingido nos últimos 5 meses">
      <div className="inicio-grafico-area">
        <div className="inicio-linha-meta" style={{ bottom: `${(100 / escala) * 100}%` }}>
          <span>meta 100%</span>
        </div>
        {barras.map((b) => (
          <div key={b.chave} className="inicio-coluna" title={b.dica || `${b.rotulo}: ${b.pct == null ? 'sem meta' : `${formatarPct(b.pct)} da meta`}`}>
            <span className="inicio-coluna-pct">{b.pct == null ? '—' : formatarPct(b.pct)}</span>
            <div
              className={`inicio-barra ${b.chave === mesAtual ? 'inicio-barra-atual' : ''}`}
              style={{ height: `${b.pct == null ? 0 : Math.max((Math.min(b.pct, escala) / escala) * 100, 1)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="inicio-grafico-eixo">
        {barras.map((b) => (
          <span key={b.chave} className={b.chave === mesAtual ? 'inicio-eixo-atual' : ''}>
            {b.rotulo}
            {b.legenda && <small className="inicio-legenda-longa">{b.legenda}</small>}
            {(b.legendaCurta || b.legenda) && <small className="inicio-legenda-curta">{b.legendaCurta || b.legenda}</small>}
          </span>
        ))}
      </div>
    </div>
  );
};

export default GraficoMeta;
