import React, { useEffect, useState } from 'react';
import { FiMenu, FiPlus, FiSave, FiX, FiEdit2, FiTruck, FiTrash2 } from 'react-icons/fi';
import api from '../../api';
import CampoBusca, { correspondeBusca } from '../CampoBusca';
import { CamposFormulario, BadgeInativo, formatarCnpj, mensagemErro } from './comprasUtils';

const CAMPOS = [
  { nome: 'razaoSocial', label: 'Razão social', obrigatorio: true, largo: true },
  { nome: 'nomeFantasia', label: 'Nome fantasia' },
  { nome: 'cnpj', label: 'CNPJ', placeholder: '00.000.000/0000-00', dica: 'Chave do fornecedor: a importação de XML reconhece por ele.' },
  { nome: 'contato', label: 'Contato (nome da pessoa)' },
  { nome: 'email', label: 'E-mail(s) para cotação', placeholder: 'compras@fornecedor.com.br, vendas@fornecedor.com.br', dica: 'Mais de um contato? Separe os e-mails com vírgula — a cotação e o pedido vão pra todos.' },
  { nome: 'telefone', label: 'Telefone / WhatsApp' },
  { nome: 'cidade', label: 'Cidade' },
  { nome: 'uf', label: 'UF', maxLength: 2 },
  { nome: 'condicaoPagamento', label: 'Condição de pagamento usual', placeholder: 'Ex.: 28 dias, 30/60/90', opcoes: ['À vista', '28 dias', '30 dias', '30/60', '30/60/90'] },
  { nome: 'prazoMedioEntrega', label: 'Prazo médio de entrega (dias)', tipo: 'number' },
  { nome: 'transportadora', label: 'Empresa de frete (transportadora)', placeholder: 'Nome da transportadora', dica: 'Vai no pedido de compra enviado ao fornecedor.' },
  { nome: 'observacoes', label: 'Observações', tipo: 'textarea', largo: true },
];

const VAZIO = {
  razaoSocial: '', nomeFantasia: '', cnpj: '', contato: '', email: '', telefone: '', cidade: '', uf: '',
  condicaoPagamento: '', prazoMedioEntrega: '', transportadora: '', observacoes: '', ativo: true,
};

const ComprasFornecedoresPage = ({ setSidebarOpen }) => {
  const [fornecedores, setFornecedores] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [mensagem, setMensagem] = useState('');
  const [busca, setBusca] = useState('');
  const [mostrarInativos, setMostrarInativos] = useState(false);
  // null = formulário fechado; { id: null } = novo; { id: N } = editando.
  const [form, setForm] = useState(null);
  const [salvando, setSalvando] = useState(false);

  const carregar = () => {
    setCarregando(true);
    api.get('/compras/fornecedores')
      .then((r) => setFornecedores(r.data))
      .catch((e) => setMensagem(mensagemErro('Erro ao carregar fornecedores', e)))
      .finally(() => setCarregando(false));
  };

  useEffect(carregar, []);

  const salvar = async (e) => {
    e.preventDefault();
    setSalvando(true);
    setMensagem('');
    try {
      if (form.id) {
        await api.put(`/compras/fornecedores/${form.id}`, form);
        setMensagem('Fornecedor atualizado.');
      } else {
        await api.post('/compras/fornecedores', form);
        setMensagem('Fornecedor cadastrado.');
      }
      setForm(null);
      carregar();
    } catch (error) {
      setMensagem(mensagemErro('Erro ao salvar fornecedor', error));
    } finally {
      setSalvando(false);
    }
  };

  const excluir = async (f) => {
    const nome = f.nomeFantasia || f.razaoSocial;
    if (!window.confirm(`Excluir o fornecedor ${nome}? Isso não pode ser desfeito.${f.qtdItens ? ` Ele sai também dos ${f.qtdItens} item(ns) em que está vinculado.` : ''}`)) return;
    setMensagem('');
    try {
      await api.delete(`/compras/fornecedores/${f.id}`);
      if (form?.id === f.id) setForm(null);
      setMensagem(`Fornecedor ${nome} excluído.`);
      carregar();
    } catch (error) {
      setMensagem(mensagemErro('Erro ao excluir fornecedor', error));
    }
  };

  const visiveis = fornecedores.filter(
    (f) =>
      (mostrarInativos || f.ativo) &&
      correspondeBusca(busca, [f.razaoSocial, f.nomeFantasia, f.cnpj, formatarCnpj(f.cnpj), f.email, f.contato, f.cidade, f.uf, f.telefone, f.condicaoPagamento, f.transportadora])
  );
  const qtdInativos = fornecedores.filter((f) => !f.ativo).length;

  return (
    <>
      <header className="topbar">
        <button className="btn-menu" onClick={() => setSidebarOpen(true)} aria-label="Abrir menu">
          <FiMenu />
        </button>
        <h1><FiTruck /> Fornecedores</h1>
        {!form && (
          <button className="btn-adicionar-pedido" onClick={() => setForm({ ...VAZIO, id: null })}>
            <FiPlus /> Novo fornecedor
          </button>
        )}
      </header>

      {mensagem && <p className={mensagem.startsWith('Erro') ? 'erro' : 'sucesso'}>{mensagem}</p>}

      {form && (
        <form className="chicote-dados-form compras-form" onSubmit={salvar}>
          <h2 className="compras-form-titulo">{form.id ? 'Editar fornecedor' : 'Novo fornecedor'}</h2>
          <CamposFormulario campos={CAMPOS} valores={form} onChange={setForm} />
          {form.id && (
            <div className="compras-campo-check">
              <label>
                <input type="checkbox" checked={form.ativo} onChange={(e) => setForm({ ...form, ativo: e.target.checked })} />{' '}
                Ativo (fornecedor inativo não recebe cotações)
              </label>
            </div>
          )}
          <div className="compras-form-acoes">
            <button type="submit" className="btn-submit" disabled={salvando}><FiSave /> {salvando ? 'Salvando...' : 'Salvar'}</button>
            <button type="button" className="btn-editar" onClick={() => setForm(null)}><FiX /> Cancelar</button>
          </div>
        </form>
      )}

      <CampoBusca valor={busca} onChange={setBusca} placeholder="Buscar por nome, CNPJ, e-mail, cidade..." />
      {qtdInativos > 0 && (
        <label className="compras-filtro-inativos">
          <input type="checkbox" checked={mostrarInativos} onChange={(e) => setMostrarInativos(e.target.checked)} /> Mostrar inativos ({qtdInativos})
        </label>
      )}

      {carregando ? (
        <p className="loading">Carregando fornecedores...</p>
      ) : visiveis.length === 0 ? (
        <p className="pedido-grid-empty">
          {fornecedores.length === 0 ? 'Nenhum fornecedor cadastrado ainda.' : 'Nenhum fornecedor encontrado.'}
        </p>
      ) : (
        <table className="tabela-itens">
          <thead>
            <tr>
              <th>Fornecedor</th>
              <th>CNPJ</th>
              <th>E-mail</th>
              <th>Contato</th>
              <th>Cidade / UF</th>
              <th>Pagamento / Prazo</th>
              <th>Itens</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((f) => (
              <tr key={f.id} className={f.ativo ? '' : 'compras-linha-inativa'}>
                <td>
                  <strong>{f.nomeFantasia || f.razaoSocial}</strong> <BadgeInativo ativo={f.ativo} />
                  {f.nomeFantasia && <span className="valores-variacao">{f.razaoSocial}</span>}
                </td>
                <td>{formatarCnpj(f.cnpj) || '—'}</td>
                <td>{f.email || <span className="financeiro-sem-entrega">sem e-mail</span>}</td>
                <td>
                  {f.contato || '—'}
                  {f.telefone && <span className="valores-variacao">{f.telefone}</span>}
                </td>
                <td>{[f.cidade, f.uf].filter(Boolean).join(' / ') || '—'}</td>
                <td>
                  {f.condicaoPagamento || '—'}
                  {f.prazoMedioEntrega != null && <span className="valores-variacao">{f.prazoMedioEntrega} dias de entrega</span>}
                  {f.transportadora && <span className="valores-variacao">Frete: {f.transportadora}</span>}
                </td>
                <td>{f.qtdItens}</td>
                <td>
                  <button type="button" className="btn-editar" onClick={() => { setForm({ ...VAZIO, ...f, prazoMedioEntrega: f.prazoMedioEntrega ?? '' }); window.scrollTo(0, 0); }} title="Editar">
                    <FiEdit2 />
                  </button>
                  <button type="button" className="btn-excluir" onClick={() => excluir(f)} title="Excluir fornecedor">
                    <FiTrash2 />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
};

export default ComprasFornecedoresPage;
