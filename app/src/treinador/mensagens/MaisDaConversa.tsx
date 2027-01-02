import { CalendarClock, Dumbbell, Link2, MessageSquareText, Plus, Utensils } from 'lucide-react-native';
import { useState } from 'react';
import { Platform } from 'react-native';

import { listarPlanos, respostasProntas, sobreAConversa, versaoPlano } from '../../api/rotas';
import type { ConversaResumo, TipoPlano, VariacaoDaDieta } from '../../api/tipos';
import { normalizarDieta } from '../../dominio/dieta';
import { normalizarTreino } from '../../dominio/editorTreino';
import { mensagemComVariaveis, primeiroNome } from '../../dominio/inscricoes';
import { ORIGEM_PUBLICA_DO_APP } from '../../dominio/loja';
import { textoDaRefeicao, textoDoCompromisso, textoDoExercicio, textoDoLinkDaAtualizacao } from '../../dominio/textosDaConversa';
import { ehDesktop } from '../../plataforma/ambiente';
import { useSessao } from '../../sessao/SessaoProvider';
import { textoDoErro } from '../../ui/erros';
import { Carregando, MensagemErro, Vazio } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { ItemDeLista } from '../../ui/ItemDeLista';
import { useCarregar } from '../../ui/useCarregar';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { useAnexos } from './anexos';

interface Opcao { chave: string; titulo: string; detalhe?: string; texto: string }
type Escolha = 'exercicio' | 'refeicao' | 'compromisso' | 'resposta';

const ESCOLHAS: Record<Escolha, { titulo: string; vazio: string }> = {
  exercicio: { titulo: 'Exercício', vazio: 'Este aluno não tem treino liberado.' },
  refeicao: { titulo: 'Refeição', vazio: 'Este aluno não tem dieta liberada.' },
  compromisso: { titulo: 'Compromisso', vazio: 'Não há compromisso marcado com esta pessoa.' },
  resposta: { titulo: 'Respostas prontas', vazio: 'Ainda não há resposta pronta. Crie no topo das Mensagens.' },
};

/** Os planos que o aluno vê hoje, na versão liberada (nunca o rascunho). */
async function liberados(tipo: TipoPlano, alunoId: string) {
  const planos = (await listarPlanos(tipo, alunoId)).filter((p) => p.ativo && (p.versaoLiberada ?? 0) > 0);
  return Promise.all(planos.map((p) => versaoPlano<unknown>(tipo, p.id, p.versaoLiberada!)));
}

async function opcoesDe(escolha: Escolha, conversa: ConversaResumo, consultoria: string | undefined): Promise<Opcao[]> {
  if (escolha === 'resposta') {
    const valores = { primeiroNome: primeiroNome(conversa.nome), consultoria };
    return (await respostasProntas()).map((r) => {
      const { texto } = mensagemComVariaveis(r.texto, valores);
      return { chave: r.id, titulo: r.titulo, detalhe: texto, texto };
    });
  }
  if (escolha === 'compromisso') {
    const inicio = (await sobreAConversa(conversa.id)).compromisso?.inicio;
    if (!inicio) return [];
    const texto = textoDoCompromisso(inicio);
    return [{ chave: inicio, titulo: 'Próximo compromisso', detalhe: texto, texto }];
  }
  if (!conversa.alunoId) return [];
  if (escolha === 'exercicio') {
    return (await liberados('treino', conversa.alunoId)).flatMap((v) => normalizarTreino(v.conteudo).sessoes.flatMap((s) =>
      s.exercicios.map((e) => ({ chave: `${v.id}:${s.uid}:${e.uid}`, titulo: e.nome, detalhe: s.nome, texto: textoDoExercicio(e) }))));
  }
  return (await liberados('dieta', conversa.alunoId)).flatMap((v) => {
    const dieta = normalizarDieta(v.conteudo);
    const grupos: Pick<VariacaoDaDieta, 'uid' | 'rotulo' | 'refeicoes'>[] = dieta.variacoes.length ? dieta.variacoes : [{ uid: 'todos', rotulo: v.titulo, refeicoes: dieta.refeicoes }];
    return grupos.flatMap((g) => g.refeicoes.map((r) => ({ chave: `${v.id}:${g.uid}:${r.uid}`, titulo: r.nome, detalhe: g.rotulo, texto: textoDaRefeicao(r) })));
  });
}

/**
 * O botão + da conversa. Arquivo e foto são enviados; o resto vira texto no campo, para a pessoa conferir (é o que o aluno
 * recebe) antes de enviar.
 */
export function MaisDaConversa({ conversa, aoInserir }: { conversa: ConversaResumo; aoInserir: (texto: string) => void }) {
  const { pode } = useSessao();
  const anexos = useAnexos(conversa);
  const [menu, setMenu] = useState(false);
  const [escolha, setEscolha] = useState<Escolha | null>(null);
  const origem = Platform.OS === 'web' && !ehDesktop() ? window.location.origin : ORIGEM_PUBLICA_DO_APP;
  const aluno = !!conversa.alunoId;
  return (
    <>
      <IconeBotao Icone={Plus} rotulo="Adicionar à conversa" dica="Adicionar" moldura aoTocar={() => setMenu(true)} />
      {menu ? (
        <FolhaDeAcoes titulo="Enviar na conversa" aoFechar={() => setMenu(false)} acoes={[
          ...anexos,
          aluno && pode('TREINO_LER') && { rotulo: 'Exercício', Icone: Dumbbell, aoTocar: () => setEscolha('exercicio') },
          aluno && pode('DIETA_LER') && { rotulo: 'Refeição', Icone: Utensils, aoTocar: () => setEscolha('refeicao') },
          aluno && { rotulo: 'Link da atualização', Icone: Link2, aoTocar: () => aoInserir(textoDoLinkDaAtualizacao(origem)) },
          (aluno || !!conversa.inscricaoId) && { rotulo: 'Compromisso', Icone: CalendarClock, aoTocar: () => setEscolha('compromisso') },
          { rotulo: 'Resposta pronta', Icone: MessageSquareText, aoTocar: () => setEscolha('resposta') },
        ]} />
      ) : null}
      {escolha ? <Escolher escolha={escolha} conversa={conversa} aoFechar={() => setEscolha(null)} aoEscolher={(texto) => { setEscolha(null); aoInserir(texto); }} /> : null}
    </>
  );
}

function Escolher({ escolha, conversa, aoFechar, aoEscolher }: { escolha: Escolha; conversa: ConversaResumo; aoFechar: () => void; aoEscolher: (texto: string) => void }) {
  const { marca } = useSessao();
  const carga = useCarregar(`inserir:${escolha}:${conversa.id}`, () => opcoesDe(escolha, conversa, marca?.nome));
  return (
    <Folha visivel titulo={ESCOLHAS[escolha].titulo} aoFechar={aoFechar}>
      {!carga.dados ? (
        carga.erro ? <MensagemErro texto={textoDoErro(carga.erro)} erro={carga.erro} tentarDeNovo={carga.recarregar} /> : <Carregando texto="Carregando" />
      ) : carga.dados.length === 0 ? <Vazio Icone={MessageSquareText} titulo={ESCOLHAS[escolha].vazio} />
        : carga.dados.map((o) => <ItemDeLista key={o.chave} titulo={o.titulo} detalhe={o.detalhe} aoTocar={() => aoEscolher(o.texto)} />)}
    </Folha>
  );
}
