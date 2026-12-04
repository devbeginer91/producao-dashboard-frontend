import React, { useEffect } from 'react';
import { FiMenu } from 'react-icons/fi';
import StatsBar from './StatsBar';
import Busca from './Busca';
import PedidoBoard from './PedidoBoard';
import ExecucoesAtivasPanel from './ExecucoesAtivasPanel';
import PainelFaturamento from './PainelFaturamento';
import PainelCompras from './PainelCompras';

const DashboardPage = ({
  mensagem,
  isLoading,
  novos,
  andamento,
  concluidos,
  concluidosTotal,
  busca,
  setBusca,
  carregarPedidos,
  exportarPDF,
  columnRefs,
  pendingScrollTipo,
  scrollToColumn,
  setSidebarOpen,
  ...boardProps
}) => {
  useEffect(() => {
    if (pendingScrollTipo.current) {
      const tipo = pendingScrollTipo.current;
      pendingScrollTipo.current = null;
      requestAnimationFrame(() => scrollToColumn(tipo));
    }
  }, [pendingScrollTipo, scrollToColumn]);

  return (
    <>
      <header className="topbar">
        <button className="btn-menu" onClick={() => setSidebarOpen(true)} aria-label="Abrir menu">
          <FiMenu />
        </button>
        <h1>Controle de Produção</h1>
      </header>

      {mensagem && <p className={mensagem.includes('Erro') ? 'erro' : 'sucesso'}>{mensagem}</p>}
      {isLoading && <p className="loading">Carregando pedidos...</p>}

      <PainelFaturamento />

      <StatsBar novos={novos} andamento={andamento} concluidosTotal={concluidosTotal} />

      <PainelCompras />

      <ExecucoesAtivasPanel />

      <Busca
        busca={busca}
        setBusca={setBusca}
        carregarPedidos={carregarPedidos}
        todosPedidos={[...andamento, ...novos, ...concluidos]}
        exportarPDF={exportarPDF}
      />

      <div className="board-compacto">
        <PedidoBoard
          novos={novos}
          andamento={andamento}
          busca={busca}
          columnRefs={columnRefs}
          {...boardProps}
        />
      </div>
    </>
  );
};

export default DashboardPage;
