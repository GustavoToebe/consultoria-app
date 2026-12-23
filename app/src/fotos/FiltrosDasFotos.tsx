import { View } from 'react-native';

import type { FotoDaLinha } from '../api/tipos';
import {
  DATAS_DO_FILTRO, erroDoPeso, faixaDePeso, filtrarFotos, periodoDoFiltro, posicoesDoFiltro, textoDaContagem,
  type DataDoFiltro, type FiltroDeFotos, type FotosFiltradas, type PosicaoDoFiltro,
} from '../dominio/blocosDeFotos';
import type { Periodo as DeAte } from '../dominio/filtrosComuns';
import { dataParaTela, hojeIso } from '../dominio/formatos';
import type { Periodo } from '../dominio/periodoDaEvolucao';
import { pesoComCasas } from '../dominio/variacaoDoPeso';
import { CamposDePeriodo } from '../treinador/SeletoresDeFiltro';
import { BarraDeFiltros, GrupoDoPainel, useProblemaNoPainel, type ChipDaBarra } from '../ui/BarraDeFiltros';
import { CamposEmLinha } from '../ui/CamposEmLinha';
import { CampoNumerico } from '../ui/Campos';
import { ChipsDeUmaOpcao } from '../ui/ChipsDeFiltro';
import { Texto } from '../ui/Texto';

export interface EscolhaDosFiltros {
  data: DataDoFiltro;
  /** Só com `PERSONALIZADO`. */
  deAte: DeAte;
  pesoDe: number | null;
  pesoAte: number | null;
  posicao: PosicaoDoFiltro | 'TODAS';
}

export const SEM_FILTRO: EscolhaDosFiltros = { data: 'TUDO', deAte: { de: null, ate: null }, pesoDe: null, pesoAte: null, posicao: 'TODAS' };

export function regraDaEscolha(e: EscolhaDosFiltros, hoje: string = hojeIso()): FiltroDeFotos {
  const periodo: Periodo = e.data === 'PERSONALIZADO' ? { de: e.deAte.de, ate: e.deAte.ate ?? hoje } : periodoDoFiltro(e.data, hoje);
  return { periodo, pesoDe: e.pesoDe, pesoAte: e.pesoAte, posicao: e.posicao === 'TODAS' ? null : e.posicao };
}

/** O período do topo da aba dentro do filtro das fotos; peso e posição ficam. "Tudo" tira a data. */
export const filtroDoPeriodo = (e: EscolhaDosFiltros, p: Periodo): EscolhaDosFiltros =>
  (p.de === null ? { ...e, ...SEM.data } : { ...e, data: 'PERSONALIZADO', deAte: { de: p.de, ate: p.ate } });

/** "Últimos 3 meses", "01/01/2026 a 30/06/2026". */
function textoDaData(e: EscolhaDosFiltros): string {
  if (e.data !== 'PERSONALIZADO') return e.data === '1A' ? 'Último ano' : `Últimos ${DATAS_DO_FILTRO.find((d) => d.valor === e.data)?.rotulo}`;
  const { de, ate } = e.deAte;
  return de && ate ? `${dataParaTela(de)} a ${dataParaTela(ate)}` : de ? `Desde ${dataParaTela(de)}` : ate ? `Até ${dataParaTela(ate)}` : 'Qualquer data';
}

const kg = (n: number) => `${pesoComCasas(n)} kg`;

/** Um chip por filtro. O da data entra no lugar do "Desde o primeiro registro" do título do cartão (nunca os dois). */
function chipsDe(e: EscolhaDosFiltros, posicoes: ReturnType<typeof posicoesDoFiltro>): ChipDaBarra[] {
  const { pesoDe, pesoAte } = e;
  const peso = pesoDe !== null && pesoAte !== null ? `${kg(pesoDe)} a ${kg(pesoAte)}` : pesoDe !== null ? `a partir de ${kg(pesoDe)}` : pesoAte !== null ? `até ${kg(pesoAte)}` : null;
  return [
    ...(e.data !== 'TUDO' ? [{ chave: 'data', texto: textoDaData(e) }] : []),
    ...(peso ? [{ chave: 'peso', texto: `Peso: ${peso}` }] : []),
    ...(e.posicao !== 'TODAS' ? [{ chave: 'posicao', texto: `Posição: ${posicoes.find((p) => p.valor === e.posicao)?.rotulo ?? ''}` }] : []),
  ];
}

const SEM: Record<string, Partial<EscolhaDosFiltros>> = {
  data: { data: 'TUDO', deAte: SEM_FILTRO.deAte }, peso: { pesoDe: null, pesoAte: null }, posicao: { posicao: 'TODAS' },
};

/** Data, peso e posição das fotos numa linha: o botão "Filtros", as etiquetas com "Limpar" e a contagem. */
export function FiltrosDasFotos({ fotos, pesos, valor, aoMudar, filtradas }: {
  fotos: readonly FotoDaLinha[];
  pesos: readonly (number | null)[];
  valor: EscolhaDosFiltros;
  aoMudar: (e: EscolhaDosFiltros) => void;
  filtradas: FotosFiltradas;
}) {
  const posicoes = posicoesDoFiltro(fotos);
  const faixa = faixaDePeso(pesos);
  return (
    <BarraDeFiltros<EscolhaDosFiltros> valor={valor} aoAplicar={aoMudar} limpo={SEM_FILTRO} chips={chipsDe(valor, posicoes)}
      aoTirar={(chave) => aoMudar({ ...valor, ...SEM[chave] })} painelLateral={{ titulo: 'Filtros das fotos' }} arranjo="linhaUnica"
      resultado={{ itens: { um: 'foto', varios: 'fotos' }, contar: (r) => filtrarFotos(fotos, regraDaEscolha(r)).fotos.length }}
      fim={<Texto variante="pequeno" numerico aria-live="polite">{textoDaContagem(filtradas)}</Texto>}
      seletores={(e, mudar) => <>
        <GrupoDoPainel titulo="Datas" primeiro>
          <ChipsDeUmaOpcao<DataDoFiltro> rotulo="Data" opcoes={DATAS_DO_FILTRO} valor={e.data} aoMudar={(data) => mudar({ ...e, data })} />
          {e.data === 'PERSONALIZADO' ? <CamposDePeriodo rotulo="Entre as datas" regra="REGISTRO" valor={e.deAte} aoMudar={(deAte) => mudar({ ...e, deAte })} /> : null}
        </GrupoDoPainel>
        <GrupoDoPainel titulo="Peso">
          {faixa ? <PesoDeAte valor={e} faixa={faixa} aoMudar={(p) => mudar({ ...e, ...p })} />
            : <Texto variante="suave">Este aluno ainda não tem peso registrado.</Texto>}
        </GrupoDoPainel>
        <GrupoDoPainel titulo="Posição">
          <ChipsDeUmaOpcao<PosicaoDoFiltro | 'TODAS'> rotulo="Posição" opcoes={[{ valor: 'TODAS', rotulo: 'Todas' }, ...posicoes]} valor={e.posicao}
            aoMudar={(posicao) => mudar({ ...e, posicao })} />
        </GrupoDoPainel>
      </>} />
  );
}

function PesoDeAte({ valor: { pesoDe, pesoAte }, faixa, aoMudar }: {
  valor: EscolhaDosFiltros; faixa: { menor: number; maior: number }; aoMudar: (p: { pesoDe?: number | null; pesoAte?: number | null }) => void;
}) {
  const erroDe = erroDoPeso(pesoDe);
  const erroAte = erroDoPeso(pesoAte) ?? (pesoDe !== null && pesoAte !== null && pesoAte < pesoDe ? 'O maior peso vem antes do menor.' : undefined);
  const { mostrar } = useProblemaNoPainel((erroDe ? 1 : 0) + (erroAte ? 1 : 0));
  return (
    <View role="group" aria-label="Peso">
      <CamposEmLinha>
        <CampoNumerico rotulo="Peso de" sufixo="kg" valor={pesoDe} aoMudar={(n) => aoMudar({ pesoDe: n })} ajuda={`Menor peso: ${kg(faixa.menor)}`} erro={mostrar ? erroDe : undefined} />
        <CampoNumerico rotulo="Peso até" sufixo="kg" valor={pesoAte} aoMudar={(n) => aoMudar({ pesoAte: n })} ajuda={`Maior peso: ${kg(faixa.maior)}`} erro={mostrar ? erroAte : undefined} />
      </CamposEmLinha>
    </View>
  );
}
