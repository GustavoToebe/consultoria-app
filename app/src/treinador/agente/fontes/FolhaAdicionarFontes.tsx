import { Check, FileUp, Info, RefreshCw, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { ErroApi } from '../../../api/cliente';
import { enviarFonte, enviarTextoComoFonte, preverFonte } from '../../../api/rotas';
import type { FonteDoAgente, PrevisaoDaFonte } from '../../../api/tipos';
import { useFecharComAviso } from '../../../comunidade/useFecharComAviso';
import { tamanhoParaTela } from '../../../dominio/assistenteDaImportacao';
import {
  FONTES_MAXIMAS, FORMATOS_DA_FONTE, LIMITE_DO_ARQUIVO_DA_FONTE, motivoDaPrevisao, motivoDoArquivoDaFonte, motivoParaNaoEnviar, NOME_MAXIMO_DA_FONTE, resumoDoEnvio,
  TEXTO_MAXIMO_DA_FONTE, TIPOS_DA_FONTE, camposDosUsos, TODOS_OS_USOS, USOS_DA_FONTE, type SituacaoDoArquivo, type UsoDaFonte,
} from '../../../dominio/fontesDoAgente';
import { inteiroComMilhar, plural } from '../../../dominio/formatos';
import { novoUid } from '../../../dominio/uid';
import { useTema } from '../../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes as fontesDeTexto, LARGURA_FOLHA_LARGA, RAIO_CONTROLE } from '../../../tema/tokens';
import { AreaDeEnvio, type ErroDoEnvio } from '../../../ui/AreaDeEnvio';
import { Botao } from '../../../ui/Botao';
import { CaixaSelecao } from '../../../ui/CaixaSelecao';
import { Campo, MensagemDeErro } from '../../../ui/Campo';
import { ChipsMultiplos } from '../../../ui/ChipsDeFiltro';
import { Escolha } from '../../../ui/Escolha';
import { Alerta, MensagemErro } from '../../../ui/Estados';
import { codigoApi, separarErros, textoDoErro } from '../../../ui/erros';
import { Folha } from '../../../ui/Folha';
import { IconeBotao } from '../../../ui/IconeBotao';
import { Texto } from '../../../ui/Texto';
import { ContadorDeCaracteres } from '../../../ui/ContadorDeCaracteres';
import { escolherDocumentos } from '../../importacao/escolherDocumentos';
import { formulario, type ArquivoEscolhido } from '../../importacao/formularioDaImportacao';
import { BotaoDeTexto } from '../../treino/BotaoDeAbrir';
import { O_QUE_ACONTECE, OQueAconteceComOArquivo } from '../explicacao/explicacoes';
import { QUEBRA } from './CartaoDaFonte';

interface Item {
  /** Nasce com o arquivo e vale para todas as tentativas dele: repetir não grava nem cobra duas vezes. */
  pedidoId: string;
  arquivo: ArquivoEscolhido;
  situacao: SituacaoDoArquivo;
  previsao?: PrevisaoDaFonte;
  erro?: string | null;
  /** A conferência falhou por conexão ou servidor: dá para tentar de novo. */
  repetir?: boolean;
}

const ID_DO_CONTADOR = 'contador-do-texto-da-fonte';
const TEXTOS_DA_SAIDA = { titulo: 'Sair sem enviar?', sair: 'Sair sem enviar', continuar: 'Continuar', mensagem: 'O que você escolheu ainda não foi enviado.' };
/** Recusa definitiva é do arquivo (formato, tamanho, ilegível); o resto (rede, limite, crédito) pode passar. */
const ehDoArquivo = (e: unknown) => e instanceof ErroApi && (e.status === 413 || e.status === 422);

function LinhaDoArquivo({ item, travado, aoTirar, aoRepetir }: { item: Item; travado: boolean; aoTirar: () => void; aoRepetir: () => void }) {
  const { cores } = useTema();
  const { previsao: p, arquivo, situacao } = item;
  const partes = [
    p ? TIPOS_DA_FONTE[p.tipo] : null, p?.paginas ? plural(p.paginas, 'página', 'páginas') : null, tamanhoParaTela(arquivo.tamanho),
    situacao === 'CONFERINDO' ? 'Conferindo' : situacao === 'ENVIANDO' ? 'Enviando' : situacao === 'ENVIADO' ? 'Enviado' : p && situacao === 'PRONTO' ? plural(p.creditosPrevistos, 'crédito previsto', 'créditos previstos') : null,
  ];
  return (
    <View role="listitem" style={[estilos.arquivo, { borderColor: cores.divisor }]}>
      <View style={estilos.textos}>
        <Texto numberOfLines={2} style={[estilos.nome, QUEBRA]}>{arquivo.nome}</Texto>
        <Texto variante="pequeno" aria-live="polite">{partes.filter(Boolean).join(' · ')}</Texto>
        {item.erro ? <MensagemDeErro erro={item.erro} /> : null}
      </View>
      {situacao === 'CONFERINDO' || situacao === 'ENVIANDO' ? <View style={estilos.alvo}><ActivityIndicator size="small" color={cores.textoSuave} /></View>
        : situacao === 'ENVIADO' ? <View style={estilos.alvo}><Check size={20} color={cores.textoSuave} aria-hidden /></View> : (
          <>
            {item.repetir ? <IconeBotao Icone={RefreshCw} rotulo={`Conferir ${arquivo.nome} de novo`} dica="Conferir de novo" desabilitado={travado} aoTocar={aoRepetir} /> : null}
            <IconeBotao Icone={X} rotulo={`Tirar ${arquivo.nome}`} desabilitado={travado} motivo="Espere o envio terminar." aoTocar={aoTirar} />
          </>
        )}
    </View>
  );
}

/** O aviso de antes do envio: o que sai daqui para o provedor de IA e quanto gasta. */
function AvisoDoProvedor({ quantos, previstos, disponiveis }: { quantos: number; previstos: number; disponiveis: number }) {
  return (
    <Alerta tom="atencao" titulo={quantos === 1 ? '1 arquivo vai inteiro ao provedor de IA' : `${quantos} arquivos vão inteiros ao provedor de IA`}
      texto={`Imagem e PDF escaneado são lidos por IA, com o que estiver visível: nome, CPF, contato. Previsto: ${plural(previstos, 'crédito', 'créditos')} de ${inteiroComMilhar(disponiveis)} disponíveis.`} />
  );
}

/**
 * Adicionar fontes: vários arquivos ou um texto colado. Cada arquivo é conferido na API antes (formato, páginas e créditos, sem
 * gravar); o envio é um por vez, e o que falhar fica na folha para tentar de novo.
 */
export function FolhaAdicionarFontes({ quantas, aoFechar, aoAdicionar, aoTerminar, desligou }: {
  /** Quantas fontes já existem (o limite é por consultoria). */
  quantas: number; aoFechar: () => void; aoAdicionar: (f: FonteDoAgente) => void; aoTerminar: (enviadas: number) => void; desligou: (e: unknown) => boolean;
}) {
  const [modo, setModo] = useState<'arquivos' | 'texto'>('arquivos');
  const [itens, setItens] = useState<Item[]>([]);
  const [recusados, setRecusados] = useState<ErroDoEnvio[]>([]);
  const [nome, setNome] = useState('');
  const [texto, setTexto] = useState('');
  const [pedidoDoTexto] = useState(novoUid);
  /** O que não é de um arquivo só: o envio do texto, ou a pessoa suspensa do assistente. */
  const [erro, setErro] = useState<unknown>(null);
  const [usos, setUsos] = useState<readonly UsoDaFonte[]>(TODOS_OS_USOS);
  const [possoUsar, setPossoUsar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [explicando, setExplicando] = useState(false);
  const aberta = useRef(true);
  useEffect(() => { aberta.current = true; return () => { aberta.current = false; }; }, []);

  const aEnviar = itens.filter((i) => i.situacao !== 'ENVIADO');
  const { fechar, aviso } = useFecharComAviso(true, aEnviar.length > 0 || !!texto.trim(), aoFechar, TEXTOS_DA_SAIDA);
  const mudar = (pedidoId: string, m: Partial<Item>) => setItens((l) => l.map((i) => (i.pedidoId === pedidoId ? { ...i, ...m } : i)));

  const conferir = async (novos: readonly Item[]) => {
    for (const i of novos) {
      if (!aberta.current) return;
      try {
        const previsao = await preverFonte(await formulario(i.arquivo));
        const erro = motivoDaPrevisao(previsao);
        mudar(i.pedidoId, { previsao, erro, situacao: erro ? 'RECUSADO' : 'PRONTO' });
      } catch (e) {
        if (desligou(e)) return;
        mudar(i.pedidoId, { erro: textoDoErro(e), situacao: 'RECUSADO', repetir: !ehDoArquivo(e) });
      }
    }
  };
  const receber = (arquivos: readonly ArquivoEscolhido[]) => {
    const erros: ErroDoEnvio[] = [];
    const bons = arquivos.filter((a) => {
      const motivo = motivoDoArquivoDaFonte(a);
      if (motivo) erros.push({ nome: a.nome, motivo });
      return !motivo;
    });
    const cabem = Math.max(0, FONTES_MAXIMAS - quantas - aEnviar.length);
    if (bons.length > cabem) erros.push({ motivo: `Só ${cabem === 1 ? 'coube 1' : `couberam ${cabem}`}: o limite é de ${FONTES_MAXIMAS} fontes.` });
    const novos = bons.slice(0, cabem).map((arquivo): Item => ({ pedidoId: novoUid(), arquivo, situacao: 'CONFERINDO' }));
    setRecusados(erros);
    setItens((l) => [...l, ...novos]);
    void conferir(novos);
  };

  const prontos = itens.filter((i) => i.situacao === 'PRONTO');
  const total = resumoDoEnvio(prontos.flatMap((i) => (i.previsao ? [i.previsao] : [])));
  const motivo = motivoParaNaoEnviar({ arquivos: modo === 'arquivos' ? aEnviar.map((i) => i.situacao) : null, texto, faltamCreditos: total.faltam, usos, possoUsar });
  const { campos, geral } = erro ? separarErros(erro, ['nome', 'texto']) : { campos: {} as Record<string, string>, geral: null };

  const enviarArquivos = async () => {
    let enviadas = itens.length - aEnviar.length;
    let falhou = false;
    for (const i of prontos) {
      mudar(i.pedidoId, { situacao: 'ENVIANDO', erro: null });
      try {
        const dados = await formulario(i.arquivo);
        dados.append('pedidoId', i.pedidoId);
        dados.append('possoUsar', 'true');
        for (const [uso, vale] of Object.entries(camposDosUsos(usos))) dados.append(uso, String(vale));
        aoAdicionar(await enviarFonte(dados));
        enviadas += 1;
        mudar(i.pedidoId, { situacao: 'ENVIADO' });
      } catch (e) {
        if (desligou(e)) return;
        falhou = true;
        // Suspensa, a pessoa não envia nenhum: para aqui, e o aviso é um só.
        const suspensa = codigoApi(e) === 'AGENTE_SUSPENSO';
        mudar(i.pedidoId, { situacao: ehDoArquivo(e) ? 'RECUSADO' : 'PRONTO', erro: suspensa ? null : textoDoErro(e) });
        if (suspensa) {
          setErro(e);
          break;
        }
      }
    }
    setEnviando(false);
    if (!falhou) aoTerminar(enviadas);
  };
  const enviarTexto = async () => {
    try {
      aoAdicionar(await enviarTextoComoFonte({ pedidoId: pedidoDoTexto, nome: nome.trim(), texto, possoUsar, ...camposDosUsos(usos) }));
      aoTerminar(1);
    } catch (e) {
      if (desligou(e)) return;
      setErro(e);
      setEnviando(false);
    }
  };
  const enviar = () => {
    if (enviando || motivo) return;
    setEnviando(true);
    setErro(null);
    void (modo === 'arquivos' ? enviarArquivos() : enviarTexto());
  };

  return (
    <Folha visivel titulo="Adicionar fontes" largura={LARGURA_FOLHA_LARGA} telaCheiaNoCelular aoFechar={enviando ? () => undefined : fechar}
      statusDoRodape={geral ? <MensagemErro texto={geral} erro={erro} /> : undefined}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" desabilitado={enviando} motivo="Espere o envio terminar." aoTocar={fechar} />
        <Botao rotulo={modo === 'texto' ? 'Enviar texto' : prontos.length > 1 ? `Enviar ${prontos.length} arquivos` : 'Enviar arquivo'} carregando={enviando} desabilitado={!!motivo && !enviando} motivo={motivo ?? undefined} aoTocar={enviar} />
      </>}>
      <Escolha rotulo="Como enviar" opcoes={[{ valor: 'arquivos', rotulo: 'Arquivos' }, { valor: 'texto', rotulo: 'Colar texto' }]} valor={modo} aoMudar={(m) => { if (!enviando) { setModo(m); setErro(null); } }} />
      {modo === 'arquivos' ? (
        <>
          <AreaDeEnvio Icone={FileUp} oQue="os arquivos" botao="Escolher arquivos" varios formatos={FORMATOS_DA_FONTE} limite={LIMITE_DO_ARQUIVO_DA_FONTE} erros={recusados}
            desabilitada={enviando} motivo="Espere o envio terminar." style={itens.length ? estilos.areaMenor : null}
            aoEscolher={() => void escolherDocumentos().then(receber, (e: unknown) => setRecusados([{ motivo: textoDoErro(e) }]))}
            aoSoltar={(arquivos) => receber(arquivos.map((f) => ({ nome: f.name, tamanho: f.size, parte: f })))} />
          {itens.length ? (
            <View role="list" aria-label="Arquivos escolhidos" style={estilos.lista}>
              {itens.map((i) => (
                <LinhaDoArquivo key={i.pedidoId} item={i} travado={enviando} aoTirar={() => setItens((l) => l.filter((x) => x.pedidoId !== i.pedidoId))}
                  aoRepetir={() => { mudar(i.pedidoId, { situacao: 'CONFERINDO', erro: null, repetir: false }); void conferir([i]); }} />
              ))}
            </View>
          ) : null}
          {total.aoProvedor ? <AvisoDoProvedor quantos={total.aoProvedor} previstos={total.previstos} disponiveis={total.disponiveis} /> : null}
        </>
      ) : (
        <>
          <Campo rotulo="Nome (opcional)" valor={nome} aoMudar={setNome} maxLength={NOME_MAXIMO_DA_FONTE} placeholder="Ex.: Meu método de hipertrofia" erro={campos.nome} editable={!enviando} />
          <View style={estilos.campo}>
            <Campo rotulo="Texto" valor={texto} aoMudar={(t) => { setTexto(t); setErro(null); }} linhas={8} erro={campos.texto} editable={!enviando}
              ajudaForaDoCampo={{ id: ID_DO_CONTADOR, texto: `${texto.length} de ${TEXTO_MAXIMO_DA_FONTE} caracteres` }} />
            <ContadorDeCaracteres usados={texto.length} maximo={TEXTO_MAXIMO_DA_FONTE} nativeID={ID_DO_CONTADOR} />
          </View>
        </>
      )}
      <ChipsMultiplos rotulo="Usar em" opcoes={USOS_DA_FONTE} marcados={usos} aoMudar={(m) => { if (!enviando) setUsos(m); }} />
      <CaixaSelecao rotulo="Posso usar este material" ajuda="É meu ou tenho autorização para usar." marcado={possoUsar} aoMudar={setPossoUsar} desabilitado={enviando} />
      <View style={estilos.antesDeEnviar}>
        <Texto variante="pequeno">O resumo gasta créditos de IA. Sem créditos, a fonte entra sem ele.</Texto>
        <BotaoDeTexto texto={O_QUE_ACONTECE} Icone={Info} aoTocar={() => setExplicando(true)} />
      </View>
      {/* Por cima, sem desmontar esta: o que já foi escolhido continua aqui ao voltar. */}
      {explicando ? <Folha visivel titulo={O_QUE_ACONTECE} aoFechar={() => setExplicando(false)}><OQueAconteceComOArquivo /></Folha> : null}
      {aviso}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  areaMenor: { minHeight: 0, paddingVertical: espaco(2) },
  lista: { gap: espaco(1) },
  arquivo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), paddingLeft: espaco(1.5), paddingRight: espaco(0.5), paddingVertical: espaco(1), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  textos: { flex: 1, minWidth: 0, gap: espaco(0.25) },
  nome: { fontFamily: fontesDeTexto.semi },
  alvo: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' },
  campo: { gap: espaco(1) },
  antesDeEnviar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: espaco(2) },
});
