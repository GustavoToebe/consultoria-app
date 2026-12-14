import { ArrowLeftRight, Trash2 } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import type { TextInput } from 'react-native';

import { ErroApi } from '../../api/cliente';
import type { ItemDeAtualizacao, OpcaoQuestionario } from '../../api/tipos';
import { hojeIso, SEM_DADO } from '../../dominio/formatos';
import {
  errosDoItem, frequenciaDoItem, frequenciasParaAdicionar, nomeDoItem, RASCUNHO_INICIAL, SEMANAS_MAXIMAS,
  type ContextoDoItem, type RascunhoDoItem,
} from '../../dominio/itensDeAtualizacao';
import { opcoesDoSeletor, textoDoQuestionarioEscolhido } from '../../dominio/seletorQuestionario';
import { Botao } from '../../ui/Botao';
import { CampoData, CampoNumerico } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { OPCOES_PARA_BUSCAR } from '../../ui/EscolhaEmFolha';
import { MensagemErro } from '../../ui/Estados';
import { errosPorCampo, focarPrimeiroComErro, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDaLista, type SeloDaLinha } from '../../ui/LinhaDaLista';
import { Texto } from '../../ui/Texto';

/** "Sem escolha" do questionário de um item: vale o do aluno (na ficha), senão o padrão da consultoria. */
export const QUESTIONARIO_DO_ALUNO = 'O mesmo do aluno';
const AJUDA_DAS_SEMANAS = '1 = toda semana; 2 = a cada 15 dias.';
const QUESTIONARIO_SAIU = 'Este questionário não está mais disponível. Escolha outro.';

/** O que pode faltar na tela para o texto do questionário: sem as opções (403 ou carregando), o nome não é conhecido. */
export const textoDoQuestionarioDoItem = (questionarioId: string | null | undefined, opcoes: readonly OpcaoQuestionario[] | null) =>
  !questionarioId ? QUESTIONARIO_DO_ALUNO : opcoes ? textoDoQuestionarioEscolhido(questionarioId, opcoes, QUESTIONARIO_DO_ALUNO) : SEM_DADO;

interface PropsDoFormulario {
  contexto: ContextoDoItem;
  /** Os itens que já estão na lista (o "No fim do período" só aparece sem um). */
  itens: readonly Pick<ItemDeAtualizacao, 'tipo'>[];
  /** Questionários publicados e ativos; nulo = sem acesso às opções (o item fica com o do aluno). */
  opcoes: readonly OpcaoQuestionario[] | null;
  aoFechar: () => void;
  /** Grava (pasta) ou só junta à lista da tela (padrão). Rejeitar com o erro da API mostra o erro no campo dele. */
  aoAdicionar: (rascunho: RascunhoDoItem) => Promise<void>;
  /** 409 `QUESTIONARIO_INDISPONIVEL`: as opções mudaram (arquivado depois de a lista abrir). */
  aoQuestionarioIndisponivel?: () => void;
}

/**
 * "Adicionar atualização" (padrão P1 de `docs/design-e-front.md` 4.6: folha com corpo rolável e rodapé fixo), na Folha da
 * pasta e na lista padrão de Configurações › Padrões do acompanhamento: a frequência, N ou a data e o questionário. As datas
 * não são calculadas aqui (só a API gera, D6): na pasta elas aparecem no cartão depois de gravar. O botão fica travado com o
 * motivo enquanto falta algo; o erro da API (422 por campo, 409 do questionário) volta ao campo e o foco vai ao primeiro.
 */
export function FormItemDeAtualizacao({ contexto, itens, opcoes, aoFechar, aoAdicionar, aoQuestionarioIndisponivel }: PropsDoFormulario) {
  const [hoje] = useState(hojeIso);
  const [r, setR] = useState<RascunhoDoItem>(RASCUNHO_INICIAL);
  const [semanasLegivel, setSemanasLegivel] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const refTipo = useRef<{ focus: () => void } | null>(null);
  const refSemanas = useRef<TextInput | null>(null);
  const refData = useRef<TextInput | null>(null);
  const frequencias = frequenciasParaAdicionar(itens, contexto);
  const locais = errosDoItem(r, contexto, hoje);
  const daApi = errosPorCampo(erro);
  const questionarioSaiu = erro instanceof ErroApi && erro.codigo === 'QUESTIONARIO_INDISPONIVEL';
  // O erro da API vale até a pessoa mexer de novo (`mudar` limpa); a conferência local, enquanto o valor estiver errado.
  const erroDoTipo = daApi.tipo ?? null;
  const erroDasSemanas = daApi.semanas ?? (r.semanas !== null ? locais.semanas : undefined) ?? null;
  const erroDaData = daApi.data ?? (r.data.length >= 10 ? locais.data : undefined) ?? null;
  const geral = erro && !erroDoTipo && !daApi.semanas && !daApi.data && !questionarioSaiu ? textoDoErro(erro) : null;
  // O campo das semanas desmonta ao trocar de frequência sem avisar a validade (e volta com o último número lido): o texto
  // ilegível só trava com ele na tela, e trocar a frequência zera a marca.
  const motivo = r.tipo === 'SEMANAS' && !semanasLegivel ? 'Use só números inteiros nas semanas.' : locais.semanas ?? locais.data ?? null;

  const mudar = (parte: Partial<RascunhoDoItem>) => { setErro(null); setR((atual) => ({ ...atual, ...parte })); };
  const adicionar = () => {
    if (motivo || salvando) return;
    setSalvando(true);
    setErro(null);
    aoAdicionar(r).then(
      () => setSalvando(false),
      (e: unknown) => {
        setSalvando(false);
        setErro(e);
        if (e instanceof ErroApi && e.codigo === 'QUESTIONARIO_INDISPONIVEL') aoQuestionarioIndisponivel?.();
        focarPrimeiroComErro(errosPorCampo(e), [['tipo', refTipo], ['semanas', refSemanas], ['data', refData]]);
      },
    );
  };

  const listaDeQuestionarios = opcoes ? opcoesDoSeletor(opcoes, QUESTIONARIO_DO_ALUNO) : null;
  return (
    <Folha visivel titulo="Adicionar atualização" aoFechar={aoFechar}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
        <Botao rotulo="Adicionar atualização" aoTocar={adicionar} carregando={salvando} desabilitado={!!motivo} motivo={motivo ?? undefined} />
      </>}>
      <Texto variante="suave">
        {contexto.tipo === 'pasta'
          ? 'As datas aparecem na pasta depois de adicionar. A recorrente começa no início da pasta e não cria datas que já passaram.'
          : 'Vale para as pastas novas. As pastas que já existem não mudam.'}
      </Texto>
      <Escolha<RascunhoDoItem['tipo']> ref={refTipo} rotulo="Frequência" valor={r.tipo} opcoes={frequencias.map((f) => ({ ...f }))} erro={erroDoTipo}
        aoMudar={(tipo) => { setSemanasLegivel(true); mudar({ tipo }); }} />
      {r.tipo === 'SEMANAS' ? (
        <CampoNumerico ref={refSemanas} rotulo="A cada quantas semanas" inteiro valor={r.semanas} ajuda={AJUDA_DAS_SEMANAS} erro={erroDasSemanas}
          aoMudar={(semanas) => mudar({ semanas })} aoValidade={setSemanasLegivel} rotuloAcessivel={`A cada quantas semanas, de 1 a ${SEMANAS_MAXIMAS}`} />
      ) : null}
      {r.tipo === 'DATA' ? (
        <CampoData ref={refData} rotulo="Data" nome="Data da atualização" regra="PLANEJAMENTO" valor={r.data} erro={erroDaData} aoMudar={(data) => mudar({ data })} />
      ) : null}
      {listaDeQuestionarios ? (
        <EscolhaSuspensa<string | null> rotulo="Questionário" valor={r.questionarioId} opcoes={listaDeQuestionarios} aoMudar={(questionarioId) => mudar({ questionarioId })}
          semBusca={listaDeQuestionarios.length <= OPCOES_PARA_BUSCAR} rotuloDaBusca="Buscar questionário" textoVazio="Nenhum questionário encontrado." />
      ) : <Texto variante="suave">Questionário: {QUESTIONARIO_DO_ALUNO.toLowerCase()}.</Texto>}
      {questionarioSaiu ? <MensagemErro texto={QUESTIONARIO_SAIU} /> : null}
      {geral ? <MensagemErro texto={geral} erro={erro} /> : null}
    </Folha>
  );
}

interface PropsDaLinha {
  item: Pick<ItemDeAtualizacao, 'tipo'> & { semanas?: number | null; data?: string | null; questionarioId?: string | null };
  opcoes: readonly OpcaoQuestionario[] | null;
  /** Sem isto, a linha é só leitura (sem `PASTA_ALTERAR` ou `MARCA_ALTERAR`). */
  alterar?: {
    /** Troca o questionário; resolve depois de gravar (ou de mudar a lista da tela). O erro é de quem chama. */
    aoTrocarQuestionario: (questionarioId: string | null) => Promise<void>;
    aoRemover: () => void;
    /** Outra alteração da lista em andamento: as ações esperam. */
    ocupado?: boolean;
  };
  metadados?: string;
  selos?: SeloDaLinha[];
  /** Ações antes das de alterar ("Revisar atualização", "Ver datas"). */
  acoes?: ReactNode;
  /** As datas do item, abertas embaixo da linha, dentro da mesma borda. */
  children?: ReactNode;
}

/**
 * Um item da lista de atualizações (a mesma peça na pasta e na lista padrão): a frequência no título, o questionário
 * embaixo e, à direita, "Trocar questionário" (a lista do `EscolhaSuspensa`, colada no PC, folha no celular) e a lixeira com
 * o nome. Ícones e não botões com texto: na lista padrão a coluna tem 460 px e dois botões escritos espremiam o nome.
 */
export function LinhaDoItemDeAtualizacao({ item, opcoes, alterar, metadados, selos, acoes, children }: PropsDaLinha) {
  const [trocando, setTrocando] = useState<{ id: string | null } | undefined>(undefined);
  const nome = nomeDoItem(item);
  const questionario = trocando ? 'Salvando…' : textoDoQuestionarioDoItem(item.questionarioId, opcoes);
  const ocupado = !!alterar?.ocupado || trocando !== undefined;
  const lista = opcoes ? opcoesDoSeletor(opcoes, QUESTIONARIO_DO_ALUNO) : null;
  // Escolhido que saiu das opções (arquivado): uma opção a mais com o texto de sempre, como no `SeletorDeQuestionario`.
  const comEscolhido = lista && item.questionarioId && !lista.some((o) => o.valor === item.questionarioId)
    ? [{ valor: item.questionarioId, rotulo: textoDoQuestionarioDoItem(item.questionarioId, opcoes) }, ...lista] : lista;
  const trocar = (id: string | null) => {
    if (!alterar || ocupado || id === (item.questionarioId ?? null)) return;
    setTrocando({ id });
    alterar.aoTrocarQuestionario(id).finally(() => setTrocando(undefined));
  };
  return (
    <LinhaDaLista titulo={frequenciaDoItem(item)} metadados={metadados} descricao={`Questionário: ${questionario}`} selos={selos}
      acoes={acoes || alterar ? <>
        {acoes}
        {alterar && comEscolhido ? (
          <EscolhaSuspensa<string | null> rotulo={`Questionário da ${nome.toLowerCase()}`} valor={trocando ? trocando.id : item.questionarioId ?? null} opcoes={comEscolhido}
            aoMudar={trocar} semBusca={comEscolhido.length <= OPCOES_PARA_BUSCAR} rotuloDaBusca="Buscar questionário" textoVazio="Nenhum questionário encontrado."
            gatilho={(g) => <IconeBotao Icone={ArrowLeftRight} moldura rotulo={`Trocar questionário da ${nome.toLowerCase()}`} aoTocar={g.abrir}
              desabilitado={ocupado} motivo="Aguarde a alteração anterior." />} />
        ) : null}
        {alterar ? <IconeBotao Icone={Trash2} moldura rotulo={`Remover ${nome.toLowerCase()}`} aoTocar={alterar.aoRemover}
          desabilitado={ocupado} motivo="Aguarde a alteração anterior." /> : null}
      </> : undefined}>
      {children}
    </LinhaDaLista>
  );
}
