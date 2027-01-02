import { router } from 'expo-router';
import { ChevronRight, CircleAlert, Plus, TriangleAlert } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHojeIso } from '../aluno/useDiaDeHoje';
import { atualizacaoDoAluno } from '../api/rotas';
import type { AlunoDetalhe, PastaResumo } from '../api/tipos';
import { caminhoAtualizacaoTreinador, statusAtualizacaoTreinador } from '../dominio/atualizacao';
import { resumoEmTresColunas } from '../dominio/colunasDaFicha';
import { periodoCurto } from '../dominio/datasRelativas';
import type { AbaDaFicha } from '../dominio/fichaDoAluno';
import { pastaSoComRascunho } from '../dominio/pastaEmRascunho';
import { periodoDaSemana } from '../dominio/progressoSemana';
import { semProximaAtualizacao } from '../dominio/proximaAtualizacao';
import { planosDaPasta } from '../dominio/publicarPasta';
import { corDosTreinosDoResumo, fatoDaAtualizacao, planejamentoDoResumo, prazoDaPasta, proximoPassoDoAluno, treinosDoResumo, type CorDoFato, type SituacaoDaFonte } from '../dominio/resumoDoAluno';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { CartaoDeIndicador } from '../ui/CartaoDeIndicador';
import { Esqueleto } from '../ui/Esqueleto';
import { GradeDeIndicadores } from '../ui/GradeDeIndicadores';
import { MensagemErro } from '../ui/Estados';
import { useDestaques } from '../ui/NumeroDeDestaque';
import { textoDoErro } from '../ui/erros';
import { useSaidaGuardada } from '../ui/GuardaDeSaida';
import { Selo } from '../ui/Selo';
import { Texto } from '../ui/Texto';
import { AtalhosDosPlanos } from './AtalhosDosPlanos';
import { AtividadeRecente } from './AtividadeRecente';
import type { useAcompanhamentoDoAluno } from './CartaoFrequencia';
import { CartaoGamificacaoDoAluno } from './gamificacao/CartaoGamificacaoDoAluno';
import { ICONE_DO_SELO } from './iconesDosSelos';
import { AvisoDeCuidadosNoResumo, UltimaMedicao } from './PesoECuidadosNoResumo';
import { usePlanosDaPasta, type CargaDosPlanos } from './usePlanosDaPasta';
import { useCarregarDaFicha, useRevalidarAoVoltar } from './cacheDaFicha';

/**
 * Aba Resumo da ficha (guia de 11/11, págs. 30 a 32), na ordem de quem decide: o próximo passo com a ação direta e os
 * fatos curtos (atualização, treinos com o período, último registro com o escopo); depois o Planejamento e a Última
 * medição, lado a lado no PC; por fim o histórico recente. Vazio é linha de apoio, não cartão. Os atalhos só levam a
 * fluxos que já existem (aba Ficha no Acesso ao app, pasta ou aba Planos, aba Evolução): nada é enviado, renovado ou
 * publicado daqui. Carregando, erro, sem permissão e sem registro têm apresentações próprias, e o próximo passo nunca diz
 * "Tudo em dia" sem as fontes. Cores (`docs/planos/cores-de-destaque.md`, D12 e D13, e ficha-resumo-em-cartoes, 24/11): o
 * prazo da pasta usa o mesmo selo da lista de pastas; os três fatos do próximo passo (Atualização, Treinos registrados e
 * Último registro) são `CartaoDeIndicador` lado a lado na mesma grade. Treinos é categoria (azul) e a Atualização leva a
 * situação do selo (âmbar, vermelho, verde) ou, sem situação, a categoria (ciano); o último registro é neutro, em fonte
 * normal (é frase); "0" e o que não carregou ficam apagados, com o motivo escrito (D14).
 */
export function ResumoDoAluno({ aluno, largura, acompanhamento, abas, aoRenovar, aoAbrirAba, aoAbrirAcesso, aoAbrirPasta }: {
  aluno: AlunoDetalhe;
  /** Largura da área da ficha, medida pela tela antes de o aluno chegar: a 3ª coluna já nasce no lugar, sem remontar. */
  largura: number;
  acompanhamento: ReturnType<typeof useAcompanhamentoDoAluno>;
  /** Abas que a pessoa vê: o atalho para uma aba escondida não aparece. */
  abas: readonly AbaDaFicha[];
  /** Abre a confirmação de "Renovar" (a mesma da lista de pastas). */
  aoRenovar: (pasta: PastaResumo) => void;
  aoAbrirAba: (aba: AbaDaFicha) => void;
  /** Aba Ficha do aluno, no bloco Acesso ao app. */
  aoAbrirAcesso: () => void;
  /** Abre a pasta na aba Planos (a mesma Folha da lista). */
  aoAbrirPasta: (pastaId: string) => void;
}) {
  const hoje = useHojeIso();
  const { pode, temFuncionalidade } = useSessao();
  // Atividade recente como 3ª coluna quando cabem três de 640 px (2560 com o menu aberto em diante; tela larga, 24/11).
  const tresColunas = resumoEmTresColunas(largura, espaco(3));
  const verRegistros = pode('REGISTRO_LER');
  const { confirmar } = useSaidaGuardada();
  const { cores } = useTema();
  const destaques = useDestaques();
  const verAtualizacao = pode('ATUALIZACAO_LER') && pode('ALUNO_SENSIVEL_LER');
  const sensivel = pode('ALUNO_SENSIVEL_LER');
  const atual = useCarregarDaFicha(verAtualizacao ? `resumo-atualizacao:${aluno.id}` : null, () => atualizacaoDoAluno(aluno.id));
  const recarregarAtual = atual.recarregar;
  // Voltando da revisão, o selo e o próximo passo já mudam.
  useRevalidarAoVoltar(recarregarAtual);
  const a = atual.dados?.alunoId === aluno.id && atual.dados.dataAtualizacao ? atual.dados : null;
  const dados = acompanhamento.dados;
  const fonteAtualizacao: SituacaoDaFonte = !verAtualizacao ? 'sem-permissao' : atual.dados !== undefined ? 'ok' : atual.erro ? 'erro' : 'carregando';
  // A situação do selo vence a categoria; azul (treino) e ciano (atualização) são os destaques de indicador (`dominio/resumoDoAluno`).
  const corDoFato = (c: CorDoFato) => (c === null ? null : c === 'azul' || c === 'ciano' ? destaques[c].cor : cores[c]);
  const fontePastas = dados ? 'ok' : acompanhamento.erro ? 'erro' : 'carregando';
  const passo = proximoPassoDoAluno({
    aluno, atualizacao: a, pasta: dados?.pasta ?? null, pastas: dados?.pastas ?? [], hoje,
    fontes: { atualizacao: fonteAtualizacao, pastas: fontePastas },
    podeRenovar: pode('PASTA_ALTERAR'),
  });
  const pasta = dados?.pasta ?? null;
  const selo = a ? statusAtualizacaoTreinador(a, hoje) : null;
  const f = dados?.frequencia ?? null;
  const treinos = f ? treinosDoResumo(f, periodoDaSemana(hoje).inicio, hoje) : null;
  // As listas de planos (as mesmas rotas e permissões da aba Planos) servem os botões Treino, Dieta e Mobilidade da pasta em
  // uso (a vigente ou a única aberta) e, sem pasta vigente, dizem qual pasta aberta só tem rascunho. Lista que falhou, não chegou ou que a pessoa não lê deixa a pasta como "aberta".
  const abertas = dados && !pasta ? dados.pastas.filter((p) => !p.concluidaEm) : [];
  const emUso = pasta ?? (abertas.length === 1 ? abertas[0] : null);
  const [geracaoDosPlanos, setGeracaoDosPlanos] = useState(0);
  const { cargas, planos, falhou: listasQueFalharam } = usePlanosDaPasta(aluno.id, (emUso ?? abertas[0])?.id ?? null, geracaoDosPlanos);
  const lista = (c: CargaDosPlanos) => (c.erro ? null : c.dados ?? null);
  const listas = { treino: lista(cargas.treino), dieta: lista(cargas.dieta), mobilidade: lista(cargas.mobilidade) };
  const rascunhos = new Set(abertas.filter((p) => pastaSoComRascunho(planosDaPasta(p.id, listas, temFuncionalidade('MOBILIDADE')))).map((p) => p.id));
  const planejamento = dados ? planejamentoDoResumo(pasta, dados.pastas, rascunhos) : null;
  // Pasta em uso sem nada para o aluno enviar (hotfix de 28/12): a ficha diz e leva a "Adicionar atualização".
  const vigente = planejamento?.vigente ?? null;
  const semProxima = verAtualizacao && !!vigente && atual.dados?.alunoId === aluno.id && semProximaAtualizacao(atual.dados, vigente.fim, hoje);
  const atualizacao = fatoDaAtualizacao(fonteAtualizacao === 'sem-permissao' ? 'ok' : fonteAtualizacao, selo);
  const falhou = fonteAtualizacao === 'erro' || fontePastas === 'erro';

  const tentarDeNovo = () => { if (fonteAtualizacao === 'erro') atual.recarregar(); if (fontePastas === 'erro') acompanhamento.recarregar(); };
  const acao = passo.acao === 'revisar' && a && pode('ATUALIZACAO_LER')
    ? <Botao rotulo="Revisar atualização" aoTocar={() => confirmar(() => router.push(caminhoAtualizacaoTreinador(a)))} />
    : passo.acao === 'renovar' && pasta && pode('PASTA_ALTERAR')
      ? <Botao rotulo="Renovar para o próximo ciclo" aoTocar={() => aoRenovar(pasta)} />
      // Sem `ALUNO_CONVITE` o bloco do acesso não tem ação: a frase fica, o atalho não.
      : passo.acao === 'acesso' && abas.includes('ficha') && pode('ALUNO_CONVITE')
        ? <Botao rotulo="Abrir acesso ao app" aoTocar={aoAbrirAcesso} />
        : !passo.acao && falhou ? <Botao rotulo="Tentar de novo" tipo="secundario" aoTocar={tentarDeNovo} /> : null;
  // Âmbar e vermelho com ícone (a cor nunca fala sozinha); neutro, só o texto.
  const IconeDoPasso = passo.tipo === 'perigo' ? TriangleAlert : passo.tipo === 'atencao' ? CircleAlert : null;
  const corDoPasso = passo.tipo === 'perigo' ? cores.perigo : cores.atencao;

  // A situação (Ativo, Inativo, Anonimizado) fica no cabeçalho da ficha (18/11), em todas as abas: aqui não se repete.
  // Com REGISTRO_LER e a busca das pastas e execuções em erro, os treinos ficam "—" com o motivo, nunca um zero.
  const treinosIndisponiveis = verRegistros && !!acompanhamento.erro && !dados;
  const prazo = planejamento?.vigente && dados ? prazoDaPasta(planejamento.vigente, dados.pastas, hoje, true) : null;
  const temFatos = verAtualizacao || !!treinos || treinosIndisponiveis;
  return (
    <View style={estilos.resumo}>
      <Cartao titulo="Próximo passo">
        {passo.carregando ? <Esqueleto cartoes={1} texto={passo.texto} /> : (
          <View style={estilos.passo}>
            <View style={estilos.passoTexto}>
              {IconeDoPasso ? <IconeDoPasso size={20} color={corDoPasso} strokeWidth={2} aria-hidden /> : null}
              <Texto style={estilos.frase}>{passo.texto}</Texto>
            </View>
            {acao}
          </View>
        )}
        {temFatos ? (
          <View style={[estilos.fatos, { borderTopColor: cores.divisor }]}>
            {/* Os três fatos são cartões de indicador filhos diretos da grade: mesma altura, nunca um sozinho na última linha. `minimo` 211 (como as grades de 4): o valor é `titulo` (26), não `destaque`, e com texto grande ainda cabem três colunas. */}
            <GradeDeIndicadores minimo={211}>
              {verAtualizacao ? (
                <CartaoDeIndicador rotulo="Atualização" valor={atualizacao.valor} estado={atualizacao.estado} motivo={atualizacao.motivo}
                  corDeCategoria={corDoFato(atualizacao.cor)} textual tamanho="medio" lugar="cartao" />
              ) : null}
              {treinos && 'semana' in treinos ? (
                <CartaoDeIndicador rotulo="Treinos registrados" valor={String(treinos.semana)} detalhe="nesta semana" tamanho="medio" lugar="cartao"
                  estado={treinos.semana === 0 ? 'zero' : 'valor'} corDeCategoria={corDoFato(corDosTreinosDoResumo(treinos.semana))} />
              ) : null}
              {treinos && 'semana' in treinos ? (
                <CartaoDeIndicador rotulo="Último registro" valor={treinos.ultimo} detalhe={treinos.escopo} textual tamanho="medio" lugar="cartao" />
              ) : null}
              {treinosIndisponiveis ? (
                <CartaoDeIndicador rotulo="Treinos registrados" valor="—" motivo="Não foi possível carregar" tamanho="medio" lugar="cartao" estado="indisponivel" />
              ) : null}
            </GradeDeIndicadores>
            {treinos && 'apoio' in treinos ? <Texto variante="suave" style={estilos.apoio}>{treinos.apoio}</Texto> : null}
          </View>
        ) : null}
      </Cartao>

      {tresColunas && sensivel ? <AvisoDeCuidadosNoResumo alunoId={aluno.id} aoVerCuidados={() => aoAbrirAba('ficha')} /> : null}

      {/* Planejamento e medição lado a lado no PC; em ultralarga, Atividade recente entra como 3ª coluna. */}
      <View style={estilos.linha}>
        {/* `preencher`: esticado na linha (ao lado da Atividade recente, em três colunas), o "Abrir pasta" fica no pé (15/12). */}
        <Cartao titulo="Planejamento" style={estilos.bloco} preencher>
          {acompanhamento.erro && !dados ? <MensagemErro texto={textoDoErro(acompanhamento.erro)} erro={acompanhamento.erro} tentarDeNovo={acompanhamento.recarregar} /> : null}
          {!dados && !acompanhamento.erro ? <Esqueleto cartoes={1} texto="Carregando as pastas" /> : null}
          {planejamento ? (
            // Sem atalho para o pé (nenhuma pasta), a frase fica no meio da sobra quando o cartão estica (15/12).
            <View style={[estilos.planejamento, planejamento.atalho && abas.includes('planos') ? null : estilos.noMeio]}>
              <Texto variante="rotulo">{planejamento.titulo}</Texto>
              {planejamento.vigente ? (
                <>
                  <Texto variante="bloco">{planejamento.vigente.titulo}</Texto>
                  <View style={estilos.periodo}>
                    <Texto variante="suave" numerico>{periodoCurto(planejamento.vigente.inicio, planejamento.vigente.fim, hoje)}</Texto>
                    {/* O prazo fica junto da pasta (guia de 11/11, pág. 13), com a mesma regra da lista de pastas. */}
                    {prazo ? <Selo texto={prazo.texto} tipo={prazo.tipo} Icone={ICONE_DO_SELO[prazo.tipo]} /> : null}
                  </View>
                  {semProxima ? (
                    <View style={estilos.periodo}>
                      <Texto>Sem próxima atualização</Texto>
                      {pode('PASTA_ALTERAR') && abas.includes('planos') ? (
                        <Botao rotulo="Adicionar" rotuloAcessivel="Adicionar atualização na pasta em uso" tipo="secundario" Icone={Plus}
                          aoTocar={() => confirmar(() => aoAbrirPasta(planejamento.vigente!.id))} />
                      ) : null}
                    </View>
                  ) : null}
                </>
              ) : planejamento.linha ? <Texto>{planejamento.linha}</Texto> : null}
              {emUso && planos && abas.includes('planos') ? (
                <AtalhosDosPlanos alunoId={aluno.id} pasta={emUso} planos={planos} cargas={cargas} falhou={listasQueFalharam}
                  aoAbrirPasta={() => aoAbrirPasta(emUso.id)} aoCriar={() => setGeracaoDosPlanos((g) => g + 1)} />
              ) : null}
              {/* Sem pasta nenhuma, o plano começa por ela: leva à aba Planos, onde está o "Nova pasta". */}
              {!dados?.pastas.length && !pasta && pode('PASTA_ALTERAR') && abas.includes('planos') ? (
                <View style={estilos.atalho}>
                  <Botao rotulo="Criar a primeira pasta" tipo="secundario" Icone={Plus} aoTocar={() => aoAbrirAba('planos')} />
                </View>
              ) : null}
              {planejamento.atalho && abas.includes('planos') ? (
                <View style={estilos.atalho}>
                  <Botao rotulo={planejamento.atalho.rotulo} tipo="fantasma" Icone={ChevronRight} aoTocar={() => {
                    const atalho = planejamento.atalho;
                    if (atalho && 'pastaId' in atalho) confirmar(() => aoAbrirPasta(atalho.pastaId));
                    else aoAbrirAba('planos');
                  }} />
                </View>
              ) : null}
            </View>
          ) : null}
        </Cartao>
        {sensivel ? <UltimaMedicao alunoId={aluno.id} aoVerEvolucao={abas.includes('evolucao') ? () => aoAbrirAba('evolucao') : null} /> : null}
        {tresColunas ? <AtividadeRecente alunoId={aluno.id} aoAbrirPasta={(p) => confirmar(() => aoAbrirPasta(p))} style={estilos.bloco} emColuna /> : null}
      </View>

      {!tresColunas && sensivel ? <AvisoDeCuidadosNoResumo alunoId={aluno.id} aoVerCuidados={() => aoAbrirAba('ficha')} /> : null}
      {!tresColunas ? <AtividadeRecente alunoId={aluno.id} aoAbrirPasta={(p) => confirmar(() => aoAbrirPasta(p))} /> : null}

      <CartaoGamificacaoDoAluno alunoId={aluno.id} />
    </View>
  );
}

const estilos = StyleSheet.create({
  resumo: { gap: espaco(3) },
  passo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5) },
  passoTexto: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1), flexGrow: 1, flexShrink: 1, flexBasis: 240 },
  frase: { flexShrink: 1 },
  fatos: { gap: espaco(1.5), borderTopWidth: StyleSheet.hairlineWidth, paddingTop: espaco(2) },
  apoio: { alignSelf: 'flex-end' },
  linha: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(3), alignItems: 'stretch' },
  bloco: { flexGrow: 1, flexShrink: 1, flexBasis: 280, minWidth: 0 },
  planejamento: { gap: espaco(0.5), flexGrow: 1 },
  noMeio: { justifyContent: 'center' },
  periodo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  atalho: { flexDirection: 'row', marginTop: 'auto', paddingTop: espaco(1) },
});
