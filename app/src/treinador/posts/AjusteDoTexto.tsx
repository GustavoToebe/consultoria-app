import { Sparkles } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ajustarTexto, consumoDaEscrita, type PaginaDoPost } from '../../api/posts';
import { NOME_DO_AGENTE, semCreditoNaForca } from '../../dominio/agente';
import { contagemDePaginas, textosDoConsumo } from '../../dominio/post';
import { dividirTexto, motivoDoAjuste, paginasDoAjuste, tentativaDoAjuste } from '../../dominio/textoPronto';
import { novoUid } from '../../dominio/uid';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { codigoApi, separarErros } from '../../ui/erros';
import { Alerta } from '../../ui/Estados';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { LinhaDosCreditos } from '../agente/LinhaDosCreditos';

export interface Proposta { antes: string; depois: string; creditos: number }

/** O pedido do ajuste: o previsto, o toque único e a proposta, que só vale quando a pessoa escolhe usar. */
export function useAjusteDoTexto(texto: string, ativo: boolean) {
  const [proposta, setProposta] = useState<Proposta | null>(null);
  const [ajustando, setAjustando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const tentativa = useRef<{ chave: string; texto: string } | null>(null);
  // O `carregando` do botão só vale depois de desenhar: dois toques seguidos passariam.
  const pedindo = useRef(false);
  const paginas = paginasDoAjuste(texto);
  const consumo = useCarregar(ativo && texto.trim() ? `ajuste-${paginas}` : null, () => consumoDaEscrita(paginas));

  const ajustar = async (paginasDoPost: Pick<PaginaDoPost, 'tipo' | 'origens'>[]) => {
    if (pedindo.current) return;
    pedindo.current = true;
    const pedido = tentativaDoAjuste(tentativa.current, texto, novoUid);
    tentativa.current = pedido;
    setAjustando(true);
    setErro(null);
    try {
      const r = await ajustarTexto({ ...pedido, paginas: paginasDoPost.map(({ tipo, origens }) => ({ tipo, origens })) });
      setProposta({ antes: pedido.texto, depois: r.texto, creditos: r.creditos });
      consumo.recarregar();
    } catch (e) {
      setErro(e);
      if (codigoApi(e)?.startsWith('CREDITOS_IA_')) consumo.recarregar();
    } finally {
      pedindo.current = false;
      setAjustando(false);
    }
  };

  const { campos, geral } = erro ? separarErros(erro, ['texto']) : { campos: {} as Record<string, string>, geral: null };
  return {
    proposta, ajustando, ajustar, consumo, erroDoTexto: campos.texto, erro: geral,
    descartar: () => setProposta(null), limparErro: () => setErro(null),
  };
}

type Ajuste = ReturnType<typeof useAjusteDoTexto>;

/** O botão, o que ele faz e quanto gasta. Falhou: o texto fica como estava. */
export function PedirAjuste({ texto, ajuste, aoPedir }: { texto: string; ajuste: Ajuste; aoPedir: () => void }) {
  const { consumo, ajustando, erro, erroDoTexto } = ajuste;
  // Enquanto a conta das páginas novas não chega, a faixa anterior não vale.
  const saldo = consumo.dadosDeOutraChave ? undefined : consumo.dados;
  const motivo = motivoDoAjuste(texto)
    ?? (!saldo ? 'Conferindo os créditos.'
      : saldo.disponivel < saldo.minimo ? semCreditoNaForca(saldo.forca, 'Ajuste o texto à mão.') ?? 'Faltam créditos. Ajuste o texto à mão.'
        : null);
  const creditos = saldo ? textosDoConsumo(saldo) : null;
  if (consumo.erro) {
    return (
      <Alerta tom="atencao" texto={`O ${NOME_DO_AGENTE} não está disponível agora. Você pode montar as páginas sem ele.`}>
        <Botao rotulo="Tentar de novo" tipo="secundario" aoTocar={consumo.recarregar} />
      </Alerta>
    );
  }
  return (
    <View style={estilos.grupo}>
      <View style={estilos.botao}>
        <Botao rotulo={`Ajustar com o ${NOME_DO_AGENTE}`} Icone={Sparkles} tipo="secundario" carregando={ajustando}
          desabilitado={motivo !== null} motivo={motivo ?? undefined} aoTocar={aoPedir} />
      </View>
      <Texto variante="suave" aria-live="polite">
        {ajustando ? `O ${NOME_DO_AGENTE} está ajustando o texto. Se fechar agora, o ajuste se perde.`
          : `O ${NOME_DO_AGENTE} encurta e corrige o seu texto para caber nas páginas, e você compara antes de usar. O texto vai para a IA: não cole nome, saúde nem o que um aluno escreveu.`}
      </Texto>
      {creditos ? <LinhaDosCreditos principal={creditos.previsto} detalhe={creditos.saldo} /> : null}
      {erro || erroDoTexto ? <Alerta tom="perigo" texto={`${erro ?? erroDoTexto} O seu texto continua como estava.`} /> : null}
    </View>
  );
}

/** O antes e o depois, lado a lado quando cabe. */
export function CompararAjuste({ proposta }: { proposta: Proposta }) {
  return (
    <View style={estilos.grupo}>
      <View style={estilos.versoes}>
        <Versao titulo="Seu texto" texto={proposta.antes} />
        <Versao titulo="Texto ajustado" texto={proposta.depois} />
      </View>
      <Texto variante="suave">Uma linha com --- começa outra página. Confira se nada mudou de sentido.</Texto>
    </View>
  );
}

function Versao({ titulo, texto }: { titulo: string; texto: string }) {
  const { cores } = useTema();
  return (
    <View role="group" aria-label={titulo} style={estilos.versao}>
      <Texto variante="rotulo">{titulo}</Texto>
      <Texto variante="suave">{contagemDePaginas(dividirTexto(texto).paginas.length)}</Texto>
      <View style={[estilos.caixa, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
        <Texto selectable>{texto}</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espaco(1) },
  botao: { alignSelf: 'flex-start' },
  versoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2) },
  versao: { flexGrow: 1, flexShrink: 1, flexBasis: 300, minWidth: 0, gap: espaco(0.5) },
  caixa: { padding: espaco(1.5), borderWidth: 1, borderRadius: RAIO_CONTROLE },
});
