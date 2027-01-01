import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { listarAlunos } from '../api/rotas';
import { agruparAlunos } from '../dominio/gruposDeAlunos';
import { entrarNaPagina, lugarNoPercurso, vizinhoNoPercurso, type Passo, type PercursoDaLista } from '../dominio/percursoDaLista';
import { espaco } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { textoDoErro } from '../ui/erros';
import { IconeBotao } from '../ui/IconeBotao';
import { guardarPercurso } from '../ui/percursoDaLista';
import { Texto } from '../ui/Texto';

/**
 * "Aluno anterior" e "Próximo aluno" na ficha aberta pela lista (01/01/2027): a ordem, a busca e os filtros são os da lista, e na ponta
 * da página a vizinha é buscada com o mesmo pedido. `aoIr` leva para a ficha do vizinho (quem chama guarda a aba e pergunta "Sair sem
 * salvar?"). Some com um aluno só na lista.
 * shortcut: a ordem da página é a de quando ela foi lida; se no meio do caminho alguém entra ou sai do filtro, a página seguinte anda junto
 * e um aluno pode repetir ou ser pulado. Trocar por um cursor da API se isso incomodar.
 */
export function SetasDeAluno({ percurso: p, comTexto, guardar, aoIr }: {
  percurso: PercursoDaLista;
  /** "3 de 34" entre as setas; no celular fica só no nome delas. */
  comTexto: boolean;
  /** A guarda de saída: roda `seguir` na hora ou depois do "Sair sem salvar?". */
  guardar: (seguir: () => void) => void;
  aoIr: (alunoId: string) => void;
}) {
  const { avisar } = useAviso();
  const [buscando, setBuscando] = useState(false);
  const montado = useRef(true);
  useEffect(() => { montado.current = true; return () => { montado.current = false; }; }, []);
  // A ficha do vizinho é outra tela: sem isto, quem anda pelo teclado perderia a seta a cada aluno.
  const setas = useRef<View>(null);
  const { veioPor } = p;
  useEffect(() => {
    if (!veioPor || Platform.OS !== 'web') return;
    const botoes = (setas.current as unknown as HTMLElement | null)?.querySelectorAll<HTMLElement>('[role="button"]');
    botoes?.[veioPor === 1 ? botoes.length - 1 : 0]?.focus({ preventScroll: true });
  }, [veioPor]);
  const lugar = lugarNoPercurso(p);
  if (!lugar) return null;

  const entrar = (novo: PercursoDaLista) => { guardarPercurso(novo); aoIr(novo.atual); };
  const ir = (passo: Passo) => guardar(() => {
    const vizinho = vizinhoNoPercurso(p, passo);
    if (!vizinho) return;
    if ('id' in vizinho) return entrar({ ...p, atual: vizinho.id, veioPor: passo });
    setBuscando(true);
    listarAlunos({ busca: p.busca, filtros: p.filtros, pagina: vizinho.pagina }).then((r) => {
      // Saiu da ficha enquanto buscava: nada de puxar a pessoa de volta.
      if (!montado.current) return;
      setBuscando(false);
      const novo = entrarNaPagina(p, passo, { ids: agruparAlunos(r.itens, p.agrupada).flatMap((g) => g.itens.map((a) => a.id)), total: r.total });
      if (novo) entrar(novo);
      else avisar('A lista mudou e não há mais alunos nessa direção. Volte à lista para continuar.', 'neutro');
    }, (e: unknown) => {
      if (!montado.current) return;
      setBuscando(false);
      avisar(`Não deu para abrir o ${passo === 1 ? 'próximo aluno' : 'aluno anterior'}. ${textoDoErro(e)}`, 'perigo');
    });
  });
  const seta = (passo: Passo) => {
    const nome = passo === 1 ? 'Próximo aluno' : 'Aluno anterior';
    const falta = !vizinhoNoPercurso(p, passo);
    return <IconeBotao Icone={passo === 1 ? ChevronRight : ChevronLeft} moldura rotulo={`${nome} (${lugar.numero} de ${lugar.total} da lista)`} dica={nome}
      desabilitado={falta || buscando} motivo={falta ? `É o ${passo === 1 ? 'último' : 'primeiro'} aluno da lista.` : 'Buscando a lista.'} aoTocar={() => ir(passo)} />;
  };
  return (
    <View ref={setas} role="group" aria-label="Alunos da lista" aria-busy={buscando} style={estilos.setas}>
      {seta(-1)}
      {comTexto ? <Texto variante="suave" aria-hidden style={estilos.lugar}>{`${lugar.numero} de ${lugar.total}`}</Texto> : null}
      {seta(1)}
    </View>
  );
}

const estilos = StyleSheet.create({
  setas: { flexDirection: 'row', alignItems: 'center', flexShrink: 0, marginLeft: 'auto' },
  lugar: { marginHorizontal: espaco(0.5), fontVariant: ['tabular-nums'] },
});
