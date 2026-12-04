import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiMenu, FiPlus, FiSave, FiX, FiBox } from 'react-icons/fi';
import api from '../../api';
import CampoBusca, { correspondeBusca } from '../CampoBusca';
import { CamposFormulario, BadgeInativo, mensagemErro, formatarMoeda, formatarData } from './comprasUtils';

export const CAMPOS_ITEM = [
  { nome: 'codigo', label: 'Código interno (DCA)', placeholder: 'se tiver' },
  { nome: 'descricao', label: 'Descrição', obrigatorio: true, largo: true, placeholder: 'Ex.: terminal fêmea 6,3 para cabo 2,5 mm²' },
  { nome: 'especificacao', label: 'Especificação técnica', tipo: 'textarea', largo: true, placeholder: 'Bitola, cor, material, norma...' },
  { nome: 'unidade', label: 'Unidade', opcoes: ['Peça', 'Metro', 'Kg', 'Rolo', 'Milheiro'] },
  { nome: 'categoria', label: 'Categoria', opcoes: ['Terminal', 'Conector', 'Cabo', 'Outros'] },
  { nome: 'ncm', label: 'NCM', placeholder: '0000.00.00', dica: 'Vem na nota fiscal. Ajuda a achar itens parecidos.' },
];

export const ITEM_VAZIO = { codigo: '', descricao: '', especificacao: '', unidade: '', categoria: '', ncm: '', ativo: true };

const ComprasItensPage = ({ setSidebarOpen }) => {
  const navigate = useNavigate();
  const [itens, setItens] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [mensagem, setMensagem] = useState('');
  const [busca, setBusca] = useState('');
  const [mostrarInativos, setMostrarInativos] = useState(false);
  const [novo, setNovo] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [fornecedores, setFornecedores] = useState([]);

  useEffect(() => {
    api.get('/compras/itens')
      .then((r) => setItens(r.data))
      .catch((e) => setMensagem(mensagemErro('Erro ao carregar itens', e)))
      .finally(() => setCarregando(false));
  }, []);

  const salvar = async (e) => {
    e.preventDefault();
    setSalvando(true);
    setMensagem('');
    try {
      const { fornecedorId, codigoNoFornecedor, ...dadosItem } = novo;
      const { data } = await api.post('/compras/itens', dadosItem);
      // Já vincula o fornecedor com o código dele, se informado. Se der erro (ex.: código já
      // usado em outro item desse fornecedor), o item fica criado e a pessoa corrige na tela dele.
      if (fornecedorId) {
        await api.post(`/compras/itens/${data.id}/fornecedores`, { fornecedorId: Number(fornecedorId), codigoNoFornecedor }).catch(() => {});
      }
      navigate(`/compras/itens/${data.id}`);
    } catch (error) {
      setMensagem(mensagemErro('Erro ao cadastrar item', error));
      setSalvando(false);
    }
  };

  const visiveis = itens.filter(
    (i) => (mostrarInativos || i.ativo) && correspondeBusca(busca, [i.descricao, i.codigo, i.especificacao, i.ncm, i.categoria, i.unidade, ...(i.fornecedores || []).flatMap((f) => [f.codigo, f.nome])])
  );
  const qtdInativos = itens.filter((i) => !i.ativo).length;

  return (
    <>
      <header className="topbar">
        <button className="btn-menu" onClick={() => setSidebarOpen(true)} aria-label="Abrir menu">
          <FiMenu />
        </button>
        <h1><FiBox /> Itens de Compra</h1>
        {!novo && (
          <button
            className="btn-adicionar-pedido"
            onClick={() => {
              setNovo({ ...ITEM_VAZIO, fornecedorId: '', codigoNoFornecedor: '' });
              api.get('/compras/fornecedores').then((r) => setFornecedores(r.data.filter((f) => f.ativo))).catch(() => setFornecedores([]));
            }}
          >
            <FiPlus /> Novo item
          </button>
        )}
      </header>

      {mensagem && <p className="erro">{mensagem}</p>}

      {novo && (
        <form className="chicote-dados-form compras-form" onSubmit={salvar}>
          <h2 className="compras-form-titulo">Novo item</h2>
          <CamposFormulario campos={CAMPOS_ITEM} valores={novo} onChange={setNovo} />
          <div>
            <label htmlFor="novo-fornecedor">Fornecedor</label>
            <select id="novo-fornecedor" value={novo.fornecedorId} onChange={(e) => setNovo({ ...novo, fornecedorId: e.target.value })}>
              <option value="">(vincular depois)</option>
              {fornecedores.map((f) => <option key={f.id} value={f.id}>{f.nomeFantasia || f.razaoSocial}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="novo-codigo-fornecedor">Cód/Ref no fornecedor</label>
            <input
              id="novo-codigo-fornecedor"
              value={novo.codigoNoFornecedor}
              onChange={(e) => setNovo({ ...novo, codigoNoFornecedor: e.target.value })}
              placeholder="código do produto na nota dele"
              disabled={!novo.fornecedorId}
            />
          </div>
          <div className="compras-form-acoes">
            <button type="submit" className="btn-submit" disabled={salvando}><FiSave /> {salvando ? 'Salvando...' : 'Salvar e vincular fornecedores'}</button>
            <button type="button" className="btn-editar" onClick={() => setNovo(null)}><FiX /> Cancelar</button>
          </div>
        </form>
      )}

      <CampoBusca valor={busca} onChange={setBusca} placeholder="Buscar por descrição, código/ref do fornecedor, NCM, categoria, fornecedor..." />
      {qtdInativos > 0 && (
        <label className="compras-filtro-inativos">
          <input type="checkbox" checked={mostrarInativos} onChange={(e) => setMostrarInativos(e.target.checked)} /> Mostrar inativos ({qtdInativos})
        </label>
      )}

      {carregando ? (
        <p className="loading">Carregando itens...</p>
      ) : visiveis.length === 0 ? (
        <p className="pedido-grid-empty">{itens.length === 0 ? 'Nenhum item cadastrado ainda.' : 'Nenhum item encontrado.'}</p>
      ) : (
        <table className="tabela-itens">
          <thead>
            <tr>
              <th>Cód DCA</th>
              <th>Cód/Ref fornecedor</th>
              <th>Descrição</th>
              <th>Último preço</th>
              <th>Unidade</th>
              <th>NCM</th>
              <th>Categoria</th>
              <th>Fornecedores</th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((i) => (
              <tr
                key={i.id}
                className={`compras-linha-clicavel ${i.ativo ? '' : 'compras-linha-inativa'}`}
                onClick={() => navigate(`/compras/itens/${i.id}`)}
                tabIndex={0}
                onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/compras/itens/${i.id}`); }}
              >
                <td>{i.codigo ? <strong>{i.codigo}</strong> : '—'}</td>
                <td>
                  {/* Código/referência do produto em cada fornecedor (passar o mouse mostra qual) */}
                  {(i.fornecedores || []).filter((f) => f.codigo).map((f) => (
                    <span key={`${f.nome}-${f.codigo}`} className="valores-variacao" title={f.nome}>{f.codigo}</span>
                  ))}
                  {!(i.fornecedores || []).some((f) => f.codigo) && '—'}
                </td>
                <td>
                  <strong>{i.descricao}</strong> <BadgeInativo ativo={i.ativo} />
                  {i.especificacao && <span className="valores-variacao">{i.especificacao}</span>}
                </td>
                <td>
                  {formatarMoeda(i.ultimoPreco)}
                  {i.dataUltimaCompra && <span className="valores-variacao">{formatarData(i.dataUltimaCompra)}</span>}
                </td>
                <td>{i.unidade || '—'}</td>
                <td>{i.ncm || '—'}</td>
                <td>{i.categoria || '—'}</td>
                <td>
                  {(i.fornecedores || []).length > 0
                    ? i.fornecedores.map((f) => <span key={`${f.nome}-${f.codigo}`} className="valores-variacao">{f.nome}</span>)
                    : <span className="financeiro-sem-entrega">nenhum</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
};

export default ComprasItensPage;
