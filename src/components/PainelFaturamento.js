import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiDollarSign, FiTarget, FiEdit2, FiSave, FiX } from 'react-icons/fi';
import api from '../api';
import PieChart from './PieChart';
import GraficoMeta, { ultimosMeses, formatarPct } from './GraficoMeta';
import './PainelInicio.css';

const formatarMoeda = (valor) =>
  (Number(valor) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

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

const NOMES_MES_LONGO = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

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
    const pct = meta ? (valor / meta) * 100 : null;
    return {
      ...m, meta, pct,
      dica: `${m.rotulo}: ${formatarMoeda(valor)}${meta ? ` de ${formatarMoeda(meta)} (${formatarPct(pct)})` : ' (sem meta)'}`,
      legenda: formatarMoeda(valor).replace(/,\d{2}$/, ''),
      // No celular cabe só a versão curta (ex.: "216 mil").
      legendaCurta: valor >= 1000 ? `${Math.round(valor / 1000).toLocaleString('pt-BR')} mil` : formatarMoeda(valor).replace(/,\d{2}$/, ''),
    };
  });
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
          <GraficoMeta barras={barras} mesAtual={mesAtual} />
        )}
      </div>
    </section>
  );
};

export default PainelFaturamento;
