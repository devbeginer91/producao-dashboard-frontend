import React, { useEffect, useState } from 'react';
import { FiMenu, FiUpload, FiSearch, FiCheckCircle, FiAlertTriangle, FiFileText, FiX } from 'react-icons/fi';
import api from '../../api';
import { formatarCnpj, formatarMoeda, formatarData, mensagemErro } from './comprasUtils';

// Valor do <select> de cada produto: "item:<id>" (vincular), "criar" ou "ignorar".
// Sugestão "quase certa" (mesmo NCM e descrição bem parecida): já vem marcada pra ligar ao item
// existente em vez de criar outro igual — a pessoa confere e troca se não for.
const PONTOS_PROVAVEL = 1.25;
const provavel = (p) => (!p.itemReconhecido && p.sugestoes?.[0]?.pontos >= PONTOS_PROVAVEL ? p.sugestoes[0] : null);
const normalizarTexto = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

const decisaoPadrao = (p) => {
  if (p.itemReconhecido) return `item:${p.itemReconhecido.id}`;
  const quase = provavel(p);
  return quase ? `item:${quase.id}` : 'criar';
};

const montarFormData = (arquivos, decisoes) => {
  const fd = new FormData();
  arquivos.forEach((f) => fd.append('arquivos', f));
  if (decisoes) fd.append('decisoes', JSON.stringify(decisoes));
  return fd;
};

const ComprasImportarXmlPage = ({ setSidebarOpen }) => {
  const [arquivos, setArquivos] = useState([]);
  const [analise, setAnalise] = useState(null);
  const [escolhas, setEscolhas] = useState({}); // { chave: { nItem: valorDoSelect } }
  // Ao ligar a um item existente com descrição diferente: { chave: { nItem: novaDescricao } }.
  // Sem entrada = manter a descrição do cadastro (padrão).
  const [novasDescricoes, setNovasDescricoes] = useState({});
  const [todosItens, setTodosItens] = useState([]);
  const [processando, setProcessando] = useState(false);
  const [mensagem, setMensagem] = useState('');
  const [resultado, setResultado] = useState(null);
  const [notasImportadas, setNotasImportadas] = useState([]);

  const carregarNotas = () => api.get('/compras/notas').then((r) => setNotasImportadas(r.data)).catch(() => {});

  useEffect(() => {
    carregarNotas();
  }, []);

  const selecionar = (e) => {
    setArquivos(Array.from(e.target.files || []));
    setAnalise(null);
    setResultado(null);
    setMensagem('');
  };

  const analisar = async () => {
    if (arquivos.length === 0) {
      setMensagem('Selecione ao menos um arquivo XML.');
      return;
    }
    setProcessando(true);
    setMensagem('');
    setResultado(null);
    try {
      const [{ data }, itens] = await Promise.all([
        api.post('/compras/xml/analisar', montarFormData(arquivos)),
        api.get('/compras/itens'),
      ]);
      setTodosItens(itens.data.filter((i) => i.ativo));
      const iniciais = {};
      data.notas.forEach((n) => {
        if (n.erro) return;
        iniciais[n.chave] = {};
        n.itens.forEach((p) => { iniciais[n.chave][p.nItem] = decisaoPadrao(p); });
      });
      setEscolhas(iniciais);
      setAnalise(data.notas);
    } catch (error) {
      setMensagem(mensagemErro('Erro ao analisar os arquivos', error));
    } finally {
      setProcessando(false);
    }
  };

  const importar = async () => {
    const decisoes = {};
    Object.entries(escolhas).forEach(([chave, porItem]) => {
      decisoes[chave] = {};
      Object.entries(porItem).forEach(([nItem, valor]) => {
        const nova = novasDescricoes[chave]?.[nItem];
        decisoes[chave][nItem] = valor.startsWith('item:')
          ? { acao: 'vincular', itemId: Number(valor.slice(5)), ...(nova && nova.trim() ? { novaDescricao: nova.trim() } : {}) }
          : { acao: valor };
      });
    });
    setProcessando(true);
    setMensagem('');
    try {
      const { data } = await api.post('/compras/xml/importar', montarFormData(arquivos, decisoes));
      setResultado(data.resultado);
      setAnalise(null);
      setArquivos([]);
      carregarNotas();
    } catch (error) {
      setMensagem(mensagemErro('Erro ao importar', error));
    } finally {
      setProcessando(false);
    }
  };

  const escolher = (chave, nItem, valor) =>
    setEscolhas((prev) => ({ ...prev, [chave]: { ...prev[chave], [nItem]: valor } }));

  const definirNovaDescricao = (chave, nItem, texto) =>
    setNovasDescricoes((prev) => {
      const daNota = { ...(prev[chave] || {}) };
      if (texto === null) delete daNota[nItem];
      else daNota[nItem] = texto;
      return { ...prev, [chave]: daNota };
    });

  // Descrição atual do item escolhido no select (pra comparar com a da nota).
  const descricaoDoItem = (p, valor) => {
    if (!valor.startsWith('item:')) return null;
    const id = Number(valor.slice(5));
    return todosItens.find((i) => i.id === id)?.descricao
      || (p.itemReconhecido?.id === id ? p.itemReconhecido.descricao : null)
      || p.sugestoes.find((x) => x.id === id)?.descricao
      || null;
  };

  const notasValidas = (analise || []).filter((n) => !n.erro && !n.jaImportada && !n.duplicadaNoEnvio);

  return (
    <>
      <header className="topbar">
        <button className="btn-menu" onClick={() => setSidebarOpen(true)} aria-label="Abrir menu">
          <FiMenu />
        </button>
        <h1><FiFileText /> Importar XML de Notas</h1>
      </header>

      <p className="import-desenhos-instrucoes">
        Envie os XMLs das notas fiscais de compra. Primeiro o app mostra o que encontrou em cada nota pra você
        conferir; nada é gravado até clicar em <strong>Importar</strong>. O fornecedor é reconhecido pelo CNPJ, e
        cada produto pelo código dele naquele fornecedor. Produtos que ainda não conhecemos podem virar um item novo
        ou ser ligados a um item já cadastrado.
      </p>

      <div className="import-uploader">
        <input type="file" accept=".xml,text/xml" multiple onChange={selecionar} id="compras-xml-input" />
        <label htmlFor="compras-xml-input" className="btn-editar">
          <FiUpload /> {arquivos.length > 0 ? `${arquivos.length} arquivo(s) selecionado(s)` : 'Escolher XML(s)'}
        </label>
        <button className="btn-adicionar-pedido" onClick={analisar} disabled={processando || arquivos.length === 0}>
          <FiSearch /> {processando && !analise ? 'Analisando...' : 'Analisar'}
        </button>
      </div>

      {mensagem && <p className="erro">{mensagem}</p>}

      {resultado && (
        <div className="import-review compras-resultado">
          <div className="import-review-title">Resultado da importação</div>
          {resultado.map((r, i) => (
            <div key={i} className={`compras-resultado-linha compras-resultado-${r.status}`}>
              {r.status === 'importada' ? <FiCheckCircle /> : r.status === 'ignorada' ? <FiX /> : <FiAlertTriangle />}{' '}
              <strong>{r.numero ? `NF ${r.numero}` : r.arquivo}</strong>{' '}
              {r.status === 'importada'
                ? `importada — ${r.itensVinculados} produto(s) ligado(s) a itens existentes, ${r.itensCriados} item(ns) novo(s)` +
                  (r.itensIgnorados ? `, ${r.itensIgnorados} ignorado(s)` : '') +
                  (r.fornecedorNovo ? ', fornecedor novo cadastrado' : '')
                : r.mensagem}
            </div>
          ))}
        </div>
      )}

      {analise && (
        <>
          {analise.map((n, idx) => (
            <section key={n.chave || `erro-${idx}`} className="compras-nota">
              {n.erro ? (
                <p className="erro"><FiAlertTriangle /> <strong>{n.arquivo}</strong>: {n.erro}</p>
              ) : (
                <>
                  <div className="compras-nota-cabecalho">
                    <div>
                      <strong>NF {n.numero}{n.serie ? `/${n.serie}` : ''}</strong> · {formatarData(n.dataEmissao)} · {formatarMoeda(n.valorTotal)}
                      <span className="valores-variacao">{n.arquivo}{n.autorizada ? '' : ' · sem protocolo de autorização'}</span>
                    </div>
                    <div>
                      {n.fornecedor.nomeFantasia || n.fornecedor.razaoSocial}{' '}
                      {n.fornecedor.existenteId
                        ? <span className="financeiro-badge-completo">Fornecedor cadastrado</span>
                        : <span className="financeiro-badge-parcial">Fornecedor novo</span>}
                      <span className="valores-variacao">
                        {formatarCnpj(n.fornecedor.cnpj)} · {[n.fornecedor.cidade, n.fornecedor.uf].filter(Boolean).join('/')}
                      </span>
                    </div>
                    <div>
                      <span className="valores-variacao">Destinatário: {n.destinatario.nome || '—'}</span>
                    </div>
                  </div>

                  {n.jaImportada || n.duplicadaNoEnvio ? (
                    <p className="compras-nota-aviso">
                      {n.jaImportada ? 'Essa nota já foi importada antes' : 'Esse arquivo está repetido no envio'} — será ignorada.
                    </p>
                  ) : (
                    <table className="tabela-itens">
                      <thead>
                        <tr>
                          <th>Código</th>
                          <th>Produto na nota</th>
                          <th>NCM</th>
                          <th>Qtd</th>
                          <th>Valor unit.</th>
                          <th>O que fazer</th>
                        </tr>
                      </thead>
                      <tbody>
                        {n.itens.map((p) => {
                          const valor = escolhas[n.chave]?.[p.nItem] || decisaoPadrao(p);
                          const idsSugeridos = new Set(p.sugestoes.map((s) => s.id));
                          return (
                            <tr key={p.nItem} className={p.itemReconhecido ? '' : 'compras-produto-novo'}>
                              <td>{p.codigo || '—'}</td>
                              <td>{p.descricao}</td>
                              <td>{p.ncm || '—'}</td>
                              <td>{p.quantidade} {p.unidade}</td>
                              <td>{formatarMoeda(p.valorUnitario)}</td>
                              <td>
                                <select
                                  className="compras-select-acao"
                                  value={valor}
                                  onChange={(e) => { escolher(n.chave, p.nItem, e.target.value); definirNovaDescricao(n.chave, p.nItem, null); }}
                                  aria-label={`O que fazer com ${p.descricao}`}
                                >
                                  {p.itemReconhecido && (
                                    <option value={`item:${p.itemReconhecido.id}`}>
                                      ✓ Já é: {p.itemReconhecido.descricao}{p.itemReconhecido.por === 'ean' ? ' (mesmo código de barras)' : ''}
                                    </option>
                                  )}
                                  <option value="criar">+ Criar item novo</option>
                                  {p.sugestoes.length > 0 && (
                                    <optgroup label="Parecidos (ligar a este item)">
                                      {p.sugestoes.map((s) => (
                                        <option key={s.id} value={`item:${s.id}`}>
                                          {provavel(p)?.id === s.id ? '≈ Provável: ' : ''}{s.descricao}{s.codigo ? ` (${s.codigo})` : ''}
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                  <optgroup label="Todos os itens">
                                    {todosItens
                                      .filter((i) => i.id !== p.itemReconhecido?.id && !idsSugeridos.has(i.id))
                                      .map((i) => (
                                        <option key={i.id} value={`item:${i.id}`}>{i.descricao}{i.codigo ? ` (${i.codigo})` : ''}</option>
                                      ))}
                                  </optgroup>
                                  <option value="ignorar">Ignorar este produto</option>
                                </select>
                                {(() => {
                                  // Ligou a um item com descrição diferente da nota: a pessoa decide se troca.
                                  const atual = descricaoDoItem(p, valor);
                                  if (!atual || normalizarTexto(atual) === normalizarTexto(p.descricao)) return null;
                                  const nova = novasDescricoes[n.chave]?.[p.nItem];
                                  return (
                                    <div style={{ marginTop: 6, fontSize: 12, display: 'flex', flexDirection: 'column', gap: 4 }}>
                                      <span className="valores-variacao">No cadastro: <strong>{atual}</strong></span>
                                      <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                                        <input
                                          type="checkbox"
                                          checked={nova !== undefined}
                                          onChange={(e) => definirNovaDescricao(n.chave, p.nItem, e.target.checked ? p.descricao : null)}
                                        />
                                        Trocar a descrição do item
                                      </label>
                                      {nova !== undefined && (
                                        <input
                                          value={nova}
                                          onChange={(e) => definirNovaDescricao(n.chave, p.nItem, e.target.value)}
                                          aria-label="Nova descrição do item"
                                          style={{ padding: '4px 6px', border: '1px solid var(--color-border)', borderRadius: 4 }}
                                        />
                                      )}
                                    </div>
                                  );
                                })()}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </>
              )}
            </section>
          ))}

          <div className="compras-form-acoes compras-importar-acoes">
            <button className="btn-submit" onClick={importar} disabled={processando || notasValidas.length === 0}>
              <FiCheckCircle /> {processando ? 'Importando...' : `Importar ${notasValidas.length} nota(s)`}
            </button>
            <button className="btn-editar" onClick={() => setAnalise(null)} disabled={processando}>
              <FiX /> Cancelar
            </button>
          </div>
        </>
      )}

      <h2 className="op-detalhe-titulo secao-titulo">Notas já importadas</h2>
      {notasImportadas.length === 0 ? (
        <p className="pedido-grid-empty">Nenhuma nota importada ainda.</p>
      ) : (
        <table className="tabela-itens">
          <thead>
            <tr>
              <th>NF</th>
              <th>Emissão</th>
              <th>Fornecedor</th>
              <th>Produtos</th>
              <th>Valor</th>
              <th>Importada em</th>
            </tr>
          </thead>
          <tbody>
            {notasImportadas.map((n) => (
              <tr key={n.id}>
                <td>{n.numero}{n.serie ? `/${n.serie}` : ''}</td>
                <td>{formatarData(n.dataEmissao)}</td>
                <td>{n.fornecedor || '—'}</td>
                <td>{n.qtdItens}</td>
                <td>{formatarMoeda(n.valorTotal)}</td>
                <td>{formatarData(n.importadoEm)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
};

export default ComprasImportarXmlPage;
