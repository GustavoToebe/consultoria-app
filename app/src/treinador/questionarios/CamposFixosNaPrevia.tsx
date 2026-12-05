import { useState } from 'react';

import type { PlanoDaPagina } from '../../api/inscricoesTipos';
import type { ConteudoQuestionario } from '../../api/tipos';
import {
  INTERESSES, MODALIDADES_DESEJADAS, opcoesOpcionais, ORIGENS_INFORMADAS, PREVISOES,
} from '../../dominio/inscricoes';
import { escolhaEfetiva, LIMITE_DO_TEXTO_DO_OUTRO, perguntaDoPlano, ROTULO_DA_ESCOLHA_SEM_PERGUNTA } from '../../dominio/planosDaInscricao';
import { tamanhoDoTexto } from '../../dominio/respostasAtualizacao';
import { type CampoFixoDaPrevia } from '../../dominio/resumoDoQuestionario';
import { OPCOES_DE_SEXO } from '../../dominio/sexo';
import { EscolhaDoPlano } from '../../publico/inscricao/EscolhaDoPlano';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { Texto } from '../../ui/Texto';

/** O que a prévia e o índice da Inscrição precisam saber dos campos fixos: quais a prévia mostra e a nota, se houver. */
export interface CamposFixos { campos: readonly CampoFixoDaPrevia[]; nota: string | null; carregando: boolean }

/** A seção do plano na prévia: o que o link está configurado para fazer (salvo ou não) e os planos que aparecem na página. */
export interface PlanoDaPrevia { perguntar: boolean; mostrarPreco: boolean; planos: readonly PlanoDaPagina[]; nota: string | null }

/**
 * Prévia da Inscrição: os campos fixos da página pública antes das perguntas, na ordem e com os rótulos de
 * `app/inscricao/[codigo].tsx`, sem os escondidos deste link (`camposFixosDaPrevia`, a mesma lista que o índice conta).
 * O que se digita fica só aqui.
 */
export function CamposFixosNaPrevia({ fixos }: { fixos: CamposFixos }) {
  if (fixos.carregando) return <Cartao><Esqueleto /></Cartao>;
  return <Campos campos={fixos.campos} nota={fixos.nota} />;
}

function Campos({ campos, nota }: { campos: readonly CampoFixoDaPrevia[]; nota: string | null }) {
  const [v, setV] = useState<Record<string, string>>({});
  const mudar = (campo: string) => (valor: string) => setV((x) => ({ ...x, [campo]: valor }));
  const mostra = (c: CampoFixoDaPrevia) => campos.includes(c);
  return <>
    <Cartao titulo="Seu contato" descricao={nota ?? undefined}>
      <Campo rotulo="Nome" valor={v.nome ?? ''} aoMudar={mudar('nome')} autoComplete="off" />
      <Campo rotulo="WhatsApp com DDD" valor={v.whatsapp ?? ''} aoMudar={mudar('whatsapp')} placeholder="DDD + número" inputMode="tel" autoComplete="off" />
      {mostra('EMAIL') ? <Campo rotulo="E-mail (opcional)" valor={v.email ?? ''} aoMudar={mudar('email')} inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false}
        ajuda="Usado só para o convite de acesso ao app, se você virar aluno." /> : null}
      {mostra('INSTAGRAM') ? <Campo rotulo="Instagram (opcional)" valor={v.instagram ?? ''} aoMudar={mudar('instagram')} placeholder="@usuario ou link do perfil" autoComplete="off"
        autoCapitalize="none" spellCheck={false} ajuda="O Instagram vai para as redes do aluno quando você aceitar a inscrição." /> : null}
    </Cartao>
    {mostra('SEXO') || mostra('OBJETIVO') ? <Cartao>
      {mostra('SEXO') ? <Escolha rotulo="Sexo (opcional)" valor={v.sexo ?? ''} aoMudar={mudar('sexo')} distribuida
        opcoes={[{ valor: '', rotulo: 'Não informar' }, ...OPCOES_DE_SEXO]} /> : null}
      {mostra('OBJETIVO') ? <Campo rotulo="Objetivo (opcional)" valor={v.objetivo ?? ''} aoMudar={mudar('objetivo')} linhas={3}
        ajuda="Em poucas palavras. Informações de saúde ficam para depois, se a inscrição for aceita." /> : null}
    </Cartao> : null}
    {mostra('INTERESSE') || mostra('MODALIDADE') || mostra('PREVISAO_INICIO') || mostra('ORIGEM') ? (
      <Cartao titulo="Perguntas rápidas" descricao="Opcionais. Ajudam a equipe a falar com você sobre o que importa.">
        {mostra('INTERESSE') ? <Escolha rotulo="O que você procura?" valor={v.interesse ?? ''} aoMudar={mudar('interesse')} distribuida opcoes={opcoesOpcionais(INTERESSES)} /> : null}
        {mostra('MODALIDADE') ? <Escolha rotulo="Como prefere o acompanhamento?" valor={v.modalidade ?? ''} aoMudar={mudar('modalidade')} distribuida
          opcoes={opcoesOpcionais(MODALIDADES_DESEJADAS)} /> : null}
        {mostra('PREVISAO_INICIO') ? <Escolha rotulo="Quando quer começar?" valor={v.previsao ?? ''} aoMudar={mudar('previsao')} distribuida opcoes={opcoesOpcionais(PREVISOES)} /> : null}
        {mostra('ORIGEM') ? <Escolha rotulo="Como conheceu a consultoria?" valor={v.origem ?? ''} aoMudar={mudar('origem')} distribuida
          opcoes={opcoesOpcionais(ORIGENS_INFORMADAS)} /> : null}
      </Cartao>
    ) : null}
  </>;
}

/**
 * A seção do plano como a página pública a desenha (27/11 e D1): com "Perguntar o plano" ligado, os cartões dos planos que
 * aparecem na inscrição (com o preço só se a opção estiver ligada) e "Outro / ainda não sei"; sem planos, a pergunta do
 * plano da Ficha rápida vira o campo de texto. Desligado, nada (a página também esconde a pergunta do plano). A pergunta
 * do plano sai das perguntas da prévia (`semAPerguntaDoPlano`) porque é desenhada aqui.
 */
export function PlanoNaPrevia({ conteudo, plano }: { conteudo: ConteudoQuestionario; plano: PlanoDaPrevia }) {
  const { marca } = useSessao();
  const { cores } = useTema();
  const [escolha, setEscolha] = useState<string | null>(null);
  const [outro, setOutro] = useState('');
  if (!plano.perguntar) return null;
  const doPlano = perguntaDoPlano(conteudo);
  const titulo = doPlano?.secao || 'Plano';
  if (plano.planos.length > 0) {
    return <Cartao titulo={titulo} descricao={plano.nota ?? undefined}>
      <EscolhaDoPlano rotulo={doPlano?.pergunta.rotulo ?? ROTULO_DA_ESCOLHA_SEM_PERGUNTA} planos={plano.planos} mostrarPreco={plano.mostrarPreco}
        valor={escolhaEfetiva(escolha, plano.planos)} aoMudar={setEscolha} cor={marca?.corPrimaria ?? cores.acao}
        outro={{ valor: outro, aoMudar: setOutro, maxLength: doPlano ? tamanhoDoTexto(doPlano.pergunta) : LIMITE_DO_TEXTO_DO_OUTRO }} />
    </Cartao>;
  }
  if (doPlano) {
    return <Cartao titulo={titulo} descricao={plano.nota ?? undefined}>
      <Campo rotulo={doPlano.pergunta.obrigatoria ? doPlano.pergunta.rotulo : `${doPlano.pergunta.rotulo} (opcional)`} valor={outro} aoMudar={setOutro}
        maxLength={tamanhoDoTexto(doPlano.pergunta)} ajuda={doPlano.pergunta.ajuda} />
    </Cartao>;
  }
  return plano.nota ? <Cartao titulo={titulo}><Texto variante="suave">{plano.nota}</Texto></Cartao> : null;
}
