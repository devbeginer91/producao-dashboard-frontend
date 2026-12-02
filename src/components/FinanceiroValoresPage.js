import React, { useEffect, useMemo, useState } from 'react';
import { FiMenu, FiDownload, FiTag, FiTrendingUp, FiTrendingDown } from 'react-icons/fi';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import api from '../api';
import CampoBusca, { correspondeBusca } from './CampoBusca';
import DesenhosVinculadosModal from './DesenhosVinculadosModal';
import OsCardModal from './OsCardModal';

const formatarMoeda = (valor) =>
  (Number(valor) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const formatarData = (data) => {
  if (!data || typeof data !== 'string') return '—';
  const parsed = new Date(data.includes(' ') ? data.replace(' ', 'T') : `${data}T00:00:00`);
  return isNaN(parsed) ? '—' : parsed.toLocaleDateString('pt-BR');
};

// Tabela de valores: o valor de cada chicote por cliente, tirado dos itens de pedido que já
// têm valor unitário cadastrado. "Valor atual" = o do pedido mais recente daquele item.
const FinanceiroValoresPage = ({ setSidebarOpen }) => {
  const [clientes, setClientes] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [mensagem, setMensagem] = useState('');
  const [cliente, setCliente] = useState('');
  const [busca, setBusca] = useState('');
  const [historicoAberto, setHistoricoAberto] = useState({});
  const [desenhosModalItem, setDesenhosModalItem] = useState(null);
  const [osCardAbertaId, setOsCardAbertaId] = useState(null);

  useEffect(() => {
    api.get('/financeiro/tabela-valores')
      .then((r) => setClientes(r.data.clientes))
      .catch((e) => setMensagem('Erro: ' + (e.response?.data?.message || e.message)))
      .finally(() => setCarregando(false));
  }, []);

  const clientesFiltrados = useMemo(() => {
    return clientes
      .filter((c) => !cliente || c.empresa === cliente)
      .map((c) => ({
        ...c,
        itens: c.itens.filter((i) =>
          correspondeBusca(busca, [
            c.empresa,
            i.codigoDesenho,
            i.codigoDca,
            i.ultimaOS,
            formatarMoeda(i.valorAtual),
            String(i.valorAtual).replace('.', ','),
          ])
        ),
      }))
      .filter((c) => c.itens.length > 0);
  }, [clientes, cliente, busca]);

  const totalItens = clientesFiltrados.reduce((soma, c) => soma + c.itens.length, 0);

  const alternarHistorico = (chave) => setHistoricoAberto((prev) => ({ ...prev, [chave]: !prev[chave] }));

  const emitirPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text('Tabela de Valores dos Chicotes', 14, 16);
    doc.setFontSize(10);
    doc.text(`Cliente: ${cliente || 'Todos os clientes'}${busca ? ` — busca: "${busca}"` : ''}`, 14, 23);
    doc.text(`Emitido em ${new Date().toLocaleDateString('pt-BR')}`, 14, 29);
    let y = 35;
    clientesFiltrados.forEach((c) => {
      autoTable(doc, {
        head: [[{ content: c.empresa, colSpan: 5, styles: { halign: 'left' } }], ['Item', 'Código DCA', 'Valor Atual', 'Último Pedido', 'Pedidos']],
        body: c.itens.map((i) => [
          i.codigoDesenho,
          i.codigoDca || '—',
          formatarMoeda(i.valorAtual),
          `OS ${i.ultimaOS} — ${formatarData(i.ultimaData)}`,
          i.pedidos,
        ]),
        startY: y,
        styles: { fontSize: 8 },
        headStyles: { fillColor: [71, 85, 105] },
      });
      y = doc.lastAutoTable.finalY + 8;
    });
    doc.save(`tabela_valores_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  return (
    <>
      <header className="topbar">
        <button className="btn-menu" onClick={() => setSidebarOpen(true)} aria-label="Abrir menu">
          <FiMenu />
        </button>
        <h1><FiTag /> Valores dos Chicotes</h1>
      </header>

      <p className="import-desenhos-instrucoes">
        Valor de cada chicote por cliente, a partir dos valores já cadastrados nos pedidos. O valor
        atual é o do pedido mais recente; se o valor mudou ao longo do tempo, abra o histórico.
      </p>

      <div className="chicote-dados-form">
        <div>
          <label htmlFor="valores-cliente">Cliente</label>
          <select id="valores-cliente" value={cliente} onChange={(e) => setCliente(e.target.value)}>
            <option value="">Todos os clientes</option>
            {clientes.map((c) => (
              <option key={c.empresa} value={c.empresa}>{c.empresa}</option>
            ))}
          </select>
        </div>
      </div>

      <CampoBusca valor={busca} onChange={setBusca} placeholder="Buscar por item, código DCA, OS ou valor..." />

      {mensagem && <p className="erro">{mensagem}</p>}
      {carregando && <p className="loading">Carregando valores...</p>}

      {!carregando && !mensagem && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <span className="valores-historico">{totalItens} item(ns) em {clientesFiltrados.length} cliente(s)</span>
            {totalItens > 0 && (
              <button type="button" className="btn-editar" onClick={emitirPdf}>
                <FiDownload /> Gerar PDF
              </button>
            )}
          </div>

          {totalItens === 0 && (
            <p className="pedido-grid-empty">
              {clientes.length === 0 ? 'Nenhum item com valor cadastrado ainda.' : 'Nada encontrado com esse filtro.'}
            </p>
          )}

          {clientesFiltrados.map((c) => (
            <section key={c.empresa} className="valores-cliente">
              <h2 className="op-detalhe-titulo secao-titulo">{c.empresa} <small>({c.itens.length})</small></h2>
              <table className="tabela-itens">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Código DCA</th>
                    <th>Valor Atual</th>
                    <th>Último Pedido</th>
                    <th>Pedidos</th>
                    <th>Qtd. Total</th>
                    <th>Histórico</th>
                  </tr>
                </thead>
                <tbody>
                  {c.itens.map((i) => {
                    const chave = `${c.empresa}::${i.codigoDesenho}`;
                    const mudou = i.historico.length > 1;
                    const anterior = mudou ? i.historico[1].valor : null;
                    return (
                      <tr key={chave}>
                        <td>
                          <button
                            type="button"
                            className="btn-codigo-desenho"
                            onClick={() => setDesenhosModalItem(i)}
                            title="Ver desenhos técnicos vinculados"
                          >
                            {i.codigoDesenho}
                          </button>
                        </td>
                        <td>{i.codigoDca || '—'}</td>
                        <td>
                          <strong>{formatarMoeda(i.valorAtual)}</strong>
                          {mudou && (
                            <span className="valores-variacao">
                              {i.valorAtual > anterior ? <FiTrendingUp /> : <FiTrendingDown />} antes {formatarMoeda(anterior)}
                            </span>
                          )}
                        </td>
                        <td>
                          <button type="button" className="btn-os-clicavel" onClick={() => setOsCardAbertaId(i.ultimoPedidoId)}>
                            {i.ultimaOS}
                          </button>{' '}
                          <span className="valores-variacao">{formatarData(i.ultimaData)}</span>
                        </td>
                        <td>{i.pedidos}</td>
                        <td>{i.quantidadeTotal}</td>
                        <td className="valores-historico">
                          {mudou ? (
                            <>
                              <button type="button" className="btn-editar" onClick={() => alternarHistorico(chave)}>
                                {historicoAberto[chave] ? 'Ocultar' : `${i.historico.length} valores`}
                              </button>
                              {historicoAberto[chave] && (
                                <ul>
                                  {i.historico.map((h) => (
                                    <li key={`${h.pedidoId}-${h.valor}`}>
                                      {formatarMoeda(h.valor)} desde {formatarData(h.data)} (OS {h.numeroOS})
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </>
                          ) : (
                            'Sem alteração'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          ))}
        </>
      )}

      {desenhosModalItem && (
        <DesenhosVinculadosModal
          chicoteId={desenhosModalItem.chicoteId}
          codigoDesenho={desenhosModalItem.codigoDesenho}
          onClose={() => setDesenhosModalItem(null)}
        />
      )}

      {osCardAbertaId && (
        <OsCardModal pedidoId={osCardAbertaId} onClose={() => setOsCardAbertaId(null)} />
      )}
    </>
  );
};

export default FinanceiroValoresPage;
