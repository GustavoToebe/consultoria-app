import { BookOpen, Pencil, Plus } from 'lucide-react-native';
import { Children, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { criarAlimentoNaMontagem, gruposDoCatalogo, similaresDaTaco, similaresDeAlimento } from '../../api/rotas';
import type { Alimento, AlimentoRequest, ItemDieta } from '../../api/tipos';
import { fatorDaBase, kcalDivergeDosMacros, kcalDoFormulario, motivoParaSalvar, NOME_DA_MEDIDA_MAXIMO, valoresDoAlimento, type BaseDosValores, type CamposDoAlimento } from '../../dominio/criarAlimento';
import { origemDoAlimento } from '../../dominio/escolhaDoAlimento';
import { numeroDaTela, numeroParaTela } from '../../dominio/formatos';
import { grupoDoTexto, gruposDoCampo } from '../../dominio/gruposDaLista';
import { kcalDosMacros } from '../../dominio/kcalDosMacros';
import { alimentoDaTaco, chaveDoItemDaTaco, ehDaTaco } from '../../dominio/taco';
import type { ValoresDaTroca } from '../../dominio/trocaPorEquivalencia';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_FOLHA_LARGA, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { aoConfirmarNaSessao, gravarNaSessao, lerDaSessao } from '../../ui/cacheDaSessao';
import { Campo } from '../../ui/Campo';
import { Escolha } from '../../ui/Escolha';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { textoDoErro } from '../../ui/erros';
import { CHAVE_DOS_ALIMENTOS } from '../plano/cacheDosPlanos';

const BASES: { valor: BaseDosValores; rotulo: string }[] = [
  { valor: 'cem', rotulo: 'Por 100 g' }, { valor: 'porcao', rotulo: 'Por porção da embalagem' }, { valor: 'unidade', rotulo: 'Por unidade' },
];
const ESTADOS = [{ valor: '', rotulo: 'Não informado' }, { valor: 'CRU', rotulo: 'Cru' }, { valor: 'COZIDO', rotulo: 'Cozido' }] as const;
// O rótulo à vista é curto ("g" fica dentro do campo); o nome lido pelo leitor de tela leva a unidade.
const MACROS = [['proteina', 'Proteína', 'Proteína (g)'], ['carboidrato', 'Carboidrato', 'Carboidrato (g)'], ['gordura', 'Gordura', 'Gordura (g)']] as const;
type CampoDeTexto = 'nome' | 'marca' | 'porcao' | 'pesoDaUnidade' | 'kcal' | 'proteina' | 'carboidrato' | 'gordura' | 'fibra' | 'medidaNome' | 'medidaGramas';

/**
 * "Criar alimento" da montagem da dieta (`docs/planos/criar-alimento-18-12.md`): explicação no topo, nome com o parecido
 * da biblioteca e o da TACO ("Usar este"), marca opcional, base dos valores (100 g, porção da embalagem convertida para 100 g, unidade com o peso),
 * calorias em destaque com "Calcular pelos macros", P · C · G em colunas, fibra, grupo da lista de compras, estado e
 * medida caseira; rodapé fixo com Cancelar e o Salvar, que diz o que falta. Com `itemManual`, a base é a do item.
 */
export function FolhaCriarAlimento({ inicial, aoUsar, aoFechar, elegivel = () => true, impedimentoDeUso, itemManual, mostrarEstado = true, gruposDaConsultoria = [], semTaco = false }: {
  inicial: string; aoUsar: (a: Alimento) => void; aoFechar: () => void; elegivel?: (a: Alimento) => boolean; itemManual?: ItemDieta; mostrarEstado?: boolean;
  impedimentoDeUso?: (valores: ValoresDaTroca) => string | null;
  /** Quem abre precisa de um alimento da biblioteca: sem o parecido da TACO. */
  semTaco?: boolean;
  /** Grupos já usados na biblioteca, para as opções do Grupo. */
  gruposDaConsultoria?: readonly (string | null)[];
}) {
  const { pode } = useSessao();
  const biblioteca = pode('BIBLIOTECA_ALTERAR');
  const { width } = useWindowDimensions();
  const colunas = width >= LARGURA_MENU_LATERAL ? 3 : 2;
  const [base, setBase] = useState<BaseDosValores>('cem');
  const [estado, setEstado] = useState<'' | 'CRU' | 'COZIDO'>('');
  const [grupo, setGrupo] = useState(itemManual?.grupo ?? '');
  const [textos, setTextos] = useState<Record<CampoDeTexto, string>>(() => ({
    nome: inicial, marca: '', porcao: '', pesoDaUnidade: '', medidaNome: '', medidaGramas: '',
    ...Object.fromEntries((['kcal', 'proteina', 'carboidrato', 'gordura', 'fibra'] as const).map((c) => {
      const v = itemManual?.[c];
      return [c, v == null ? '' : numeroParaTela(v, 2)];
    })),
  }) as Record<CampoDeTexto, string>);
  const mudar = (campo: CampoDeTexto) => (v: string) => setTextos((t) => ({ ...t, [campo]: v }));
  const n = (campo: CampoDeTexto) => numeroDaTela(textos[campo]);
  const campos: CamposDoAlimento = {
    nome: textos.nome, base, porcao: n('porcao'), pesoDaUnidade: n('pesoDaUnidade'),
    kcal: n('kcal'), proteina: n('proteina'), carboidrato: n('carboidrato'), gordura: n('gordura'), fibra: n('fibra'),
    medida: { nome: textos.medidaNome, gramas: n('medidaGramas') },
  };
  const daItem = itemManual ? { quantidade: itemManual.quantidade, unidade: itemManual.unidade } : undefined;
  const falta = motivoParaSalvar(campos, daItem);
  const valores = falta === null ? valoresDoAlimento(campos, daItem) : null;
  const impedimento = valores ? impedimentoDeUso?.({ kcal: valores.kcal, proteina: valores.proteina, carboidrato: valores.carboidrato, gordura: valores.gordura }) ?? null : null;
  const macrosCompletos = kcalDosMacros(campos.proteina ?? null, campos.carboidrato ?? null, campos.gordura ?? null) !== null;
  const fator = fatorDaBase(campos, daItem);
  const kcalDigitada = kcalDoFormulario(campos);
  const kcalPor100 = base === 'porcao' && fator !== null && kcalDigitada !== null ? kcalDigitada * fator : null;
  const comMedida = daItem ? daItem.unidade !== 'un' : base !== 'unidade';

  // Parecidos na biblioteca (a mesma busca de antes): a partir de 2 letras, com a pausa da digitação e o grupo escolhido.
  const termo = textos.nome.trim();
  const busca = useAtrasado(termo);
  const grupoDaBusca = useAtrasado(grupo.trim());
  const consulta = pode('BIBLIOTECA_LER') && busca.length >= 2 ? `similares-na-montagem-alimento-${busca}\u0000${grupoDaBusca}` : null;
  const similares = useCarregar(consulta, async () => (await similaresDeAlimento(busca, grupoDaBusca)).filter(elegivel));
  const consultaDaTaco = consulta && !semTaco ? `taco-similares-${busca}\u0000${grupoDaBusca}` : null;
  const daTaco = useCarregar(consultaDaTaco, async () => (await similaresDaTaco(busca, grupoDaBusca)).map(alimentoDaTaco).filter(elegivel));
  const emDia = busca === termo && grupoDaBusca === grupo.trim();
  const parecidos = !consulta || !emDia ? [] : [
    ...(similares.dadosDeOutraChave ? [] : (similares.dados ?? []).slice(0, 3)),
    ...(!consultaDaTaco || daTaco.dadosDeOutraChave ? [] : (daTaco.dados ?? []).slice(0, 3)),
  ];
  const usarParecido = (a: Alimento) => {
    // O item da TACO vai ao cache da sessão, como na seção da TACO: o editor o acha para recalcular.
    if (ehDaTaco(a)) gravarNaSessao(chaveDoItemDaTaco(a.id), a);
    aoUsar(a);
  };
  // Grupos do catálogo como no Editar alimento (a rota pede `BIBLIOTECA_LER`); sem eles, só os da consultoria e o digitado.
  const doCatalogo = useCarregar(pode('BIBLIOTECA_LER') ? 'grupos-catalogo-alimentos' : null, () => gruposDoCatalogo('alimentos'));
  const grupos = gruposDoCampo(gruposDaConsultoria, doCatalogo.dados ?? [], grupo);

  const emEnvio = useRef(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const salvar = async (dados: AlimentoRequest) => {
    if (!biblioteca) { aoUsar({ ...dados, id: '', origem: 'MANUAL' }); return; }
    const concluir = aoConfirmarNaSessao((novo: Alimento) => {
      const lista = lerDaSessao<Alimento[]>(CHAVE_DOS_ALIMENTOS);
      if (lista) gravarNaSessao(CHAVE_DOS_ALIMENTOS, [...lista, novo]);
      aoUsar(novo);
    });
    concluir(await criarAlimentoNaMontagem(dados, estado || null));
  };
  const semPermissao = !biblioteca && !!itemManual;
  const motivo = falta ?? (impedimento ? 'Veja o aviso sobre a troca.' : semPermissao ? 'Sem permissão para salvar na biblioteca.' : null);

  return (
    <Folha visivel titulo="Criar alimento" largura={LARGURA_FOLHA_LARGA} aoFechar={ocupado ? () => undefined : aoFechar}
      statusDoRodape={erro ? <MensagemErro texto={textoDoErro(erro)} /> : undefined}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} desabilitado={ocupado} />
        <Botao rotulo={biblioteca ? 'Salvar na biblioteca' : 'Usar só nesta dieta'} carregando={ocupado}
          desabilitado={motivo !== null} motivo={motivo ?? undefined}
          aoTocar={() => {
            if (emEnvio.current || !valores) return;
            emEnvio.current = true;
            setErro(null);
            setOcupado(true);
            void salvar({ ...valores, nome: termo, marca: textos.marca.trim() || null, grupo: grupo.trim() || null, fonte: null, fatorCorrecao: null, fatorCoccao: null })
              .catch(setErro).finally(() => { emEnvio.current = false; setOcupado(false); });
          }} />
      </>}>
      <View style={estilos.corpo}>
        <ListaComIcones itens={[
          { icone: BookOpen, texto: biblioteca ? 'Fica salvo na biblioteca da consultoria.' : 'Fica salvo só aqui no plano.' },
          { icone: Plus, texto: 'Já entra nesta refeição.' },
          ...(biblioteca ? [{ icone: Pencil, texto: 'Dá para completar depois na Biblioteca.' }] : []),
        ]} />

        <View style={estilos.grupo}>
          <Campo rotulo="Nome" valor={textos.nome} aoMudar={mudar('nome')} maxLength={160} />
          {parecidos.length ? (
            <Alerta tom="atencao">
              {parecidos.map((a) => (
                <View key={a.id} style={estilos.parecido}>
                  <Texto style={estilos.flexivel}>Já existe parecido: {a.nome} ({[origemDoAlimento(a), a.marca].filter(Boolean).join(' · ')})</Texto>
                  <Botao tipo="secundario" rotulo="Usar este" rotuloAcessivel={`Usar este: ${a.nome}`} desabilitado={ocupado} aoTocar={() => usarParecido(a)} />
                </View>
              ))}
            </Alerta>
          ) : null}
          {biblioteca ? <Campo rotulo="Marca (opcional)" valor={textos.marca} aoMudar={mudar('marca')} maxLength={80} /> : null}
        </View>

        <View style={estilos.grupo}>
          {itemManual ? (
            <Texto variante="suave">Valores de {numeroParaTela(itemManual.quantidade)} {itemManual.unidade}, a quantidade do item.</Texto>
          ) : (
            <>
              <Escolha rotulo="Base dos valores" valor={base} opcoes={BASES} aoMudar={setBase} segmentosIguais />
              <Texto variante="pequeno">Copie da tabela nutricional da embalagem.</Texto>
              {base === 'porcao' ? (
                <Linha colunas={colunas}>
                  <Campo rotulo="Porção" rotuloAcessivel="Porção (g)" sufixo="g" valor={textos.porcao} keyboardType="decimal-pad" aoMudar={mudar('porcao')} />
                  {kcalPor100 !== null ? <View style={estilos.aoPeDoCampo}><View style={estilos.aoLadoDoCampo}><Texto variante="suave" numerico>= {numeroParaTela(kcalPor100, 0)} kcal por 100 g</Texto></View></View> : null}
                </Linha>
              ) : null}
              {base === 'unidade' ? (
                <Linha colunas={colunas}>
                  <Campo rotulo="Peso da unidade" rotuloAcessivel="Peso da unidade (g)" sufixo="g" valor={textos.pesoDaUnidade} keyboardType="decimal-pad" aoMudar={mudar('pesoDaUnidade')} />
                </Linha>
              ) : null}
            </>
          )}
        </View>

        <View style={estilos.grupo}>
          <Texto variante="secao" nivel={3}>Valores nutricionais</Texto>
          <Linha colunas={colunas}>
            <Campo rotulo="Calorias" rotuloAcessivel="Calorias (kcal)" sufixo="kcal" grande valor={textos.kcal} keyboardType="decimal-pad" aoMudar={mudar('kcal')} />
            {/* Só com as calorias vazias e os três macros: o "Falta: calorias" do rodapé já diz o que falta antes disso. */}
            {textos.kcal.trim() === '' && macrosCompletos && kcalDigitada !== null ? (
              <View style={estilos.aoPeDoCampo}>
                <Botao tipo="secundario" rotulo="Calcular pelos macros" aoTocar={() => mudar('kcal')(numeroParaTela(kcalDigitada, 2))} />
              </View>
            ) : null}
          </Linha>
          {lotes(MACROS, colunas).map((lote, i) => (
            <Linha key={i} colunas={colunas}>
              {lote.map(([campo, rotulo, acessivel]) => (
                <Campo key={campo} rotulo={rotulo} rotuloAcessivel={acessivel} sufixo="g" valor={textos[campo]} keyboardType="decimal-pad" aoMudar={mudar(campo)} />
              ))}
            </Linha>
          ))}
          <Linha colunas={colunas}>
            <Campo rotulo="Fibra (opcional)" rotuloAcessivel="Fibra (g)" rotuloDiscreto sufixo="g" valor={textos.fibra} keyboardType="decimal-pad" aoMudar={mudar('fibra')} />
          </Linha>
          {kcalDivergeDosMacros(campos) ? <Alerta tom="atencao" texto="As calorias não batem com os macros. Confira." /> : null}
          {impedimento ? <Alerta tom="atencao" texto={impedimento} /> : null}
        </View>

        <View style={estilos.grupo}>
          <Texto variante="secao" nivel={3}>Classificação</Texto>
          <EscolhaSuspensa<string> rotulo="Grupo na lista de compras" titulo="Grupo do alimento" valor={grupo} aoMudar={setGrupo}
            rotuloDaBusca="Buscar ou digitar um grupo" textoVazio="Nenhum grupo encontrado."
            opcoes={[{ valor: '', rotulo: 'Não informado', detalhe: 'Fica em “Outros itens” na lista de compras' }, ...grupos.map((g) => ({ valor: g, rotulo: g }))]}
            digitado={{
              maxLength: 60,
              opcao: (t) => { const g = grupoDoTexto(t, grupos); return g === null ? null : { valor: g, rotulo: `Usar “${g}”`, detalhe: 'Novo grupo' }; },
            }} />
          {mostrarEstado ? <Escolha rotulo="Estado do alimento" valor={estado} opcoes={[...ESTADOS]} aoMudar={setEstado} /> : null}
          {comMedida ? (
            <Linha colunas={colunas}>
              <Campo rotulo="Medida caseira (opcional)" placeholder="ex.: colher de sopa" valor={textos.medidaNome} maxLength={NOME_DA_MEDIDA_MAXIMO} aoMudar={mudar('medidaNome')} />
              <Campo rotulo="Peso da medida" rotuloAcessivel={`Peso da medida (${daItem?.unidade ?? 'g'})`} sufixo={daItem?.unidade ?? 'g'} placeholder="ex.: 15"
                valor={textos.medidaGramas} keyboardType="decimal-pad" aoMudar={mudar('medidaGramas')} />
            </Linha>
          ) : null}
        </View>
      </View>
    </Folha>
  );
}

/** Uma linha de `colunas` células iguais; a que falta fica vazia, para as colunas baterem entre as linhas. */
function Linha({ colunas, children }: { colunas: number; children: ReactNode }) {
  const itens = Children.toArray(children);
  return (
    <View style={estilos.linha}>
      {Array.from({ length: colunas }, (_, i) => <View key={i} style={estilos.celula}>{itens[i] ?? null}</View>)}
    </View>
  );
}

const lotes = <T,>(lista: readonly T[], tamanho: number): T[][] =>
  Array.from({ length: Math.ceil(lista.length / tamanho) }, (_, i) => lista.slice(i * tamanho, (i + 1) * tamanho));

const estilos = StyleSheet.create({
  corpo: { gap: espaco(3) },
  grupo: { gap: espaco(1.5) },
  linha: { flexDirection: 'row', columnGap: espaco(2) },
  celula: { flex: 1, minWidth: 0 },
  aoPeDoCampo: { flex: 1, justifyContent: 'flex-end' },
  aoLadoDoCampo: { minHeight: 44, justifyContent: 'center' },
  parecido: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1) },
  flexivel: { flexGrow: 1, flexShrink: 1, flexBasis: 200 },
});
