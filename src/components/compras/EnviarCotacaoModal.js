import React, { useEffect, useState } from 'react';
import { FiSend, FiX, FiCheckCircle, FiAlertTriangle, FiEye, FiEyeOff } from 'react-icons/fi';
import api from '../../api';
import { formatarData, mensagemErro } from './comprasUtils';

const formatarQtd = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 4 });

// Revisão antes de mandar a cotação de UMA OU VÁRIAS solicitações: o app agrupa por fornecedor
// e mostra, pra cada um, quais itens vão no e-mail dele (um e-mail só por fornecedor).
const EnviarCotacaoModal = ({ solicitacoes, onClose, onEnviado }) => {
  const ids = solicitacoes.map((s) => s.id);
  const [dados, setDados] = useState(null);
  const [selecionados, setSelecionados] = useState(new Set());
  const [previaAberta, setPreviaAberta] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState('');
  const [resultado, setResultado] = useState(null);

  const carregar = () =>
    api.post('/compras/cotacoes/previa', { solicitacaoIds: ids })
      .then((r) => {
        setDados(r.data);
        setSelecionados(new Set(r.data.fornecedores.filter((f) => f.podeEnviar).map((f) => f.id)));
      })
      .catch((e) => setMensagem(mensagemErro('Erro ao carregar a cotação', e)))
      .finally(() => setCarregando(false));

  useEffect(() => {
    carregar();
    // eslint-disable-next-line
  }, [ids.join(',')]);

  const alternar = (id) =>
    setSelecionados((prev) => {
      const novo = new Set(prev);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });

  const enviar = async () => {
    setEnviando(true);
    setMensagem('');
    try {
      const { data } = await api.post('/compras/cotacoes/enviar', { solicitacaoIds: ids, fornecedorIds: Array.from(selecionados) });
      setResultado(data);
      onEnviado();
      carregar();
    } catch (error) {
      setMensagem(mensagemErro('Erro ao enviar', error));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={enviando ? undefined : onClose}>
      <div className="modal-content compras-cotacao-modal" onClick={(e) => e.stopPropagation()}>
        <h2><FiSend /> Enviar cotação — {solicitacoes.length === 1 ? `#${solicitacoes[0].id}` : `${solicitacoes.length} solicitações`}</h2>
        <ul className="compras-itens-lote">
          {solicitacoes.map((s) => (
            <li key={s.id}>
              <strong>{s.itemDescricao}</strong> · {formatarQtd(s.quantidade)} {s.unidade} · até {formatarData(s.dataNecessidade)}
            </li>
          ))}
        </ul>

        {mensagem && <p className="erro">{mensagem}</p>}
        {carregando && <p className="loading">Carregando...</p>}

        {resultado && (
          <div className="import-review compras-resultado">
            {resultado.resultado.map((r) => (
              <div key={r.codigo} className={`compras-resultado-linha compras-resultado-${r.status === 'enviada' ? 'importada' : 'erro'}`}>
                {r.status === 'enviada' ? <FiCheckCircle /> : <FiAlertTriangle />}{' '}
                <span>
                  <strong>{r.nome}</strong> ({r.email}): {r.status === 'enviada'
                    ? `enviada — ${r.codigo}, ${r.itens.length} item(ns)`
                    : `falhou — ${r.erro}`}
                </span>
              </div>
            ))}
          </div>
        )}

        {dados && (
          <>
            {dados.semFornecedor.length > 0 && (
              <p className="compras-aviso-inline">
                <FiAlertTriangle /> Sem fornecedor ativo com e-mail: {dados.semFornecedor.map((s) => s.descricao).join(', ')}.
                Vincule um fornecedor em Compras &gt; Itens.
              </p>
            )}

            <h3 className="compras-modal-subtitulo">Cada fornecedor recebe um e-mail só, com os itens dele</h3>
            {dados.fornecedores.length === 0 ? (
              <p className="pedido-grid-empty">Nenhum desses itens tem fornecedor vinculado.</p>
            ) : (
              <ul className="compras-lista-fornecedores">
                {dados.fornecedores.map((f) => (
                  <li key={f.id} className={`compras-card-fornecedor ${f.podeEnviar ? '' : 'compras-linha-inativa'}`}>
                    <label>
                      <input
                        type="checkbox"
                        checked={selecionados.has(f.id)}
                        disabled={!f.podeEnviar || enviando}
                        onChange={() => alternar(f.id)}
                      />{' '}
                      <strong>{f.nome}</strong> <span className="valores-variacao">{f.email || 'sem e-mail'}</span>
                    </label>
                    {f.itens.length > 0 && (
                      <span className="compras-dica">
                        Vai receber: {f.itens.map((i) => `${i.descricao} (${formatarQtd(i.quantidade)} ${i.unidade || ''})`).join(' · ')}
                      </span>
                    )}
                    {f.jaRecebidos.length > 0 && (
                      <span className="compras-dica">
                        Já recebeu: {f.jaRecebidos.map((i) => `${i.descricao} (${i.codigo}, ${formatarData(i.enviadoEm)})`).join(' · ')}
                      </span>
                    )}
                    {f.motivo && f.motivo !== 'Já recebeu todos esses itens' && <span className="compras-dica">{f.motivo}</span>}
                    {f.previa && (
                      <>
                        <button
                          type="button"
                          className="btn-codigo-desenho compras-ver-email"
                          onClick={() => setPreviaAberta(previaAberta === f.id ? null : f.id)}
                        >
                          {previaAberta === f.id ? <><FiEyeOff /> Esconder e-mail</> : <><FiEye /> Ver e-mail</>}
                        </button>
                        {previaAberta === f.id && (
                          <div className="compras-email-previa">
                            <div><strong>Assunto:</strong> {f.previa.assunto}</div>
                            <pre>{f.previa.corpo}</pre>
                            <small className="compras-dica">O "COT-XXXXXX" vira o código real na hora do envio.</small>
                          </div>
                        )}
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="compras-dica">Remetente: {dados.remetente || '(não configurado)'}. As respostas voltam pra essa mesma caixa.</p>
          </>
        )}

        <div className="compras-form-acoes compras-modal-acoes">
          <button type="button" className="btn-submit" onClick={enviar} disabled={enviando || selecionados.size === 0}>
            <FiSend /> {enviando ? 'Enviando...' : `Enviar ${selecionados.size} e-mail(s)`}
          </button>
          <button type="button" className="btn-editar" onClick={onClose} disabled={enviando}>
            <FiX /> Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

export default EnviarCotacaoModal;
