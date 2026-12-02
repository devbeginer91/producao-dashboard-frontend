import React from 'react';

export const formatarCnpj = (valor) => {
  const d = String(valor || '').replace(/\D/g, '');
  if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  return valor || '';
};

export const formatarMoeda = (valor) =>
  valor == null ? '—' : Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 4 });

export const formatarData = (data) => {
  if (!data) return '—';
  const d = new Date(String(data).includes(' ') ? String(data).replace(' ', 'T') : `${data}T00:00:00`);
  return isNaN(d) ? '—' : d.toLocaleDateString('pt-BR');
};

export const mensagemErro = (prefixo, error) => `${prefixo}: ${error.response?.data?.message || error.message}`;

// Campos de formulário a partir de uma lista de definições — usado nos cadastros de itens e
// fornecedores. Cada campo: { nome, label, tipo?, obrigatorio?, placeholder?, largo?, opcoes?, dica? }.
// `opcoes` vira sugestões (datalist): a pessoa escolhe uma ou digita outra.
export const CamposFormulario = ({ campos, valores, onChange }) => (
  <>
    {campos.map((c) => (
      <div key={c.nome} className={c.largo ? 'compras-campo-largo' : undefined}>
        <label htmlFor={`campo-${c.nome}`}>
          {c.label}
          {c.obrigatorio && ' *'}
        </label>
        {c.tipo === 'textarea' ? (
          <textarea
            id={`campo-${c.nome}`}
            rows={2}
            value={valores[c.nome] ?? ''}
            placeholder={c.placeholder}
            onChange={(e) => onChange({ ...valores, [c.nome]: e.target.value })}
          />
        ) : (
          <input
            id={`campo-${c.nome}`}
            list={c.opcoes ? `opcoes-${c.nome}` : undefined}
            min={c.tipo === 'number' ? 0 : undefined}
            type={c.tipo || 'text'}
            value={valores[c.nome] ?? ''}
            placeholder={c.placeholder}
            required={c.obrigatorio}
            maxLength={c.maxLength}
            onChange={(e) => onChange({ ...valores, [c.nome]: e.target.value })}
          />
        )}
        {c.opcoes && (
          <datalist id={`opcoes-${c.nome}`}>
            {c.opcoes.map((o) => <option key={o} value={o} />)}
          </datalist>
        )}
        {c.dica && <small className="compras-dica">{c.dica}</small>}
      </div>
    ))}
  </>
);

export const BadgeInativo = ({ ativo }) => (ativo === false ? <span className="compras-badge-inativo">Inativo</span> : null);
