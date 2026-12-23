import type { ReactNode } from 'react';

import { chipsDoMural, MURAL_SEM_FILTRO, type opcoesDoTipoDoMural, semOFiltroDoMural, type ChaveDoFiltroDoMural, type FiltroDoMural } from '../dominio/comunidade';
import { BarraDeFiltros, GrupoDoPainel } from '../ui/BarraDeFiltros';
import { CaixaSelecao } from '../ui/CaixaSelecao';
import { Escolha } from '../ui/Escolha';

/**
 * Busca de uma linha (sempre à vista) e o botão "Filtros" com o painel "Filtros do mural" (`docs/planos/filtros-laterais.md`):
 * tipo de publicação e, só para quem modera, "Só denunciadas"; os dois combinam. A tela atrasa a busca (`useAtrasado`)
 * antes de pedir à API; o filtro vale no "Aplicar filtros" e cada etiqueta tirada vale na hora. `opcoesDoTipo` são os tipos
 * da lista à vista (no aluno, os da aba, com o filtro já valendo nela, `filtroNaAba`; na equipe, tudo menos o aviso).
 */
export function BarraDoMural({ opcoesDoTipo, filtro, aoFiltrar, busca, aoBuscar, comDenunciados, depois }: {
  opcoesDoTipo: ReturnType<typeof opcoesDoTipoDoMural>;
  filtro: FiltroDoMural;
  aoFiltrar: (f: FiltroDoMural) => void;
  busca: string;
  aoBuscar: (b: string) => void;
  comDenunciados: boolean;
  /** Na mesma linha, logo depois do "Filtros" (o "Nova publicação" do aluno na web); as etiquetas ficam embaixo da linha toda. */
  depois?: ReactNode;
}) {
  return (
    <BarraDeFiltros busca={{ valor: busca, aoMudar: aoBuscar, rotulo: 'Buscar na comunidade', placeholder: 'Palavra da publicação', inputMode: 'search' }}
      valor={filtro} aoAplicar={aoFiltrar} limpo={MURAL_SEM_FILTRO} chips={chipsDoMural(filtro)}
      aoTirar={(chave) => aoFiltrar(semOFiltroDoMural(filtro, chave as ChaveDoFiltroDoMural))}
      painelLateral={{ titulo: 'Filtros do mural' }} depois={depois}
      seletores={(atuais, mudar) => <>
        <GrupoDoPainel titulo="Identificação" primeiro>
          <Escolha rotulo="Tipo de publicação" chips valor={atuais.tipo} aoMudar={(tipo) => mudar({ ...atuais, tipo })} opcoes={opcoesDoTipo} />
        </GrupoDoPainel>
        {comDenunciados ? (
          <GrupoDoPainel titulo="Situação">
            <CaixaSelecao rotulo="Só denunciadas" ajuda="Publicações com alguma denúncia."
              marcado={atuais.denunciados} aoMudar={(denunciados) => mudar({ ...atuais, denunciados })} />
          </GrupoDoPainel>
        ) : null}
      </>} />
  );
}
