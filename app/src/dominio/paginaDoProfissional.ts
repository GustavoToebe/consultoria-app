import { UFS } from '@plataforma/web';

import type {
  FiltrosDeProfissionais, IconeDaOferta, PerfilProfissional, PerfilPublico, PlanoDoPerfil, PlanoParaDestacar,
} from '../api/profissionais';
import type { Periodicidade } from '../api/inscricoesTipos';
import { contraste, coresDoBotaoPrincipal, misturar, textoSobre, type Cores } from '../tema/tokens';
import type { PlataformaDoApp } from './financeiro';
import { centavosDaTela, centavosParaTela } from './formatos';
import { PERIODICIDADES } from './inscricoes';
import { ORIGEM_PUBLICA_DO_APP } from './loja';
import { caminhoDoQr } from './mfa';
import { caminhoDoProfissional, mostraPreco, precoDoPerfil, type RascunhoDoPerfil } from './profissionais';

/** Regras da busca e da página pública do profissional refeitas (pedido de 28/12, `docs/planos/pagina-do-treinador.md`). */

// ---- "O que você recebe" ----

export const LINHAS_DA_OFERTA = 5;
export const LETRAS_DA_OFERTA = 80;

/** Lista fechada (espelho de `ICONES_DA_OFERTA` na API); a tela escolhe o desenho de cada um. */
export const ICONES_DA_OFERTA: { valor: IconeDaOferta; rotulo: string }[] = [
  { valor: 'TREINO', rotulo: 'Treino' },
  { valor: 'DIETA', rotulo: 'Alimentação' },
  { valor: 'ACOMPANHAMENTO', rotulo: 'Acompanhamento' },
  { valor: 'CONVERSA', rotulo: 'Conversa' },
  { valor: 'VIDEO', rotulo: 'Vídeo' },
  { valor: 'AGENDA', rotulo: 'Agenda' },
  { valor: 'EVOLUCAO', rotulo: 'Evolução' },
  { valor: 'APLICATIVO', rotulo: 'Aplicativo' },
  { valor: 'OUTRO', rotulo: 'Outro' },
];

// ---- Planos e preço ----

/** Nome, período e valor como foram cadastrados, sem conta nenhuma; no celular, sem o valor (D6). */
export const planoEmPartes = (plano: PlanoDoPerfil, plataforma: PlataformaDoApp) => ({
  nome: plano.nome,
  periodo: PERIODICIDADES[plano.periodicidade as Periodicidade] ?? null,
  valor: plano.valorCentavos != null && mostraPreco(plataforma) ? centavosParaTela(plano.valorCentavos) : null,
  destaque: plano.destaque,
});

export const SEM_PRECO = 'Consulte o valor';

/** Cartão da busca e cartão lateral. No celular nada de preço nem de frase de compra. */
export const precoNoCartao = (centavos: number | null, plataforma: PlataformaDoApp): string | null =>
  mostraPreco(plataforma) ? precoDoPerfil(centavos, plataforma) ?? SEM_PRECO : null;

// ---- A página ----

export type SecaoDoPerfil =
  'APRESENTACAO' | 'OFERTA' | 'PLANOS' | 'AGENDA' | 'PRODUTOS' | 'AVALIACAO' | 'FORMACAO' | 'CONSULTORIA';

/** A ordem do pedido; seção sem conteúdo não aparece. `produtos` = quantos itens a loja pública devolveu (0 enquanto carrega). */
export function secoesDoPerfil(p: PerfilPublico, produtos: number): SecaoDoPerfil[] {
  const tem: [SecaoDoPerfil, boolean][] = [
    ['APRESENTACAO', !!(p.apresentacao || p.especialidades)],
    ['OFERTA', !!p.oferta?.length],
    ['PLANOS', p.planos.length > 0],
    ['AGENDA', !!p.atendimentos?.length],
    ['PRODUTOS', produtos > 0],
    ['AVALIACAO', !!p.avaliacaoInicial],
    ['FORMACAO', !!p.formacao],
    ['CONSULTORIA', true],
  ];
  return tem.filter(([, sim]) => sim).map(([secao]) => secao);
}

/** O link com nome (`/t/nome`) quando há um escolhido; senão o do código. Na web a tela passa a origem atual. */
export const linkDoProfissional = (codigo: string, origem: string = ORIGEM_PUBLICA_DO_APP, endereco?: string | null): string =>
  `${origem.replace(/\/+$/, '')}${endereco ? caminhoDoEndereco(endereco) : caminhoDoProfissional(codigo)}`;

// ---- O link com nome (espelho do formato em `EnderecoDoPerfil`, na API; reservado e repetido só ela sabe) ----

export const LETRAS_DO_ENDERECO = { minimo: 3, maximo: 40 };

export const caminhoDoEndereco = (nome: string): `/t/${string}` => `/t/${nome}`;

/** O que se digita vira endereço na hora; o hífen do fim fica, para dar tempo de escrever a palavra seguinte. */
export const enderecoDigitado = (texto: string): string =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-{2,}/g, '-').replace(/^-/, '')
    .slice(0, LETRAS_DO_ENDERECO.maximo);

export function erroDoEndereco(nome: string): string | null {
  const { minimo, maximo } = LETRAS_DO_ENDERECO;
  return nome.length >= minimo && nome.length <= maximo && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(nome)
    ? null
    : `Use de ${minimo} a ${maximo} letras sem acento ou números, com hífen só entre as palavras.`;
}

/**
 * O QR como arquivo SVG, para baixar: `modulos` vem do `toQR` do link. Fundo branco sempre, como o `ui/CodigoQr`. A medida é a
 * primeira a partir de `minimo` em que cada módulo ocupa pixels inteiros (senão o PNG sai com riscos entre eles).
 */
export function svgDoQr(modulos: ArrayLike<number>, minimo = 1024): string {
  const { caminho, lado } = caminhoDoQr(modulos);
  const tamanho = lado * Math.ceil(minimo / lado);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lado} ${lado}" width="${tamanho}" height="${tamanho}">`
    + `<rect width="${lado}" height="${lado}" fill="#ffffff"/><path d="${caminho}" fill="#000000"/></svg>`;
}

// ---- A edição ----

export type ItemQueFalta = 'Foto' | 'Apresentação' | 'O que você recebe' | 'Planos';

const linhasPreenchidas = (r: RascunhoDoPerfil) =>
  r.oferta.filter((i) => i.texto.trim()).map((i) => ({ icone: i.icone, texto: i.texto.trim() }));

/** Orientação, não trava a publicação. `planos` nulo = a pessoa não vê o Financeiro: só o interruptor conta. */
export function oQueFaltaNaPagina(r: RascunhoDoPerfil, temFoto: boolean, planos: PlanoParaDestacar[] | null): ItemQueFalta[] {
  const falta: [ItemQueFalta, boolean][] = [
    ['Foto', !temFoto],
    ['Apresentação', !r.apresentacao.trim()],
    ['O que você recebe', linhasPreenchidas(r).length === 0],
    ['Planos', !r.mostrarPlanos || planos?.length === 0],
  ];
  return falta.filter(([, sim]) => sim).map(([item]) => item);
}

/**
 * A página como ficaria com o que está no formulário. `previa` é a última `/perfil-profissional/previa` (nula enquanto o perfil
 * nunca foi salvo, daí a `marca` à parte). Como no servidor, mudar nome ou registro tira o selo; sem a lista de planos
 * (sem `FINANCEIRO_LER`) valem os gravados.
 */
export function previaAoVivo({ previa, marca, gravado, rascunho: r, planos }: {
  previa: PerfilPublico | null;
  marca: PerfilPublico['marca'];
  gravado: PerfilProfissional;
  rascunho: RascunhoDoPerfil;
  planos: PlanoParaDestacar[] | null;
}): PerfilPublico {
  const texto = (t: string) => t.trim() || null;
  const mesmoSelo = r.nomePublico.trim() === gravado.nomePublico && texto(r.registroProfissional) === gravado.registroProfissional;
  return {
    codigo: gravado.codigo ?? '',
    nome: r.nomePublico.trim(),
    apresentacao: texto(r.apresentacao),
    formacao: texto(r.formacao),
    especialidades: texto(r.especialidades),
    atendeOnline: r.atendeOnline,
    atendePresencial: r.atendePresencial,
    cidade: texto(r.cidade),
    uf: r.uf,
    precoMensalCentavos: centavosDaTela(r.preco) || null,
    avaliacaoInicial: texto(r.avaliacaoInicial),
    registroProfissional: texto(r.registroProfissional),
    registroConferidoEm: mesmoSelo && gravado.verificacao?.vigente ? gravado.verificacao.verificadoEm : null,
    temFoto: gravado.temFoto,
    fotoAtualizadaEm: gravado.fotoAtualizadaEm,
    temCapa: gravado.temCapa,
    capaAtualizadaEm: gravado.capaAtualizadaEm,
    temWhatsapp: !!r.whatsapp.trim(),
    planos: !r.mostrarPlanos ? [] : planos
      ? planos.map(({ id, ...plano }) => ({ ...plano, destaque: id === r.planoDestacadoId }))
      : previa?.planos ?? [],
    oferta: linhasPreenchidas(r),
    marca: previa?.marca ?? marca,
    codigoDaLoja: previa?.codigoDaLoja ?? null,
    atendimentos: previa?.atendimentos ?? [],
    textoConsentimento: previa?.textoConsentimento ?? '',
    endereco: gravado.endereco,
  };
}

// ---- A busca no endereço ----

export type AtendimentoDaBusca = 'todos' | 'online' | 'presencial';

export interface BuscaDaPagina {
  busca: string;
  atendimento: AtendimentoDaBusca;
  uf: string | null;
  /** Em centavos. */
  precoAte: number | null;
}

export const BUSCA_VAZIA: BuscaDaPagina = { busca: '', atendimento: 'todos', uf: null, precoAte: null };
export const ROTULO_DA_BUSCA = 'Cidade, objetivo ou nome';

type Parametro = string | string[] | undefined;
const um = (v: Parametro) => (Array.isArray(v) ? v[0] : v) ?? '';

/** Lê `?q=&atendimento=&uf=&precoAte=` (centavos); o que vier fora do formato é ignorado. */
export function buscaDoEndereco(p: { q?: Parametro; atendimento?: Parametro; uf?: Parametro; precoAte?: Parametro }): BuscaDaPagina {
  const atendimento = um(p.atendimento);
  const uf = um(p.uf).toUpperCase();
  const preco = um(p.precoAte);
  return {
    busca: um(p.q).slice(0, 100),
    atendimento: atendimento === 'online' || atendimento === 'presencial' ? atendimento : 'todos',
    uf: (UFS as readonly string[]).includes(uf) ? uf : null,
    precoAte: /^[1-9]\d{0,8}$/.test(preco) ? Number(preco) : null,
  };
}

/** Para `router.setParams`: o filtro vazio vai como `undefined`, que tira o parâmetro. */
export const enderecoDaBusca = (b: BuscaDaPagina) => ({
  q: b.busca.trim() || undefined,
  atendimento: b.atendimento === 'todos' ? undefined : b.atendimento,
  uf: b.uf ?? undefined,
  precoAte: b.precoAte ? String(b.precoAte) : undefined,
});

/** O que vai à API. Preço não filtra no celular, nem que venha no endereço. */
export const filtrosDaPagina = (b: BuscaDaPagina, plataforma: PlataformaDoApp): FiltrosDeProfissionais => ({
  busca: b.busca.trim() || undefined,
  online: b.atendimento === 'online' || undefined,
  presencial: b.atendimento === 'presencial' || undefined,
  uf: b.uf ?? undefined,
  precoAte: mostraPreco(plataforma) ? b.precoAte ?? undefined : undefined,
});

// ---- Telefone em texto público ----

export const AVISO_DE_TELEFONE = 'Parece um telefone, e este texto é público. Deixe o número só em “WhatsApp para contato”.';

// Sem `\s` (número não atravessa linha) e sem lookbehind (Safari antigo recusa o pacote inteiro).
const SEPARADOR = '[ \\u00a0.\\-–]';
const DDD = String.raw`(?:55${SEPARADOR}?)?\(? ?0?[1-9]{2} ?\)?${SEPARADOR}{0,3}`;
const CELULAR = String.raw`9${SEPARADOR}?\d{4}${SEPARADOR}{0,3}\d{4}`;
// shortcut: fixo sem DDD só com separador no meio (8 dígitos colados são CEP); rever se escaparem fixos colados.
const TELEFONE = new RegExp(String.raw`(?:^|\D)(?:${DDD}(?:${CELULAR}|[2-5]\d{3}${SEPARADOR}{0,3}\d{4})|${CELULAR}|[2-5]\d{3}${SEPARADOR}{1,3}\d{4})(?!\d)`);
/** Têm o formato 4+4 do fixo e não são telefone: preço em reais (e a faixa "R$ 2500 - 3000") e o período "2019-2023". */
const PRECO = /R\$ ?\d[\d.,]*(?: ?[-–] ?\d{4}(?![\d-]))?/g;
const PERIODO = /(^|\D)(?:19|20)\d\d[ .\-–/]{0,3}(?:19|20)\d\d(?!\d)/g;

/** Telefone brasileiro escrito num texto da página, que aparece antes do consentimento. Só avisa: nada é bloqueado. */
export const pareceTerTelefone = (texto: string): boolean => TELEFONE.test(texto.replace(PRECO, ' ').replace(PERIODO, '$1 '));

// ---- Cores ----

/**
 * A cor da consultoria na capa e no botão principal, nos dois temas: o texto sobre ela é sempre ≥ 4,5:1 e o botão anda na
 * direção da cor do texto até ter ≥ 3:1 contra o fundo e o cartão. Cor inválida cai no botão neutro.
 */
export function coresDaMarcaNaPagina(cor: string, cores: Pick<Cores, 'texto' | 'fundo' | 'superficie' | 'superficie2'>) {
  if (!/^#[0-9a-f]{6}$/i.test(cor)) {
    return { capa: { fundo: cores.superficie2, texto: cores.texto }, botao: coresDoBotaoPrincipal(cores) };
  }
  let fundo = cor;
  for (let passo = 1; passo <= 20 && [cores.fundo, cores.superficie].some((s) => contraste(fundo, s) < 3); passo += 1) {
    fundo = misturar(cor, cores.texto, passo / 20);
  }
  const texto = textoSobre(fundo);
  return {
    capa: { fundo: cor, texto: textoSobre(cor) },
    botao: { fundo, texto, fundoAoPassar: misturar(fundo, texto === '#FFFFFF' ? '#000000' : '#FFFFFF', 0.15) },
  };
}
