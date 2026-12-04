import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiShoppingCart, FiPlus, FiMail, FiBell } from 'react-icons/fi';
import api from '../api';
import { STATUS_SOLICITACAO } from './compras/ComprasSolicitacoesPage';
import { formatarData } from './compras/comprasUtils';
import './PainelInicio.css';

// Última resposta que o admin já viu no painel — as mais novas ganham o selo "Nova".
const CHAVE_VISTA = 'inicioComprasUltimaRespostaVista';
const formatarQtd = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 4 });
const dataHoraCurta = (t) => {
  const m = String(t || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  return m ? `${m[3]}/${m[2]} ${m[4]}:${m[5]}` : '';
};

const PainelCompras = () => {
  const navigate = useNavigate();
  const [solicitacoes, setSolicitacoes] = useState(null);
  const [respostas, setRespostas] = useState([]);
  const [ultimaVista] = useState(() => Number(localStorage.getItem(CHAVE_VISTA)) || 0);

  useEffect(() => {
    api.get('/compras/solicitacoes').then((r) => setSolicitacoes(r.data)).catch(() => setSolicitacoes([]));
    api.get('/compras/respostas')
      .then((r) => {
        const lidas = r.data.filter((x) => x.status === 'processada');
        setRespostas(lidas);
        if (lidas.length) localStorage.setItem(CHAVE_VISTA, String(Math.max(...lidas.map((x) => Number(x.id)))));
      })
      .catch(() => setRespostas([]));
  }, []);

  const contar = (status) => (solicitacoes || []).filter((s) => s.status === status).length;
  const resumo = [
    { status: 'aguardando_cotacao', rotulo: 'Aguardando cotação' },
    { status: 'em_cotacao', rotulo: 'Em cotação' },
    { status: 'cotada', rotulo: 'Cotadas (aprovar)' },
    { status: 'comprada', rotulo: 'Aguardando recebimento', area: 'comprada' },
  ];
  const ultimas = [...(solicitacoes || [])].sort((a, b) => b.id - a.id).slice(0, 5);
  const novas = respostas.filter((r) => Number(r.id) > ultimaVista).length;

  return (
    <section className="inicio-card inicio-compras">
      <div className="inicio-card-cabecalho">
        <h3><FiShoppingCart /> Compras</h3>
        <button type="button" className="btn-adicionar-pedido inicio-btn-nova" onClick={() => navigate('/compras/solicitacoes?nova=1')}>
          <FiPlus /> Nova solicitação de cotação
        </button>
      </div>

      <div className="inicio-compras-resumo">
        {resumo.map((r) => (
          <button key={r.status} type="button" className="inicio-compras-contador" onClick={() => navigate(r.area ? `/compras/solicitacoes?area=${r.area}` : '/compras/solicitacoes')}>
            <strong>{solicitacoes ? contar(r.status) : '…'}</strong>
            <span>{r.rotulo}</span>
          </button>
        ))}
      </div>

      <div className="inicio-compras-colunas">
        <div>
          <h4>
            <FiBell /> Respostas de cotação
            {novas > 0 && <span className="inicio-selo-nova">{novas} nova(s)</span>}
          </h4>
          {respostas.length === 0 ? (
            <p className="inicio-vazio">Nenhuma resposta lida ainda.</p>
          ) : (
            <ul className="inicio-lista">
              {respostas.slice(0, 5).map((r) => (
                <li key={r.id} className={Number(r.id) > ultimaVista ? 'inicio-item-novo' : ''}>
                  <FiMail />
                  <div>
                    <strong>{r.codigo}</strong> · {r.remetente}
                    <small>{dataHoraCurta(r.recebidoEm)}</small>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h4>Últimas solicitações</h4>
          {ultimas.length === 0 ? (
            <p className="inicio-vazio">{solicitacoes ? 'Nenhuma solicitação ainda.' : 'Carregando...'}</p>
          ) : (
            <ul className="inicio-lista">
              {ultimas.map((s) => {
                const st = STATUS_SOLICITACAO[s.status] || { rotulo: s.status, classe: '' };
                return (
                  <li key={s.id} onClick={() => navigate('/compras/solicitacoes')} className="inicio-item-clicavel">
                    <div>
                      <strong>#{s.id} {s.itemDescricao}</strong> · {formatarQtd(s.quantidade)} {s.unidade || ''}
                      <small>até {formatarData(s.dataNecessidade)}{s.fornecedorAprovado ? ` · ${s.fornecedorAprovado}` : ''}</small>
                    </div>
                    <span className={`compras-status ${st.classe}`}>{st.rotulo}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
};

export default PainelCompras;
