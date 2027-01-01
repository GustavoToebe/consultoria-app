import { Check, Search } from 'lucide-react-native';
import { type ReactNode, type Ref, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, TextInput } from 'react-native';

import { alterarCuidado, listarAlimentos, registrarCuidado } from '../api/rotas';
import type { Alergeno, Alimento, Cuidado, LadoDoCorpo, NivelDoCuidado, RegiaoDoCorpo, TipoDeCuidado } from '../api/tipos';
import { ToggleGroup, ToggleGroupItem } from '../components/ui/toggle-group';
import { hojeEmBrasilia } from '../dominio/agendaPresencial';
import {
  alergenosDoTipo, analisarCuidado, camposDoTipo, colunasDaGrade, cuidadoAlterado, escolherAlvo, escolherRegiao, formularioDoCuidado, LADOS,
  LIMITE_DA_ANOTACAO, LIMITE_DA_GRAVIDADE, LIMITE_DA_ORIENTACAO, LIMITE_DA_REGIAO, LIMITE_DO_NOME_DO_ALIMENTO, LIMITE_DO_QUE, NIVEIS, nivelEfetivo, REGIOES, temLado, TIPOS,
} from '../dominio/cuidados';
import { contagemDosGruposDeAlimento } from '../dominio/escolhaDoAlimento';
import { dataParaTela } from '../dominio/formatos';
import { ehDaTaco } from '../dominio/taco';
import { novoUid } from '../dominio/uid';
import { useFecharComAviso } from '../comunidade/useFecharComAviso';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, misturar, RAIO_CONTROLE } from '../tema/tokens';
import { AtalhoDeData } from '../ui/AtalhoDeData';
import { Botao } from '../ui/Botao';
import { useCarregarDaSessao } from '../ui/cacheDaSessao';
import { DicaDoBotao } from '../ui/DicaDoBotao';
import { Campo } from '../ui/Campo';
import { CampoData } from '../ui/Campos';
import { ContadorDeCaracteres } from '../ui/ContadorDeCaracteres';
import { Divisor } from '../ui/Divisor';
import { Escolha } from '../ui/Escolha';
import { EscolhaSuspensa } from '../ui/EscolhaSuspensa';
import { Alerta, MensagemErro } from '../ui/Estados';
import { codigoApi, separarErros, textoDoErro } from '../ui/erros';
import { Folha, LARGURA_FOLHA } from '../ui/Folha';
import { SeloDePrivacidade } from '../ui/RotuloDoCampo';
import { SeletorDeNota } from '../ui/SeletorDeNota';
import { Texto } from '../ui/Texto';
import { FolhaAlimentos } from './dieta/FolhaAlimentos';
import { CHAVE_DOS_ALIMENTOS } from './plano/cacheDosPlanos';

/** Como a folha mostra a situação: "Em recuperação" (só lesão) é um Ativo com a marca `emRecuperacao`. */
type SituacaoNaFolha = 'ATIVO' | 'EM_RECUPERACAO' | 'RESOLVIDO';

/** Os campos com lugar para o erro que a API apontar; o de outro campo vai para o alerta no fim da folha. */
const CAMPOS_COM_ERRO = ['nomeDoAlimento', 'oQue', 'regiaoTexto', 'inicio', 'fim'] as const;

const EXEMPLO: Partial<Record<TipoDeCuidado, string>> = {
  OUTRA_ALERGIA: 'Ex.: látex, picada de abelha', LESAO: 'Ex.: tendinite, entorse', DOR: 'Ex.: ao agachar', CONDICAO_DE_SAUDE: 'Ex.: pressão alta',
  CIRURGIA: 'Ex.: qual foi', MEDICAMENTO: 'Ex.: nome e como o aluno usa',
};

/** O que vale enquanto ninguém escolhe o nível (decisão 2 do plano: alergia e intolerância já têm um). */
function ajudaDoNivel(tipo: TipoDeCuidado | null): string {
  const padrao = tipo && nivelEfetivo({ tipo, nivel: null });
  return padrao ? `Sem escolher, vale “${NIVEIS.find((n) => n.valor === padrao)?.rotulo}”.` : 'Sem escolher, a ficha mostra “Definir nível”.';
}

/**
 * Cadastrar e Editar cuidado de saúde (`docs/planos/cuidados-de-saude.md`, A1), em três partes: O que é (os campos mudam com o
 * tipo, `camposDoTipo`), Como tratar (nível e orientação) e Anotação interna. O que não é do tipo fica guardado na folha e não é
 * enviado (`analisarCuidado`), então trocar o tipo por engano não perde nada. Salvar um "Falta confirmar" o confirma. Se outra
 * pessoa mudou o registro (409), nada digitado se perde: o alerta oferece descartar e recarregar. Salvar apagado diz o que
 * falta (`DicaDoBotao`); fechar com alteração pergunta "Sair sem salvar?". Nada disto vai a log: é dado sensível.
 */
export function FolhaCuidado({ alunoId, cuidado, foco, aoFechar, aoSalvar, aoRecarregar }: {
  alunoId: string; cuidado: Cuidado | null;
  /** Abre com o foco no Nível ("Definir nível" da lista). */
  foco?: 'nivel' | 'orientacao';
  aoFechar: () => void; aoSalvar: () => void;
  /** Descarta o que foi digitado e busca a versão atual (depois de um conflito de edição). */
  aoRecarregar: () => void;
}) {
  const { pode } = useSessao();
  const { cores } = useTema();
  // O que a folha abriu: a referência do "Sair sem salvar?".
  const [aberto] = useState(() => formularioDoCuidado(cuidado));
  const [form, setForm] = useState(aberto);
  // A chave do cadastro: a mesma enquanto a folha estiver aberta, para o reenvio não duplicar.
  const [pedidoId] = useState(novoUid);
  // O nome do alimento escolhido (o formulário só guarda o id; ao editar, é o que a API gravou).
  const [alimento, setAlimento] = useState(cuidado?.alimentoId || cuidado?.catalogoAlimentoId ? cuidado.nomeDoAlimento : null);
  const [procurando, setProcurando] = useState(false);
  // O foco vai ao "Qual região?" só quando a pessoa escolhe "Outra", não quando a edição já abre nela.
  const [focarOutra, setFocarOutra] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const nivel = useRef<View>(null);
  const orientacao = useRef<TextInput>(null);
  useEffect(() => {
    // Depois do foco da própria `Folha` (o primeiro controle). shortcut: só na web; no celular a folha abre no topo, trocar se ela aceitar um foco inicial.
    if (!foco || Platform.OS !== 'web') return;
    const espera = setTimeout(() => (foco === 'orientacao' ? orientacao.current
      : (nivel.current as unknown as HTMLElement | null)?.querySelector<HTMLElement>('[role="radio"]'))?.focus(), 0);
    return () => clearTimeout(espera);
  }, [foco]);

  const campos = camposDoTipo(form.tipo);
  const comBiblioteca = campos.alimento && pode('BIBLIOTECA_LER');
  const alimentos = useCarregarDaSessao(comBiblioteca ? CHAVE_DOS_ALIMENTOS : null, () => listarAlimentos());
  const { corpo, motivo, erroDoFim } = analisarCuidado(form);
  const { fechar, aviso } = useFecharComAviso(true, cuidadoAlterado(aberto, form), aoFechar);
  const mudar = (parte: Partial<typeof form>) => { setErro(null); setForm((f) => ({ ...f, ...parte })); };
  const hoje = () => dataParaTela(hojeEmBrasilia());
  const conflito = codigoApi(erro) === 'CONFLITO_EDICAO' || codigoApi(erro) === 'PEDIDO_JA_USADO';
  const daApi = erro ? separarErros(erro, CAMPOS_COM_ERRO) : { campos: {} as Record<string, string>, geral: null };

  const temAlimento = form.alimentoId !== null || form.catalogoAlimentoId !== null;
  const semAlvo = !form.codigo && !form.grupoDoAlimento && !temAlimento;
  const alergiaAlimentar = form.tipo === 'ALERGIA_ALIMENTAR';
  // Alimento fora da lista e da biblioteca: sempre na alergia; na intolerância, só se já há um nome escrito.
  const comNomeEscrito = campos.alimento && semAlvo && (alergiaAlimentar || !!aberto.nomeDoAlimento || !!form.nomeDoAlimento);
  const oQueObrigatorio = !campos.regiao && form.tipo !== 'GESTACAO_E_POS_PARTO' && semAlvo && !alergiaAlimentar && !form.nomeDoAlimento.trim();
  const situacao: SituacaoNaFolha = form.situacao === 'RESOLVIDO' ? 'RESOLVIDO' : campos.emRecuperacao && form.emRecuperacao ? 'EM_RECUPERACAO' : 'ATIVO';
  const comFim = form.situacao === 'RESOLVIDO' || form.fim !== '';

  const grupos = contagemDosGruposDeAlimento(alimentos.dados ?? []).map((g) => g.valor);
  const daLista: { valor: string | null; rotulo: string; detalhe?: string }[] = [
    { valor: null, rotulo: 'Nenhum da lista' },
    ...(form.tipo ? alergenosDoTipo(form.tipo) : []).map((a) => ({ valor: a.valor, rotulo: a.rotulo })),
    // O grupo gravado aparece mesmo sem acesso à biblioteca (ou se ele saiu dela).
    ...[...new Set([...(form.grupoDoAlimento ? [form.grupoDoAlimento] : []), ...grupos])].map((g) => ({ valor: PREFIXO_DO_GRUPO + g, rotulo: g, detalhe: 'Grupo da biblioteca' })),
  ];
  /** Lactose e glúten só existem em intolerância: na troca para alergia, o que não está na lista nova sai (senão iria escondido). */
  const escolherTipo = (tipo: TipoDeCuidado | null) => {
    setErro(null);
    setForm((f) => (tipo && f.codigo && camposDoTipo(tipo).alimento && !alergenosDoTipo(tipo).some((a) => a.valor === f.codigo)
      ? { ...escolherAlvo(f, null), tipo } : { ...f, tipo }));
  };
  const escolherDaLista = (valor: string | null) => {
    setErro(null);
    setForm((f) => escolherAlvo(f, valor === null ? null
      : valor.startsWith(PREFIXO_DO_GRUPO) ? { grupoDoAlimento: valor.slice(PREFIXO_DO_GRUPO.length) }
        : alergenoDaLista(form.tipo, valor)));
  };
  const escolherAlimento = (a: Alimento) => {
    setErro(null);
    setProcurando(false);
    setAlimento(a.nome);
    setForm((f) => escolherAlvo(f, ehDaTaco(a) ? { catalogoAlimentoId: a.id } : { alimentoId: a.id }));
  };

  const salvar = () => {
    if (!corpo) return;
    setSalvando(true);
    setErro(null);
    (cuidado ? alterarCuidado(alunoId, cuidado.id, { ...corpo, versao: cuidado.versao }) : registrarCuidado(alunoId, { ...corpo, pedidoId })).then(aoSalvar, (e: unknown) => {
      setSalvando(false);
      setErro(e);
    });
  };

  return (
    <Folha
      visivel
      titulo={cuidado ? 'Editar cuidado de saúde' : 'Cadastrar cuidado de saúde'}
      aoFechar={fechar}
      telaCheiaNoCelular
      rodape={
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
          <DicaDoBotao rotulo="Salvar" acima motivo={salvando ? undefined : motivo ?? undefined}>
            {(motivoNoBotao) => <Botao rotulo="Salvar" aoTocar={salvar} carregando={salvando} desabilitado={!corpo} motivo={motivoNoBotao} />}
          </DicaDoBotao>
        </>
      }>
      <View style={estilos.privacidade}><SeloDePrivacidade texto="Dado de saúde" dica="Só quem tem acesso a dados sensíveis vê." /></View>
      {cuidado?.situacao === 'INFORMADO' ? <Alerta tom="atencao" texto="Falta confirmar. Confira os dados: ao salvar, o cuidado fica confirmado." /> : null}

      <Parte titulo="O que é">
        <EscolhaSuspensa<TipoDeCuidado | null> rotulo="Tipo" valor={form.tipo} opcoes={TIPOS} semBusca semEscolha="Escolher" aoMudar={escolherTipo} />
        {campos.alimento ? (
          temAlimento ? (
            <View style={[estilos.alimento, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
              <View style={estilos.nomeDoAlimento}>
                <Texto>{alimento ?? 'Alimento'}</Texto>
                <Texto variante="pequeno">Alimento da biblioteca</Texto>
              </View>
              {comBiblioteca ? <Botao rotulo="Trocar" rotuloAcessivel="Trocar o alimento" tipo="secundario" tamanho="pequeno" aoTocar={() => setProcurando(true)} /> : null}
              <Botao rotulo="Tirar" rotuloAcessivel="Tirar o alimento" tipo="secundario" tamanho="pequeno" aoTocar={() => escolherDaLista(null)} />
            </View>
          ) : (
            <View>
              <EscolhaSuspensa<string | null> rotulo="Alérgeno ou grupo de alimentos" opcoes={daLista} aoMudar={escolherDaLista}
                valor={form.codigo ?? (form.grupoDoAlimento ? PREFIXO_DO_GRUPO + form.grupoDoAlimento : null)} rotuloDaBusca="Buscar na lista" textoVazio="Nada encontrado." />
              {comBiblioteca ? (
                <View style={estilos.alinhado}>
                  <Botao rotulo="Escolher um alimento da biblioteca" tipo="fantasma" tamanho="pequeno" Icone={Search} aoTocar={() => setProcurando(true)}
                    carregando={procurando && !alimentos.dados && !alimentos.erro} />
                </View>
              ) : null}
              {procurando && alimentos.erro && !alimentos.dados
                ? <MensagemErro texto={`Não deu para abrir a biblioteca. ${textoDoErro(alimentos.erro)}`} erro={alimentos.erro} tentarDeNovo={alimentos.recarregar} /> : null}
            </View>
          )
        ) : null}
        {comNomeEscrito ? (
          <Campo rotulo="Nome do alimento" valor={form.nomeDoAlimento} aoMudar={(nomeDoAlimento) => mudar({ nomeDoAlimento })}
            maxLength={LIMITE_DO_NOME_DO_ALIMENTO} placeholder="Se não estiver na lista nem na biblioteca" erro={daApi.campos.nomeDoAlimento} />
        ) : null}
        {campos.regiao ? (
          <>
            <GradeDoCuidado<RegiaoDoCorpo> rotulo="Região do corpo (obrigatória)" opcoes={REGIOES} valor={form.regiao} reserva={2} pendente={form.regiao === null}
              aoMudar={(regiao) => {
                if (!regiao) return;
                setErro(null);
                setForm((f) => escolherRegiao(f, regiao));
                setFocarOutra(regiao === 'OUTRA');
              }} />
            {form.regiao === 'OUTRA' ? (
              <Campo rotulo="Qual região?" valor={form.regiaoTexto} aoMudar={(regiaoTexto) => mudar({ regiaoTexto })} maxLength={LIMITE_DA_REGIAO}
                placeholder="Ex.: antebraço, costela" autoFocus={focarOutra} erro={daApi.campos.regiaoTexto} />
            ) : null}
            {temLado(form.regiao) ? (
              <GradeDoCuidado<LadoDoCorpo> rotulo="Lado (opcional)" opcoes={LADOS} valor={form.lado} reserva={1} limpavel aoMudar={(lado) => mudar({ lado })} />
            ) : null}
          </>
        ) : null}
        {campos.intensidade ? (
          <SeletorDeNota rotulo="Intensidade de 0 a 10 (opcional)" valor={form.intensidade} limpavel aoMudar={(intensidade) => mudar({ intensidade })} />
        ) : null}
        {form.tipo ? (
          <>
            <View style={estilos.texto}>
              <Campo rotulo={alergiaAlimentar ? 'Detalhe (opcional)' : oQueObrigatorio ? 'O que é' : 'O que é (opcional)'} valor={form.oQue} aoMudar={(oQue) => mudar({ oQue })}
                maxLength={LIMITE_DO_QUE} linhas={2} placeholder={EXEMPLO[form.tipo]} erro={daApi.campos.oQue} />
              <ContadorDeCaracteres usados={form.oQue.length} maximo={LIMITE_DO_QUE} />
            </View>
            <Campo rotulo="Gravidade informada (opcional)" valor={form.gravidadeInformada} aoMudar={(gravidadeInformada) => mudar({ gravidadeInformada })}
              maxLength={LIMITE_DA_GRAVIDADE} placeholder="Como o aluno ou o médico descreveu" />
            <Escolha<SituacaoNaFolha> rotulo="Situação" valor={situacao}
              opcoes={[{ valor: 'ATIVO', rotulo: 'Ativo' }, ...(campos.emRecuperacao ? [{ valor: 'EM_RECUPERACAO' as const, rotulo: 'Em recuperação' }] : []), { valor: 'RESOLVIDO', rotulo: 'Resolvido' }]}
              aoMudar={(s) => mudar({ situacao: s === 'RESOLVIDO' ? 'RESOLVIDO' : 'CONFIRMADO', emRecuperacao: s === 'EM_RECUPERACAO' })} />
            <View style={estilos.datas}>
              <View style={estilos.data}>
                <CampoData rotulo="Início (opcional)" nome="Início do cuidado" regra="REGISTRO" valor={form.inicio} aoMudar={(inicio) => mudar({ inicio })} erro={daApi.campos.inicio}
                  acaoExtra={<AtalhoDeData rotulo="Usar hoje" rotuloAcessivel="Usar hoje no Início" aoTocar={() => mudar({ inicio: hoje() })} />} />
              </View>
              {comFim ? (
                <View style={estilos.data}>
                  <CampoData rotulo="Fim (opcional)" nome="Fim do cuidado" regra="REGISTRO" valor={form.fim} aoMudar={(fim) => mudar({ fim })} erro={erroDoFim ?? daApi.campos.fim}
                    acaoExtra={<AtalhoDeData rotulo="Usar hoje" rotuloAcessivel="Usar hoje no Fim" aoTocar={() => mudar({ fim: hoje() })} />} />
                </View>
              ) : null}
            </View>
          </>
        ) : null}
      </Parte>

      {form.tipo ? (
        <>
          <Divisor />
          <Parte titulo="Como tratar">
            <View style={estilos.texto}>
              <GradeDoCuidado<NivelDoCuidado> ref={nivel} rotulo="Nível (opcional)" opcoes={NIVEIS} valor={form.nivel} reserva={1} limpavel aoMudar={(n) => mudar({ nivel: n })} />
              {form.nivel ? null : <Texto variante="pequeno">{ajudaDoNivel(form.tipo)}</Texto>}
            </View>
            <View style={estilos.texto}>
              <Campo ref={orientacao} rotulo="Orientação (opcional)" valor={form.orientacao} aoMudar={(orientacao) => mudar({ orientacao })} maxLength={LIMITE_DA_ORIENTACAO}
                linhas={3} placeholder="O que respeitar no treino ou na dieta" />
              <ContadorDeCaracteres usados={form.orientacao.length} maximo={LIMITE_DA_ORIENTACAO} />
            </View>
          </Parte>
          <Divisor />
          <Parte titulo="Anotação interna">
            <View style={estilos.texto}>
              <Campo rotulo="Anotação da equipe (opcional)" valor={form.anotacaoInterna} aoMudar={(anotacaoInterna) => mudar({ anotacaoInterna })}
                maxLength={LIMITE_DA_ANOTACAO} linhas={3} ajuda="O aluno não vê." />
              <ContadorDeCaracteres usados={form.anotacaoInterna.length} maximo={LIMITE_DA_ANOTACAO} />
            </View>
          </Parte>
        </>
      ) : null}
      {daApi.geral ? <MensagemErro texto={daApi.geral} acao={conflito ? { rotulo: 'Descartar e recarregar', aoTocar: aoRecarregar } : undefined} /> : null}
      {procurando && comBiblioteca && alimentos.dados ? (
        <FolhaAlimentos alimentos={alimentos.dados} explicacao="O cuidado fica ligado a este alimento." aoEscolher={escolherAlimento} aoFechar={() => setProcurando(false)} />
      ) : null}
      {aviso}
    </Folha>
  );
}

/** Na lista, o grupo da biblioteca divide o mesmo seletor com os alérgenos: o prefixo diz qual é qual. */
const PREFIXO_DO_GRUPO = 'grupo:';
function alergenoDaLista(tipo: TipoDeCuidado | null, valor: string): { codigo: Alergeno } | null {
  const achado = tipo && alergenosDoTipo(tipo).find((a) => a.valor === valor);
  return achado ? { codigo: achado.valor } : null;
}

/** Uma das três partes da folha: título (h3) e os campos. */
function Parte({ titulo, children }: { titulo: string; children: ReactNode }) {
  return <View style={estilos.parte}><Texto variante="subtitulo" nivel={3}>{titulo}</Texto>{children}</View>;
}

const VAO = espaco(0.75);

/**
 * Uma escolha (radiogroup com setas, do mesmo primitivo do `Escolha`) em grade de colunas iguais, para a região, o lado e o
 * nível ficarem alinhados. O escolhido tem ✓ e o tonal da cor de ação (o mesmo dos dias da `FaixaDaSemana`). As colunas vêm da
 * largura medida (`colunasDaGrade`; antes da medida, a estimativa pela janela, para não saltar ao abrir). São 11 regiões, número
 * sem divisor: as opções da última linha dividem a largura toda, para não ficar buraco. O rótulo quebra linha em vez de cortar;
 * com o texto ampliado o ✓ desce para cima do nome. Todas as opções têm a altura da linha mais alta (medida), como no
 * `ui/GradeDeOpcoes`. `pendente`: borda âmbar suave em volta enquanto falta a escolha obrigatória (o motivo do Salvar apagado).
 * Fica aqui e não no `ui/GradeDeOpcoes` porque este anda pelas setas (`ToggleGroup`).
 */
function GradeDoCuidado<T extends string>({ rotulo, opcoes, valor, aoMudar, reserva, limpavel, pendente, ref }: {
  rotulo: string; opcoes: readonly { valor: T; rotulo: string }[]; valor: T | null; aoMudar: (valor: T | null) => void; reserva: 1 | 2; limpavel?: boolean;
  pendente?: boolean;
  ref?: Ref<View>;
}) {
  const { cores, fatorTexto } = useTema();
  const alturas = useRef<number[]>([]);
  const [maisAlta, setMaisAlta] = useState<{ chave: string; altura: number } | null>(null);
  const { width: janela } = useWindowDimensions();
  const [largura, setLargura] = useState<number | null>(null);
  const [emCima, setEmCima] = useState<T | null>(null);
  const colunas = colunasDaGrade(largura ?? Math.min(janela, LARGURA_FOLHA) - espaco(4), fatorTexto, reserva, VAO);
  const linhas = Array.from({ length: Math.ceil(opcoes.length / colunas) }, (_, i) => opcoes.slice(i * colunas, (i + 1) * colunas));
  // A altura da linha mais alta vale para todas; mudou a largura, as colunas ou o texto, cada linha volta à própria e mede de novo.
  const chave = `${Math.round(largura ?? 0)}:${colunas}:${fatorTexto}`;
  const alturaMinima = maisAlta?.chave === chave ? maisAlta.altura : ALVO_TOQUE;
  const medir = (i: number, altura: number) => {
    alturas.current[i] = altura;
    const maior = Math.max(...alturas.current.slice(0, linhas.length).filter((h) => h > 0));
    setMaisAlta((atual) => (atual?.chave === chave && atual.altura >= maior ? atual : { chave, altura: maior }));
  };
  return (
    <View ref={ref} style={estilos.grupo} onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      <Texto variante="rotulo" cor={cores.texto} aria-hidden>{rotulo}</Texto>
      <ToggleGroup type="single" role="radiogroup" accessibilityRole="radiogroup" accessibilityLabel={rotulo} value={valor ?? ''}
        onValueChange={(v) => {
          const opcao = opcoes.find((o) => o.valor === v);
          if (opcao) aoMudar(opcao.valor);
          else if (limpavel && !v) aoMudar(null);
        }}
        style={[estilos.grade, { borderColor: pendente ? misturar(cores.superficie, cores.atencao, 0.7) : 'transparent' }]}>
        {linhas.map((linha, i) => (
          <View key={i} style={estilos.linha} onLayout={(e) => medir(i, e.nativeEvent.layout.height)}>
            {linha.map((o) => {
              const ativo = o.valor === valor;
              const cor = ativo ? cores.acao : cores.texto;
              return (
                <ToggleGroupItem key={o.valor} value={o.valor} role="radio" accessibilityRole="radio" accessibilityLabel={o.rotulo}
                  accessibilityState={{ checked: ativo }}
                  onHoverIn={() => setEmCima(o.valor)} onHoverOut={() => setEmCima((v) => (v === o.valor ? null : v))}
                  // Estilo fixo (o `Slot` do primitivo na web descarta o estilo em função); o mouse em cima vem do estado.
                  style={[estilos.opcao, { minHeight: alturaMinima,
                    backgroundColor: ativo ? cores.acaoSuave : emCima === o.valor ? cores.sobre : cores.superficie,
                    borderColor: ativo ? (emCima === o.valor ? cores.acao : misturar(cores.acaoSuave, cores.acao, 0.35)) : cores.bordaCampo,
                  }]}>
                  {ativo ? <Check size={16} color={cor} strokeWidth={2.5} /> : null}
                  <Texto style={[estilos.textoDaOpcao, { color: cor, fontFamily: ativo ? fontes.semi : fontes.medio }]}>{o.rotulo}</Texto>
                </ToggleGroupItem>
              );
            })}
          </View>
        ))}
      </ToggleGroup>
    </View>
  );
}

const estilos = StyleSheet.create({
  parte: { gap: espaco(2) },
  alimento: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1), padding: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  nomeDoAlimento: { flex: 1, minWidth: 140 },
  alinhado: { flexDirection: 'row', marginLeft: -espaco(1.5) },
  grupo: { gap: espaco(0.5) },
  // A largura inline vence o `w-fit` que o grupo põe na web.
  // A borda (âmbar quando pendente, transparente depois) fica sempre no desenho: escolher não mexe a altura.
  grade: { width: 'auto', flexDirection: 'column', alignItems: 'stretch', gap: VAO, borderWidth: 1, borderRadius: RAIO_CONTROLE + 2, padding: 2, margin: -3 },
  linha: { flexDirection: 'row', gap: VAO },
  opcao: {
    // O primitivo usa `flex-1` e altura fixa na web; aqui colunas iguais (base 0) e altura pelo conteúdo.
    flexBasis: 0, flexGrow: 1, flexShrink: 1, minWidth: 0, height: 'auto', minHeight: ALVO_TOQUE,
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', justifyContent: 'center', columnGap: 6,
    paddingHorizontal: espaco(1), paddingVertical: 4, borderRadius: RAIO_CONTROLE, borderWidth: 1,
  },
  textoDaOpcao: { fontSize: 14, textAlign: 'center', flexShrink: 1 },
  // Início | Fim em duas colunas iguais; abaixo de ~480 px de folha (2 × 232 + vão) o Fim desce.
  datas: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: espaco(1.5) },
  data: { flexGrow: 1, flexShrink: 1, flexBasis: 232, minWidth: 0 },
  texto: { gap: espaco(0.25) },
  privacidade: { flexDirection: 'row' },
});
