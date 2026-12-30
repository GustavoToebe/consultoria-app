import { router, Slot, usePathname } from 'expo-router';
import { useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BarraDescanso, ehTelaDoExercicio, useDescansoCorrendo } from '../../aluno/BarraDescanso';
import { SeloSincronizacao } from '../../aluno/SeloSincronizacao';
import { CalendarDays, Dumbbell, House, Salad, UserRound, Users } from 'lucide-react-native';

import { LARGURA_MENU_LATERAL } from '../../tema/tokens';

import { AlunoProvider, useAluno } from '../../offline/AlunoProvider';
import { faseAtualizacao, temAcaoAtualizacao } from '../../dominio/atualizacao';
import { pagamentoPendente } from '../../dominio/financeiro';
import { telasDaOrigem } from '../../dominio/telas';
import { useSessao } from '../../sessao/SessaoProvider';
import { ProvedorDaBarraAoRolar } from '../../ui/BarraAoRolar';
import { GuardaDePapel } from '../../ui/GuardaDePapel';
import { GuardaDeSaida } from '../../ui/GuardaDeSaida';
import { Navegacao, type ItemMenu } from '../../ui/Navegacao';
import { ProvedorDoPasseio } from '../../ui/Passeio';
import { ProvedorDaUnidadeDeCarga } from '../../ui/ProvedorDaUnidadeDeCarga';
import { ProvedorDesktop } from '../../desktop/ProvedorDesktop';
import { GUIAS } from '../../ajuda/conteudo';
import { ProvedorDoTutorial } from '../../ajuda/ProvedorDoTutorial';
import { ContextoDeImagens } from '../../aluno/atualizacao/ImagemDaPergunta';
import { baixarImagemDoAluno } from '../../api/rotas';
import { useAnamnese } from '../../aluno/anamnese/useAnamnese';
import { FinanceiroDoAlunoProvider, useFinanceiroDoAluno } from '../../aluno/financeiro/FinanceiroDoAlunoProvider';
import { TelaAcessoPausado } from '../../aluno/financeiro/TelaAcessoPausado';
import { TelaAcessoEncerrado } from '../../aluno/TelaAcessoEncerrado';
import { CompromissosDoAlunoProvider, useCompromissosDoAluno } from '../../aluno/compromissos/CompromissosDoAlunoProvider';
import { itemDoContrato, temAvisoDeCompromisso } from '../../dominio/paraFazer';
import { ContratosDoAlunoProvider, useContratosDoAluno } from '../../aluno/contratos/ContratosDoAlunoProvider';
import { TelaDeContratoPendente } from '../../aluno/contratos/TelaDeContratoPendente';
import { situacaoDaTrava } from '../../dominio/travaDoContrato';
import { SincronizarPush } from '../../aluno/push/SincronizarPush';
import { SincronizarAcademia } from '../../aluno/SincronizarAcademia';
import { TreinoDeOutroDia } from '../../aluno/barra/TreinoDeOutroDia';
import { BarraDoTreinoEmAndamento } from '../../aluno/barra/BarraDoTreinoEmAndamento';
import { SinalDeOcupado } from '../../aluno/barra/SinalDeOcupado';
import { SinalDoTreinoAoVivo } from '../../aluno/barra/SinalDoTreinoAoVivo';
import { ehTelaDaExecucao, ProvedorDoTreinoEmAndamento } from '../../aluno/barra/TreinoEmAndamento';
import { ProvedorDoTreinoForaDoApp } from '../../aluno/treinoForaDoApp/ProvedorDoTreinoForaDoApp';
import { useHojeEmBrasilia, useHojeIso } from '../../aluno/useDiaDeHoje';
import { ProvedorDoSino } from '../../notificacoes/ProvedorDoSino';
import { useSinoDoPainel } from '../../notificacoes/sino';
import { ehDesktop } from '../../plataforma/ambiente';
import { Cartao } from '../../ui/Cartao';
import { LinksDosTermos } from '../../ui/LinksDosTermos';
import { BotaoPublico, TelaPublica } from '../../ui/TelaPublica';
import { Texto } from '../../ui/Texto';

/** Aluno: barra inferior no celular (< 768 px) e menu lateral no tablet/web (>= 768 px). */
const ITENS: ItemMenu[] = [
  // No celular a Conta (e o que abre por ela) sai da foto do Início: o Início fica aceso.
  // O histórico do sino (`/aluno/notificacoes`) abre pelo Início e fica com ele aceso, no menu lateral e na barra.
  { rotulo: 'Início', href: '/aluno', caminho: '/aluno', Icone: House, exato: true, tambem: telasDaOrigem('/aluno'), tambemNoCelular: ['/aluno/conta', ...telasDaOrigem('/aluno/conta')] },
  // A sessão, o cardio e o endereço antigo da mobilidade continuam acendendo Treino.
  { rotulo: 'Treino', href: '/aluno/treino', caminho: '/aluno/treino', Icone: Dumbbell, tambem: ['/aluno/sessao', '/aluno/mobilidade', '/aluno/cardio'] },
  { rotulo: 'Dieta', href: '/aluno/dieta', caminho: '/aluno/dieta', Icone: Salad, tambem: ['/aluno/lista-de-compras'] },
  { rotulo: 'Comunidade', rotuloCurto: 'Mural', href: '/aluno/comunidade', caminho: '/aluno/comunidade', Icone: Users },
  { rotulo: 'Histórico', href: '/aluno/historico', caminho: '/aluno/historico', Icone: CalendarDays },
  // Ajuda e Termos abrem pela Conta: o item fica aceso enquanto estão abertos. Só no menu lateral (R3, 29/11): no celular a
  // Conta abre pela foto do alto do Início (`aluno/CabecalhoDoInicio`).
  { rotulo: 'Conta', href: '/aluno/conta', caminho: '/aluno/conta', Icone: UserRound, tambem: telasDaOrigem('/aluno/conta'), soLateral: true },
];

export default function LayoutAluno() {
  // Decisão de produto (27/12/2026): o Overtraining Desktop é exclusivo para treinadores e equipe.
  // Retorna antes de montar qualquer provedor de aluno ou ProvedorDesktop (preservando BarraJanelaPublicaDesktop no topo).
  if (ehDesktop()) {
    return <BloqueioAlunoDesktop />;
  }
  return <LayoutAlunoCompleto />;
}

const TITULO_BLOQUEIO_DESKTOP = 'Aplicativo exclusivo para treinadores e equipe';
const MENSAGEM_BLOQUEIO_DESKTOP =
  'O Overtraining Desktop é destinado apenas a treinadores e membros da equipe da consultoria. Para acessar sua área de aluno, use o aplicativo móvel (Android ou iOS) ou acesse pelo navegador em overtraining.app.';

function BloqueioAlunoDesktop() {
  const { usuario, sair } = useSessao();
  const [saindo, setSaindo] = useState(false);

  const voltarParaLoginTreinador = async () => {
    if (saindo) return;
    setSaindo(true);
    try {
      if (usuario?.papel === 'ALUNO') {
        await sair();
      }
    } finally {
      setSaindo(false);
      router.replace('/treinador/entrar');
    }
  };

  return (
    <TelaPublica comFundo titulo={TITULO_BLOQUEIO_DESKTOP}>
      <Cartao>
        <Texto variante="suave">{MENSAGEM_BLOQUEIO_DESKTOP}</Texto>
        <BotaoPublico
          rotulo="Voltar para o login de treinador"
          aoTocar={() => void voltarParaLoginTreinador()}
          carregando={saindo}
        />
      </Cartao>
      <LinksDosTermos />
    </TelaPublica>
  );
}

function LayoutAlunoCompleto() {
  const { usuario, acessoPausado, acessoEncerrado, contratoPendenteVencido } = useSessao();
  // A trava do contrato vem antes da pausa por atraso (D21) e fica DENTRO do AlunoProvider, para a fila continuar enviando (D19).
  const tela = situacaoDaTrava({ contratoPendenteVencido, acessoPausado }).tela;
  const travado = tela === 'contrato';
  return (
    <GuardaDePapel papel="ALUNO">
      {usuario ? (
        tela === 'pausa' ? (
          // Acesso pausado por atraso: bloqueio total antes do AlunoProvider (não lê SQLite/localStorage nem sincroniza).
          <TelaAcessoPausado />
        ) : tela === 'nenhuma' && acessoEncerrado ? (
          // Teste ou liberação terminou: a mesma ordem do servidor (contrato, atraso, prazo).
          <TelaAcessoEncerrado origem={acessoEncerrado} />
        ) : (
          // Um provedor por usuário: trocar de conta nunca mistura registros.
          <AlunoProvider key={usuario.id} usuarioId={usuario.id}>
            {/* Passeio pelo menu no primeiro acesso, logo depois do aceite dos termos; o lembrete da atualização espera. */}
            {/* A chave remonta o que está abaixo ao entrar e sair da trava: o que deu 403 durante ela é buscado de novo. */}
            <ProvedorDoPasseio key={travado ? 'travado' : 'livre'} usuarioId={usuario.id} passos={GUIAS.aluno.passeio}>
              {/* As imagens das perguntas, no aluno, vêm pela rota dele (só as do que ele responde). */}
              <ContextoDeImagens.Provider value={baixarImagemDoAluno}>
                {/* O financeiro do aluno fica só em memória (nada no aparelho) e só é buscado com o módulo ligado e online. */}
                <FinanceiroDoAlunoProvider>
                  {/* Compromissos e avisos também só em memória; alimentam o Início, o ponto e os lembretes locais. */}
                  <CompromissosDoAlunoProvider>
                    {/* Contratos para assinar: só em memória, com a chave ligada e online (Início, ponto e Conta). */}
                    <ContratosDoAlunoProvider>
                      <SincronizarPush usuarioId={usuario.id} />
                      <SincronizarAcademia />
                      {/* A carga é kg em todo lugar; só a tela do aluno a mostra e a recebe em lb, se ele escolheu (Preferências). */}
                      <ProvedorDaUnidadeDeCarga>
                        <ProvedorDesktop papel="aluno">
                          {/* O registro do dia do ciclo que ainda não salvou pergunta antes de sair. */}
                          {travado ? <AreaTravada /> : <GuardaDeSaida><MenuAluno /></GuardaDeSaida>}
                        </ProvedorDesktop>
                      </ProvedorDaUnidadeDeCarga>
                    </ContratosDoAlunoProvider>
                  </CompromissosDoAlunoProvider>
                </FinanceiroDoAlunoProvider>
              </ContextoDeImagens.Provider>
            </ProvedorDoPasseio>
          </AlunoProvider>
        )
      ) : null}
    </GuardaDePapel>
  );
}

/** Na trava do contrato: só a tela de assinar abre (sem o menu); qualquer outra rota mostra a tela de bloqueio. */
function AreaTravada() {
  const caminho = usePathname();
  return caminho.startsWith('/aluno/contrato/') ? <Slot /> : <TelaDeContratoPendente />;
}

function MenuAluno() {
  const hoje = useHojeEmBrasilia();
  const hojeDeAgora = useHojeIso();
  const { width } = useWindowDimensions();
  const lateral = width >= LARGURA_MENU_LATERAL;
  const caminho = usePathname();
  const {atualizacao,online}=useAluno();
  // O sino do Início (N5): sem novidades (são só do treinador); a contagem só online.
  const sino=useSinoDoPainel(false,online);
  // O ponto no Início conta as pendências: a atualização a enviar, a anamnese a responder, o pagamento em aberto e o
  // aviso de compromisso ainda não visto (D12) e o contrato para assinar (T2).
  const anamnese=useAnamnese();
  const avisoDeCompromisso=temAvisoDeCompromisso(useCompromissosDoAluno().avisos);
  const contratoPendente=itemDoContrato(useContratosDoAluno().contratos)!==null;
  const anamnesePendente=anamnese.dados?.situacao==='PENDENTE';
  const financeiro=useFinanceiroDoAluno();
  const pagamentoEmAberto=financeiro.habilitado&&pagamentoPendente(financeiro.dados?.abertas,hoje).length>0;
  const ponto=contratoPendente || pagamentoEmAberto || anamnesePendente || avisoDeCompromisso || (!!atualizacao && temAcaoAtualizacao({...atualizacao,...faseAtualizacao(hojeDeAgora,atualizacao.dataAtualizacao,atualizacao.atrasoAte,atualizacao.fase)}));
  // No celular a barra de baixo sai da frente ao rolar (R4, 29/11), menos na tela do exercício, que desenha a própria barra
  // de baixo, e enquanto há descanso correndo (o cronômetro fica à vista com a barra). O provedor fica sempre montado:
  // cruzar os 768 px não remonta a tela.
  const descansoCorrendo = useDescansoCorrendo();
  // Execução do treino (cada exercício, "Salvar treino" e comemoração, 30/11): no celular sem a navegação de baixo e sem a
  // barra do treino em andamento; nas outras telas as duas voltam (`RodapeAluno`). As duas regras moram aqui.
  const execucao = ehTelaDaExecucao(caminho);
  return (
    <ProvedorDoTreinoEmAndamento>
      {/* Notificação fixa e aviso do descanso fora do app; sem tela, lê o treino em andamento logo acima. */}
      <ProvedorDoTreinoForaDoApp />
      {/* Presença do "Treinando agora" do treinador; sem tela. */}
      <SinalDoTreinoAoVivo />
      {/* Treino, descanso e cardio em andamento seguram a troca de versão da web; sem tela. */}
      <SinalDeOcupado />
      <ProvedorDoSino valor={sino} historico="/aluno/notificacoes">
      <ProvedorDaBarraAoRolar ativo={!lateral && !ehTelaDoExercicio(caminho)} fixa={descansoCorrendo}>
        <Navegacao
          itens={ITENS.map(item=>item.caminho==='/aluno'?{...item,ponto}:item)}
          // O tutorial da Ajuda fica em volta do conteúdo nas duas formas: ao lado no menu lateral, folha embaixo no celular.
          conteudo={<ProvedorDoTutorial publico="aluno">{lateral ? <><Slot /><RodapeAluno /></> : <Slot />}</ProvedorDoTutorial>}
          rodape={lateral ? undefined : <RodapeAluno />}
          semInferior={!lateral && execucao}
        />
      </ProvedorDaBarraAoRolar>
      </ProvedorDoSino>
      <TreinoDeOutroDia />
    </ProvedorDoTreinoEmAndamento>
  );
}

/**
 * Logo acima da barra de baixo, em todas as telas do aluno fora da execução: a barra do treino em andamento (30/11) e a
 * sincronização; o descanso vem por último. A tela do exercício desenha a própria barra (descanso ou "Próximo"), então aqui
 * ela não entra. O bloco de baixo reserva a altura dele no fim da rolagem: a barra nunca cobre o último item.
 */
function RodapeAluno() {
  const caminho = usePathname();
  // Na execução no celular a tela vai até o fim (a barra "Próximo" cuida da área segura): nada do rodapé fica embaixo dela.
  const execucao = ehTelaDaExecucao(caminho);
  const descansoCorrendo = useDescansoCorrendo();
  return (
    <>
      {execucao ? null : <BarraDoTreinoEmAndamento />}
      {execucao ? null : <SeloSincronizacao noRodape />}
      {ehTelaDoExercicio(caminho) ? null : execucao && descansoCorrendo ? (
        // Na comemoração, sem a navegação embaixo, o cronômetro fica acima da barra de gestos e do indicador.
        <SafeAreaView edges={['bottom']}><BarraDescanso /></SafeAreaView>
      ) : <BarraDescanso />}
    </>
  );
}

