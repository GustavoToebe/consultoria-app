import { router } from 'expo-router';
import { HeartPulse } from 'lucide-react-native';

import { dispensarConviteDoCiclo } from '../../api/rotas';
import type { CicloDaAluna } from '../../api/tipos';
import {
  anelDoCiclo, configDoCiclo, momentoNaData, PERGUNTA_DO_PRIMEIRO_INICIO, previsaoDaAluna, ROTULO_DA_FASE, textoDoMomento,
} from '../../dominio/cicloMenstrual';
import { AnelDoCiclo } from '../../ui/AnelDoCiclo';
import { Texto } from '../../ui/Texto';
import { textoDoNivelAtual } from '../ciclo/FolhaDeLigar';
import { useCicloDaAluna } from '../useCicloDaAluna';
import type { Aviso } from './CartaoDeAviso';

/**
 * O ciclo no Início, um cartão por vez: o convite (uma vez, para quem nunca ligou), a revisão do que o treinador vê (uma vez) e, ligado, o
 * atalho com o dia de hoje. Só online. "Uma vez" é do servidor, que vale em todos os aparelhos. Nada aparece com o módulo desligado, com
 * outro sexo no cadastro ou depois de "Agora não".
 */
export function useAvisoDoCiclo(): Aviso | null {
  const { dados, online, definir } = useCicloDaAluna();
  if (!online || !dados?.disponivel) return null;

  // Não gravou: volta na próxima abertura, sem incomodar com erro.
  const naoMostrarMais = () => {
    definir({ ...dados, mostrarConvite: false, avisoDeRevisaoNoInicio: false });
    dispensarConviteDoCiclo().catch(() => undefined);
  };
  if (dados.ativo && dados.avisoDeRevisaoNoInicio) {
    return {
      testID: 'aviso-revisao-do-ciclo', titulo: 'Agora você escolhe o que o treinador vê', detalhe: textoDoNivelAtual(dados), Icone: HeartPulse, cor: 'acao',
      acao: { rotulo: 'Revisar', rotuloAcessivel: 'Revisar o que o treinador vê do ciclo', aoTocar: () => { naoMostrarMais(); router.push('/aluno/ciclo?revisar=1'); } },
      dispensar: { rotulo: 'Fechar o aviso do ciclo', aoTocar: naoMostrarMais },
    };
  }
  if (dados.ativo) return atalho(dados);
  if (!dados.mostrarConvite) return null;
  return {
    testID: 'convite-do-ciclo', titulo: 'Acompanhe seu ciclo', detalhe: 'É opcional e você decide o que o treinador vê.', Icone: HeartPulse, cor: 'acao',
    acao: { rotulo: 'Conhecer', rotuloAcessivel: 'Conhecer o acompanhamento do ciclo', aoTocar: () => router.push('/aluno/ciclo') },
    recusar: { rotulo: 'Agora não', aoTocar: naoMostrarMais },
  };
}

function atalho(dados: CicloDaAluna): Aviso {
  const config = configDoCiclo(dados);
  const registros = dados.registros ?? [];
  const anel = anelDoCiclo(registros, config);
  const momento = momentoNaData(config.momentos, config.hoje);
  const fase = anel?.leitura.fase;
  const dia = anel?.leitura.diaDoCiclo ?? null;
  const titulo = fase ? `${ROTULO_DA_FASE[fase]}${anel?.leitura.estimada ? ' (estimativa)' : ''}` : 'Ciclo menstrual';
  const previsao = anel ? previsaoDaAluna(registros, config, null) : null;
  const detalhe = !previsao ? (momento ? textoDoMomento(momento) : undefined)
    : anel?.motivo === PERGUNTA_DO_PRIMEIRO_INICIO ? 'Informe quando começou a última menstruação.'
    : previsao.rotulo === 'Próxima menstruação' ? `Próxima ${previsao.destaque}` : previsao.rotulo ? `${previsao.rotulo} ${previsao.destaque}` : previsao.destaque;
  return {
    testID: 'atalho-do-ciclo', titulo, detalhe, Icone: HeartPulse, cor: 'textoSuave',
    antes: dia === null || !anel ? undefined : (
      <AnelDoCiclo arcos={anel.arcos} diaDoCiclo={dia} tamanho={48} espessura={5}><Texto variante="pequeno" numerico>{dia}</Texto></AnelDoCiclo>
    ),
    link: {
      href: '/aluno/ciclo', aoTocar: () => router.push('/aluno/ciclo'),
      rotuloAcessivel: ['Ciclo menstrual', dia === null ? null : `dia ${dia}`, fase ? titulo : null, detalhe].filter(Boolean).join(', '),
    },
  };
}
