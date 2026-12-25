import { BookOpen, Check, ClipboardList, PencilLine, PowerOff, Sparkles, Undo2, type LucideIcon } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { aceitarSugestaoDoAgente, ligarSugestoesDoAgente, recusarSugestaoDoAgente, sugestoesDoAgente } from '../../../api/rotas';
import type { SugestaoDoAgente } from '../../../api/tipos';
import { Switch } from '../../../components/ui/switch';
import { NOME_DO_AGENTE, podeAlterarPreferencias } from '../../../dominio/agente';
import { recusaDoCombinado, TITULOS_DAS_SECOES } from '../../../dominio/comoEuTrabalho';
import { useSessao } from '../../../sessao/SessaoProvider';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../../tema/tokens';
import { useAviso } from '../../../ui/Aviso';
import { elementoDaWeb } from '../../../ui/Balao';
import { Botao } from '../../../ui/Botao';
import { MensagemDeErro } from '../../../ui/Campo';
import { Cartao } from '../../../ui/Cartao';
import { Esqueleto } from '../../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../../ui/Estados';
import { codigoApi, textoDoErro } from '../../../ui/erros';
import { Grade } from '../../../ui/Grade';
import { LinhaDeAcoes } from '../../../ui/LinhaDeAcoes';
import type { ItemComIcone } from '../../../ui/ListaComIcones';
import { Texto } from '../../../ui/Texto';
import { useCarregar } from '../../../ui/useCarregar';
import { useDesligou } from '../agente';
import { QUEBRA } from '../fontes/CartaoDaFonte';
import { FolhaEditarSugestao } from './FolhaEditarSugestao';

const ICONE_DA_ORIGEM: Readonly<Record<SugestaoDoAgente['origem'], LucideIcon>> = { PLANOS: ClipboardList, AJUSTE: PencilLine, RECUSA: Undo2, FONTE: BookOpen };
const DE_ONDE_VEM: readonly ItemComIcone[] = [
  { icone: ClipboardList, texto: 'O que se repete no plano atual dos alunos.' },
  { icone: PencilLine, texto: 'O ajuste que você faz em vários alunos depois de aplicar uma proposta.' },
  { icone: Undo2, texto: 'O tipo de proposta que você recusa várias vezes.' },
  { icone: BookOpen, texto: 'O que ele lê numa fonte usada em Treinos ou Dietas.' },
];

/** Já foi decidida em outra aba, ou não existe mais: não é falha de quem tocou, só sai da lista. */
const jaSaiu = (e: unknown) => codigoApi(e) === 'SUGESTAO_JA_DECIDIDA' || codigoApi(e) === 'NAO_ENCONTRADO';

function CartaoDaSugestao({ sugestao: s, ocupada, travada, erro, acoes }: {
  sugestao: SugestaoDoAgente;
  /** O que está sendo enviado nesta. */
  ocupada: 'aceitar' | 'recusar' | null;
  /** Outra está sendo enviada: uma decisão por vez. */
  travada: boolean; erro: string | null;
  /** Só para quem grava. */
  acoes?: { aoAceitar: () => void; aoEditar: () => void; aoRecusar: () => void };
}) {
  const { cores } = useTema();
  const Icone = ICONE_DA_ORIGEM[s.origem];
  return (
    <View role="listitem" style={[estilos.sugestao, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
      <Texto variante="pequeno">{TITULOS_DAS_SECOES[s.secao]}</Texto>
      <Texto style={[estilos.texto, QUEBRA]}>{s.texto}</Texto>
      <View style={estilos.motivo}>
        <View style={estilos.icone}><Icone size={16} color={cores.textoSuave} aria-hidden /></View>
        <Texto variante="suave" style={[estilos.cresce, QUEBRA]}>{s.motivo}</Texto>
      </View>
      {erro ? <MensagemDeErro erro={erro} /> : null}
      {acoes ? (
        <LinhaDeAcoes style={estilos.acoes}>
          <Botao rotulo="Aceitar" rotuloAcessivel={`Aceitar: ${s.texto}`} tipo="secundario" tamanho="pequeno" Icone={Check} carregando={ocupada === 'aceitar'} desabilitado={travada || ocupada === 'recusar'} aoTocar={acoes.aoAceitar} />
          <Botao rotulo="Editar" rotuloAcessivel={`Editar: ${s.texto}`} tipo="fantasma" tamanho="pequeno" desabilitado={travada || !!ocupada} aoTocar={acoes.aoEditar} />
          <Botao rotulo="Recusar" rotuloAcessivel={`Recusar: ${s.texto}`} tipo="fantasma" tamanho="pequeno" carregando={ocupada === 'recusar'} desabilitado={travada || ocupada === 'aceitar'} aoTocar={acoes.aoRecusar} />
        </LinhaDeAcoes>
      ) : null}
    </View>
  );
}

/** Aba "O que o Over percebeu" (A3): cada sugestão diz de onde veio, e só o toque a leva para o Como eu trabalho. */
export function AreaDasSugestoes() {
  const { cores } = useTema();
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const desligou = useDesligou();
  const altera = podeAlterarPreferencias(pode);
  const carga = useCarregar('sugestoes-do-agente', () => sugestoesDoAgente());
  const [envio, setEnvio] = useState<{ id: string; acao: 'aceitar' | 'recusar' } | null>(null);
  const [erro, setErro] = useState<{ id: string; texto: string } | null>(null);
  const [editando, setEditando] = useState<SugestaoDoAgente | null>(null);
  const [ligando, setLigando] = useState<boolean | null>(null);
  const caixa = useRef<View>(null);

  const dados = carga.dados;
  if (carga.erro && !dados) return <MensagemErro texto={`Não foi possível carregar as sugestões. ${textoDoErro(carga.erro)}`} erro={carga.erro} tentarDeNovo={carga.recarregar} />;
  if (!dados) return <Esqueleto texto="Carregando as sugestões" cartoes={3} />;

  const tirar = (id: string) => {
    carga.definir({ ...dados, itens: dados.itens.filter((s) => s.id !== id) });
    // O botão tocado saiu com o cartão: o foco fica na lista, e não no começo da página.
    if (Platform.OS === 'web') setTimeout(() => { if (document.activeElement === document.body) elementoDaWeb(caixa.current)?.focus(); }, 50);
  };
  const guardada = (s: SugestaoDoAgente) => { tirar(s.id); avisar(`Guardado em ${TITULOS_DAS_SECOES[s.secao]}.`, 'sucesso'); };
  const saiu = () => { avisar('Esta sugestão já tinha sido decidida.'); carga.recarregar(); };

  const decidir = async (s: SugestaoDoAgente, acao: 'aceitar' | 'recusar') => {
    if (envio) return;
    setEnvio({ id: s.id, acao });
    setErro(null);
    try {
      if (acao === 'aceitar') guardada(await aceitarSugestaoDoAgente(s.id));
      else { await recusarSugestaoDoAgente(s.id); tirar(s.id); avisar('Sugestão recusada.'); }
    } catch (e) {
      if (desligou(e)) return;
      if (jaSaiu(e)) saiu(); else setErro({ id: s.id, texto: recusaDoCombinado(codigoApi(e), textoDoErro(e)) });
    } finally {
      setEnvio(null);
    }
  };
  const ligar = async (ativas: boolean) => {
    if (ligando !== null) return;
    setLigando(ativas);
    try {
      carga.definir(await ligarSugestoesDoAgente(ativas));
    } catch (e) {
      if (!desligou(e)) avisar(textoDoErro(e), 'perigo');
    } finally {
      setLigando(null);
    }
  };

  const quantas = dados.ativas ? dados.itens.length : 0;
  const ajuda = altera ? `Desligado, o ${NOME_DO_AGENTE} também não mostra o cartão “Guardar isso?” na conversa.` : `${dados.ativas ? 'Ligado' : 'Desligado'} por quem cuida da marca da consultoria.`;
  return (
    <View ref={caixa} tabIndex={Platform.OS === 'web' ? -1 : undefined} role="group" aria-label="Sugestões">
      <Cartao titulo={quantas ? `Sugestões · ${quantas}` : 'Sugestões'} descricao={quantas ? 'Só o que você aceitar entra em Como eu trabalho. A recusada não volta.' : undefined}
        rodape={
          <View style={[estilos.interruptor, { borderTopColor: cores.divisor }]}>
            <View style={estilos.cresce}>
              <Texto>Sugerir coisas novas</Texto>
              <Texto variante="pequeno">{ajuda}</Texto>
            </View>
            {altera ? <Switch checked={ligando ?? dados.ativas} onCheckedChange={(v) => void ligar(v)} accessibilityLabel="Sugerir coisas novas" /> : null}
          </View>
        }>
        {!dados.ativas ? <Vazio Icone={PowerOff} nivel={3} titulo="Sugestões desligadas" texto={altera ? `Ligue Sugerir coisas novas para o ${NOME_DO_AGENTE} voltar a sugerir.` : undefined} />
          : !quantas ? <Vazio Icone={Sparkles} nivel={3} titulo="Nada novo por enquanto" texto={`O que o ${NOME_DO_AGENTE} perceber aparece aqui para você decidir.`} rotuloDosItens="De onde vem" itens={DE_ONDE_VEM} />
            : (
              <View role="list" aria-label="Sugestões">
                <Grade ultimaLinha="esticar">
                  {dados.itens.map((s) => (
                    <CartaoDaSugestao key={s.id} sugestao={s} ocupada={envio?.id === s.id ? envio.acao : null} travada={!!envio && envio.id !== s.id} erro={erro?.id === s.id ? erro.texto : null}
                      acoes={altera ? { aoAceitar: () => void decidir(s, 'aceitar'), aoEditar: () => { setErro(null); setEditando(s); }, aoRecusar: () => void decidir(s, 'recusar') } : undefined} />
                  ))}
                </Grade>
              </View>
            )}
      </Cartao>
      {editando ? (
        <FolhaEditarSugestao sugestao={editando} desligou={desligou} aoFechar={() => setEditando(null)} aoSalvar={(s) => { setEditando(null); guardada(s); }}
          aoFalhar={(e) => { if (!jaSaiu(e)) return false; setEditando(null); saiu(); return true; }} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  sugestao: { flexGrow: 1, gap: espaco(1), padding: espaco(1.5), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  texto: { fontFamily: fontes.semi },
  motivo: { flexDirection: 'row', gap: espaco(1) },
  icone: { paddingTop: 2 },
  cresce: { flex: 1, minWidth: 0 },
  acoes: { marginTop: 'auto' },
  interruptor: { flexDirection: 'row', alignItems: 'center', gap: espaco(2), borderTopWidth: 1, paddingTop: espaco(2) },
});
