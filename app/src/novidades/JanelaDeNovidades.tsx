import { router, usePathname } from 'expo-router';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { lembretePodeAbrir } from '../dominio/passeio';
import { espaco, LARGURA_FOLHA_LARGA } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Escolha } from '../ui/Escolha';
import { Folha } from '../ui/Folha';
import { useSaidaGuardada } from '../ui/GuardaDeSaida';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { usePasseio } from '../ui/Passeio';
import { Texto } from '../ui/Texto';
import { useNovidades } from './estadoDasNovidades';
import type { Novidade } from './leitura';
import { AbrirNoApp, SeloDoTipo } from './PartesDaNovidade';
import { conteudoDaJanela, janelaDeveAbrir, metadadosDoItem, naOrdem, textoDasOutras, type OrdemDaJanela } from './regras';
import { VideoDaNovidade } from './VideoDaNovidade';

const PAGINA = '/treinador/novidades';
const ORDENS = [{ valor: 'recente' as const, rotulo: 'Mais recente' }, { valor: 'antiga' as const, rotulo: 'Mais antiga' }];

/**
 * Janela de entrada das Novidades: os destaques ainda não vistos, um por vez. Abre uma vez por sessão do painel, só depois
 * dos termos (está dentro da `GuardaDePapel`) e do passeio (a mesma regra do lembrete: uma pergunta de cada vez), e nunca
 * na própria página das Novidades. O conteúdo fica congelado ao abrir: marcar como visto não muda o "1 de N" no meio.
 * Esc, X e voltar valem "Ver amanhã".
 */
export function JanelaDeNovidades() {
  const { lista, estado, marcarVistas, adiar } = useNovidades();
  const { situacao } = usePasseio();
  const caminho = usePathname();
  const { confirmar } = useSaidaGuardada();
  const [jaAbriu, setJaAbriu] = useState(false);
  const [aberta, setAberta] = useState<{ destaques: Novidade[]; outras: number } | null>(null);
  const [ordem, setOrdem] = useState<OrdemDaJanela>('recente');
  const [indice, setIndice] = useState(0);

  // Ajuste de estado na renderização (o padrão do React para "abrir quando a condição passa a valer"), sem efeito.
  if (!jaAbriu && caminho !== PAGINA && lembretePodeAbrir(situacao) && janelaDeveAbrir(lista, estado)) {
    setJaAbriu(true);
    setAberta(conteudoDaJanela(lista, estado));
  }
  if (!aberta) return null;

  const itens = naOrdem(aberta.destaques, ordem);
  const atual = itens[Math.min(indice, itens.length - 1)];
  const total = itens.length;
  const fechar = () => setAberta(null);
  const verAmanha = () => { adiar(); fechar(); };
  const jaVi = () => { marcarVistas(aberta.destaques.map((n) => n.id)); fechar(); };
  const irParaPagina = () => { fechar(); confirmar(() => router.navigate(PAGINA)); };

  return (
    <Folha visivel titulo="Novidades" aoFechar={verAmanha} largura={LARGURA_FOLHA_LARGA}
      rodape={<>
        <Botao rotulo="Ver todas as novidades" tipo="secundario" aoTocar={irParaPagina} />
        <Botao rotulo="Ver amanhã" tipo="secundario" aoTocar={verAmanha} />
        <Botao rotulo="Já vi" rotuloAcessivel={total > 1 ? `Já vi as ${total} novidades` : 'Já vi esta novidade'} aoTocar={jaVi} />
      </>}>
      <View style={estilos.conteudo}>
        {total > 1 ? (
          <View style={estilos.topo}>
            <Texto variante="suave" accessibilityLiveRegion="polite">{`${indice + 1} de ${total}`}</Texto>
            <Escolha compacta descricao="Ordem das novidades" opcoes={ORDENS} valor={ordem}
              aoMudar={(o) => { setOrdem(o); setIndice(0); }} />
          </View>
        ) : null}
        <View style={estilos.item}>
          <View style={estilos.metadados}>
            <SeloDoTipo tipo={atual.tipo} />
            <Texto variante="suave">{metadadosDoItem(atual)}</Texto>
          </View>
          <Texto variante="subtitulo" nivel={3}>{atual.titulo}</Texto>
          <Texto>{atual.resumo}</Texto>
          {atual.video ? <VideoDaNovidade key={atual.id} url={atual.video} capitulos={atual.capitulos} titulo={atual.titulo} /> : null}
          <LinhaDeAcoes><AbrirNoApp novidade={atual} antes={() => { marcarVistas([atual.id]); fechar(); }} /></LinhaDeAcoes>
        </View>
        {total > 1 ? (
          <LinhaDeAcoes>
            <Botao rotulo="Anterior" tipo="secundario" Icone={ChevronLeft} desabilitado={indice === 0} motivo="Esta é a primeira."
              aoTocar={() => setIndice(indice - 1)} />
            <Botao rotulo="Próxima" tipo="secundario" Icone={ChevronRight} desabilitado={indice >= total - 1} motivo="Esta é a última."
              aoTocar={() => setIndice(indice + 1)} />
          </LinhaDeAcoes>
        ) : null}
        {aberta.outras > 0 ? (
          <Botao rotulo={textoDasOutras(aberta.outras)} tipo="fantasma" aoTocar={irParaPagina} />
        ) : null}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  conteudo: { gap: espaco(3) },
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(2) },
  item: { gap: espaco(1.5) },
  metadados: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
});
