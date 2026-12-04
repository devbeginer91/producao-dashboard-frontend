import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FiMenu, FiPlus, FiSave, FiX, FiEdit2, FiSlash, FiShoppingCart, FiAlertTriangle, FiSend, FiInbox, FiBarChart2, FiPackage, FiRotateCcw } from 'react-icons/fi';
import api from '../../api';
import CampoBusca, { correspondeBusca } from '../CampoBusca';
import { formatarMoeda, formatarData, mensagemErro } from './comprasUtils';
import EnviarCotacaoModal from './EnviarCotacaoModal';
import './ComprasSolicitacoes.css';
import ComparativoCotacaoModal from './ComparativoCotacaoModal';

export const STATUS_SOLICITACAO = {
  aguardando_cotacao: { rotulo: 'Aguardando cotação', classe: 'compras-status-aguardando' },
  em_cotacao: { rotulo: 'Em cotação', classe: 'compras-status-cotacao' },
  cotada: { rotulo: 'Cotada', classe: 'compras-status-cotada' },
  comprada: { rotulo: 'Aguardando recebimento', classe: 'compras-status-comprada' },
  recebida: { rotulo: 'Recebida', classe: 'compras-status-recebida' },
  cancelada: { rotulo: 'Cancelada', classe: 'compras-status-cancelada' },
};
const ABERTAS = ['aguardando_cotacao', 'em_cotacao', 'cotada'];
const PODE_CANCELAR = ['aguardando_cotacao', 'em_cotacao', 'cotada'];
const PODE_ENVIAR_COTACAO = ['aguardando_cotacao', 'em_cotacao'];
const TEM_COMPARATIVO = ['em_cotacao', 'cotada', 'comprada', 'recebida'];
// Áreas da lista: abertas (em cotação) -> aguardando recebimento (comprada) -> recebidos.
const AREAS = [
  { valor: 'abertas', rotulo: 'Abertas', filtro: (s) => ABERTAS.includes(s.status) },
  { valor: 'comprada', rotulo: 'Aguardando recebimento', filtro: (s) => s.status === 'comprada' },
  { valor: 'recebida', rotulo: 'Recebidos', filtro: (s) => s.status === 'recebida' },
  { valor: 'cancelada', rotulo: 'Canceladas', filtro: (s) => s.status === 'cancelada' },
  { valor: 'todas', rotulo: 'Todas', filtro: () => true },
];
const dataHora = (t) => {
  const m = String(t || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : '';
};

const hoje = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const FORM_VAZIO = { itemId: '', quantidade: '', dataNecessidade: '', observacoes: '', novoItemUnidade: '' };
const UNIDADES = ['Peça', 'Metro', 'Kg', 'Rolo', 'Milheiro'];
const normalizar = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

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
  // Solicitações que vão no envio de cotação (uma, pelo botão da linha, ou várias marcadas).
  const [cotacaoAberta, setCotacaoAberta] = useState(null);
  const [marcadas, setMarcadas] = useState(new Set());
  const [comparativoAberto, setComparativoAberto] = useState(null);
  const [verificando, setVerificando] = useState(false);
  const [resultadoVerificacao, setResultadoVerificacao] = useState(null);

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

  // Atalho da tela principal: /compras/solicitacoes?nova=1 já abre o formulário.
  const [parametros, setParametros] = useSearchParams();
  useEffect(() => {
    const area = parametros.get('area');
    if (AREAS.some((a) => a.valor === area)) setFiltroStatus(area);
    if (parametros.get('nova') === '1') abrirNova();
    if (area || parametros.get('nova')) setParametros({}, { replace: true });
    // eslint-disable-next-line
  }, [parametros]);

  const abrirEdicao = (s) => {
    setForm({ id: s.id, itemId: String(s.itemId), quantidade: String(s.quantidade), dataNecessidade: s.dataNecessidade, observacoes: s.observacoes || '', novoItemUnidade: '' });
    setBuscaItem(s.itemDescricao || '');
    setMensagem('');
    window.scrollTo(0, 0);
  };

  const salvar = async (e) => {
    e.preventDefault();
    setSalvando(true);
    setMensagem('');
    try {
      // Sem item escolhido da lista: o texto digitado vira item novo (o servidor cadastra).
      const dados = { ...form, solicitante, ...(form.itemId ? {} : { novoItemDescricao: buscaItem.trim() }) };
      if (form.id) {
        await api.put(`/compras/solicitacoes/${form.id}`, dados);
        setMensagem('Solicitação atualizada.');
      } else {
        const { data } = await api.post('/compras/solicitacoes', dados);
        setMensagem(data.itemCriado
          ? `Solicitação criada. O item "${data.itemDescricao}" foi cadastrado agora — falta vincular os fornecedores dele em Compras > Itens antes de mandar cotação.`
          : 'Solicitação criada — aguardando cotação.');
      }
      setForm(null);
      carregar();
    } catch (error) {
      setMensagem(mensagemErro('Erro ao salvar solicitação', error));
    } finally {
      setSalvando(false);
    }
  };

  const receber = async (s) => {
    setSalvando(true);
    setMensagem('');
    try {
      await api.put(`/compras/solicitacoes/${s.id}/receber`, { recebidoPor: solicitante });
      setMensagem(`#${s.id} ${s.itemDescricao} recebida — foi para a área Recebidos.`);
      await carregar();
    } catch (error) {
      setMensagem(mensagemErro('Erro ao marcar como recebida', error));
    } finally {
      setSalvando(false);
    }
  };

  const desfazerRecebimento = async (s) => {
    if (!window.confirm(`Desfazer o recebimento de "${s.itemDescricao}"? Ela volta para Aguardando recebimento.`)) return;
    setSalvando(true);
    setMensagem('');
    try {
      await api.put(`/compras/solicitacoes/${s.id}/desfazer-recebimento`);
      await carregar();
    } catch (error) {
      setMensagem(mensagemErro('Erro ao desfazer recebimento', error));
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

  // Lê a caixa de Compras: a IA extrai preço/prazo das respostas e alimenta o comparativo.
  const verificarRespostas = async () => {
    setVerificando(true);
    setMensagem('');
    setResultadoVerificacao(null);
    try {
      const { data } = await api.post('/compras/respostas/verificar', {}, { timeout: 180000 });
      setResultadoVerificacao(data);
      carregar();
    } catch (error) {
      setMensagem(mensagemErro('Erro ao verificar respostas', error));
    } finally {
      setVerificando(false);
    }
  };

  // Sugestões enquanto digita: primeiro os que têm todas as palavras digitadas; depois os que
  // têm pelo menos uma (parecidos). Até 8.
  const palavrasDigitadas = normalizar(buscaItem).split(/[^a-z0-9,.]+/).filter((p) => p.length >= 2);
  const sugestoesItem = palavrasDigitadas.length === 0 ? [] : itens
    .map((i) => {
      const texto = normalizar([i.descricao, i.codigo, i.especificacao, i.categoria, ...(i.fornecedores || []).map((f) => f.codigo)].join(' '));
      return { i, acertos: palavrasDigitadas.filter((p) => texto.includes(p)).length };
    })
    .filter((x) => x.acertos > 0)
    .sort((a, b) => b.acertos - a.acertos || a.i.descricao.localeCompare(b.i.descricao))
    .slice(0, 8)
    .map((x) => x.i);
  const textoIgualAoItem = (i) => normalizar(i.descricao).trim() === normalizar(buscaItem).trim();
  const itemSelecionado = itens.find((i) => String(i.id) === String(form?.itemId));

  const areaAtual = AREAS.find((a) => a.valor === filtroStatus) || AREAS[0];
  const visiveis = solicitacoes.filter(
    (s) =>
      areaAtual.filtro(s) &&
      correspondeBusca(busca, [s.itemDescricao, s.itemCodigo, s.solicitante, s.observacoes, STATUS_SOLICITACAO[s.status]?.rotulo])
  );

  const marcaveis = visiveis.filter((s) => PODE_ENVIAR_COTACAO.includes(s.status));
  const todasMarcadas = marcaveis.length > 0 && marcaveis.every((s) => marcadas.has(s.id));
  const alternarMarcada = (id) =>
    setMarcadas((prev) => {
      const novo = new Set(prev);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  const alternarTodas = () => setMarcadas(todasMarcadas ? new Set() : new Set(marcaveis.map((s) => s.id)));
  const solicitacoesMarcadas = solicitacoes.filter((s) => marcadas.has(s.id) && PODE_ENVIAR_COTACAO.includes(s.status));

  return (
    <>
      <header className="topbar">
        <button className="btn-menu" onClick={() => setSidebarOpen(true)} aria-label="Abrir menu">
          <FiMenu />
        </button>
        <h1><FiShoppingCart /> Solicitações de Compra</h1>
        <button className="btn-editar" onClick={verificarRespostas} disabled={verificando} title="Ler as respostas dos fornecedores na caixa de e-mail">
          <FiInbox /> {verificando ? 'Lendo e-mails...' : 'Verificar respostas'}
        </button>
        {!form && (
          <button className="btn-adicionar-pedido" onClick={abrirNova}>
            <FiPlus /> Nova solicitação
          </button>
        )}
      </header>

      {mensagem && <p className={mensagem.startsWith('Erro') ? 'erro' : 'sucesso'}>{mensagem}</p>}

      {resultadoVerificacao && (
        <div className="import-review compras-resultado">
          {resultadoVerificacao.mensagem && <p>{resultadoVerificacao.mensagem}</p>}
          {!resultadoVerificacao.mensagem && resultadoVerificacao.processadas.length === 0 && <p>Nenhuma resposta nova na caixa de e-mail.</p>}
          {resultadoVerificacao.processadas.map((p, i) => (
            <div key={i} className={`compras-resultado-linha compras-resultado-${p.status === 'processada' ? 'importada' : 'erro'}`}>
              <span>
                <strong>{p.remetente}</strong>{p.codigo ? ` (${p.codigo})` : ''}: {{
                  processada: `lida — ${p.itensGravados} item(ns) com valores`,
                  nao_cotacao: 'não traz cotação (ex.: resposta automática)',
                  sem_vinculo: 'não foi possível ligar a nenhuma cotação enviada',
                  erro: `erro ao ler — ${p.erro}. Será tentado de novo na próxima verificação.`,
                }[p.status] || p.status}
              </span>
            </div>
          ))}
          <button type="button" className="btn-editar" onClick={() => setResultadoVerificacao(null)}><FiX /> Fechar</button>
        </div>
      )}

      {form && (
        <form className="chicote-dados-form compras-form" onSubmit={salvar}>
          <h2 className="compras-form-titulo">{form.id ? `Editar solicitação #${form.id}` : 'Nova solicitação de compra'}</h2>
          <div className="compras-campo-largo">
            <label htmlFor="solic-item">Item *</label>
            <input
              id="solic-item"
              type="text"
              autoComplete="off"
              placeholder="Digite o item (ex.: terminal fêmea 6,3) e escolha da lista ou cadastre novo"
              value={buscaItem}
              onChange={(e) => { setBuscaItem(e.target.value); setForm({ ...form, itemId: '' }); }}
              required
            />
            {!form.itemId && buscaItem.trim() && (
              <ul className="compras-sugestoes-item" style={{ listStyle: 'none', margin: '4px 0 0', padding: 0, border: '1px solid var(--color-border)', borderRadius: 8, background: 'var(--color-surface)', maxHeight: 260, overflowY: 'auto' }}>
                {sugestoesItem.map((i) => (
                  <li key={i.id}>
                    <button
                      type="button"
                      onClick={() => { setForm({ ...form, itemId: String(i.id) }); setBuscaItem(i.descricao); }}
                      style={{ width: '100%', textAlign: 'left', background: 'none', border: 'none', borderBottom: '1px solid var(--color-border)', padding: '8px 10px', cursor: 'pointer', fontSize: 13 }}
                    >
                      <strong>{i.descricao}</strong>
                      <span className="valores-variacao">
                        {[i.codigo && `DCA ${i.codigo}`, i.unidade, i.categoria].filter(Boolean).join(' · ')}
                      </span>
                    </button>
                  </li>
                ))}
                {!sugestoesItem.some(textoIgualAoItem) && (
                  <li style={{ padding: '8px 10px', fontSize: 13, background: 'var(--color-accent-light)' }}>
                    ➕ Nenhum desses? Vai ser cadastrado como <strong>item novo</strong>: "{buscaItem.trim()}"
                  </li>
                )}
              </ul>
            )}
            {itemSelecionado && (
              <small className="compras-dica">
                Último preço pago: {formatarMoeda(itemSelecionado.ultimoPreco)}
                {itemSelecionado.qtdFornecedores === 0 && ' · ⚠ esse item ainda não tem fornecedor vinculado'}
              </small>
            )}
            {!form.itemId && buscaItem.trim() && !sugestoesItem.some(textoIgualAoItem) && (
              <div style={{ marginTop: 6 }}>
                <label htmlFor="solic-unidade">Unidade do item novo</label>
                <input
                  id="solic-unidade"
                  list="solic-unidades"
                  value={form.novoItemUnidade}
                  onChange={(e) => setForm({ ...form, novoItemUnidade: e.target.value })}
                  placeholder="Peça, Metro, Milheiro..."
                />
                <datalist id="solic-unidades">{UNIDADES.map((u) => <option key={u} value={u} />)}</datalist>
              </div>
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
        <div className="compras-areas" role="tablist" aria-label="Áreas das solicitações">
          {AREAS.map((a) => (
            <button
              key={a.valor}
              type="button"
              role="tab"
              aria-selected={filtroStatus === a.valor}
              className={`compras-area ${filtroStatus === a.valor ? 'compras-area-ativa' : ''}`}
              onClick={() => setFiltroStatus(a.valor)}
            >
              {a.rotulo}
              {a.valor !== 'todas' && a.valor !== 'cancelada' && <span className="compras-area-contador">{solicitacoes.filter(a.filtro).length}</span>}
            </button>
          ))}
        </div>
      </div>
      <CampoBusca valor={busca} onChange={setBusca} placeholder="Buscar por item, solicitante, observação..." />

      {solicitacoesMarcadas.length > 0 && (
        <div className="compras-barra-lote">
          <span>
            <strong>{solicitacoesMarcadas.length}</strong> solicitação(ões) marcada(s) — cada fornecedor recebe um e-mail só com os itens dele.
          </span>
          <button type="button" className="btn-submit" onClick={() => setCotacaoAberta(solicitacoesMarcadas)}>
            <FiSend /> Enviar cotação
          </button>
          <button type="button" className="btn-editar" onClick={() => setMarcadas(new Set())}>
            <FiX /> Desmarcar
          </button>
        </div>
      )}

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
              <th>
                {marcaveis.length > 0 && (
                  <input type="checkbox" checked={todasMarcadas} onChange={alternarTodas} aria-label="Marcar todas pra cotação" title="Marcar todas abertas pra cotação" />
                )}
              </th>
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
              const atrasada = (ABERTAS.includes(s.status) || s.status === 'comprada') && s.dataNecessidade < hoje();
              const status = STATUS_SOLICITACAO[s.status] || { rotulo: s.status, classe: '' };
              return (
                <tr key={s.id} className={s.status === 'cancelada' ? 'compras-linha-inativa' : ''}>
                  <td>
                    {PODE_ENVIAR_COTACAO.includes(s.status) && (
                      <input
                        type="checkbox"
                        checked={marcadas.has(s.id)}
                        onChange={() => alternarMarcada(s.id)}
                        aria-label={`Marcar ${s.itemDescricao} pra cotação`}
                      />
                    )}
                  </td>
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
                  <td>
                    <span className={`compras-status ${status.classe}`}>{status.rotulo}</span>
                    {s.fornecedorAprovado && <span className="valores-variacao">{s.fornecedorAprovado}</span>}
                    {s.status === 'recebida' && (
                      <span className="valores-variacao">em {dataHora(s.recebidaEm)}{s.recebidaPor ? ` por ${s.recebidaPor}` : ''}</span>
                    )}
                  </td>
                  <td>
                    {s.solicitante || '—'}
                    <span className="valores-variacao">{formatarData(s.criadoEm)}</span>
                  </td>
                  <td className="financeiro-acoes-cell">
                    {PODE_ENVIAR_COTACAO.includes(s.status) && (
                      <button
                        type="button"
                        className="btn-editar compras-btn-cotacao"
                        onClick={() => setCotacaoAberta([s])}
                        title={s.status === 'em_cotacao' ? 'Ver envios / mandar pra mais fornecedores' : 'Revisar e enviar a cotação por e-mail'}
                      >
                        <FiSend /> {s.status === 'em_cotacao' ? 'Cotação' : 'Enviar cotação'}
                      </button>
                    )}
                    {TEM_COMPARATIVO.includes(s.status) && (
                      <button type="button" className="btn-editar compras-btn-cotacao" onClick={() => setComparativoAberto(s)} title="Comparar preços e prazos dos fornecedores">
                        <FiBarChart2 /> Comparativo
                      </button>
                    )}
                    {s.status === 'comprada' && (
                      <button type="button" className="btn-submit compras-btn-recebido" onClick={() => receber(s)} disabled={salvando} title="A mercadoria chegou: mover para Recebidos">
                        <FiPackage /> Recebido
                      </button>
                    )}
                    {s.status === 'recebida' && (
                      <button type="button" className="btn-editar" onClick={() => desfazerRecebimento(s)} disabled={salvando} title="Desfazer recebimento (volta para Aguardando recebimento)">
                        <FiRotateCcw />
                      </button>
                    )}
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

      {cotacaoAberta && (
        <EnviarCotacaoModal
          solicitacoes={cotacaoAberta}
          onClose={() => setCotacaoAberta(null)}
          onEnviado={() => { setMarcadas(new Set()); carregar(); }}
        />
      )}

      {comparativoAberto && (
        <ComparativoCotacaoModal
          solicitacao={comparativoAberto}
          onClose={() => setComparativoAberto(null)}
          onAlterado={carregar}
          isAdmin={isAdmin}
          aprovador={solicitante}
        />
      )}
    </>
  );
};

export default ComprasSolicitacoesPage;
