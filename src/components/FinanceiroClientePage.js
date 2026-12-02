import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FiMenu, FiArrowLeft, FiPlus, FiCheckCircle, FiZap, FiDollarSign, FiEdit2, FiRotateCcw, FiDownload } from 'react-icons/fi';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import api from '../api';
import { formatarDataHora } from '../utils';
import DesenhosVinculadosModal from './DesenhosVinculadosModal';
import OsCardModal from './OsCardModal';
import CampoBusca, { correspondeBusca } from './CampoBusca';

const formatarData = (data) => {
  if (!data || typeof data !== 'string' || data.includes('undefined')) {
    return '—';
  }
  const parsedDate = new Date(data.includes(' ') ? data : `${data}T00:00:00`);
  if (isNaN(parsedDate)) {
    return '—';
  }
  return parsedDate.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

const formatarMoeda = (valor) =>
  (Number(valor) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const FinanceiroClientePage = ({ setSidebarOpen, mostrarFormulario, setMostrarFormulario, setNovoPedido, setPedidoParaEditar, formatDateToLocalISO }) => {
  const { cliente } = useParams();
  const navigate = useNavigate();
  const [pedidos, setPedidos] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [mensagem, setMensagem] = useState('');
  const [faturando, setFaturando] = useState({});
  const [faturandoPedido, setFaturandoPedido] = useState({});
  const [desenhosModalItem, setDesenhosModalItem] = useState(null);
  const [osCardAbertaId, setOsCardAbertaId] = useState(null);
  // null = ainda não pedido. Itens faturados só são buscados quando o usuário clica
  // em "Ver itens faturados" — evita carregar o histórico inteiro (às vezes anos) de cara.
  const [itensFaturados, setItensFaturados] = useState(null);
  const [carregandoFaturados, setCarregandoFaturados] = useState(false);
  const [desfazendo, setDesfazendo] = useState({});
  // Itens já 100% entregues mas sem valor unitário cadastrado (nunca foram precificados)
  // ficam escondidos por padrão — senão pedido antigo de mais de um ano, esquecido sem
  // preço, entope a lista de quem está de fato ativo.
  const [mostrarSemValor, setMostrarSemValor] = useState(false);
  const [salvandoPrevisao, setSalvandoPrevisao] = useState({});
  const [busca, setBusca] = useState('');

  // Atualiza o item localmente (pra o input responder na hora) e grava no backend.
  const salvarNovaPrevisao = async (itemId, valor) => {
    const atualizarLocal = (novoValor) =>
      setPedidos((prev) => prev.map((p) => ({
        ...p,
        itens: (p.itens || []).map((i) => (i.id === itemId ? { ...i, novaPrevisaoEntrega: novoValor } : i)),
      })));
    const anterior = pedidos.flatMap((p) => p.itens || []).find((i) => i.id === itemId)?.novaPrevisaoEntrega || null;
    atualizarLocal(valor || null);
    setSalvandoPrevisao((prev) => ({ ...prev, [itemId]: true }));
    try {
      await api.put(`/itens-pedidos/${itemId}/nova-previsao`, { novaPrevisaoEntrega: valor || null });
    } catch (error) {
      atualizarLocal(anterior);
      setMensagem('Erro ao salvar nova data de entrega: ' + (error.response?.data?.message || error.message));
    } finally {
      setSalvandoPrevisao((prev) => ({ ...prev, [itemId]: false }));
    }
  };

  const carregar = () => {
    setCarregando(true);
    api.get('/pedidos', { params: { empresa: cliente, faturado: false } })
      .then((r) => setPedidos(r.data))
      .catch((e) => setMensagem('Erro: ' + (e.response?.data?.message || e.message)))
      .finally(() => setCarregando(false));
  };

  // Cada linha aqui é um EVENTO de faturamento (não o item) — um item faturado em duas
  // vezes (parcial) aparece duas vezes, cada uma com sua data/quantidade/valor, que é
  // como o Financeiro enxerga que aquele item não foi faturado de uma vez só.
  const carregarFaturados = () => {
    setCarregandoFaturados(true);
    api.get('/financeiro/relatorio', { params: { cliente } })
      .then((r) => setItensFaturados(r.data.itens))
      .catch((e) => setMensagem('Erro: ' + (e.response?.data?.message || e.message)))
      .finally(() => setCarregandoFaturados(false));
  };

  useEffect(() => {
    carregar();
    setItensFaturados(null);
    setBusca('');
    // eslint-disable-next-line
  }, [cliente]);

  // Ao buscar, carrega também os itens faturados (se ainda não carregou) pra busca cobrir tudo.
  useEffect(() => {
    if (busca.trim() && itensFaturados === null && !carregandoFaturados) {
      carregarFaturados();
    }
    // eslint-disable-next-line
  }, [busca]);

  // O formulário de pedido (Cadastrar/Editar) vive fora dessa página; ao fechar o drawer,
  // recarrega pra refletir o que acabou de ser salvo (a OS pode já existir, ter sido editada, etc).
  useEffect(() => {
    if (!mostrarFormulario) {
      carregar();
    }
    // eslint-disable-next-line
  }, [mostrarFormulario]);

  const cadastrarPedido = () => {
    const inicioInicial = formatDateToLocalISO(new Date(), 'financeiro cadastrar pedido');
    setNovoPedido({
      empresa: cliente,
      numeroOS: '',
      dataEntrada: '',
      previsaoEntrega: '',
      responsavel: '',
      ocCliente: '',
      status: 'novo',
      inicio: inicioInicial,
      tempo: 0,
      itens: [{ codigoDesenho: '', quantidadePedido: '' }],
    });
    setMostrarFormulario(true);
  };

  const faturar = async (item) => {
    setFaturando((prev) => ({ ...prev, [item.id]: true }));
    try {
      await api.put(`/itens-pedidos/${item.id}/faturar`);
      carregar();
      // Se a lista de faturados já tinha sido aberta, recarrega ela também pra incluir o item recém-faturado.
      if (itensFaturados !== null) {
        carregarFaturados();
      }
    } catch (error) {
      setMensagem('Erro ao faturar: ' + (error.response?.data?.message || error.message));
      setFaturando((prev) => ({ ...prev, [item.id]: false }));
    }
  };

  // Fatura de uma vez todos os itens já entregues e com valor cadastrado dessa OS —
  // itens sem entrega ou sem valor cadastrado são pulados pelo backend, não bloqueiam os demais.
  const faturarPedido = async (pedidoId) => {
    setFaturandoPedido((prev) => ({ ...prev, [pedidoId]: true }));
    try {
      await api.put(`/pedidos/${pedidoId}/faturar`);
      carregar();
      if (itensFaturados !== null) {
        carregarFaturados();
      }
    } catch (error) {
      setMensagem('Erro ao faturar OS: ' + (error.response?.data?.message || error.message));
    } finally {
      setFaturandoPedido((prev) => ({ ...prev, [pedidoId]: false }));
    }
  };

  // Desfaz um evento de faturamento lançado por engano — o saldo volta pra lista "a faturar".
  const desfazerFaturamento = async (evento) => {
    if (!window.confirm(`Desfazer o faturamento de ${evento.quantidadeFaturada} un. do item ${evento.codigoDesenho} (OS ${evento.numeroOS})?`)) return;
    setDesfazendo((prev) => ({ ...prev, [evento.id]: true }));
    try {
      await api.delete(`/historico-faturamentos/${evento.id}`);
      carregar();
      carregarFaturados();
    } catch (error) {
      setMensagem('Erro ao desfazer faturamento: ' + (error.response?.data?.message || error.message));
    } finally {
      setDesfazendo((prev) => ({ ...prev, [evento.id]: false }));
    }
  };

  // Desfaz de uma vez todos os faturamentos da OS (todas as linhas dela na tabela de faturados).
  const desfazerFaturamentoOS = async (evento) => {
    const eventosDaOS = itensFaturados.filter((i) => i.pedidoId === evento.pedidoId);
    const total = eventosDaOS.reduce((soma, i) => soma + Number(i.valorFaturado), 0);
    if (!window.confirm(`Desfazer TODO o faturamento da OS ${evento.numeroOS} (${eventosDaOS.length} lançamento(s), ${formatarMoeda(total)})?`)) return;
    const chave = `os-${evento.pedidoId}`;
    setDesfazendo((prev) => ({ ...prev, [chave]: true }));
    try {
      await api.delete(`/pedidos/${evento.pedidoId}/faturamentos`);
      carregar();
      carregarFaturados();
    } catch (error) {
      setMensagem('Erro ao desfazer faturamento da OS: ' + (error.response?.data?.message || error.message));
    } finally {
      setDesfazendo((prev) => ({ ...prev, [chave]: false }));
    }
  };

  const editarPedido = (pedidoId) => {
    // Busca o pedido sem o filtro de faturado: a lista carregada aqui só tem itens em
    // aberto, mas o formulário de edição precisa de todos os itens do pedido, senão
    // salvar de novo apagaria os itens já faturados que ficaram de fora.
    api.get('/pedidos', { params: { id: pedidoId } })
      .then((r) => {
        const pedido = r.data[0];
        if (!pedido) return;
        setPedidoParaEditar(pedido);
        setNovoPedido({
          ...pedido,
          itens: (pedido.itens || []).map((item) => ({
            ...item,
            quantidadePedido: item.quantidadePedido != null ? item.quantidadePedido.toString() : '',
          })),
        });
        setMostrarFormulario(true);
      })
      .catch((e) => setMensagem('Erro: ' + (e.response?.data?.message || e.message)));
  };

  // Achata pedidos -> itens (todos, com ou sem valor cadastrado), carregando os dados do pedido junto.
  const linhas = [];
  pedidos.forEach((pedido) => {
    (pedido.itens || []).forEach((item) => {
      linhas.push({
        ...item,
        pedidoId: pedido.id,
        numeroOS: pedido.numeroOS,
        ocCliente: pedido.ocCliente,
        dataEntrada: pedido.dataEntrada,
        previsaoEntrega: pedido.previsaoEntrega,
      });
    });
  });

  const porOSDecrescente = (a, b) => {
    const osA = parseInt(a.numeroOS, 10);
    const osB = parseInt(b.numeroOS, 10);
    if (!isNaN(osA) && !isNaN(osB) && osA !== osB) return osB - osA;
    return String(b.numeroOS).localeCompare(String(a.numeroOS));
  };

  // `pedidos` já vem filtrado (quantidadeFaturada < quantidadePedido) do backend.
  const itensAberto = linhas.sort(porOSDecrescente);
  const valorEmAberto = itensAberto.reduce((soma, item) => {
    const saldoAFaturar = (item.quantidadePedido || 0) - (item.quantidadeFaturada || 0);
    return soma + (item.valorUnitario != null ? item.valorUnitario * saldoAFaturar : 0);
  }, 0);

  const semValorJaEntregue = (item) =>
    item.valorUnitario == null && (item.quantidadePedido || 0) - (item.quantidadeEntregue || 0) <= 0;
  // Busca: compara com OS, OC, item, datas, quantidades e valores da linha.
  const camposBusca = (item) => [
    item.numeroOS,
    item.ocCliente,
    item.codigoDesenho,
    formatarData(item.dataEntrada),
    formatarData(item.previsaoEntrega),
    formatarData(item.novaPrevisaoEntrega),
    item.dataFaturamento ? formatarDataHora(item.dataFaturamento) : '',
    item.quantidadePedido,
    item.valorUnitario != null ? formatarMoeda(item.valorUnitario) : '',
    item.valorFaturado != null ? formatarMoeda(item.valorFaturado) : '',
  ];
  const passaBusca = (item) => correspondeBusca(busca, camposBusca(item));
  const buscando = busca.trim() !== '';

  const itensAtivos = itensAberto.filter((item) => !semValorJaEntregue(item) && passaBusca(item));
  const itensSemValor = itensAberto.filter((item) => semValorJaEntregue(item) && passaBusca(item));
  const itensFaturadosVisiveis = itensFaturados === null ? null : itensFaturados.filter(passaBusca);

  const emitirPdfItensAberto = () => {
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(14);
    doc.text(`Itens em Aberto — ${cliente}`, 14, 16);
    doc.setFontSize(10);
    doc.text(`Emitido em ${new Date().toLocaleDateString('pt-BR')}`, 14, 23);
    doc.text(`Valor em aberto: ${formatarMoeda(valorEmAberto)}`, 14, 29);
    autoTable(doc, {
      head: [['Data Entrada', 'OC Cliente', 'OS DCA', 'Item', 'Qtd.', 'Já Faturado', 'Valor', 'Valor Total', 'Saldo', 'Previsão de Entrega', 'Nova Data de Entrega']],
      body: itensAtivos.map((item) => {
        const temValor = item.valorUnitario != null;
        const quantidadeFaturada = item.quantidadeFaturada || 0;
        const saldo = (item.quantidadePedido || 0) - (item.quantidadeEntregue || 0);
        return [
          formatarData(item.dataEntrada),
          item.ocCliente || '—',
          item.numeroOS,
          item.codigoDesenho,
          item.quantidadePedido,
          quantidadeFaturada > 0 ? `Parcial (${quantidadeFaturada})` : '—',
          temValor ? formatarMoeda(item.valorUnitario) : '—',
          temValor ? formatarMoeda(item.valorUnitario * saldo) : '—',
          saldo,
          formatarData(item.previsaoEntrega),
          formatarData(item.novaPrevisaoEntrega),
        ];
      }),
      startY: 35,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [71, 85, 105] },
    });
    const nomeCliente = String(cliente).replace(/[^\w-]+/g, '_');
    doc.save(`itens_em_aberto_${nomeCliente}_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  return (
    <>
      <header className="topbar">
        <button className="btn-menu" onClick={() => setSidebarOpen(true)} aria-label="Abrir menu">
          <FiMenu />
        </button>
        <h1>{cliente}</h1>
        <button className="btn-adicionar-pedido" onClick={cadastrarPedido}>
          <FiPlus /> Cadastrar Pedido
        </button>
      </header>

      <button className="op-voltar" onClick={() => navigate('/financeiro')}>
        <FiArrowLeft /> Voltar ao Financeiro
      </button>

      {mensagem && <p className="erro">{mensagem}</p>}
      {carregando && <p className="loading">Carregando pedidos...</p>}

      {!carregando && (
        <>
          <div className="stats-bar">
            <div className="stat-card">
              <span className="stat-icon stat-icon-accent">
                <FiDollarSign />
              </span>
              <div className="stat-card-body">
                <span className="stat-value">{formatarMoeda(valorEmAberto)}</span>
                <span className="stat-label">Valor em aberto</span>
              </div>
            </div>
          </div>

          <CampoBusca
            valor={busca}
            onChange={setBusca}
            placeholder="Buscar por OS, OC, item, data ou valor..."
          />

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <h2 className="op-detalhe-titulo secao-titulo">Itens em Aberto{buscando && ` (${itensAtivos.length})`}</h2>
            {itensAtivos.length > 0 && (
              <button type="button" className="btn-editar" onClick={emitirPdfItensAberto} title="Gerar PDF com uma cópia desta tabela">
                <FiDownload /> Gerar PDF
              </button>
            )}
          </div>
          {itensAtivos.length === 0 ? (
            <p className="pedido-grid-empty">
              {buscando ? 'Nenhum item em aberto encontrado com essa busca.' : 'Nenhum item em aberto pra esse cliente.'}
            </p>
          ) : (
            <table className="tabela-itens">
              <thead>
                <tr>
                  <th>Data Entrada</th>
                  <th>OC Cliente</th>
                  <th>OS DCA</th>
                  <th>Item</th>
                  <th>Quantidade</th>
                  <th>Já Faturado</th>
                  <th>Valor</th>
                  <th>Valor Total</th>
                  <th>Saldo</th>
                  <th>Previsão de Entrega</th>
                  <th>Nova Data de Entrega</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const pedidosJaRenderizados = new Set();
                  return itensAtivos.map((item) => {
                  const temValor = item.valorUnitario != null;
                  const quantidadeFaturada = item.quantidadeFaturada || 0;
                  const saldoFaturavel = (item.quantidadeEntregue || 0) - quantidadeFaturada;
                  const prontoParaFaturar = temValor && saldoFaturavel > 0;
                  const parcial = quantidadeFaturada > 0;
                  const saldo = (item.quantidadePedido || 0) - (item.quantidadeEntregue || 0);
                  const primeiraLinhaDaOS = !pedidosJaRenderizados.has(item.pedidoId);
                  pedidosJaRenderizados.add(item.pedidoId);
                  const outrosItensProntosNaOS = itensAtivos.some((outro) => {
                    if (outro.pedidoId !== item.pedidoId) return false;
                    const outraFaturada = outro.quantidadeFaturada || 0;
                    const outroSaldo = (outro.quantidadeEntregue || 0) - outraFaturada;
                    return outro.valorUnitario != null && outroSaldo > 0;
                  });
                  return (
                    <tr key={item.id} className={prontoParaFaturar ? 'financeiro-item-pronto' : ''}>
                      <td>{formatarData(item.dataEntrada)}</td>
                      <td>{item.ocCliente || '—'}</td>
                      <td>
                        <button type="button" className="btn-os-clicavel" onClick={() => setOsCardAbertaId(item.pedidoId)}>
                          {item.numeroOS}
                        </button>
                        {primeiraLinhaDaOS && outrosItensProntosNaOS && (
                          <button
                            type="button"
                            className="btn-editar financeiro-btn-faturar financeiro-btn-faturar-os"
                            onClick={() => faturarPedido(item.pedidoId)}
                            disabled={faturandoPedido[item.pedidoId]}
                            title="Fatura de uma vez todos os itens já entregues e com valor cadastrado dessa OS"
                          >
                            <FiZap className="financeiro-alerta-icon" /> Faturar OS
                          </button>
                        )}
                      </td>
                      <td>
                      <button
                        type="button"
                        className="btn-codigo-desenho"
                        onClick={() => setDesenhosModalItem(item)}
                        title="Ver desenhos técnicos vinculados"
                      >
                        {item.codigoDesenho}
                      </button>
                    </td>
                      <td>{item.quantidadePedido}</td>
                      <td>
                        {parcial ? (
                          <span className="financeiro-badge-parcial" title={`${quantidadeFaturada} de ${item.quantidadePedido} já faturado(s)`}>
                            Parcial ({quantidadeFaturada})
                          </span>
                        ) : '—'}
                      </td>
                      <td>{temValor ? formatarMoeda(item.valorUnitario) : '—'}</td>
                      <td>{temValor ? formatarMoeda(item.valorUnitario * saldo) : '—'}</td>
                      <td>{saldo}</td>
                      <td>{formatarData(item.previsaoEntrega)}</td>
                      <td>
                        <input
                          type="date"
                          value={item.novaPrevisaoEntrega || ''}
                          onChange={(e) => salvarNovaPrevisao(item.id, e.target.value)}
                          disabled={salvandoPrevisao[item.id]}
                          aria-label={`Nova data de entrega do item ${item.codigoDesenho}`}
                          title="Nova data de entrega deste item"
                        />
                      </td>
                      <td className="financeiro-acoes-cell">
                        <button
                          type="button"
                          className="btn-editar financeiro-btn-editar"
                          onClick={() => editarPedido(item.pedidoId)}
                          title="Editar pedido (OC, valores, itens)"
                        >
                          <FiEdit2 />
                        </button>
                        {prontoParaFaturar ? (
                          <button
                            type="button"
                            className="btn-editar financeiro-btn-faturar"
                            onClick={() => faturar(item)}
                            disabled={faturando[item.id]}
                            title={`Pronto pra faturar: ${saldoFaturavel} unidade(s) entregue(s) e ainda não faturada(s)`}
                          >
                            <FiZap className="financeiro-alerta-icon" /> Faturar
                          </button>
                        ) : !temValor ? (
                          <span className="financeiro-sem-entrega">Sem valor cadastrado</span>
                        ) : (
                          <span className="financeiro-sem-entrega">Aguardando entrega</span>
                        )}
                      </td>
                    </tr>
                  );
                });
                })()}
              </tbody>
            </table>
          )}

          {itensSemValor.length > 0 && (
            <>
              <h2 className="op-detalhe-titulo secao-titulo">Itens Sem Valor Cadastrado</h2>
              <button
                type="button"
                className="btn-editar"
                onClick={() => setMostrarSemValor((v) => !v)}
              >
                {mostrarSemValor || buscando ? 'Ocultar' : 'Ver'} itens já entregues sem valor ({itensSemValor.length})
              </button>
              {(mostrarSemValor || buscando) && (
                <table className="tabela-itens">
                  <thead>
                    <tr>
                      <th>Data Entrada</th>
                      <th>OC Cliente</th>
                      <th>OS DCA</th>
                      <th>Item</th>
                      <th>Quantidade</th>
                      <th>Previsão de Entrega</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {itensSemValor.map((item) => (
                      <tr key={item.id}>
                        <td>{formatarData(item.dataEntrada)}</td>
                        <td>{item.ocCliente || '—'}</td>
                        <td>
                        <button type="button" className="btn-os-clicavel" onClick={() => setOsCardAbertaId(item.pedidoId)}>
                          {item.numeroOS}
                        </button>
                      </td>
                        <td>
                          <button
                            type="button"
                            className="btn-codigo-desenho"
                            onClick={() => setDesenhosModalItem(item)}
                            title="Ver desenhos técnicos vinculados"
                          >
                            {item.codigoDesenho}
                          </button>
                        </td>
                        <td>{item.quantidadePedido}</td>
                        <td>{formatarData(item.previsaoEntrega)}</td>
                        <td className="financeiro-acoes-cell">
                          <button
                            type="button"
                            className="btn-editar financeiro-btn-editar"
                            onClick={() => editarPedido(item.pedidoId)}
                            title="Editar pedido (OC, valores, itens)"
                          >
                            <FiEdit2 />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          )}

          <h2 className="op-detalhe-titulo secao-titulo">
            Itens Faturados{buscando && itensFaturadosVisiveis && ` (${itensFaturadosVisiveis.length})`}
          </h2>
          {itensFaturadosVisiveis === null ? (
            <button type="button" className="btn-editar" onClick={carregarFaturados} disabled={carregandoFaturados}>
              {carregandoFaturados ? 'Carregando...' : 'Ver itens faturados'}
            </button>
          ) : itensFaturadosVisiveis.length === 0 ? (
            <p className="pedido-grid-empty">
              {buscando ? 'Nenhum item faturado encontrado com essa busca.' : 'Nenhum item faturado ainda.'}
            </p>
          ) : (
            <table className="tabela-itens">
              <thead>
                <tr>
                  <th>Data Entrada</th>
                  <th>OC Cliente</th>
                  <th>OS DCA</th>
                  <th>Item</th>
                  <th>Quantidade Faturada</th>
                  <th>Status</th>
                  <th>Valor</th>
                  <th>Valor Faturado</th>
                  <th>Data Faturamento</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {itensFaturadosVisiveis.map((item, idx) => (
                  <tr key={item.id}>
                    <td>{formatarData(item.dataEntrada)}</td>
                    <td>{item.ocCliente || '—'}</td>
                    <td>
                        <button type="button" className="btn-os-clicavel" onClick={() => setOsCardAbertaId(item.pedidoId)}>
                          {item.numeroOS}
                        </button>
                      </td>
                    <td>
                      <button
                        type="button"
                        className="btn-codigo-desenho"
                        onClick={() => setDesenhosModalItem(item)}
                        title="Ver desenhos técnicos vinculados"
                      >
                        {item.codigoDesenho}
                      </button>
                    </td>
                    <td>{item.quantidadeFaturada} de {item.quantidadePedido}</td>
                    <td>
                      {item.parcial ? (
                        <span className="financeiro-badge-parcial">Parcial</span>
                      ) : (
                        <span className="financeiro-badge-completo"><FiCheckCircle /> Completo</span>
                      )}
                    </td>
                    <td>{formatarMoeda(item.valorUnitario)}</td>
                    <td><FiCheckCircle className="financeiro-faturado-icon" /> {formatarMoeda(item.valorFaturado)}</td>
                    <td>{formatarDataHora(item.dataFaturamento)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn-excluir financeiro-btn-faturar"
                        onClick={() => desfazerFaturamento(item)}
                        disabled={desfazendo[item.id]}
                        title="Desfazer esse faturamento (o saldo volta pra lista a faturar)"
                      >
                        <FiRotateCcw /> {desfazendo[item.id] ? 'Desfazendo...' : 'Desfazer'}
                      </button>
                      {/* Botão da OS inteira só na primeira linha dela, pra não repetir em todas. */}
                      {itensFaturadosVisiveis.findIndex((i) => i.pedidoId === item.pedidoId) === idx && (
                        <button
                          type="button"
                          className="btn-excluir financeiro-btn-faturar financeiro-btn-faturar-os"
                          onClick={() => desfazerFaturamentoOS(item)}
                          disabled={desfazendo[`os-${item.pedidoId}`]}
                          title="Desfazer todo o faturamento dessa OS"
                        >
                          <FiRotateCcw /> {desfazendo[`os-${item.pedidoId}`] ? 'Desfazendo...' : 'Desfazer OS'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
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

export default FinanceiroClientePage;
