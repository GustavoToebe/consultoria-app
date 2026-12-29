import { Link, router, type Href } from 'expo-router';
import { Clock, FilePlus, FileSignature, Link2, Smartphone, TriangleAlert, UsersRound } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { listarModelosDeContrato, previaDoContratoDoAluno } from '../../api/contratos';
import { obterPrazoDosContratos } from '../../api/contratosPrazo';
import { listarContratacoesDoAluno } from '../../api/rotas';
import { deixarParaONavegador, type CliqueDoNavegador } from '../../dominio/cliqueDeLink';
import {
  contratacoesParaEscolher, impedimentosDasFaltas, modalidadeDaContratacao, modeloPadraoDeContrato, quemAssinaNaFicha, REGRA_DE_QUEM_ASSINA,
  podeCompletarOCadastro, podeCompletarOResponsavel, textoDoPrazoParaAssinar, TEXTO_DO_MENOR_SEM_FINANCEIRO, type ImpedimentoDeGerar,
} from '../../dominio/contratos';
import { novoUid } from '../../dominio/uid';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { fontes } from '../../tema/tokens';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Esqueleto } from '../../ui/Esqueleto';
import { Vazio } from '../../ui/Estados';
import { comIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { useCarregar } from '../../ui/useCarregar';

const TITULO = 'Nenhum contrato ainda';
const ICONE_DE_QUEM = { ALUNO: Smartphone, PAR: UsersRound, RESPONSAVEL: Link2, SEM_DATA: TriangleAlert } as const;

/** O ⓘ do título "Contratos" no vazio: a regra completa de idades (na lista só vai a que vale para este aluno). */
export function RegraDeQuemAssina() {
  const { pagamentosHabilitados } = useSessao();
  // Sem o Financeiro só o aluno assina (D12): não há regra de idade a explicar.
  if (!pagamentosHabilitados) return null;
  return <DicaDeTexto rotulo="Quem assina o contrato" texto={REGRA_DE_QUEM_ASSINA.join(' ')} itens={comIcones(REGRA_DE_QUEM_ASSINA, [Smartphone, UsersRound, Link2])} />;
}

/**
 * Ficha › Contratos sem contrato (22/12): quem assina no caso deste aluno, o prazo da consultoria e, em âmbar e com o atalho,
 * o que impede gerar pelo modelo padrão, antes do clique. O botão continua ligado com um impedimento: a folha também gera
 * pelo "PDF próprio", que não usa modelo nem cadastro. Os avisos vêm da mesma prévia da folha (que nada grava); a consulta
 * que falha só tira a linha dela.
 */
export function SemContratos({ alunoId, alunoNome, dataNascimento, ativo, podeGerar, anonimizado, aoGerar }: {
  alunoId: string;
  alunoNome: string;
  dataNascimento?: string | null;
  ativo: boolean;
  podeGerar: boolean;
  anonimizado: boolean;
  aoGerar: () => void;
}) {
  const hoje = useHojeEmBrasilia();
  const { pode, pagamentosHabilitados } = useSessao();
  const [pedidoId] = useState(novoUid);
  const conferir = podeGerar && ativo;
  const comFinanceiro = pagamentosHabilitados && pode('FINANCEIRO_LER');
  const quem = quemAssinaNaFicha({ nome: alunoNome, dataNascimento, comResponsavel: pagamentosHabilitados }, hoje);
  const menorSemFinanceiro = (quem.quem === 'PAR' || quem.quem === 'RESPONSAVEL') && !comFinanceiro;

  const prazo = useCarregar(podeGerar ? 'prazo-dos-contratos' : null, () => obterPrazoDosContratos());
  const modelos = useCarregar(conferir ? 'gerar-contrato-modelos' : null, () => listarModelosDeContrato());
  const contratacoes = useCarregar(conferir && comFinanceiro ? `gerar-contrato-contratacoes:${alunoId}` : null, () => listarContratacoesDoAluno(alunoId));
  const { opcoes, padraoId } = contratacoesParaEscolher(contratacoes.dados);
  const contratacao = opcoes.find((c) => c.id === padraoId);
  const modelo = modeloPadraoDeContrato(modelos.dados ?? [], contratacao ? modalidadeDaContratacao(contratacao) : null);
  // Fora da função de busca: o compilador do React lê a propriedade a cada desenho, também antes de haver modelo.
  const modeloId = modelo?.id ?? '';
  const previa = useCarregar(modeloId && !menorSemFinanceiro && !contratacoes.carregando ? `${alunoId}:${modeloId}:${padraoId ?? ''}` : null,
    () => previaDoContratoDoAluno(alunoId, { pedidoId, modeloId, contratacaoId: padraoId }));

  if (!podeGerar) return <Vazio Icone={FileSignature} titulo={TITULO} nivel={3} texto={anonimizado ? undefined : 'Peça para quem cuida dos contratos.'} />;
  // Espera as consultas curtas: a lista nasce inteira e o botão não desce embaixo do dedo.
  if (prazo.carregando || modelos.carregando || contratacoes.carregando || previa.carregando) return <Esqueleto texto="Carregando os contratos" cartoes={1} />;

  const faltas = previa.dados?.faltas ?? [];
  const impedimentos: ImpedimentoDeGerar[] = !modelos.dados ? []
    : menorSemFinanceiro ? [{ onde: 'PERFIL', texto: TEXTO_DO_MENOR_SEM_FINANCEIRO }]
      : !modelo ? [{ onde: 'MODELOS', texto: modelos.dados.some((m) => !m.arquivadoEm) ? 'Tag desconhecida no modelo' : 'Nenhum modelo de contrato' }]
        // Com mais de uma contratação ativa quem escolhe é a folha: não é falta.
        : impedimentosDasFaltas(faltas, comFinanceiro).filter((i) => i.onde !== 'CONTRATACAO' || opcoes.length === 0 || !!padraoId);

  const naFicha = (texto: string, editar = false) => (
    <Atalho texto={texto} href={{ pathname: '/treinador/alunos/[id]', params: { id: alunoId, aba: 'ficha', ...(editar ? { editar: '1' } : null) } }}
      aoTocar={() => router.setParams({ aba: 'ficha', ...(editar ? { editar: '1' } : null) })} />
  );
  const atalhoDe = (i: ImpedimentoDeGerar) => {
    if (i.onde === 'MODELOS') return <Atalho texto={i.texto.startsWith('Tag') ? 'Corrigir o modelo' : 'Criar modelo'} href="/treinador/contratos" aoTocar={() => router.push('/treinador/contratos')} />;
    if (i.onde === 'CADASTRO') return podeCompletarOCadastro(faltas, pode) ? naFicha('Completar o cadastro', true) : null;
    if (i.onde === 'RESPONSAVEL') return podeCompletarOResponsavel(faltas, pode) ? naFicha('Completar o responsável') : null;
    return i.onde === 'CONTRATACAO' && pode('FINANCEIRO_ALTERAR') ? naFicha('Ver o plano contratado') : null;
  };
  const aviso = (texto: string, atalho: React.ReactNode): ItemComIcone => ({ icone: TriangleAlert, tom: 'aviso', texto: atalho ? <>{texto}. {atalho}</> : `${texto.replace(/\.$/, '')}.` });

  const itens: ItemComIcone[] = [
    quem.quem === 'SEM_DATA' ? aviso(quem.texto, pode('ALUNO_ALTERAR') ? naFicha('Completar na ficha', true) : null) : { icone: ICONE_DE_QUEM[quem.quem], texto: quem.texto },
    ...(prazo.dados ? [{ icone: Clock, texto: textoDoPrazoParaAssinar(prazo.dados.prazoDias) }] : []),
    ...impedimentos.map((i) => aviso(i.texto, atalhoDe(i))),
  ];
  return (
    <Vazio Icone={FileSignature} titulo={TITULO} nivel={3} itens={itens}
      acao={{ rotulo: 'Gerar contrato', tipo: 'acao', Icone: FilePlus, desabilitado: !ativo, motivo: 'Aluno inativo. Reative para gerar um contrato.', aoTocar: aoGerar }} />
  );
}

/** Link no meio da frase: endereço de verdade (nova guia) e, no clique simples, a troca de aba ou de tela. */
function Atalho({ texto, href, aoTocar }: { texto: string; href: Href; aoTocar: () => void }) {
  const { cores } = useTema();
  return (
    <Link href={href} accessibilityRole="link" style={[estilos.link, { color: cores.texto }]}
      onPress={(clique: CliqueDoNavegador & { preventDefault?: () => void }) => {
        if (deixarParaONavegador(clique)) return;
        clique.preventDefault?.();
        aoTocar();
      }}>
      {texto}
    </Link>
  );
}

const estilos = StyleSheet.create({
  link: { fontFamily: fontes.semi, textDecorationLine: 'underline' },
});
