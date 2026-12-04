import React, { useEffect } from 'react';
import { FiMenu } from 'react-icons/fi';
import StatsBar from './StatsBar';
import Busca from './Busca';
import PedidoBoard from './PedidoBoard';
import ExecucoesAtivasPanel from './ExecucoesAtivasPanel';
import PainelFaturamento from './PainelFaturamento';
import PainelCompras from './PainelCompras';
import PainelMetaPcp from './PainelMetaPcp';

const DashboardPage = ({
  isAdmin,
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

      {/* Valores em R$ só pro admin; o PCP vê só o % da meta. Compras (sem R$) aparece pros dois. */}
      {isAdmin ? <PainelFaturamento /> : <PainelMetaPcp />}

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
