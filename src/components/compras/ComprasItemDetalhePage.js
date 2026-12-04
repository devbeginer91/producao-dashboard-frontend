import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FiMenu, FiArrowLeft, FiSave, FiLink, FiTrash2, FiBox, FiEdit2, FiX } from 'react-icons/fi';
import api from '../../api';
import { CamposFormulario, BadgeInativo, formatarCnpj, mensagemErro, formatarMoeda, formatarData } from './comprasUtils';
import { CAMPOS_ITEM, ITEM_VAZIO } from './ComprasItensPage';

const ComprasItemDetalhePage = ({ setSidebarOpen }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [item, setItem] = useState(null);
  const [form, setForm] = useState(ITEM_VAZIO);
  const [carregando, setCarregando] = useState(true);
  const [mensagem, setMensagem] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [todosFornecedores, setTodosFornecedores] = useState([]);
  const [fornecedorParaVincular, setFornecedorParaVincular] = useState('');
  const [codigoNoFornecedor, setCodigoNoFornecedor] = useState('');
  // Edição do código do produto num fornecedor já vinculado: { fornecedorId, valor }
  const [editandoCodigo, setEditandoCodigo] = useState(null);

  const carregar = () =>
    api.get(`/compras/itens/${id}`)
      .then((r) => {
        setItem(r.data);
        setForm({ ...ITEM_VAZIO, ...r.data });
      })
      .catch((e) => setMensagem(mensagemErro('Erro ao carregar item', e)))
      .finally(() => setCarregando(false));

  useEffect(() => {
    carregar();
    api.get('/compras/fornecedores').then((r) => setTodosFornecedores(r.data)).catch(() => setTodosFornecedores([]));
    // eslint-disable-next-line
  }, [id]);

  const salvar = async (e) => {
    e.preventDefault();
    setSalvando(true);
    setMensagem('');
    try {
      await api.put(`/compras/itens/${id}`, form);
      setMensagem('Item atualizado.');
      carregar();
    } catch (error) {
      setMensagem(mensagemErro('Erro ao salvar item', error));
    } finally {
      setSalvando(false);
    }
  };

  const vincular = async () => {
    if (!fornecedorParaVincular) return;
    try {
      await api.post(`/compras/itens/${id}/fornecedores`, {
        fornecedorId: Number(fornecedorParaVincular),
        codigoNoFornecedor,
      });
      setFornecedorParaVincular('');
      setCodigoNoFornecedor('');
      setMensagem('');
      carregar();
    } catch (error) {
      setMensagem(mensagemErro('Erro ao vincular fornecedor', error));
    }
  };

  const salvarCodigo = async () => {
    try {
      await api.post(`/compras/itens/${id}/fornecedores`, { fornecedorId: editandoCodigo.fornecedorId, codigoNoFornecedor: editandoCodigo.valor });
      setEditandoCodigo(null);
      setMensagem('');
      carregar();
    } catch (error) {
      setMensagem(mensagemErro('Erro ao salvar o código do fornecedor', error));
    }
  };

  const desvincular = async (f) => {
    if (!window.confirm(`Remover ${f.nomeFantasia || f.razaoSocial} dos fornecedores desse item?`)) return;
    try {
      await api.delete(`/compras/itens/${id}/fornecedores/${f.id}`);
      carregar();
    } catch (error) {
      setMensagem(mensagemErro('Erro ao remover fornecedor', error));
    }
  };

  const excluir = async () => {
    if (!window.confirm(`Excluir o item ${item.descricao}? Isso não pode ser desfeito: saem junto os fornecedores vinculados e o histórico de preço dele.`)) return;
    setMensagem('');
    try {
      await api.delete(`/compras/itens/${id}`);
      navigate('/compras/itens');
    } catch (error) {
      setMensagem(mensagemErro('Erro ao excluir item', error));
    }
  };

  if (carregando) return <p className="loading">Carregando item...</p>;
  if (!item) return <p className="erro">{mensagem || 'Item não encontrado.'}</p>;

  const idsVinculados = new Set(item.fornecedores.map((f) => f.id));
  const disponiveis = todosFornecedores.filter((f) => f.ativo && !idsVinculados.has(f.id));

  return (
    <>
      <header className="topbar">
        <button className="btn-menu" onClick={() => setSidebarOpen(true)} aria-label="Abrir menu">
          <FiMenu />
        </button>
        <h1><FiBox /> {item.descricao} <BadgeInativo ativo={item.ativo} /></h1>
      </header>

      <button className="op-voltar" onClick={() => navigate('/compras/itens')}>
        <FiArrowLeft /> Voltar aos itens
      </button>

      {mensagem && <p className={mensagem.startsWith('Erro') ? 'erro' : 'sucesso'}>{mensagem}</p>}

      <form className="chicote-dados-form compras-form" onSubmit={salvar}>
        <CamposFormulario campos={CAMPOS_ITEM} valores={form} onChange={setForm} />
        <div>
          <label>Último preço pago</label>
          <span className="compras-somente-leitura">{formatarMoeda(item.ultimoPreco)}</span>
        </div>
        <div>
          <label>Data da última compra</label>
          <span className="compras-somente-leitura">{formatarData(item.dataUltimaCompra)}</span>
        </div>
        <div>
          <label>Código de barras (EAN)</label>
          <span className="compras-somente-leitura">{item.ean || '—'}</span>
        </div>
        <small className="compras-dica compras-campo-largo">Último preço e data são preenchidos automaticamente pelos pedidos aprovados e pela importação de XML das notas de compra.</small>
        <div className="compras-campo-check">
          <label>
            <input type="checkbox" checked={form.ativo} onChange={(e) => setForm({ ...form, ativo: e.target.checked })} /> Ativo
          </label>
        </div>
        <div className="compras-form-acoes">
          <button type="submit" className="btn-submit" disabled={salvando}><FiSave /> {salvando ? 'Salvando...' : 'Salvar'}</button>
          <button type="button" className="btn-excluir" onClick={excluir} disabled={salvando}><FiTrash2 /> Excluir item</button>
        </div>
      </form>

      <h2 className="op-detalhe-titulo secao-titulo">Histórico de preço</h2>
      {(item.historicoPrecos || []).length === 0 ? (
        <p className="pedido-grid-empty">Sem compras registradas ainda. O histórico é preenchido pelos pedidos aprovados no comparativo e pela importação de XML das notas.</p>
      ) : (
        <table className="tabela-itens">
          <thead>
            <tr>
              <th>Data</th>
              <th>Fornecedor</th>
              <th>Origem</th>
              <th>Quantidade</th>
              <th>Valor unit.</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {item.historicoPrecos.map((h, i) => (
              <tr key={i}>
                <td>{formatarData(h.dataCompra)}</td>
                <td>
                  {h.fornecedor || '—'}
                  {h.descricaoNaNota && <span className="valores-variacao">{h.descricaoNaNota}</span>}
                </td>
                <td>{h.notaNumero ? `NF ${h.notaNumero}` : h.pedidoCodigo ? `Pedido ${h.pedidoCodigo}` : '—'}</td>
                <td>{h.quantidade} {h.unidade}</td>
                <td><strong>{formatarMoeda(h.valorUnitario)}</strong></td>
                <td>{formatarMoeda(h.valorTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2 className="op-detalhe-titulo secao-titulo">Fornecedores desse item</h2>
      <p className="import-desenhos-instrucoes">
        São esses fornecedores que vão receber o e-mail de cotação quando houver uma solicitação de compra desse item.
      </p>

      {item.fornecedores.length === 0 ? (
        <p className="pedido-grid-empty">Nenhum fornecedor vinculado ainda.</p>
      ) : (
        <table className="tabela-itens">
          <thead>
            <tr>
              <th>Fornecedor</th>
              <th>CNPJ</th>
              <th>E-mail</th>
              <th>Cód/Ref no fornecedor</th>
              <th>Prazo / Pagamento</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {item.fornecedores.map((f) => (
              <tr key={f.id} className={f.ativo ? '' : 'compras-linha-inativa'}>
                <td><strong>{f.nomeFantasia || f.razaoSocial}</strong> <BadgeInativo ativo={f.ativo} /></td>
                <td>{formatarCnpj(f.cnpj) || '—'}</td>
                <td>{f.email || <span className="financeiro-sem-entrega">sem e-mail — não receberá cotação</span>}</td>
                <td>
                  {editandoCodigo?.fornecedorId === f.id ? (
                    <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                      <input
                        value={editandoCodigo.valor}
                        onChange={(e) => setEditandoCodigo({ ...editandoCodigo, valor: e.target.value })}
                        onKeyDown={(e) => { if (e.key === 'Enter') salvarCodigo(); if (e.key === 'Escape') setEditandoCodigo(null); }}
                        aria-label="Código do item nesse fornecedor"
                        autoFocus
                      />
                      <button type="button" className="btn-submit" onClick={salvarCodigo} title="Salvar"><FiSave /></button>
                      <button type="button" className="btn-editar" onClick={() => setEditandoCodigo(null)} title="Cancelar"><FiX /></button>
                    </span>
                  ) : (
                    <>
                      {f.codigoNoFornecedor || '—'}{' '}
                      <button type="button" className="btn-codigo-desenho" onClick={() => setEditandoCodigo({ fornecedorId: f.id, valor: f.codigoNoFornecedor || '' })} title="Editar código/referência desse fornecedor">
                        <FiEdit2 />
                      </button>
                    </>
                  )}
                </td>
                <td>
                  {f.prazoMedioEntrega != null ? `${f.prazoMedioEntrega} dias` : '—'}
                  {f.condicaoPagamento && <span className="valores-variacao">{f.condicaoPagamento}</span>}
                </td>
                <td>
                  <button type="button" className="btn-excluir" onClick={() => desvincular(f)} title="Remover fornecedor desse item">
                    <FiTrash2 />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="chicote-dados-form compras-form compras-vincular">
        <div>
          <label htmlFor="vincular-fornecedor">Adicionar fornecedor</label>
          <select id="vincular-fornecedor" value={fornecedorParaVincular} onChange={(e) => setFornecedorParaVincular(e.target.value)}>
            <option value="">{disponiveis.length === 0 ? 'Nenhum fornecedor disponível' : 'Selecione...'}</option>
            {disponiveis.map((f) => (
              <option key={f.id} value={f.id}>{f.nomeFantasia || f.razaoSocial}{f.cnpj ? ` — ${formatarCnpj(f.cnpj)}` : ''}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="vincular-codigo">Cód/Ref do item nesse fornecedor</label>
          <input id="vincular-codigo" value={codigoNoFornecedor} onChange={(e) => setCodigoNoFornecedor(e.target.value)} />
        </div>
        <div>
          <button type="button" className="btn-submit" onClick={vincular} disabled={!fornecedorParaVincular}>
            <FiLink /> Vincular
          </button>
        </div>
      </div>
      {todosFornecedores.length === 0 && (
        <p className="import-desenhos-instrucoes">
          Ainda não há fornecedores cadastrados. <button type="button" className="btn-codigo-desenho" onClick={() => navigate('/compras/fornecedores')}>Cadastrar fornecedor</button>
        </p>
      )}
    </>
  );
};

export default ComprasItemDetalhePage;
