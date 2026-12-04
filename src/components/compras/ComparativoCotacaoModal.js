import React, { useEffect, useState } from 'react';
import { FiBarChart2, FiX, FiEdit2, FiSave, FiMail, FiAward, FiClock, FiCheckCircle, FiRotateCcw, FiSend, FiAlertTriangle, FiFileText } from 'react-icons/fi';
import api from '../../api';
import { formatarMoeda, formatarData, mensagemErro } from './comprasUtils';

const formatarQtd = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 4 });
const pct = (n) => `${Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
// Só aparece quando o fornecedor falou de imposto: "+ 9% IPI", "IPI incluso", "+ ST R$ 1,20"...
const impostosTexto = (l) => {
  const partes = [];
  if (l.ipiPercentual != null || l.ipiIncluso != null) {
    partes.push(l.ipiIncluso === true ? `IPI incluso${l.ipiPercentual ? ` (${pct(l.ipiPercentual)})` : ''}` : `+ ${pct(l.ipiPercentual)} IPI`);
  }
  if (l.icmsStPercentual != null || l.icmsStValorUnitario != null || l.icmsStIncluso != null) {
    const valor = l.icmsStValorUnitario != null ? formatarMoeda(l.icmsStValorUnitario) : l.icmsStPercentual != null ? pct(l.icmsStPercentual) : '';
    partes.push(l.icmsStIncluso === true ? `ST inclusa${valor ? ` (${valor})` : ''}` : `+ ${valor} ST`);
  }
  return partes.join(' · ');
};
const temImpostoPorFora = (l) => l.precoFinalUnitario != null && l.precoUnitario != null && l.precoFinalUnitario !== l.precoUnitario;

// Unidades que são um múltiplo fixo de peças: dá pra mostrar o preço por peça também.
// Metro/rolo/caixa ficam de fora (rolo não tem tamanho fixo).
const pecasPorUnidade = (unidade) => {
  const u = String(unidade || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/^(milheiro|mil|mi|mlh)\.?$/.test(u)) return 1000;
  if (/^(cento|cto|ct)\.?$/.test(u)) return 100;
  if (/^(duzia|dz)\.?$/.test(u)) return 12;
  return null;
};
const moedaPeca = (v) =>
  v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 6 });
const mesmaUnidade = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

const prazoTexto = (d) => (d == null ? '—' : d === 0 ? 'Pronta entrega' : `${d} dia${d === 1 ? '' : 's'}`);

// Comparativo de UMA solicitação: uma linha por fornecedor que recebeu a cotação, com o que a IA
// leu da resposta (ou o que foi corrigido à mão). Menor preço e menor prazo ficam destacados.
const ComparativoCotacaoModal = ({ solicitacao, onClose, onAlterado, isAdmin, aprovador }) => {
  const [dados, setDados] = useState(null);
  const [mensagem, setMensagem] = useState('');
  const [editando, setEditando] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [email, setEmail] = useState(null);
  const [porPeca, setPorPeca] = useState(false);
  // Aprovação em andamento: { linha, previa, enviarPedido }
  const [aprovando, setAprovando] = useState(null);
  const [avisoPedido, setAvisoPedido] = useState('');

  const carregar = () =>
    api.get(`/compras/solicitacoes/${solicitacao.id}/comparativo`)
      .then((r) => setDados(r.data))
      .catch((e) => setMensagem(mensagemErro('Erro ao carregar comparativo', e)));

  useEffect(() => {
    carregar();
    // eslint-disable-next-line
  }, [solicitacao.id]);

  const abrirEdicao = (l) =>
    setEditando({
      cotacaoId: l.cotacaoId,
      precoUnitario: l.precoUnitario == null ? '' : String(l.precoUnitario).replace('.', ','),
      prazoEntregaDias: l.prazoEntregaDias == null ? '' : String(l.prazoEntregaDias),
      disponivel: l.disponivel !== false,
      observacao: l.observacao || '',
      ipiPercentual: l.ipiPercentual == null ? '' : String(l.ipiPercentual).replace('.', ','),
      ipiIncluso: l.ipiIncluso === true,
      icmsStValorUnitario: l.icmsStValorUnitario == null ? '' : String(l.icmsStValorUnitario).replace('.', ','),
      icmsStPercentual: l.icmsStPercentual == null ? '' : String(l.icmsStPercentual).replace('.', ','),
      icmsStIncluso: l.icmsStIncluso === true,
    });

  const salvar = async () => {
    setSalvando(true);
    setMensagem('');
    try {
      await api.put(`/compras/cotacoes/${editando.cotacaoId}`, editando);
      setEditando(null);
      await carregar();
      onAlterado();
    } catch (e) {
      setMensagem(mensagemErro('Erro ao salvar', e));
    } finally {
      setSalvando(false);
    }
  };

  // Aprovar = escolher de quem comprar. Abre a prévia do e-mail do pedido de compra antes.
  const iniciarAprovacao = async (l) => {
    setMensagem('');
    setAvisoPedido('');
    setEmail(null);
    try {
      const { data } = await api.get(`/compras/cotacoes/${l.cotacaoId}/pedido/previa`);
      setAprovando({ linha: l, previa: data, enviarPedido: Boolean(data.para) });
    } catch (e) {
      setMensagem(mensagemErro('Erro ao montar o pedido', e));
    }
  };

  const confirmarAprovacao = async () => {
    setSalvando(true);
    setMensagem('');
    try {
      const { data } = await api.post(`/compras/cotacoes/${aprovando.linha.cotacaoId}/aprovar`, {
        aprovadoPor: aprovador,
        enviarPedido: aprovando.enviarPedido,
      });
      if (data.pedido?.status === 'erro') setAvisoPedido(`Aprovado, mas o e-mail do pedido falhou: ${data.pedido.erro}. Use "Enviar pedido" para tentar de novo.`);
      else if (data.pedido?.status === 'enviado') setAvisoPedido(`Aprovado e pedido ${data.pedido.codigo} enviado para ${data.pedido.email}.`);
      setAprovando(null);
      await carregar();
      onAlterado();
    } catch (e) {
      setMensagem(mensagemErro('Erro ao aprovar', e));
    } finally {
      setSalvando(false);
    }
  };

  // Abre o PDF do pedido de compra (o mesmo que vai anexado no e-mail) numa aba nova.
  const verPdfPedido = async (cotacaoId) => {
    const aba = window.open('', '_blank');
    try {
      const { data } = await api.get(`/compras/cotacoes/${cotacaoId}/pedido/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
      if (aba) aba.location.href = url;
      else window.location.href = url;
    } catch (e) {
      if (aba) aba.close();
      setMensagem(mensagemErro('Erro ao abrir o PDF do pedido', e));
    }
  };

  const enviarPedido = async (l) => {
    setSalvando(true);
    setMensagem('');
    try {
      const { data } = await api.post(`/compras/cotacoes/${l.cotacaoId}/pedido/enviar`);
      setAvisoPedido(data.status === 'enviado' ? `Pedido ${data.codigo} enviado para ${data.email}.` : `O e-mail do pedido falhou: ${data.erro}`);
      await carregar();
    } catch (e) {
      setMensagem(mensagemErro('Erro ao enviar pedido', e));
    } finally {
      setSalvando(false);
    }
  };

  const desfazerAprovacao = async (l) => {
    const aviso = l.pedidoStatus === 'enviado'
      ? `\n\nAtenção: o pedido ${l.pedidoCodigo} JÁ FOI ENVIADO a ${l.fornecedor}. Avise o fornecedor de que ele foi cancelado.`
      : '';
    if (!window.confirm(`Desfazer a aprovação de ${l.fornecedor}? A solicitação volta para "Cotada".${aviso}`)) return;
    setSalvando(true);
    setMensagem('');
    try {
      await api.post(`/compras/cotacoes/${l.cotacaoId}/desfazer-aprovacao`);
      await carregar();
      onAlterado();
    } catch (e) {
      setMensagem(mensagemErro('Erro ao desfazer', e));
    } finally {
      setSalvando(false);
    }
  };

  const verEmail = (respostaId) =>
    api.get(`/compras/respostas/${respostaId}`)
      .then((r) => setEmail(r.data))
      .catch((e) => setMensagem(mensagemErro('Erro ao abrir e-mail', e)));

  const s = dados?.solicitacao;
  const fator = pecasPorUnidade(s?.unidade);
  const mostrandoPeca = Boolean(fator && porPeca);
  // Só a exibição muda; o total continua o mesmo.
  const preco = (v) => (mostrandoPeca ? moedaPeca(v == null ? null : v / fator) : formatarMoeda(v));
  const rotuloUnidade = mostrandoPeca ? 'peça' : s?.unidade || 'unidade';
  const quantidadeTexto = s ? `${formatarQtd(mostrandoPeca ? s.quantidade * fator : s.quantidade)} ${rotuloUnidade}` : '';
  const podeAprovar = isAdmin && ['em_cotacao', 'cotada'].includes(s?.status);

  return (
    <div className="modal-overlay" onClick={salvando ? undefined : onClose}>
      <div className="modal-content compras-cotacao-modal" style={{ width: 'min(1280px, 96vw)', maxHeight: '92vh' }} onClick={(e) => e.stopPropagation()}>
        <h2><FiBarChart2 /> Comparativo — #{solicitacao.id}</h2>
        {s && (
          <p>
            <strong>{s.itemDescricao}</strong> · {formatarQtd(s.quantidade)} {s.unidade} · até {formatarData(s.dataNecessidade)}
            {s.ultimoPreco != null && <span className="valores-variacao">Último preço pago: {preco(s.ultimoPreco)} / {rotuloUnidade}</span>}
          </p>
        )}
        {fator && (
          <div className="compras-filtros-linha" role="group" aria-label="Unidade do preço">
            <span>Mostrar preço por:</span>{' '}
            <button type="button" className="btn-submit" aria-pressed={!porPeca} style={{ opacity: porPeca ? 0.45 : 1 }}
              onClick={() => setPorPeca(false)}>{s.unidade}</button>{' '}
            <button type="button" className="btn-submit" aria-pressed={porPeca} style={{ opacity: porPeca ? 1 : 0.45 }}
              onClick={() => setPorPeca(true)}>Peça</button>
          </div>
        )}
        {mensagem && <p className="erro">{mensagem}</p>}
        {avisoPedido && <p className={avisoPedido.includes('falhou') ? 'erro' : 'sucesso'}>{avisoPedido}</p>}

        {aprovando && (
          <div className="compras-email-previa">
            <h3 className="compras-modal-subtitulo">
              Aprovar compra com {aprovando.linha.fornecedor}
              {aprovando.linha.total != null && ` — total ${formatarMoeda(aprovando.linha.total)}`}
            </h3>
            <label>
              <input
                type="checkbox"
                checked={aprovando.enviarPedido}
                disabled={!aprovando.previa.para || salvando}
                onChange={(e) => setAprovando({ ...aprovando, enviarPedido: e.target.checked })}
              />{' '}
              Enviar o pedido de compra por e-mail para <strong>{aprovando.previa.para || '(fornecedor sem e-mail)'}</strong>
            </label>
            {aprovando.enviarPedido && (
              <>
                <div><strong>Assunto:</strong> {aprovando.previa.assunto}</div>
                <pre>{aprovando.previa.corpo}</pre>
                <button type="button" className="btn-sort" onClick={() => verPdfPedido(aprovando.linha.cotacaoId)}>
                  <FiFileText /> Ver PDF do pedido (vai anexado)
                </button>
              </>
            )}
            <div className="compras-form-acoes">
              <button type="button" className="btn-submit" onClick={confirmarAprovacao} disabled={salvando}>
                <FiCheckCircle /> {salvando ? 'Aprovando...' : aprovando.enviarPedido ? 'Aprovar e enviar pedido' : 'Aprovar sem enviar e-mail'}
              </button>
              <button type="button" className="btn-editar" onClick={() => setAprovando(null)} disabled={salvando}>
                <FiX /> Cancelar
              </button>
            </div>
          </div>
        )}

        {!dados && !mensagem && <p className="loading">Carregando...</p>}

        {dados && dados.linhas.length === 0 && <p className="pedido-grid-empty">Essa solicitação ainda não foi enviada pra nenhum fornecedor.</p>}

        {dados && dados.linhas.length > 0 && (
          <div style={{ overflowX: 'auto' }}>
            <table className="tabela-itens">
              <thead>
                <tr>
                  <th>Fornecedor</th>
                  <th>Quantidade</th>
                  <th>Preço / {rotuloUnidade}</th>
                  <th>Total (c/ impostos)</th>
                  <th>Prazo</th>
                  <th>Condições</th>
                  <th>Observação</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {dados.linhas.map((l) => {
                  const emEdicao = editando?.cotacaoId === l.cotacaoId;
                  const semResposta = !l.respondidoEm;
                  return (
                    <tr
                      key={l.cotacaoId}
                      className={semResposta || l.disponivel === false ? 'compras-linha-inativa' : ''}
                      style={l.aprovada ? { background: 'rgba(34, 197, 94, 0.12)' } : undefined}
                    >
                      <td>
                        <strong>{l.fornecedor}</strong>
                        <span className="valores-variacao">{l.codigo} · enviada {formatarData(l.enviadoEm)}</span>
                        {semResposta
                          ? <span className="valores-variacao">Ainda não respondeu</span>
                          : <span className="valores-variacao">Respondeu {formatarData(l.respondidoEm)}{l.editadoManualmente ? ' · corrigido à mão' : ''}</span>}
                        {l.aprovada && (
                          <span className="compras-status compras-status-comprada">
                            <FiCheckCircle /> Aprovado{l.aprovadaPor ? ` por ${l.aprovadaPor}` : ''} em {formatarData(l.aprovadaEm)}
                          </span>
                        )}
                        {l.aprovada && l.pedidoStatus === 'enviado' && (
                          <span className="valores-variacao"><FiSend /> Pedido {l.pedidoCodigo} enviado em {formatarData(l.pedidoEnviadoEm)}</span>
                        )}
                        {l.aprovada && l.pedidoStatus === 'erro' && (
                          <span className="compras-aviso-inline"><FiAlertTriangle /> Pedido não enviado: {l.pedidoErro}</span>
                        )}
                      </td>
                      <td>{quantidadeTexto}</td>
                      {emEdicao ? (
                        <>
                          <td>
                            <input type="text" inputMode="decimal" placeholder={`R$ / ${s?.unidade || 'un'}`} value={editando.precoUnitario}
                              onChange={(e) => setEditando({ ...editando, precoUnitario: e.target.value })} aria-label="Preço unitário" />
                          </td>
                          <td>
                            <input type="text" inputMode="decimal" placeholder="% IPI" value={editando.ipiPercentual}
                              onChange={(e) => setEditando({ ...editando, ipiPercentual: e.target.value })} aria-label="IPI em %" />
                            <label>
                              <input type="checkbox" checked={editando.ipiIncluso}
                                onChange={(e) => setEditando({ ...editando, ipiIncluso: e.target.checked })} /> IPI incluso
                            </label>
                            <input type="text" inputMode="decimal" placeholder="ST R$/un" value={editando.icmsStValorUnitario}
                              onChange={(e) => setEditando({ ...editando, icmsStValorUnitario: e.target.value })} aria-label="ICMS-ST em reais por unidade" />
                            <input type="text" inputMode="decimal" placeholder="ST %" value={editando.icmsStPercentual}
                              onChange={(e) => setEditando({ ...editando, icmsStPercentual: e.target.value })} aria-label="ICMS-ST em %" />
                            <label>
                              <input type="checkbox" checked={editando.icmsStIncluso}
                                onChange={(e) => setEditando({ ...editando, icmsStIncluso: e.target.checked })} /> ST inclusa
                            </label>
                          </td>
                          <td>
                            <input type="number" min="0" step="1" placeholder="dias" value={editando.prazoEntregaDias}
                              onChange={(e) => setEditando({ ...editando, prazoEntregaDias: e.target.value })} aria-label="Prazo em dias" />
                          </td>
                          <td>
                            <label>
                              <input type="checkbox" checked={!editando.disponivel}
                                onChange={(e) => setEditando({ ...editando, disponivel: !e.target.checked })} /> Não tem o item
                            </label>
                          </td>
                          <td>
                            <input type="text" value={editando.observacao}
                              onChange={(e) => setEditando({ ...editando, observacao: e.target.value })} aria-label="Observação" />
                          </td>
                          <td className="financeiro-acoes-cell">
                            <button type="button" className="btn-submit" onClick={salvar} disabled={salvando}><FiSave /></button>
                            <button type="button" className="btn-editar" onClick={() => setEditando(null)} disabled={salvando}><FiX /></button>
                          </td>
                        </>
                      ) : (
                        <>
                          <td>
                            {l.disponivel === false ? 'Não tem' : preco(l.precoUnitario)}
                            {l.disponivel !== false && impostosTexto(l) && <span className="valores-variacao">{impostosTexto(l)}</span>}
                            {l.disponivel !== false && temImpostoPorFora(l) && (
                              <span className="valores-variacao"><strong>Com impostos: {preco(l.precoFinalUnitario)}</strong></span>
                            )}
                            {l.disponivel !== false && l.precoCotado != null && l.unidadeCotada && !mesmaUnidade(l.unidadeCotada, s.unidade) && (
                              <span className="valores-variacao">cotado: {moedaPeca(l.precoCotado)} / {l.unidadeCotada}</span>
                            )}
                            {dados.melhorPreco === l.cotacaoId && (
                              <span className="compras-status compras-status-cotada"><FiAward /> Menor preço</span>
                            )}
                          </td>
                          <td>{l.total == null || l.disponivel === false ? '—' : formatarMoeda(l.total)}</td>
                          <td>
                            {l.disponivel === false ? '—' : prazoTexto(l.prazoEntregaDias)}
                            {dados.melhorPrazo === l.cotacaoId && (
                              <span className="compras-status compras-status-cotada"><FiClock /> Menor prazo</span>
                            )}
                          </td>
                          <td>
                            {[l.condicaoPagamento && `Pgto: ${l.condicaoPagamento}`, l.frete && `Frete: ${l.frete}`, l.validadeProposta && `Validade: ${l.validadeProposta}`]
                              .filter(Boolean)
                              .map((t) => <span key={t} className="valores-variacao">{t}</span>)}
                            {l.observacoesGerais && <span className="valores-variacao">{l.observacoesGerais}</span>}
                          </td>
                          <td>{l.observacao || ''}</td>
                          <td className="financeiro-acoes-cell">
                            {l.respostaId && (
                              <button type="button" className="btn-editar" onClick={() => verEmail(l.respostaId)} title="Ver o e-mail do fornecedor">
                                <FiMail />
                              </button>
                            )}
                            {!l.aprovada && (
                              <button type="button" className="btn-editar" onClick={() => abrirEdicao(l)} title="Corrigir / lançar à mão">
                                <FiEdit2 />
                              </button>
                            )}
                            {podeAprovar && l.precoUnitario != null && l.disponivel !== false && (
                              <button type="button" className="btn-submit" onClick={() => iniciarAprovacao(l)} disabled={salvando || Boolean(aprovando)} title="Aprovar a compra com este fornecedor">
                                <FiCheckCircle /> Aprovar
                              </button>
                            )}
                            {isAdmin && l.aprovada && l.pedidoStatus !== 'enviado' && (
                              <button type="button" className="btn-submit" onClick={() => enviarPedido(l)} disabled={salvando} title="Enviar o pedido de compra por e-mail ao fornecedor">
                                <FiSend /> Enviar pedido
                              </button>
                            )}
                            {l.aprovada && (
                              <button type="button" className="btn-sort" onClick={() => verPdfPedido(l.cotacaoId)} title="Ver o PDF do pedido de compra">
                                <FiFileText /> PDF
                              </button>
                            )}
                            {isAdmin && l.aprovada && (
                              <button type="button" className="btn-editar" onClick={() => desfazerAprovacao(l)} disabled={salvando} title="Desfazer a aprovação">
                                <FiRotateCcw /> Desfazer
                              </button>
                            )}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="compras-dica">
          Os valores são lidos pela IA a partir do e-mail do fornecedor. Confira antes de fechar a compra; o lápis corrige ou lança uma cotação recebida por telefone/WhatsApp.
        </p>

        {email && (
          <div className="compras-email-previa">
            <div><strong>De:</strong> {email.remetente} · {formatarData(email.recebidoEm)}</div>
            <div><strong>Assunto:</strong> {email.assunto}</div>
            {email.anexos && <div><strong>Anexos:</strong> {email.anexos}</div>}
            <pre>{email.corpo}</pre>
            <button type="button" className="btn-editar" onClick={() => setEmail(null)}><FiX /> Fechar e-mail</button>
          </div>
        )}

        <div className="compras-form-acoes compras-modal-acoes">
          <button type="button" className="btn-editar" onClick={onClose} disabled={salvando}>
            <FiX /> Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

export default ComparativoCotacaoModal;
