import { useState } from 'react';
import { useWindowDimensions } from 'react-native';

import { listarAlunos, listarPastas, listarPlanos } from '../api/rotas';
import type { TipoPlano } from '../api/tipos';
import { dadosEmDia } from '../dominio/dadosEmDia';
import { destinosParaAplicar, SEM_PASTA_PARA_APLICAR, unicaPastaAberta } from '../dominio/modelos';
import { useSessao } from '../sessao/SessaoProvider';
import { LARGURA_MENU_LATERAL } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Escolha } from '../ui/Escolha';
import { EscolhaEmFolha } from '../ui/EscolhaEmFolha';
import { Esqueleto } from '../ui/Esqueleto';
import { Alerta, MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';

/** Alunos por página de `GET /alunos` (igual à API e à lista de alunos). */
const TAMANHO_PAGINA = 30;

/**
 * Estado de "para qual aluno e em qual pasta": aplicar um modelo e copiar um plano usam as mesmas regras. As listas só
 * valem para a busca, a página e o aluno em tela: enquanto a nova chega, nada da anterior fica para escolher (senão
 * dava para tocar num aluno de outra página ou numa pasta do aluno anterior).
 */
export function useEscolhaDeAlunoEPasta({ alunoInicial, excluirAlunoId, soAluno = false, tipos = [] }: {
  alunoInicial?: string;
  excluirAlunoId?: string;
  /** Só o aluno (a cópia da pasta inteira sempre cria uma pasta nova no destino): não busca nem pede a pasta. */
  soAluno?: boolean;
  /** Tipos de plano que vão ser enviados: decidem se a única pasta aberta já vem marcada. */
  tipos?: readonly TipoPlano[];
} = {}) {
  const { pode } = useSessao();
  const [busca, setBusca] = useState('');
  const [alunoId, setAlunoId] = useState(alunoInicial ?? '');
  // Nulo = o treinador ainda não escolheu; vazio = criar pasta nova.
  const [pastaEscolhida, setPastaEscolhida] = useState<string | null>(null);
  const [pagina, setPagina] = useState(0);
  // O nome do aluno escolhido fica guardado: a lista muda com a busca e a página.
  const [nomeEscolhido, setNomeEscolhido] = useState<string | null>(null);
  const alunos = useCarregar(`alunos-destino:${busca}:${pagina}`, () => listarAlunos({ busca, pagina }));
  const doAlunos = dadosEmDia(alunos.dados, alunos.carregando);
  const itens = (doAlunos?.itens ?? []).filter((a) => a.id !== excluirAlunoId);
  const temMais = !!doAlunos && doAlunos.itens.length > 0 && pagina * TAMANHO_PAGINA + doAlunos.itens.length < doAlunos.total;
  const pastas = useCarregar(soAluno ? null : `pastas-destino:${alunoId}`, () => (alunoId ? listarPastas(alunoId) : Promise.resolve([])));
  const doAluno = alunoId ? dadosEmDia(pastas.dados, pastas.carregando) ?? null : null;
  // Os planos só importam com exatamente uma pasta aberta. Falha (ou sem permissão de ler o tipo) = nada marcado.
  const unica = tipos.length ? unicaPastaAberta(doAluno) : null;
  const planos = useCarregar(unica ? `planos-destino:${alunoId}:${unica.id}:${tipos.join()}` : null, () =>
    Promise.all(tipos.map((t) => listarPlanos(t, alunoId))).then((listas) => listas.flat()));
  const carregandoPastas = !soAluno && !!alunoId && (pastas.carregando || planos.carregando);
  const destinos = destinosParaAplicar(pode('PASTA_ALTERAR'), planos.carregando ? null : doAluno, undefined, unica ? dadosEmDia(planos.dados, planos.carregando) ?? null : null);
  const escolhido = pastaEscolhida ?? destinos.padrao;
  const destino = escolhido ?? '';
  const motivo = !alunoId
    ? 'Escolha o aluno.'
    : soAluno
      ? undefined
      : carregandoPastas
        ? 'Carregando as pastas do aluno.'
        : destinos.semDestino
          ? 'Este aluno não tem pasta aberta para receber a cópia.'
          : escolhido === null
            ? 'Escolha a pasta onde a cópia entra.'
            : undefined;
  return {
    alunoInicial,
    soAluno,
    alunoId,
    /** Pasta de destino; vazio = criar pasta nova (só com `PASTA_ALTERAR`). Só vale com `destinoEscolhido`. */
    destino,
    /** O destino já foi escolhido (ou veio marcado porque não havia o que escolher). */
    destinoEscolhido: escolhido !== null,
    destinos,
    motivo,
    nomeDoAluno: alunos.dados?.itens.find((a) => a.id === alunoId)?.nome ?? nomeEscolhido,
    // O resto é do que `EscolhaDeAlunoEPasta` desenha.
    alunos,
    itens,
    temMais,
    busca,
    pagina,
    pastas,
    carregandoPastas,
    mudarBusca: (v: string) => { setBusca(v); setPagina(0); },
    mudarPagina: setPagina,
    escolherAluno: (id: string) => {
      setAlunoId(id);
      setPastaEscolhida(null);
      setNomeEscolhido(alunos.dados?.itens.find((a) => a.id === id)?.nome ?? null);
    },
    escolherPasta: setPastaEscolhida,
  };
}

/** Aluno (a não ser que venha fixo) e, depois dele, o destino da cópia. */
export function EscolhaDeAlunoEPasta({ escolha }: { escolha: ReturnType<typeof useEscolhaDeAlunoEPasta> }) {
  const { alunos, pastas, destinos } = escolha;
  // No celular o nome da pasta não cabe no botão: o aviso logo acima já o diz.
  const celular = useWindowDimensions().width < LARGURA_MENU_LATERAL;
  return (
    <>
      {!escolha.alunoInicial ? (
        <EscolhaEmFolha
          rotulo="Aluno"
          titulo="Escolher aluno"
          valor={escolha.alunoId}
          rotuloDoValor={escolha.nomeDoAluno ?? 'Escolher'}
          opcoes={escolha.itens.map((a) => ({ valor: a.id, rotulo: a.nome }))}
          aoMudar={escolha.escolherAluno}
          busca={{ valor: escolha.busca, rotulo: 'Buscar aluno', aoMudar: escolha.mudarBusca }}
          textoVazio="Nenhum aluno encontrado."
          carregando={alunos.carregando}
          rodape={
            <>
              {escolha.pagina > 0 || escolha.temMais ? (
                <LinhaDeAcoes>
                  {escolha.pagina > 0 ? <Botao rotulo="Alunos anteriores" tipo="secundario" desabilitado={alunos.carregando} motivo="Carregando os alunos." aoTocar={() => escolha.mudarPagina(escolha.pagina - 1)} /> : null}
                  {escolha.temMais ? <Botao rotulo="Próximos alunos" tipo="secundario" aoTocar={() => escolha.mudarPagina(escolha.pagina + 1)} /> : null}
                </LinhaDeAcoes>
              ) : null}
              {alunos.erro ? <MensagemErro texto={textoDoErro(alunos.erro)} tentarDeNovo={alunos.recarregar} /> : null}
            </>
          }
        />
      ) : null}
      {escolha.soAluno ? null : (
        <>
          {escolha.carregandoPastas ? <Esqueleto texto="Carregando pastas" cartoes={1} /> : null}
          {escolha.alunoId && !escolha.carregandoPastas && !destinos.semDestino ? <Escolha rotulo="Onde a cópia entra" valor={escolha.destinoEscolhido ? escolha.destino : null} opcoes={destinos.opcoes} aoMudar={escolha.escolherPasta} /> : null}
          {destinos.sugerida && escolha.destinoEscolhido && !escolha.destino ? (
            <Alerta tom="atencao" texto={`Este aluno já tem a pasta ${destinos.sugerida.titulo}. A pasta nova fica separada.`}>
              <Botao rotulo={celular ? 'Usar esta pasta' : `Usar a pasta ${destinos.sugerida.titulo}`}
                rotuloAcessivel={celular ? `Usar esta pasta: ${destinos.sugerida.titulo}` : undefined} tipo="secundario" aoTocar={() => escolha.escolherPasta(destinos.sugerida!.id)} />
            </Alerta>
          ) : null}
          {escolha.alunoId && !escolha.carregandoPastas && destinos.semDestino ? <Texto>{SEM_PASTA_PARA_APLICAR}</Texto> : null}
          {pastas.erro ? <MensagemErro texto={textoDoErro(pastas.erro)} tentarDeNovo={pastas.recarregar} /> : null}
        </>
      )}
    </>
  );
}
