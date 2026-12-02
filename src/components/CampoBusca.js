import React from 'react';
import { FiSearch, FiX } from 'react-icons/fi';

// Campo de busca simples (só o input), no mesmo visual do componente Busca das listas de pedidos.
const CampoBusca = ({ valor, onChange, placeholder }) => (
  <div className="busca">
    <div className="busca-container">
      <div className="busca-input-wrapper">
        <FiSearch className="busca-icon" />
        <input
          type="search"
          value={valor}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
        />
        {valor && (
          <button type="button" className="campo-busca-limpar" onClick={() => onChange('')} aria-label="Limpar busca">
            <FiX />
          </button>
        )}
      </div>
    </div>
  </div>
);

// Normaliza pra comparar sem acento e sem diferença de maiúscula/minúscula.
export const normalizarBusca = (texto) =>
  String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

// true se TODAS as palavras do termo aparecem em algum dos campos (ex.: "refrimate 2113").
export const correspondeBusca = (termo, campos) => {
  const palavras = normalizarBusca(termo).split(/\s+/).filter(Boolean);
  if (palavras.length === 0) return true;
  const texto = campos.map(normalizarBusca).join(' | ');
  return palavras.every((p) => texto.includes(p));
};

export default CampoBusca;
