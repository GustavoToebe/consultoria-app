import { useContext } from 'react';

import { criarReceita, salvarPlanoComoReceita } from '../../api/rotas';
import type { Configuracao, ConteudoTreino, MedidaDeCardio } from '../../api/tipos';
import { agrupar } from '../../dominio/agrupamento';
import { limparAquecimento, limparAquecimentoDasSessoes } from '../../dominio/camposDoAquecimento';
import { faltaEscolher } from '../../dominio/cardio';
import { avancadosDoPlano, sessaoPreenchidaCom } from '../../dominio/modoSimples';
import { destinosDoMover } from '../../dominio/moverParaOutraSessao';
import { aplicarReceitaDePlano, comUidsNovos, normalizarTreino, seriesComReceita, seriesDaReceita, seriesParaReceita, substituir } from '../../dominio/editorTreino';
import { blocosDaReceita, semAsMedidasDeFora, seriesParaOExercicio } from '../../dominio/receitasDeCardio';
import { FolhaReceitas } from '../FolhaReceitas';
import { FolhaSalvarReceita } from '../FolhaSalvarReceita';
import { rotuloSalvarComo } from '../planejamento/modelos';
import { OpcaoDeModelo } from '../plano/OpcaoDeModelo';
import { ContextoDosBlocosNovos } from './blocosNovos';
import { FolhaUsarReceita } from './FolhaUsarReceita';
import { FolhaUsarSemana } from './FolhaUsarSemana';
import { Folha } from '../../ui/Folha';
import { ItemDeLista } from '../../ui/ItemDeLista';

type AlvoExistente = { sessao: number; exercicio: number };

/** As folhas do editor de treino que só leem o conteúdo e devolvem uma mudança (modelos prontos, receitas, salvar como modelo). */
export type FolhaDoTreino =
  | { tipo: 'modelos' }
  | { tipo: 'receitaSeries'; alvo: AlvoExistente }
  | { tipo: 'salvarSeries'; alvo: AlvoExistente }
  | { tipo: 'receitaPlano' }
  | { tipo: 'salvarPlano' }
  | { tipo: 'metodologia' }
  | { tipo: 'sessao' }
  | { tipo: 'salvarSessao'; indice: number }
  /** Modo Simples, sessão vazia: "Ou comece de um dia pronto" preenche a sessão `indice` (nome e dia ficam). */
  | { tipo: 'diaNaSessao'; indice: number }
  /** Modo Simples, sessão vazia: "Copiar de outro dia deste treino" para a sessão `indice`. */
  | { tipo: 'copiarDia'; indice: number };

interface Props {
  /** A folha aberta no editor; as que não são daqui (biblioteca, grupo) são ignoradas. */
  folha: { tipo: string } | null;
  abrir: (f: FolhaDoTreino) => void;
  fechar: () => void;
  conteudo: ConteudoTreino;
  config: Configuracao;
  modelo: boolean;
  unica: boolean;
  /** Id do plano (salvar o plano como modelo precisa dele). */
  planoId: string | undefined;
  salvar: () => Promise<boolean>;
  comDesfazer: (rotulo: string, mudanca: (c: ConteudoTreino) => ConteudoTreino) => void;
  /** Como `comDesfazer`, com o "Desfazer" no aviso (toast): usado ao aplicar uma receita de séries e uma semana de treino. */
  comDesfazerNoAviso: (rotulo: string, mudanca: (c: ConteudoTreino) => ConteudoTreino) => void;
  /** Abre a aba de séries do exercício (a receita aplicada abre a do último grupo, D12). */
  abrirGrupo: (exercicioUid: string, serieUid: string | null) => void;
  /** As medidas que o cardio da biblioteca usa; nulo = fora dela ou antigo: todas. */
  medidasDoCardio: (exercicioId: string | null) => MedidaDeCardio[] | null;
}

export function FolhasDoTreino({ folha: aberta, abrir, fechar, conteudo: c, config, modelo, unica, planoId, salvar, comDesfazer, comDesfazerNoAviso, abrirGrupo, medidasDoCardio }: Props) {
  const { criar } = useContext(ContextoDosBlocosNovos);
  const folha = aberta as FolhaDoTreino | null;
  switch (folha?.tipo) {
    case 'modelos':
      // As três ações valem para o plano inteiro, não só para a sessão aberta.
      return (
        <Folha visivel titulo="Modelos prontos" aoFechar={fechar}>
          <OpcaoDeModelo
            titulo="Usar semana de treino"
            descricao="Troca as sessões do plano pelas da semana escolhida (objetivo e orientações ficam). Dá para desfazer."
            desabilitado={unica}
            aoEscolher={() => abrir({ tipo: 'receitaPlano' })}
          />
          <OpcaoDeModelo
            titulo="Adicionar dia de treino"
            descricao="Acrescenta ao plano as sessões de um dia de treino pronto."
            desabilitado={unica}
            aoEscolher={() => abrir({ tipo: 'sessao' })}
          />
          {!modelo && c.sessoes.length ? (
            <OpcaoDeModelo
              titulo={rotuloSalvarComo('PLANO_TREINO')}
              descricao="Guarda as sessões, os exercícios e as séries deste rascunho para reutilizar. O plano continua igual."
              aoEscolher={() => abrir({ tipo: 'salvarPlano' })}
            />
          ) : null}
        </Folha>
      );
    case 'metodologia':
      return <FolhaReceitas tipo="METODOLOGIA" titulo="Vincular metodologia" aoFechar={fechar} aoUsar={(r) => {
        fechar(); comDesfazer('Metodologia vinculada.', (a) => ({ ...a, metodologia: { id: r.id, nome: r.nome, configuracao: JSON.parse(JSON.stringify(r.conteudo)) as Configuracao } }));
      }} />;
    case 'sessao':
      return <FolhaReceitas tipo="SESSAO_TREINO" titulo="Adicionar dia de treino" aoFechar={fechar} aoUsar={(r) => {
        fechar(); comDesfazer('Dia de treino adicionado.', (a) => ({ ...a, sessoes: [...a.sessoes, ...limparAquecimentoDasSessoes(comUidsNovos(normalizarTreino(r.conteudo)).sessoes, config)] }));
      }} />;
    case 'diaNaSessao': {
      const destino = c.sessoes[folha.indice];
      return <FolhaReceitas tipo="SESSAO_TREINO" titulo="Começar de um dia pronto" aoFechar={fechar}
        selo={(r) => (avancadosDoPlano(normalizarTreino(r.conteudo), config).length === 0 ? 'Simples' : null)}
        aoUsar={(r) => {
          fechar();
          const [origem] = limparAquecimentoDasSessoes(normalizarTreino(r.conteudo).sessoes, config);
          if (!origem || !destino) return;
          // Pelo uid na hora de aplicar (o índice pode ter mudado com a folha aberta).
          comDesfazerNoAviso(`Dia “${r.nome}” usado nesta sessão.`, (a) => ({
            ...a, sessoes: a.sessoes.map((s) => (s.uid === destino.uid ? sessaoPreenchidaCom(s, origem) : s)),
          }));
        }} />;
    }
    case 'copiarDia': {
      const destino = c.sessoes[folha.indice];
      const origens = destinosDoMover(c.sessoes, folha.indice).flatMap((d, i) => (!d.atual && c.sessoes[i].exercicios.length > 0 ? [{ ...d, sessao: c.sessoes[i] }] : []));
      return (
        <Folha visivel titulo="Copiar de outro dia" aoFechar={fechar}>
          {origens.map((o) => (
            <ItemDeLista key={o.sessao.uid} titulo={o.rotulo} detalhe={o.detalhe} numerico aoTocar={() => {
              fechar();
              if (!destino) return;
              comDesfazerNoAviso(`Exercícios de “${o.rotulo}” copiados.`, (a) => {
                const daVez = a.sessoes.find((s) => s.uid === o.sessao.uid);
                return daVez ? { ...a, sessoes: a.sessoes.map((s) => (s.uid === destino.uid ? sessaoPreenchidaCom(s, daVez) : s)) } : a;
              });
            }} />
          ))}
        </Folha>
      );
    }
    case 'salvarSessao':
      return <FolhaSalvarReceita tipo="SESSAO_TREINO" titulo={rotuloSalvarComo('SESSAO_TREINO')} aoFechar={fechar} aoSalvar={(nome, descricao, pastaId) =>
        criarReceita({ tipo: 'SESSAO_TREINO', nome, descricao, pastaId, conteudo: { ...c, sessoes: [c.sessoes[folha.indice]] } })} />;
    case 'receitaSeries': {
      const doAlvo = c.sessoes[folha.alvo.sessao]?.exercicios[folha.alvo.exercicio];
      const atuais = doAlvo?.series.length ?? 0;
      const cardio = doAlvo?.modalidade === 'CARDIO' ? { medidas: medidasDoCardio(doAlvo.exercicioId) } : undefined;
      return (
        <FolhaUsarReceita
          config={config}
          cardio={cardio}
          seriesAtuais={atuais}
          aoFechar={fechar}
          aoUsar={(r, modo) => {
            const { sessao: si, exercicio: ei } = folha.alvo;
            fechar();
            // Gerada uma vez, fora do `comDesfazer`, para a aba aberta (a do último grupo, D12) apontar para estas séries.
            const daReceita = cardio ? seriesParaOExercicio(seriesDaReceita(r.conteudo), cardio.medidas) : limparAquecimento(seriesDaReceita(r.conteudo), config);
            const alvo = c.sessoes[si]?.exercicios[ei];
            // Cardio: os blocos entram fechados; só o que ficou sem duração (a distância saiu) abre, em tom neutro como o bloco novo.
            const incompletos = daReceita.filter((s) => s.cardio && faltaEscolher(s.cardio));
            incompletos.forEach((s) => criar(s.uid));
            const deFora = cardio ? semAsMedidasDeFora(blocosDaReceita(r.conteudo), cardio.medidas) : '';
            if (alvo) abrirGrupo(alvo.uid, cardio ? incompletos[0]?.uid ?? null : agrupar(seriesComReceita(alvo.series, daReceita, modo)).at(-1)?.series[0].uid ?? null);
            comDesfazerNoAviso(modo === 'acrescentar' ? `Receita “${r.nome}” acrescentada ao fim${deFora}.` : `Receita “${r.nome}” aplicada${deFora}.`, (a) => {
              const sessao = a.sessoes[si];
              const exercicio = sessao?.exercicios[ei];
              if (!exercicio) return a;
              const novo = { ...exercicio, series: seriesComReceita(exercicio.series, daReceita, modo) };
              return { ...a, sessoes: substituir(a.sessoes, si, { ...sessao, exercicios: substituir(sessao.exercicios, ei, novo) }) };
            });
          }}
        />
      );
    }
    case 'receitaPlano':
      return (
        <FolhaUsarSemana
          aoFechar={fechar}
          aoUsar={(r) => {
            fechar();
            comDesfazerNoAviso(`Semana “${r.nome}” aplicada.`, (a) => aplicarReceitaDePlano(a, r.conteudo));
          }}
        />
      );
    case 'salvarSeries': {
      const cardio = c.sessoes[folha.alvo.sessao]?.exercicios[folha.alvo.exercicio]?.modalidade === 'CARDIO';
      return (
        <FolhaSalvarReceita
          tipo="SERIES"
          cardio={cardio}
          titulo={rotuloSalvarComo('SERIES', cardio)}
          explicacao={cardio
            ? 'Guarda os blocos deste cardio (tempos, protocolo e zona) para usar em outros exercícios e planos.'
            : 'Guarda a estrutura das séries deste exercício (tipos, repetições, carga, esforço e técnica) para usar em outros exercícios e planos.'}
          aoFechar={fechar}
          aoSalvar={async (nome, descricao, pastaId) => {
            const exercicio = c.sessoes[folha.alvo.sessao]?.exercicios[folha.alvo.exercicio];
            if (!exercicio) throw new Error('Este exercício não está mais na sessão.');
            return criarReceita({ tipo: 'SERIES', nome, descricao, pastaId, conteudo: seriesParaReceita(exercicio.series) });
          }}
        />
      );
    }
    case 'salvarPlano':
      return planoId ? (
        <FolhaSalvarReceita
          tipo="PLANO_TREINO"
          titulo={rotuloSalvarComo('PLANO_TREINO')}
          explicacao="Guarda as sessões, os exercícios e as séries do rascunho como semana de treino no Planejamento. O plano continua igual."
          aoFechar={fechar}
          aoSalvar={async (nome, descricao) => {
            if (!(await salvar())) throw new Error('Não deu para salvar o rascunho antes.');
            return salvarPlanoComoReceita('treino', planoId, nome, descricao);
          }}
        />
      ) : null;
    default:
      return null;
  }
}
