import {
  Baby, Ban, Bandage, Check, CircleCheck, Ellipsis, Flower2, HeartPulse, MilkOff, Pencil, Pill, Plus, Scissors, Trash2, WheatOff, X, Zap, type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { confirmarCuidado, descartarCuidado, excluirCuidado, listarCuidados, resolverCuidado } from '../api/rotas';
import type { Cuidado, TipoDeCuidado } from '../api/tipos';
import { hojeEmBrasilia } from '../dominio/agendaPresencial';
import {
  analisarCuidado, contagemDeCuidados, cuidadosNaOrdem, formularioDoCuidado, nivelEfetivo, periodoDoCuidado, rotuloDoAlergeno, rotuloDoTipo,
  seloDaSituacao, seloDoNivel, textoDaRegiao, tituloDoCuidado,
} from '../dominio/cuidados';
import { dataDaTelaNaFaixa } from '../dominio/datasValidas';
import { observacaoLonga } from '../dominio/fichaDados';
import { origemDoCuidado, textoDoRelato } from '../dominio/minhaSaude';
import { dataParaTela, SEM_DADO } from '../dominio/formatos';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes } from '../tema/tokens';
import { AtalhoDeData } from '../ui/AtalhoDeData';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { Campo } from '../ui/Campo';
import { CampoData } from '../ui/Campos';
import { Cartao } from '../ui/Cartao';
import { Divisor } from '../ui/Divisor';
import { Esqueleto } from '../ui/Esqueleto';
import { Alerta, MensagemErro } from '../ui/Estados';
import { codigoApi, textoDoErro } from '../ui/erros';
import { IconeBotao } from '../ui/IconeBotao';
import { ValorEmTexto } from '../ui/ListaDeDados';
import { PainelConfirmacao } from '../ui/PainelConfirmacao';
import { SecaoRecolhivel } from '../ui/SecaoRecolhivel';
import { Selo } from '../ui/Selo';
import { Tabela, type ColunaDaTabela } from '../ui/Tabela';
import { Texto } from '../ui/Texto';
import { FolhaCuidado } from './FolhaCuidado';
import { FolhaDeAcoes } from './FolhaDeAcoes';
import { LiberacoesMedicas } from './LiberacoesMedicas';
import { useCarregarDaFicha } from './cacheDaFicha';

const ICONE_DO_TIPO: Record<TipoDeCuidado, LucideIcon> = {
  ALERGIA_ALIMENTAR: WheatOff, INTOLERANCIA: MilkOff, OUTRA_ALERGIA: Flower2, LESAO: Bandage, DOR: Zap, CONDICAO_DE_SAUDE: HeartPulse,
  CIRURGIA: Scissors, MEDICAMENTO: Pill, GESTACAO_E_POS_PARTO: Baby, OUTRA_RESTRICAO: Ban,
};

/** O que está aberto por cima do cartão. `foco`: a folha já abre no Nível ("Definir nível") ou na Orientação (anotação antiga a revisar). */
type Aberto =
  | { tipo: 'folha'; cuidado: Cuidado | null; foco?: 'nivel' | 'orientacao' }
  | { tipo: 'resolver'; cuidado: Cuidado }
  | { tipo: 'descartar'; cuidado: Cuidado }
  | { tipo: 'excluir'; cuidado: Cuidado };

/**
 * Cuidados de saúde do aluno (`docs/planos/cuidados-de-saude.md`, A1; no lugar do Histórico de lesões): dado sensível, só na
 * tela. "Falta confirmar" vem primeiro, na linha tingida de âmbar; depois os ativos, pela ordem de `cuidadosNaOrdem`; os
 * resolvidos ficam em "Resolvidos (n)", fechado. Embaixo, no mesmo cartão, as liberações médicas (`LiberacoesMedicas`), que
 * buscam e falham à parte. O app só guarda e mostra: não conclui nem sugere conduta.
 */
export function CartaoCuidados({ alunoId, anonimizado, esticar }: {
  alunoId: string;
  /** Aluno anonimizado: a API recusa gravar, então fica só a leitura. */
  anonimizado: boolean;
  /** Último cartão de uma coluna da aba Dados: cresce até a base da linha (`pecaQueEstica`, 09/12). */
  esticar?: boolean;
}) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const podeAlterar = pode('ALUNO_SENSIVEL_ALTERAR') && !anonimizado;
  const { dados, erro, carregando, recarregar } = useCarregarDaFicha(`cuidados:${alunoId}`, () => listarCuidados(alunoId));
  const [aberto, setAberto] = useState<Aberto | null>(null);
  const [erroExcluir, setErroExcluir] = useState<unknown>(null);
  const { aConfirmar, ativos, resolvidos } = cuidadosNaOrdem(dados ?? []);
  const contagem = dados ? contagemDeCuidados(dados) : null;
  const emAberto = [...aConfirmar, ...ativos];
  const fechar = () => setAberto(null);
  const pronto = (mensagem: string) => { fechar(); avisar(mensagem, 'sucesso'); recarregar(); };
  const cadastrar = { rotulo: 'Cadastrar', tipo: 'acao' as const, Icone: Plus, aoTocar: () => setAberto({ tipo: 'folha', cuidado: null }) };

  const excluir = (c: Cuidado) => {
    fechar();
    excluirCuidado(alunoId, c.id).then(() => { avisar('Cuidado excluído.', 'sucesso'); recarregar(); }, (e: unknown) => setErroExcluir(e));
  };
  const acoes: AcoesDaLinha = {
    podeAlterar,
    aoEditar: (cuidado, foco) => setAberto({ tipo: 'folha', cuidado, foco }),
    aoResolver: (cuidado) => setAberto({ tipo: 'resolver', cuidado }),
    aoExcluir: (cuidado) => { setErroExcluir(null); setAberto({ tipo: 'excluir', cuidado }); },
    aoDescartar: (cuidado) => setAberto({ tipo: 'descartar', cuidado }),
    aoConfirmar: (cuidado) => {
      setErroExcluir(null);
      confirmarCuidado(alunoId, cuidado.id, cuidado.versao)
        .then(() => { avisar(cuidado.situacao === 'INFORMADO' ? 'Cuidado confirmado.' : 'Registro mantido.', 'sucesso'); recarregar(); },
          (e: unknown) => { setErroExcluir(e); recarregar(); });
    },
  };

  return (
    <Cartao titulo="Cuidados de saúde" descricao={contagem ?? undefined} style={esticar ? estilos.esticar : undefined}
      // No vazio é o único "Cadastrar" do cartão e mantém o nome curto.
      acoes={podeAlterar && dados ? <Botao {...cadastrar} rotuloAcessivel={contagem ? 'Cadastrar cuidado de saúde' : undefined} /> : undefined}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {erroExcluir ? <MensagemErro texto={textoDoErro(erroExcluir)} /> : null}
      {!dados && carregando ? <Esqueleto cartoes={1} texto="Carregando cuidados de saúde" /> : null}
      {/* Vazio em uma linha (30/12): o bloco alto desequilibrava as colunas da ficha. */}
      {dados && !contagem ? <Texto variante="suave">Nenhum cuidado cadastrado</Texto> : null}
      {/* Sem os alertas (A5), o cadastro não pode passar falsa segurança. */}
      {emAberto.length > 0 ? <Texto variante="pequeno">O app não confere a mobilidade com estes cuidados, e no treino o aviso depende do que está classificado. Na dieta, confira sempre o rótulo.</Texto> : null}
      {emAberto.filter((c) => c.anotacaoARevisar).map((c) => (
        <Alerta key={c.id} tom="atencao" titulo={tituloDoCuidado(c)}
          texto="Esta anotação é interna e o Over não lê. Se houver restrição de treino, passe para a orientação.">
          {podeAlterar ? (
            <Botao rotulo="Passar para a orientação" rotuloAcessivel={`Passar para a orientação: ${nomeCompleto(c)}`} tipo="secundario" tamanho="pequeno"
              aoTocar={() => acoes.aoEditar(c, 'orientacao')} />
          ) : null}
        </Alerta>
      ))}
      {emAberto.length > 0 ? <TabelaDeCuidados rotulo="Cuidados de saúde" cuidados={emAberto} {...acoes} /> : null}
      {contagem && emAberto.length === 0 ? <Texto variante="suave">Nenhum cuidado ativo.</Texto> : null}
      {resolvidos.length > 0 ? (
        <SecaoRecolhivel titulo={`Resolvidos (${resolvidos.length})`}>
          <TabelaDeCuidados rotulo="Cuidados resolvidos" cuidados={resolvidos} {...acoes} />
        </SecaoRecolhivel>
      ) : null}
      <Divisor />
      <LiberacoesMedicas alunoId={alunoId} podeAlterar={podeAlterar} />
      {aberto?.tipo === 'folha' ? (
        <FolhaCuidado alunoId={alunoId} cuidado={aberto.cuidado} foco={aberto.foco} aoFechar={fechar}
          aoRecarregar={() => { fechar(); recarregar(); }} aoSalvar={() => pronto(aberto.cuidado ? 'Cuidado salvo.' : 'Cuidado cadastrado.')} />
      ) : null}
      {aberto?.tipo === 'descartar' ? (
        <PainelDescartar alunoId={alunoId} cuidado={aberto.cuidado} aoFechar={fechar} aoDescartar={() => pronto('Cuidado descartado.')}
          aoRecarregar={() => { fechar(); recarregar(); }} />
      ) : null}
      {aberto?.tipo === 'resolver' ? (
        <PainelResolver alunoId={alunoId} cuidado={aberto.cuidado} aoFechar={fechar} aoResolver={() => pronto('Marcado como resolvido.')}
          aoRecarregar={() => { fechar(); recarregar(); }} />
      ) : null}
      <PainelConfirmacao visivel={aberto?.tipo === 'excluir'} titulo="Excluir este cuidado?" perigo rotuloConfirmar="Excluir cuidado"
        mensagem={aberto?.tipo === 'excluir' ? `${nomeCompleto(aberto.cuidado)}. O registro sai da ficha e não volta.${aberto.cuidado.situacao === 'RESOLVIDO' ? '' : ' Se já passou, use “Marcar como resolvido”.'}` : undefined}
        aoConfirmar={() => { if (aberto?.tipo === 'excluir') excluir(aberto.cuidado); }} aoCancelar={fechar} />
    </Cartao>
  );
}

/** "Tendinite, Ombro direito": o nome do cuidado onde ele aparece sozinho (menu, confirmação, leitor de tela). */
function nomeCompleto(c: Cuidado): string {
  return [tituloDoCuidado(c), textoDaRegiao(c)].filter(Boolean).join(', ');
}

/** A linha suave embaixo do título: o tipo, a região, o alérgeno ou o grupo (quando o título é outro), o detalhe do alimento, a intensidade e a gravidade. */
function detalheDoCuidado(c: Cuidado): string {
  const titulo = tituloDoCuidado(c);
  return [
    rotuloDoTipo(c.tipo), textoDaRegiao(c), c.codigo ? rotuloDoAlergeno(c.codigo) : c.grupoDoAlimento,
    // Com o nome do alimento no título, o detalhe vem aqui.
    c.nomeDoAlimento ? c.oQue : null,
    c.intensidade === null ? null : `intensidade ${c.intensidade} de 10`, c.gravidadeInformada ? `gravidade informada: ${c.gravidadeInformada}` : null,
  ].filter((t) => t && t !== titulo).join(' · ');
}

/** A partir desta largura (medida na própria tabela) os cuidados ficam em colunas; abaixo, um por cartão com os rótulos à vista. */
const LARGURA_EM_COLUNAS = 760;

interface AcoesDaLinha {
  podeAlterar: boolean;
  aoEditar: (c: Cuidado, foco?: 'nivel' | 'orientacao') => void;
  aoResolver: (c: Cuidado) => void;
  aoExcluir: (c: Cuidado) => void;
  aoConfirmar: (c: Cuidado) => void;
  aoDescartar: (c: Cuidado) => void;
}

function TabelaDeCuidados({ rotulo, cuidados, ...acoes }: { rotulo: string; cuidados: Cuidado[] } & AcoesDaLinha) {
  const colunas: ColunaDaTabela<Cuidado>[] = [
    { chave: 'oQue', titulo: 'O que é', principal: true, flex: 5, minimo: 220, render: (c) => <OQueE cuidado={c} /> },
    {
      chave: 'nivel', titulo: 'Nível', largura: 132,
      render: (c) => {
        if (c.situacao === 'RESOLVIDO' && !nivelEfetivo(c)) return <Texto variante="suave">{SEM_DADO}</Texto>;
        const selo = seloDoNivel(c);
        return !nivelEfetivo(c) && acoes.podeAlterar ? (
          <View style={estilos.definirNivel}>
            <Botao rotulo={selo.texto} rotuloAcessivel={`${selo.texto}: ${nomeCompleto(c)}`} tipo="secundario" tamanho="pequeno" aoTocar={() => acoes.aoEditar(c, 'nivel')} />
          </View>
        ) : <View style={estilos.selo}><Selo texto={selo.texto} tipo={selo.tipo} /></View>;
      },
    },
    {
      chave: 'situacao', titulo: 'Situação', largura: 148,
      render: (c) => { const selo = seloDaSituacao(c); return <View style={estilos.selo}><Selo texto={selo.texto} tipo={selo.tipo} /></View>; },
    },
    // 232: cabe "01/03/2026 a 15/05/2026" numa linha.
    { chave: 'periodo', titulo: 'Período', flex: 2, minimo: 232, render: (c) => <ValorEmTexto texto={periodoDoCuidado(c)} numerico /> },
    { chave: 'acoes', titulo: 'Ações', acao: true, largura: 44, render: (c) => <View style={estilos.maisNoTopo}><MaisAcoes cuidado={c} {...acoes} /></View> },
  ];
  return (
    <Tabela rotulo={rotulo} colunas={colunas} linhas={cuidados} chave={(c) => c.id} larguraMinima={LARGURA_EM_COLUNAS}
      vao={espaco(2)} alinharLinhas="topo" tingida={(c) => c.situacao === 'INFORMADO'} />
  );
}

/** Ícone do tipo, o título, a linha suave e, quando há, a orientação e a anotação interna. */
function OQueE({ cuidado: c }: { cuidado: Cuidado }) {
  const { cores } = useTema();
  const Icone = ICONE_DO_TIPO[c.tipo];
  const detalhe = detalheDoCuidado(c);
  return (
    <View style={estilos.oQue}>
      <View style={estilos.icone} aria-hidden><Icone size={18} color={cores.textoSuave} strokeWidth={2} /></View>
      <View style={estilos.textos}>
        <Texto variante="subtitulo">{tituloDoCuidado(c)}</Texto>
        {detalhe ? <Texto variante="suave">{detalhe}</Texto> : null}
        <Texto variante="pequeno">{origemDoCuidado(c)}</Texto>
        {c.relatos?.length ? <Observacao rotulo="Dor relatada" texto={c.relatos.map(textoDoRelato).join('; ')} /> : null}
        {c.correcaoPedida ? <Observacao rotulo="Pedido de correção" texto={c.correcaoPedida} /> : null}
        {c.orientacao ? <Observacao rotulo="Orientação" texto={c.orientacao} /> : null}
        {c.anotacaoInterna ? <Observacao rotulo="Anotação interna" texto={c.anotacaoInterna} /> : null}
      </View>
    </View>
  );
}

/** "Orientação: …" em até duas linhas; a longa ganha "Ver inteira" (o leitor de tela sempre ouve o texto todo). */
function Observacao({ rotulo, texto }: { rotulo: string; texto: string }) {
  const [inteira, setInteira] = useState(false);
  const longa = observacaoLonga(texto);
  return (
    <View style={estilos.observacao}>
      <Texto variante="pequeno" numberOfLines={longa && !inteira ? 2 : undefined} accessibilityLabel={`${rotulo}: ${texto}`}>
        <Texto variante="pequeno" style={estilos.rotuloDaObservacao}>{rotulo}: </Texto>{texto}
      </Texto>
      {longa ? (
        <View style={estilos.verObservacao}>
          <Botao rotulo={inteira ? 'Ver menos' : 'Ver inteira'} rotuloAcessivel={`${inteira ? 'Ver menos' : 'Ver inteira'}: ${rotulo.toLowerCase()}`} tipo="fantasma"
            aoTocar={() => setInteira((v) => !v)} />
        </View>
      ) : null}
    </View>
  );
}

/** ⋯ do cuidado, só com `ALUNO_SENSIVEL_ALTERAR`. No celular, o que abre depois espera o menu fechar. */
function MaisAcoes({ cuidado, podeAlterar, aoEditar, aoResolver, aoExcluir, aoConfirmar, aoDescartar }: { cuidado: Cuidado } & AcoesDaLinha) {
  const [menu, setMenu] = useState(false);
  if (!podeAlterar) return null;
  const depois = (f: () => void) => (Platform.OS === 'web' ? f() : setTimeout(f, 350));
  const nome = nomeCompleto(cuidado);
  return (
    <>
      <IconeBotao Icone={Ellipsis} rotulo={`Mais ações: ${nome}`} aoTocar={() => setMenu(true)} />
      {menu ? (
        <FolhaDeAcoes titulo={nome} aoFechar={() => setMenu(false)} acoes={[
          cuidado.situacao === 'INFORMADO' && { rotulo: 'Confirmar', Icone: Check, aoTocar: () => depois(() => aoConfirmar(cuidado)) },
          !!cuidado.correcaoPedida && cuidado.situacao !== 'INFORMADO'
            && { rotulo: 'Manter como está', detalhe: 'Responde o pedido de correção sem mudar o registro', Icone: Check, aoTocar: () => depois(() => aoConfirmar(cuidado)) },
          { rotulo: 'Editar', Icone: Pencil, aoTocar: () => depois(() => aoEditar(cuidado)) },
          cuidado.situacao === 'INFORMADO' && { rotulo: 'Descartar', detalhe: 'Pede o motivo, que o aluno não vê', Icone: X, aoTocar: () => depois(() => aoDescartar(cuidado)) },
          cuidado.situacao !== 'RESOLVIDO' && { rotulo: 'Marcar como resolvido', Icone: CircleCheck, aoTocar: () => depois(() => aoResolver(cuidado)) },
          { rotulo: 'Excluir cuidado', Icone: Trash2, perigo: true, aoTocar: () => depois(() => aoExcluir(cuidado)) },
        ]} />
      ) : null}
    </>
  );
}

/** "Descartar": pede o motivo, que fica só com a consultoria. */
function PainelDescartar({ alunoId, cuidado, aoFechar, aoDescartar, aoRecarregar }: {
  alunoId: string; cuidado: Cuidado; aoFechar: () => void; aoDescartar: () => void; aoRecarregar: () => void;
}) {
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const descartar = () => {
    setEnviando(true);
    setErro(null);
    descartarCuidado(alunoId, cuidado.id, cuidado.versao, motivo.trim()).then(aoDescartar, (e: unknown) => { setEnviando(false); setErro(e); });
  };
  return (
    <PainelConfirmacao visivel titulo="Descartar este cuidado?" perigo mensagem={`${nomeCompleto(cuidado)}. Para o aluno aparece “Encerrado pela equipe”.`}
      rotuloConfirmar="Descartar" carregando={enviando} desabilitado={!motivo.trim()} motivo="Escreva o motivo" aoConfirmar={descartar} aoCancelar={aoFechar}>
      <Campo rotulo="Motivo (o aluno não vê)" valor={motivo} aoMudar={setMotivo} maxLength={500} linhas={3} />
      {erro ? <MensagemErro texto={textoDoErro(erro)}
        acao={codigoApi(erro) === 'CONFLITO_EDICAO' ? { rotulo: 'Descartar e recarregar', aoTocar: aoRecarregar } : undefined} /> : null}
    </PainelConfirmacao>
  );
}

/** "Marcar como resolvido": só pergunta o fim (sugere o já gravado ou hoje; apagado, fica sem fim). O erro aparece aqui dentro. */
function PainelResolver({ alunoId, cuidado, aoFechar, aoResolver, aoRecarregar }: {
  alunoId: string; cuidado: Cuidado; aoFechar: () => void; aoResolver: () => void; aoRecarregar: () => void;
}) {
  const hoje = () => dataParaTela(hojeEmBrasilia());
  const [fim, setFim] = useState(() => dataParaTela(cuidado.fim) || hoje());
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const lido = dataDaTelaNaFaixa(fim, 'REGISTRO');
  const { erroDoFim } = analisarCuidado({ ...formularioDoCuidado(cuidado), fim });
  const resolver = () => {
    if (lido === undefined || erroDoFim) return;
    setEnviando(true);
    setErro(null);
    resolverCuidado(alunoId, cuidado.id, { fim: lido, versao: cuidado.versao }).then(aoResolver, (e: unknown) => { setEnviando(false); setErro(e); });
  };
  return (
    <PainelConfirmacao visivel titulo="Marcar como resolvido?" mensagem={`${nomeCompleto(cuidado)} passa para “Resolvidos”.`} rotuloConfirmar="Marcar como resolvido"
      carregando={enviando} desabilitado={lido === undefined || !!erroDoFim} motivo="Corrija a data de fim" aoConfirmar={resolver} aoCancelar={aoFechar}>
      <CampoData rotulo="Fim (opcional)" nome="Fim do cuidado" regra="REGISTRO" valor={fim} aoMudar={setFim} erro={erroDoFim}
        acaoExtra={<AtalhoDeData rotulo="Usar hoje" rotuloAcessivel="Usar hoje no Fim" aoTocar={() => setFim(hoje())} />} />
      {erro ? <MensagemErro texto={textoDoErro(erro)}
        acao={codigoApi(erro) === 'CONFLITO_EDICAO' ? { rotulo: 'Descartar e recarregar', aoTocar: aoRecarregar } : undefined} /> : null}
    </PainelConfirmacao>
  );
}

const estilos = StyleSheet.create({
  esticar: { flexGrow: 1 },
  // O ⋯ (44) no meio da primeira linha de texto (22), como o selo, e não no meio da linha de duas alturas.
  maisNoTopo: { marginVertical: -(ALVO_TOQUE - 22) / 2, alignSelf: 'flex-start' },
  oQue: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  icone: { height: 22, justifyContent: 'center' },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.25) },
  selo: { flexDirection: 'row' },
  // O botão (44) fica na linha do título; embaixo sobra um respiro para não encostar no selo da Situação no cartão do celular.
  definirNivel: { flexDirection: 'row', marginTop: -(ALVO_TOQUE - 22) / 2, marginBottom: -espaco(0.5) },
  observacao: { gap: espaco(0.25), alignItems: 'flex-start' },
  rotuloDaObservacao: { fontFamily: fontes.semi },
  verObservacao: { marginLeft: -espaco(1.5) },
});
