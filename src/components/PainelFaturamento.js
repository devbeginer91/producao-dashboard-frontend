import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiDollarSign, FiTarget, FiEdit2, FiSave, FiX } from 'react-icons/fi';
import api from '../api';
import PieChart from './PieChart';
import './PainelInicio.css';

const formatarMoeda = (valor) =>
  (Number(valor) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const formatarPct = (v) => `${Math.round(v)}%`;

// Mesmas cores e regra (top 5 + Outros) do Relatório de Faturamento.
const CORES_PIZZA = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4'];
const COR_OUTROS = '#94a3b8';
const montarDadosPizza = (porCliente) => {
  const comValor = porCliente.filter((c) => c.total > 0).sort((a, b) => b.total - a.total);
  const dados = comValor.slice(0, 5).map((c, i) => ({ label: c.empresa, valor: c.total, cor: CORES_PIZZA[i] }));
  const resto = comValor.slice(5);
  if (resto.length) dados.push({ label: 'Outros', valor: resto.reduce((s, c) => s + c.total, 0), cor: COR_OUTROS });
  return dados;
};

const NOMES_MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const NOMES_MES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const chaveMes = (ano, mes) => `${ano}-${String(mes + 1).padStart(2, '0')}`;

// Mês atual + os 4 anteriores, do mais antigo pro atual.
const ultimosMeses = (hoje) => {
  const meses = [];
  for (let i = 4; i >= 0; i -= 1) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
    meses.push({ chave: chaveMes(d.getFullYear(), d.getMonth()), rotulo: `${NOMES_MES[d.getMonth()]}/${String(d.getFullYear()).slice(2)}` });
  }
  return meses;
};

const PainelFaturamento = () => {
  const navigate = useNavigate();
  const hoje = new Date();
  const meses = ultimosMeses(hoje);
  const mesAtual = meses[meses.length - 1].chave;
  const [dados, setDados] = useState(null);
  const [metas, setMetas] = useState({});
  const [erro, setErro] = useState('');
  const [editandoMeta, setEditandoMeta] = useState(false);
  const [valorMeta, setValorMeta] = useState('');
  const [salvandoMeta, setSalvandoMeta] = useState(false);

  const carregarMetas = () =>
    api.get('/financeiro/metas', { params: { meses: meses.map((m) => m.chave).join(',') } })
      .then((r) => setMetas(Object.fromEntries(r.data.map((m) => [m.mes, m.valor]))))
      .catch(() => setMetas({}));

  useEffect(() => {
    api.get('/financeiro/relatorio', { params: { inicio: `${meses[0].chave}-01` } })
      .then((r) => {
        const porMes = {};
        const clientesMes = new Map();
        r.data.itens.forEach((i) => {
          const mes = String(i.dataFaturamento || '').slice(0, 7);
          porMes[mes] = (porMes[mes] || 0) + Number(i.valorFaturado || 0);
          if (mes === mesAtual) clientesMes.set(i.empresa, (clientesMes.get(i.empresa) || 0) + Number(i.valorFaturado || 0));
        });
        setDados({ porMes, porCliente: Array.from(clientesMes, ([empresa, total]) => ({ empresa, total })) });
      })
      .catch((e) => setErro('Erro ao carregar faturamento: ' + (e.response?.data?.message || e.message)));
    carregarMetas();
    // eslint-disable-next-line
  }, []);

  const salvarMeta = async (e) => {
    e.preventDefault();
    const valor = Number(String(valorMeta).replace(/\./g, '').replace(',', '.'));
    if (!Number.isFinite(valor) || valor <= 0) {
      setErro('Informe a meta em reais, ex.: 300.000');
      return;
    }
    setSalvandoMeta(true);
    setErro('');
    try {
      await api.put('/financeiro/meta', { mes: mesAtual, valor });
      setEditandoMeta(false);
      await carregarMetas();
    } catch (error) {
      setErro('Erro ao salvar meta: ' + (error.response?.data?.message || error.message));
    } finally {
      setSalvandoMeta(false);
    }
  };

  if (!dados) return erro ? <p className="erro">{erro}</p> : <p className="loading">Carregando faturamento...</p>;

  const faturadoMes = dados.porMes[mesAtual] || 0;
  const metaMes = metas[mesAtual];
  const pctMes = metaMes ? (faturadoMes / metaMes) * 100 : null;
  const diasNoMes = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).getDate();
  const pctDoMesPassado = (hoje.getDate() / diasNoMes) * 100;

  const barras = meses.map((m) => {
    const valor = dados.porMes[m.chave] || 0;
    const meta = metas[m.chave];
    return { ...m, valor, meta, pct: meta ? (valor / meta) * 100 : null };
  });
  // Escala: 100% da meta fica a ~75% da altura; se algum mês passou muito, a escala cresce.
  const escala = Math.max(130, ...barras.map((b) => (b.pct || 0) + 10));
  const temMeta = barras.some((b) => b.meta);

  return (
    <section className="inicio-faturamento">
      <div className="inicio-card inicio-card-mes">
        <div className="inicio-card-topo">
          <span className="stat-icon stat-icon-accent"><FiDollarSign /></span>
          <div>
            <span className="inicio-rotulo">Faturado em {NOMES_MES_LONGO[hoje.getMonth()]}</span>
            <span className="inicio-valor">{formatarMoeda(faturadoMes)}</span>
            {metaMes ? (
              <span className="inicio-sub">
                {formatarPct(pctMes)} da meta de {formatarMoeda(metaMes)}
                {faturadoMes < metaMes ? ` · faltam ${formatarMoeda(metaMes - faturadoMes)}` : ' · meta batida'}
              </span>
            ) : (
              <span className="inicio-sub">Sem meta definida para este mês</span>
            )}
          </div>
        </div>
        {metaMes && (
          <div className="inicio-progresso" title={`Dia ${hoje.getDate()} de ${diasNoMes}: o tracinho mostra onde o mês está`}>
            <div className="inicio-progresso-barra" style={{ width: `${Math.min(pctMes, 100)}%` }} />
            <div className="inicio-progresso-hoje" style={{ left: `${pctDoMesPassado}%` }} />
          </div>
        )}
        {dados.porCliente.length > 0 ? (
          <div className="inicio-pizza">
            <PieChart titulo="Por cliente no mês" dados={montarDadosPizza(dados.porCliente)} formatarValor={formatarMoeda} />
          </div>
        ) : (
          <p className="inicio-vazio">Nada faturado neste mês ainda.</p>
        )}
        <button type="button" className="inicio-link" onClick={() => navigate('/financeiro-relatorio')}>Ver relatório completo</button>
      </div>

      <div className="inicio-card inicio-card-meta">
        <div className="inicio-card-cabecalho">
          <h3><FiTarget /> Meta de faturamento</h3>
          {!editandoMeta && (
            <button type="button" className="btn-sort" onClick={() => { setValorMeta(metaMes ? String(metaMes).replace('.', ',') : ''); setEditandoMeta(true); }}>
              <FiEdit2 /> {metaMes ? 'Alterar meta' : 'Definir meta'}
            </button>
          )}
        </div>
        {editandoMeta && (
          <form className="inicio-meta-form" onSubmit={salvarMeta}>
            <label htmlFor="valor-meta">Meta mensal (R$) a partir de {NOMES_MES_LONGO[hoje.getMonth()]}</label>
            <div>
              <input id="valor-meta" inputMode="decimal" placeholder="300.000" value={valorMeta} onChange={(e) => setValorMeta(e.target.value)} autoFocus />
              <button type="submit" className="btn-submit" disabled={salvandoMeta}><FiSave /> {salvandoMeta ? 'Salvando...' : 'Salvar'}</button>
              <button type="button" className="btn-editar" onClick={() => setEditandoMeta(false)}><FiX /></button>
            </div>
            <small>Vale deste mês em diante. Meses que já tinham meta continuam com a deles.</small>
          </form>
        )}
        {erro && <p className="erro">{erro}</p>}
        {!temMeta ? (
          <p className="inicio-vazio">Defina a meta para acompanhar o percentual atingido em cada mês.</p>
        ) : (
          <div className="inicio-grafico-meta" role="img" aria-label="Percentual da meta atingido nos últimos 5 meses">
            <div className="inicio-grafico-area">
              <div className="inicio-linha-meta" style={{ bottom: `${(100 / escala) * 100}%` }}>
                <span>meta 100%</span>
              </div>
              {barras.map((b) => (
                <div key={b.chave} className="inicio-coluna" title={`${b.rotulo}: ${formatarMoeda(b.valor)}${b.meta ? ` de ${formatarMoeda(b.meta)} (${formatarPct(b.pct)})` : ' (sem meta)'}`}>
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
                  <small>{formatarMoeda(b.valor).replace(/,\d{2}$/, '')}</small>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

export default PainelFaturamento;
