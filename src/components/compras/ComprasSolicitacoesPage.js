import React, { useEffect, useState } from 'react';
import { FiMenu, FiPlus, FiSave, FiX, FiEdit2, FiSlash, FiShoppingCart, FiAlertTriangle } from 'react-icons/fi';
import api from '../../api';
import CampoBusca, { correspondeBusca } from '../CampoBusca';
import { formatarMoeda, formatarData, mensagemErro } from './comprasUtils';

export const STATUS_SOLICITACAO = {
  aguardando_cotacao: { rotulo: 'Aguardando cotação', classe: 'compras-status-aguardando' },
  em_cotacao: { rotulo: 'Em cotação', classe: 'compras-status-cotacao' },
  cotada: { rotulo: 'Cotada', classe: 'compras-status-cotada' },
  comprada: { rotulo: 'Comprada', classe: 'compras-status-comprada' },
  cancelada: { rotulo: 'Cancelada', classe: 'compras-status-cancelada' },
};
const ABERTAS = ['aguardando_cotacao', 'em_cotacao', 'cotada'];
const PODE_CANCELAR = ['aguardando_cotacao', 'em_cotacao', 'cotada'];

const hoje = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const FORM_VAZIO = { itemId: '', quantidade: '', dataNecessidade: '', observacoes: '' };

const ComprasSolicitacoesPage = ({ setSidebarOpen, auth, isAdmin }) => {
  const [solicitacoes, setSolicitacoes] = useState([]);
  const [itens, setItens] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [mensagem, setMensagem] = useState('');
  const [filtroStatus, setFiltroStatus] = useState('abertas');
  const [busca, setBusca] = useState('');
  // null = fechado; { id: null, ... } = nova; { id: N, ... } = editando.
  const [form, setForm] = useState(null);
  const [buscaItem, setBuscaItem] = useState('');
  const [salvando, setSalvando] = useState(false);

  const solicitante = auth?.tipo === 'pcp' ? `${auth.nome || auth.username || 'PCP'} (PCP)` : 'Admin';

  const carregar = () =>
    api.get('/compras/solicitacoes')
      .then((r) => setSolicitacoes(r.data))
      .catch((e) => setMensagem(mensagemErro('Erro ao carregar solicitações', e)))
      .finally(() => setCarregando(false));

  useEffect(() => {
    carregar();
    api.get('/compras/itens').then((r) => setItens(r.data.filter((i) => i.ativo))).catch(() => setItens([]));
  }, []);

  const abrirNova = () => {
    setForm({ ...FORM_VAZIO, id: null });
    setBuscaItem('');
    setMensagem('');
  };

  const abrirEdicao = (s) => {
    setForm({ id: s.id, itemId: String(s.itemId), quantidade: String(s.quantidade), dataNecessidade: s.dataNecessidade, observacoes: s.observacoes || '' });
    setBuscaItem('');
    setMensagem('');
    window.scrollTo(0, 0);
  };

  const salvar = async (e) => {
    e.preventDefault();
    setSalvando(true);
    setMensagem('');
    try {
      const dados = { ...form, solicitante };
      if (form.id) {
        await api.put(`/compras/solicitacoes/${form.id}`, dados);
        setMensagem('Solicitação atualizada.');
      } else {
        await api.post('/compras/solicitacoes', dados);
        setMensagem('Solicitação criada — aguardando cotação.');
      }
      setForm(null);
      carregar();
    } catch (error) {
      setMensagem(mensagemErro('Erro ao salvar solicitação', error));
    } finally {
      setSalvando(false);
    }
  };

  const cancelar = async (s) => {
    if (!window.confirm(`Cancelar a solicitação de ${s.quantidade} ${s.unidade || ''} de "${s.itemDescricao}"?`)) return;
    try {
      await api.put(`/compras/solicitacoes/${s.id}/cancelar`);
      carregar();
    } catch (error) {
      setMensagem(mensagemErro('Erro ao cancelar', error));
    }
  };

  const itensFiltrados = itens.filter((i) => correspondeBusca(buscaItem, [i.descricao, i.codigo, i.especificacao, i.categoria]));
  const itemSelecionado = itens.find((i) => String(i.id) === String(form?.itemId));

  const visiveis = solicitacoes.filter(
    (s) =>
      (filtroStatus === 'todas' || (filtroStatus === 'abertas' ? ABERTAS.includes(s.status) : s.status === filtroStatus)) &&
      correspondeBusca(busca, [s.itemDescricao, s.itemCodigo, s.solicitante, s.observacoes, STATUS_SOLICITACAO[s.status]?.rotulo])
  );

  return (
    <>
      <header className="topbar">
        <button className="btn-menu" onClick={() => setSidebarOpen(true)} aria-label="Abrir menu">
          <FiMenu />
        </button>
        <h1><FiShoppingCart /> Solicitações de Compra</h1>
        {!form && (
          <button className="btn-adicionar-pedido" onClick={abrirNova}>
            <FiPlus /> Nova solicitação
          </button>
        )}
      </header>

      {mensagem && <p className={mensagem.startsWith('Erro') ? 'erro' : 'sucesso'}>{mensagem}</p>}

      {form && (
        <form className="chicote-dados-form compras-form" onSubmit={salvar}>
          <h2 className="compras-form-titulo">{form.id ? `Editar solicitação #${form.id}` : 'Nova solicitação de compra'}</h2>
          <div className="compras-campo-largo">
            <label htmlFor="solic-item">Item *</label>
            {itens.length > 8 && (
              <input
                type="search"
                placeholder="Filtrar itens..."
                value={buscaItem}
                onChange={(e) => setBuscaItem(e.target.value)}
                aria-label="Filtrar itens"
              />
            )}
            <select
              id="solic-item"
              required
              value={form.itemId}
              onChange={(e) => setForm({ ...form, itemId: e.target.value })}
            >
              <option value="">{itens.length === 0 ? 'Nenhum item cadastrado' : 'Selecione o item...'}</option>
              {itemSelecionado && !itensFiltrados.includes(itemSelecionado) && (
                <option value={itemSelecionado.id}>{itemSelecionado.descricao}</option>
              )}
              {itensFiltrados.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.descricao}{i.codigo ? ` (${i.codigo})` : ''}{i.unidade ? ` — ${i.unidade}` : ''}
                </option>
              ))}
            </select>
            {itemSelecionado && (
              <small className="compras-dica">
                Último preço pago: {formatarMoeda(itemSelecionado.ultimoPreco)}
                {itemSelecionado.qtdFornecedores === 0 && ' · ⚠ esse item ainda não tem fornecedor vinculado'}
              </small>
            )}
            {itens.length === 0 && (
              <small className="compras-dica">
                {isAdmin ? 'Cadastre os itens em Compras > Itens.' : 'Peça ao admin pra cadastrar o item em Compras > Itens.'}
              </small>
            )}
          </div>
          <div>
            <label htmlFor="solic-qtd">Quantidade *{itemSelecionado?.unidade ? ` (${itemSelecionado.unidade})` : ''}</label>
            <input
              id="solic-qtd"
              type="number"
              min="0"
              step="any"
              required
              value={form.quantidade}
              onChange={(e) => setForm({ ...form, quantidade: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="solic-data">Preciso até *</label>
            <input
              id="solic-data"
              type="date"
              required
              min={form.id ? undefined : hoje()}
              value={form.dataNecessidade}
              onChange={(e) => setForm({ ...form, dataNecessidade: e.target.value })}
            />
          </div>
          <div className="compras-campo-largo">
            <label htmlFor="solic-obs">Observações</label>
            <textarea
              id="solic-obs"
              rows={2}
              placeholder="Ex.: pra qual pedido/OS, cor específica, marca preferida..."
              value={form.observacoes}
              onChange={(e) => setForm({ ...form, observacoes: e.target.value })}
            />
          </div>
          <div className="compras-form-acoes">
            <button type="submit" className="btn-submit" disabled={salvando}>
              <FiSave /> {salvando ? 'Salvando...' : form.id ? 'Salvar' : 'Criar solicitação'}
            </button>
            <button type="button" className="btn-editar" onClick={() => setForm(null)}><FiX /> Cancelar</button>
          </div>
        </form>
      )}

      <div className="compras-filtros-linha">
        <select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value)} aria-label="Filtrar por status">
          <option value="abertas">Abertas</option>
          {Object.entries(STATUS_SOLICITACAO).map(([valor, { rotulo }]) => (
            <option key={valor} value={valor}>{rotulo}</option>
          ))}
          <option value="todas">Todas</option>
        </select>
      </div>
      <CampoBusca valor={busca} onChange={setBusca} placeholder="Buscar por item, solicitante, observação..." />

      {carregando ? (
        <p className="loading">Carregando solicitações...</p>
      ) : visiveis.length === 0 ? (
        <p className="pedido-grid-empty">
          {solicitacoes.length === 0 ? 'Nenhuma solicitação de compra ainda.' : 'Nenhuma solicitação nesse filtro.'}
        </p>
      ) : (
        <table className="tabela-itens">
          <thead>
            <tr>
              <th>#</th>
              <th>Item</th>
              <th>Quantidade</th>
              <th>Preciso até</th>
              <th>Status</th>
              <th>Solicitante</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((s) => {
              const atrasada = ABERTAS.includes(s.status) && s.dataNecessidade < hoje();
              const status = STATUS_SOLICITACAO[s.status] || { rotulo: s.status, classe: '' };
              return (
                <tr key={s.id} className={s.status === 'cancelada' ? 'compras-linha-inativa' : ''}>
                  <td>{s.id}</td>
                  <td>
                    <strong>{s.itemDescricao}</strong>
                    {s.itemCodigo && <span className="valores-variacao">{s.itemCodigo}</span>}
                    {s.observacoes && <span className="valores-variacao">{s.observacoes}</span>}
                    {ABERTAS.includes(s.status) && s.fornecedoresParaCotacao === 0 && (
                      <span className="compras-aviso-inline">
                        <FiAlertTriangle /> Sem fornecedor com e-mail — não dá pra enviar cotação
                      </span>
                    )}
                  </td>
                  <td>{s.quantidade} {s.unidade}</td>
                  <td>
                    {formatarData(s.dataNecessidade)}
                    {atrasada && <span className="compras-badge-atrasada">Atrasada</span>}
                  </td>
                  <td><span className={`compras-status ${status.classe}`}>{status.rotulo}</span></td>
                  <td>
                    {s.solicitante || '—'}
                    <span className="valores-variacao">{formatarData(s.criadoEm)}</span>
                  </td>
                  <td className="financeiro-acoes-cell">
                    {s.status === 'aguardando_cotacao' && (
                      <button type="button" className="btn-editar" onClick={() => abrirEdicao(s)} title="Editar">
                        <FiEdit2 />
                      </button>
                    )}
                    {PODE_CANCELAR.includes(s.status) && (
                      <button type="button" className="btn-excluir" onClick={() => cancelar(s)} title="Cancelar solicitação">
                        <FiSlash />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
};

export default ComprasSolicitacoesPage;
