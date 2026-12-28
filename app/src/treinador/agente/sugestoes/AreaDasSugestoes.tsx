import { PowerOff } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { A_RECUSADA_NAO_VOLTA } from '../../../ajuda/conteudo';
import { aceitarSugestaoDoAgente, ligarSugestoesDoAgente, recusarSugestaoDoAgente } from '../../../api/rotas';
import type { SugestaoDoAgente, SugestoesDoAgente } from '../../../api/tipos';
import { Switch } from '../../../components/ui/switch';
import { NOME_DO_AGENTE, podeAlterarPreferencias } from '../../../dominio/agente';
import { recusaDoCombinado, TITULOS_DAS_SECOES } from '../../../dominio/comoEuTrabalho';
import { useSessao } from '../../../sessao/SessaoProvider';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, LARGURA_FORMULARIO } from '../../../tema/tokens';
import { useAviso } from '../../../ui/Aviso';
import { elementoDaWeb } from '../../../ui/Balao';
import { Cartao } from '../../../ui/Cartao';
import { Esqueleto } from '../../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../../ui/Estados';
import { codigoApi, textoDoErro } from '../../../ui/erros';
import { Grade } from '../../../ui/Grade';
import { Texto } from '../../../ui/Texto';
import { useAreaDaTela } from '../../../ui/useAreaDaTela';
import type { useCarregar } from '../../../ui/useCarregar';
import { useDesligou } from '../agente';
import { CartaoDaExplicacao, emTres } from '../explicacao/CartaoDaExplicacao';
import type { ExplicacaoDaArea } from '../explicacao/explicacoes';
import { CartaoDaSugestao } from './CartaoDaSugestao';
import { FolhaEditarSugestao } from './FolhaEditarSugestao';

/** Já foi decidida em outra aba, ou não existe mais: não é falha de quem tocou, só sai da lista. */
const jaSaiu = (e: unknown) => codigoApi(e) === 'SUGESTAO_JA_DECIDIDA' || codigoApi(e) === 'NAO_ENCONTRADO';

/** Aba "O que o Over percebeu" (A3): cada sugestão diz de onde veio, e só o toque a leva para o Como eu trabalho. */
export function AreaDasSugestoes({ carga, aoGuardar, blocos, noMeio, contar }: ExplicacaoDaArea & {
  carga: ReturnType<typeof useCarregar<SugestoesDoAgente>>;
  /** Uma virou combinado: a contagem do Como eu trabalho mudou. */
  aoGuardar: () => void;
}) {
  const { cores } = useTema();
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const desligou = useDesligou();
  const altera = podeAlterarPreferencias(pode);
  const estreita = useAreaDaTela().largura < LARGURA_FORMULARIO;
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
  const guardada = (s: SugestaoDoAgente) => { tirar(s.id); aoGuardar(); avisar(`Guardado em ${TITULOS_DAS_SECOES[s.secao]}.`, 'sucesso'); };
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
  const vazia = dados.ativas && !quantas;
  const interruptor = (
    <View style={[estilos.interruptor, vazia ? null : [estilos.noRodape, { borderTopColor: cores.divisor }]]}>
      <View style={estilos.cresce}>
        <Texto>Sugerir coisas novas</Texto>
        <Texto variante="pequeno">{ajuda}</Texto>
      </View>
      {altera ? <Switch checked={ligando ?? dados.ativas} onCheckedChange={(v) => void ligar(v)} accessibilityLabel="Sugerir coisas novas" /> : null}
    </View>
  );
  const cartao = vazia ? <Cartao titulo="Sugestões" descricao="Nada novo por enquanto">{interruptor}</Cartao> : (
    <Cartao titulo={quantas && contar ? `Sugestões · ${quantas}` : 'Sugestões'} descricao={quantas ? `Só o que você aceitar entra em Como eu trabalho. ${A_RECUSADA_NAO_VOLTA}` : undefined} rodape={interruptor}>
      {!dados.ativas ? <Vazio Icone={PowerOff} nivel={3} titulo="Sugestões desligadas" texto={altera ? `Ligue Sugerir coisas novas para o ${NOME_DO_AGENTE} voltar a sugerir.` : undefined} /> : (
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
  );
  const [como, ...resto] = vazia ? blocos.map((b) => <CartaoDaExplicacao key={b.titulo} bloco={b} />) : [];
  return (
    <View ref={caixa} tabIndex={Platform.OS === 'web' ? -1 : undefined} role="group" aria-label="Sugestões" style={estilos.pilha}>
      {/* No celular o interruptor vem antes da explicação; no PC, a explicação ocupa a linha de cima. */}
      {estreita || !vazia ? cartao : null}
      {!vazia ? noMeio : estreita ? <>{como}{noMeio}{resto}</> : <Grade gap={espaco(2)} colunas={emTres} ultimaLinha="esticar">{como}{resto}</Grade>}
      {estreita || !vazia ? null : cartao}
      {editando ? (
        <FolhaEditarSugestao sugestao={editando} desligou={desligou} aoFechar={() => setEditando(null)} aoSalvar={(s) => { setEditando(null); guardada(s); }}
          aoFalhar={(e) => { if (!jaSaiu(e)) return false; setEditando(null); saiu(); return true; }} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  pilha: { gap: espaco(2) },
  cresce: { flex: 1, minWidth: 0 },
  interruptor: { flexDirection: 'row', alignItems: 'center', gap: espaco(2) },
  noRodape: { borderTopWidth: 1, paddingTop: espaco(2) },
});
