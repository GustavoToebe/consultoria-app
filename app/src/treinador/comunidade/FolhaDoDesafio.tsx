import { useRef, useState } from 'react';
import { StyleSheet, type TextInput, View } from 'react-native';

import { alterarDesafio, criarDesafio } from '../../api/comunidade';
import type { CriterioDaMarca, Desafio, PodResumo, TipoDoDesafio } from '../../api/comunidadeTipos';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import {
  type CampoDoDesafio, CRITERIO_DO_DESAFIO, DESAFIO_DESCRICAO_MAXIMA, DESAFIO_TEXTO_MAXIMO, DESAFIO_TITULO_MAXIMO, errosDoDesafio, NOME_DO_TIPO, pedidoDoDesafio,
  rascunhoDoDesafio, type RascunhoDoDesafio, TENTATIVAS_MAXIMO,
} from '../../dominio/desafios';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_FOLHA_LARGA } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { CampoData, CampoNumerico, Interruptor } from '../../ui/Campos';
import { CamposEmLinha, ParDeDatas } from '../../ui/CamposEmLinha';
import { focarPrimeiroComErro, separarErros } from '../../ui/erros';
import { Escolha } from '../../ui/Escolha';
import { EscolhaEmCartoes } from '../../ui/EscolhaEmCartoes';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';
import { FolhaBiblioteca } from '../treino/FolhaBiblioteca';
import { CampoDaCarga } from './CampoDaCarga';

const CAMPOS: CampoDoDesafio[] = ['titulo', 'exercicioId', 'criterio', 'cargaDefinidaKg', 'descricao', 'inicio', 'fim', 'podId', 'tentativasMaximas', 'premio', 'empate'];
const TIPOS: { valor: TipoDoDesafio; titulo: string; descricao: string }[] = [
  { valor: 'CONSTANCIA', titulo: NOME_DO_TIPO.CONSTANCIA, descricao: 'Quem treina mais no período. A contagem é automática.' },
  { valor: 'MARCA', titulo: NOME_DO_TIPO.MARCA, descricao: 'A melhor marca num exercício, com vídeo que você valida. Só para maiores de 18 anos.' },
];

/** Criar ou editar o rascunho de um campeonato. Monta a cada abertura; publicar é no detalhe, com confirmação. */
export function FolhaDoDesafio({ original, grupos, aoFechar, aoSalvar }: {
  original?: Desafio;
  grupos: readonly PodResumo[];
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  const { pode } = useSessao();
  const [inicial] = useState(() => rascunhoDoDesafio(original));
  const [r, setR] = useState(inicial);
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [escolhendo, setEscolhendo] = useState(false);
  const [errosApi, setErrosApi] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const { fechar, aviso } = useFecharComAviso(true, JSON.stringify(r) !== JSON.stringify(inicial), aoFechar);
  const refTitulo = useRef<TextInput>(null);
  const refExercicioId = useRef<View>(null);
  const refCargaDefinidaKg = useRef<TextInput>(null);
  const refDescricao = useRef<TextInput>(null);
  const refInicio = useRef<TextInput>(null);
  const refFim = useRef<TextInput>(null);
  const refTentativasMaximas = useRef<TextInput>(null);
  const refPremio = useRef<TextInput>(null);
  const refEmpate = useRef<TextInput>(null);
  /** Na ordem da tela. */
  const focarNoErro = (campos: Record<string, string>) => focarPrimeiroComErro(campos, [
    ['titulo', refTitulo], ['exercicioId', refExercicioId], ['cargaDefinidaKg', refCargaDefinidaKg], ['descricao', refDescricao], ['inicio', refInicio],
    ['fim', refFim], ['tentativasMaximas', refTentativasMaximas], ['premio', refPremio], ['empate', refEmpate],
  ]);

  const erros = errosDoDesafio(r);
  const erroDe = (c: CampoDoDesafio) => (tentou ? erros[c] : undefined) ?? errosApi[c];
  const mudar = <C extends CampoDoDesafio>(campo: C) => (valor: RascunhoDoDesafio[C]) => {
    setR((atual) => ({ ...atual, [campo]: valor }));
    setErrosApi({});
  };
  const marca = r.tipo === 'MARCA';

  const salvar = async () => {
    setTentou(true);
    if (salvando) return;
    if (Object.keys(erros).length) return focarNoErro(erros);
    setSalvando(true);
    setErroGeral(null);
    try {
      const corpo = pedidoDoDesafio(r);
      if (original) await alterarDesafio(original.id, corpo);
      else await criarDesafio(corpo);
      aoSalvar();
    } catch (e) {
      const { campos, geral } = separarErros(e, CAMPOS);
      setErrosApi(campos);
      setErroGeral(geral);
      setSalvando(false);
      focarNoErro(campos);
    }
  };

  const podeEscolher = pode('BIBLIOTECA_LER');
  const erroDoExercicio = erroDe('exercicioId');

  return (
    <Folha visivel titulo={original ? 'Editar campeonato' : 'Novo campeonato'} largura={LARGURA_FOLHA_LARGA} telaCheiaNoCelular aoFechar={fechar}
      statusDoRodape={erroGeral ? <MensagemErro texto={erroGeral} /> : undefined}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
          <Botao rotulo="Salvar rascunho" tipo="primario" carregando={salvando} aoTocar={() => void salvar()} />
        </>
      )}>
      <View style={estilos.secoes}>
        <EscolhaEmCartoes rotulo="Tipo de campeonato" opcoes={TIPOS} valor={r.tipo} aoMudar={mudar('tipo')} />

        <View style={estilos.campos}>
          <Campo ref={refTitulo} rotulo="Nome" valor={r.titulo} aoMudar={mudar('titulo')} erro={erroDe('titulo')} maxLength={DESAFIO_TITULO_MAXIMO} />
          {marca ? (
            <>
              <View style={estilos.exercicio}>
                <Texto variante="rotulo">Exercício</Texto>
                {r.exercicioNome ? <Texto variante="subtitulo">{r.exercicioNome}</Texto> : null}
                <View style={estilos.botao}>
                  <Botao ref={refExercicioId} rotulo={r.exercicioId ? 'Trocar exercício' : 'Escolher exercício'} tipo="secundario" desabilitado={!podeEscolher}
                    motivo="Seu perfil não abre a Biblioteca." aoTocar={() => setEscolhendo(true)} />
                </View>
                {erroDoExercicio ? <MensagemDeErro erro={erroDoExercicio} /> : null}
              </View>
              <Escolha<CriterioDaMarca> rotulo="O que vale" valor={r.criterio} aoMudar={mudar('criterio')} erro={erroDe('criterio')}
                opcoes={[{ valor: 'CARGA', rotulo: 'Maior carga' }, { valor: 'REPETICOES', rotulo: 'Mais repetições' }]} />
              {r.criterio === 'REPETICOES' ? (
                <CampoDaCarga ref={refCargaDefinidaKg} rotulo="Carga definida" valor={r.cargaDefinidaKg} aoMudar={mudar('cargaDefinidaKg')}
                  erro={erroDe('cargaDefinidaKg')} ajuda="Vale quem usar esta carga ou mais. Use 0 para o peso do corpo." />
              ) : null}
            </>
          ) : <Texto variante="suave">{CRITERIO_DO_DESAFIO}</Texto>}
          <Campo ref={refDescricao} rotulo={marca ? 'Regras de execução' : 'Descrição (opcional)'} valor={r.descricao} aoMudar={mudar('descricao')}
            erro={erroDe('descricao')} linhas={marca ? 4 : 3} maxLength={DESAFIO_DESCRICAO_MAXIMA}
            ajuda={marca ? 'O aluno aceita as regras antes de enviar, e você as vê ao lado do vídeo.' : undefined} />
        </View>

        <View style={estilos.campos}>
          <ParDeDatas>
            <CampoData ref={refInicio} rotulo="Início" valor={r.inicio} aoMudar={mudar('inicio')} erro={erroDe('inicio')} />
            <CampoData ref={refFim} rotulo="Término" valor={r.fim} aoMudar={mudar('fim')} erro={erroDe('fim')} />
          </ParDeDatas>
          <CamposEmLinha minimo={220}>
            {grupos.length ? (
              <EscolhaSuspensa rotulo="Quem pode participar" valor={r.podId} aoMudar={mudar('podId')}
                opcoes={[{ valor: '', rotulo: 'Todos os alunos' }, ...grupos.map((g) => ({ valor: g.id, rotulo: g.nome }))]} />
            ) : null}
            {marca ? (
              <CampoNumerico ref={refTentativasMaximas} rotulo="Tentativas por aluno" inteiro valor={r.tentativasMaximas}
                aoMudar={mudar('tentativasMaximas')} erro={erroDe('tentativasMaximas')} ajuda={`De 1 a ${TENTATIVAS_MAXIMO}. Vale a melhor validada.`} />
            ) : null}
          </CamposEmLinha>
          {marca ? (
            <>
              <Interruptor rotulo="Esconder o placar até o resultado" valor={r.placarEscondido} aoMudar={mudar('placarEscondido')}
                ajuda="Os alunos só veem as marcas dos outros quando você encerrar." />
              <Interruptor rotulo="Separar masculino e feminino" valor={r.separaPorSexo} aoMudar={mudar('separaPorSexo')}
                ajuda="Além do geral. Usa o sexo do cadastro; quem não tem aparece só no geral." />
            </>
          ) : null}
        </View>

        <View style={estilos.campos}>
          <Campo ref={refPremio} rotulo="Prêmio" valor={r.premio} aoMudar={mudar('premio')} erro={erroDe('premio')} linhas={2}
            maxLength={DESAFIO_TEXTO_MAXIMO} ajuda="Só o texto: o app não paga nem cobra nada." />
          <Campo ref={refEmpate} rotulo={marca ? 'No empate (opcional)' : 'No empate'} valor={r.empate} aoMudar={mudar('empate')} erro={erroDe('empate')}
            linhas={2} maxLength={DESAFIO_TEXTO_MAXIMO} ajuda="Quem empata divide a colocação. Diga como fica o prêmio." />
        </View>
        <Texto variante="suave">Depois de publicado, o campeonato não muda mais.</Texto>
      </View>
      <FolhaBiblioteca visivel={escolhendo} soDaBiblioteca aoFechar={() => setEscolhendo(false)} aoEscolher={([e]) => {
        setEscolhendo(false);
        if (e && 'id' in e && e.id) { const { id, nome } = e; setR((atual) => ({ ...atual, exercicioId: id, exercicioNome: nome })); setErrosApi({}); }
      }} />
      {aviso}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  secoes: { gap: espaco(4) },
  campos: { gap: espaco(2) },
  exercicio: { gap: espaco(0.5) },
  botao: { alignItems: 'flex-start' },
});
