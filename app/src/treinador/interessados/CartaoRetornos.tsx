import { useState } from 'react';
import { View } from 'react-native';

import type { ResponsavelEquipe } from '../../api/equipeTipos';
import type { RetornoPendente } from '../../api/inscricoesTipos';
import { concluirRetorno, marcarRetorno } from '../../api/rotas';
import { hojeEmBrasilia } from '../../dominio/agendaPresencial';
import { dataParaTela } from '../../dominio/formatos';
import { seloDoRetorno } from '../../dominio/inscricoes';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cartao } from '../../ui/Cartao';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { LinhaDaLista, ListaDeLinhas } from '../../ui/LinhaDaLista';
import type { CorpoDoRetorno } from './FormularioDoRetorno';
import { ProximoPasso } from './ProximoPasso';

/** Quantos retornos o cartão mostra (os mais antigos primeiro); o resto aparece na folha de cada inscrição. */
const MAXIMO = 8;

/**
 * Só os retornos atrasados ou de hoje (os que levam selo), como os conta o Início: `?retornos=ATE_HOJE` na tela Interessados.
 */
export function retornosAteHoje(retornos: readonly RetornoPendente[], hoje: string): RetornoPendente[] {
  return retornos.filter((r) => seloDoRetorno(r.data, hoje) !== null);
}

/**
 * Retornos pendentes das inscrições em atendimento, do mais antigo ao mais novo: atrasado em vermelho, hoje em âmbar.
 * Tocar abre a inscrição; "Concluir" conclui na hora e, no lugar do retorno, pergunta o próximo (D4). Some quando não há
 * nenhum. `todos` tira o limite de {@link MAXIMO} (a lista filtrada pelo endereço é a própria fila do dia, então mostra todos
 * os que vieram).
 */
export function CartaoRetornos({ retornos, todos = false, podeAlterar, responsaveis, aoAbrir, aoMudou }: {
  retornos: readonly RetornoPendente[] | undefined;
  todos?: boolean;
  podeAlterar: boolean;
  responsaveis: readonly ResponsavelEquipe[];
  aoAbrir: (inscricaoId: string) => void;
  /** Concluiu ou marcou: a fila, as contagens e os retornos recarregam. */
  aoMudou: () => void;
}) {
  const { avisar } = useAviso();
  // Concluídos aqui: a recarga os tira de `retornos`, mas eles ficam no lugar até a pessoa marcar o próximo ou dispensar.
  const [concluidos, setConcluidos] = useState<readonly RetornoPendente[]>([]);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const concluido = (id: string) => concluidos.some((c) => c.id === id);
  const pendentes = (retornos ?? []).filter((r) => !concluido(r.id));
  const linhas = [...pendentes, ...concluidos].sort((a, b) => a.data.localeCompare(b.data) || a.criadoEm.localeCompare(b.criadoEm));
  if (linhas.length === 0) return null;

  const tirar = (id: string) => setConcluidos((lista) => lista.filter((c) => c.id !== id));
  const enviar = (r: RetornoPendente, acao: () => Promise<unknown>, sucesso: string | null, depois: () => void) => {
    setOcupado(r.id);
    acao().then(() => {
      depois();
      if (sucesso) avisar(sucesso, 'sucesso');
    }, (e: unknown) => {
      if (codigoApi(e) === 'CONFLITO_EDICAO') avisar('O retorno foi alterado em outro lugar. Recarregamos para você conferir.', 'neutro');
      else avisar(textoDoErro(e), 'perigo');
    }).finally(() => {
      setOcupado(null);
      aoMudou();
    });
  };
  const concluir = (r: RetornoPendente) =>
    enviar(r, () => concluirRetorno(r.id, r.versao), null, () => setConcluidos((lista) => [...lista, r]));
  const marcar = (r: RetornoPendente, corpo: CorpoDoRetorno) =>
    enviar(r, () => marcarRetorno(r.inscricaoId, corpo), `Retorno marcado para ${dataParaTela(corpo.data)}.`, () => tirar(r.id));

  const hoje = hojeEmBrasilia();
  const visiveis = todos ? linhas : linhas.slice(0, MAXIMO);
  const atrasados = pendentes.filter((r) => r.data < hoje).length;
  return (
    <Cartao titulo="Retornos" descricao={`${pendentes.length} ${pendentes.length === 1 ? 'pendente' : 'pendentes'}${atrasados ? `, ${atrasados} ${atrasados === 1 ? 'atrasado' : 'atrasados'}` : ''}.`}>
      <ListaDeLinhas>
        {visiveis.map((r) => {
          const feito = concluido(r.id);
          const selo = feito ? { texto: 'Concluído', tipo: 'sucesso' as const } : seloDoRetorno(r.data, hoje);
          return (
            <LinhaDaLista key={r.id} titulo={r.inscricaoNome}
              metadados={`${dataParaTela(r.data)} · ${r.responsavelNome ?? 'Sem responsável'}`}
              descricao={r.descricao}
              selos={selo ? [selo] : undefined}
              aoTocarTextos={() => aoAbrir(r.inscricaoId)}
              acoes={(
                <>
                  {podeAlterar && !feito ? (
                    <Botao rotulo="Concluir" rotuloAcessivel={`Concluir retorno de ${r.inscricaoNome}`} tipo="secundario"
                      desabilitado={!!ocupado} carregando={ocupado === r.id} aoTocar={() => concluir(r)} />
                  ) : null}
                  <Botao rotulo="Abrir" rotuloAcessivel={`Abrir inscrição de ${r.inscricaoNome}`} tipo="secundario" aoTocar={() => aoAbrir(r.inscricaoId)} />
                </>
              )}>
              {feito ? (
                <View style={{ padding: espaco(1.5), paddingTop: 0 }}>
                  <ProximoPasso anterior={r} responsaveis={responsaveis} ocupado={!!ocupado} aoMarcar={(corpo) => marcar(r, corpo)} aoDispensar={() => tirar(r.id)} />
                </View>
              ) : null}
            </LinhaDaLista>
          );
        })}
      </ListaDeLinhas>
    </Cartao>
  );
}
