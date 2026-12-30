import { Archive, Ellipsis, Pencil, Plus } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, type TextInput, View } from 'react-native';

import type { Categoria, GrupoDeCategoria } from '../../api/financeiroTipos';
import { alterarCategoria, arquivarCategoria, criarCategoria } from '../../api/rotas';
import { LIMITES } from '../../dominio/financeiro';
import { ROTULO_DO_GRUPO } from '../../dominio/movimentacoes';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Divisor } from '../../ui/Divisor';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { codigoApi, focarPrimeiroComErro, separarErros, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { Texto } from '../../ui/Texto';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { avisoDeConflito, ehConflito } from './comum';
import { depoisDoMenu } from './MenuDaCobranca';

const GRUPOS = (Object.keys(ROTULO_DO_GRUPO) as GrupoDeCategoria[]).map((valor) => ({ valor, rotulo: ROTULO_DO_GRUPO[valor] }));

/** Categorias dos lançamentos, por grupo: criar, renomear, arquivar. Arquivar não mexe no que já foi registrado. */
export function FolhaDeCategorias({ categorias, aoFechar }: {
  categorias: { dados?: Categoria[]; erro?: unknown; recarregar: () => void };
  aoFechar: () => void;
}) {
  const { avisar } = useAviso();
  const [menu, setMenu] = useState<Categoria | null>(null);
  const [editando, setEditando] = useState<Categoria | 'nova' | null>(null);
  const [ocupada, setOcupada] = useState<string | null>(null);
  const todas = categorias.dados ?? [];
  const arquivadas = todas.filter((c) => c.arquivada);
  const arquivar = (c: Categoria, sim: boolean) => {
    if (ocupada) return;
    setOcupada(c.id);
    arquivarCategoria(c.id, sim).then(
      () => { avisar(sim ? `${c.nome} arquivada. O que já foi registrado não muda.` : `${c.nome} voltou para a lista.`, 'sucesso'); categorias.recarregar(); },
      (e: unknown) => avisar(textoDoErro(e), 'perigo'),
    ).finally(() => setOcupada(null));
  };
  return (
    <Folha visivel titulo="Categorias" aoFechar={aoFechar} rodape={<Botao rotulo="Nova categoria" Icone={Plus} aoTocar={() => setEditando('nova')} />}>
      {categorias.erro ? <MensagemErro texto={textoDoErro(categorias.erro)} erro={categorias.erro} tentarDeNovo={categorias.recarregar} /> : null}
      {!categorias.dados && !categorias.erro ? <Esqueleto texto="Carregando as categorias" cartoes={2} /> : null}
      {categorias.dados ? GRUPOS.map(({ valor, rotulo }) => {
        const doGrupo = todas.filter((c) => c.grupo === valor && !c.arquivada);
        return (
          <View key={valor} style={estilos.grupo}>
            <Texto variante="bloco" accessibilityRole="header" aria-level={3}>{rotulo}</Texto>
            {doGrupo.length === 0 ? <Texto variante="suave">Nenhuma categoria.</Texto> : (
              <View role="list" aria-label={rotulo}>
                {doGrupo.map((c, i) => (
                  <View key={c.id} role="listitem">
                    {i > 0 ? <Divisor /> : null}
                    <View style={estilos.linha}>
                      <Texto numberOfLines={2} style={estilos.nome}>{c.nome}</Texto>
                      <IconeBotao Icone={Ellipsis} rotulo={`Ações de ${c.nome}`} aoTocar={() => setMenu(c)} />
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        );
      }) : null}
      {arquivadas.length > 0 ? (
        <SecaoRecolhivel titulo={`Arquivadas (${arquivadas.length})`}>
          <View role="list" aria-label="Categorias arquivadas">
            {arquivadas.map((c) => (
              <View key={c.id} role="listitem" style={estilos.linha}>
                <Texto numberOfLines={2} style={estilos.nome}>{c.nome}</Texto>
                <Botao rotulo="Desarquivar" rotuloAcessivel={`Desarquivar ${c.nome}`} tipo="secundario" tamanho="pequeno" aoTocar={() => arquivar(c, false)} carregando={ocupada === c.id} />
              </View>
            ))}
          </View>
        </SecaoRecolhivel>
      ) : null}
      {menu ? (
        <FolhaDeAcoes titulo={menu.nome} aoFechar={() => setMenu(null)} acoes={[
          { rotulo: 'Editar categoria', Icone: Pencil, aoTocar: () => depoisDoMenu(() => setEditando(menu)) },
          { rotulo: 'Arquivar categoria', detalhe: 'Sai das escolhas. O que já foi registrado não muda.', Icone: Archive, aoTocar: () => arquivar(menu, true) },
        ]} />
      ) : null}
      {editando ? <FolhaDaCategoria categoria={editando === 'nova' ? null : editando} aoMudar={categorias.recarregar} aoFechar={() => setEditando(null)} /> : null}
    </Folha>
  );
}

function FolhaDaCategoria({ categoria, aoMudar, aoFechar }: { categoria: Categoria | null; aoMudar: () => void; aoFechar: () => void }) {
  const { avisar } = useAviso();
  const [nome, setNome] = useState(categoria?.nome ?? '');
  const [grupo, setGrupo] = useState<GrupoDeCategoria>(categoria?.grupo ?? 'DESPESA');
  const [tentou, setTentou] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const campo = useRef<TextInput>(null);
  const repetida = codigoApi(erro) === 'CATEGORIA_REPETIDA';
  const daApi = erro && !repetida ? separarErros(erro, ['nome']) : { campos: {} as Record<string, string>, geral: null };
  const erroDoNome = tentou && !nome.trim() ? 'Dê um nome à categoria.' : repetida ? textoDoErro(erro) : daApi.campos.nome ?? null;
  const salvar = () => {
    setTentou(true);
    if (!nome.trim()) return focarPrimeiroComErro({ nome: 'x' }, [['nome', campo]]);
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    const corpo = { nome: nome.trim(), grupo, ...(categoria ? { versao: categoria.versao } : null) };
    (categoria ? alterarCategoria(categoria.id, corpo) : criarCategoria(corpo)).then(
      () => { avisar(categoria ? 'Categoria salva.' : 'Categoria criada.', 'sucesso'); aoMudar(); aoFechar(); },
      (e: unknown) => {
        setEnviando(false);
        if (ehConflito(e)) { avisar(avisoDeConflito('A categoria foi alterada'), 'neutro'); aoMudar(); aoFechar(); return; }
        setErro(e);
        focarPrimeiroComErro({ nome: 'x' }, [['nome', campo]]);
      },
    );
  };
  return (
    <Folha visivel titulo={categoria ? 'Editar categoria' : 'Nova categoria'} aoFechar={aoFechar}
      rodape={(
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} desabilitado={enviando} />
          <Botao rotulo={categoria ? 'Salvar categoria' : 'Criar categoria'} aoTocar={salvar} carregando={enviando} />
        </>
      )}>
      <Campo ref={campo} rotulo="Nome" valor={nome} aoMudar={(t) => { setNome(t); setErro(null); }} maxLength={LIMITES.categoria} erro={erroDoNome}
        ajuda={categoria ? 'O nome novo vale também para o que já foi registrado.' : undefined} />
      {categoria?.usada ? <Texto variante="suave">{`Grupo: ${ROTULO_DO_GRUPO[categoria.grupo]}. Não muda depois de usada.`}</Texto>
        : <Escolha rotulo="Grupo" opcoes={GRUPOS} valor={grupo} aoMudar={(g) => { setGrupo(g); setErro(null); }} />}
      {daApi.geral ? <MensagemErro texto={daApi.geral} erro={erro} /> : null}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espaco(0.5) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE },
  nome: { flex: 1, minWidth: 0 },
});
