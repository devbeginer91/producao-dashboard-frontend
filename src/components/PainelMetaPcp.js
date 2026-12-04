import React, { useEffect, useState } from 'react';
import { FiTarget } from 'react-icons/fi';
import api from '../api';
import GraficoMeta, { ultimosMeses, formatarPct } from './GraficoMeta';
import './PainelInicio.css';

// Meta de faturamento pro PCP: só percentuais (o servidor nem manda valores em R$ pra cá).
const PainelMetaPcp = () => {
  const meses = ultimosMeses();
  const mesAtual = meses[meses.length - 1].chave;
  const [progresso, setProgresso] = useState(null);

  useEffect(() => {
    api.get('/financeiro/metas/progresso', { params: { meses: meses.map((m) => m.chave).join(',') } })
      .then((r) => setProgresso(Object.fromEntries(r.data.map((p) => [p.mes, p.pct]))))
      .catch(() => setProgresso({}));
    // eslint-disable-next-line
  }, []);

  if (!progresso) return null;
  const barras = meses.map((m) => ({ ...m, pct: progresso[m.chave] ?? null }));
  if (!barras.some((b) => b.pct != null)) return null; // sem meta definida: não mostra nada
  const pctAtual = progresso[mesAtual];

  return (
    <section className="inicio-card inicio-meta-pcp">
      <div className="inicio-card-cabecalho">
        <h3><FiTarget /> Meta de faturamento</h3>
        {pctAtual != null && (
          <span className="inicio-sub">
            Este mês: <strong>{formatarPct(pctAtual)}</strong> da meta{pctAtual >= 100 ? ' · meta batida' : ''}
          </span>
        )}
      </div>
      <GraficoMeta barras={barras} mesAtual={mesAtual} />
    </section>
  );
};

export default PainelMetaPcp;
