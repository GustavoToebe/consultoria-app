/**
 * Com o React Compiler, `hojeIso()`, `hojeEmBrasilia()`, `new Date()` ou `Date.now()` chamados no desenho são guardados na
 * primeira vez e nunca mais mudam: a tela aberta fica presa no dia em que abriu. No desenho, o dia vem de
 * `aluno/useDiaDeHoje` (docs/regras/app-sessao-e-offline.md, "O dia na tela").
 */
import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';

/** `arquivo` relativo a `src/` → por que ali o relógio pode ser lido no desenho. */
const EXCECOES: Record<string, string> = {};

/** Sem argumento é "agora"; com argumento é conversão de uma data que já existe. */
const RELOGIOS = ['hojeIso', 'hojeEmBrasilia', 'diaDeHojeEmBrasilia', 'hojeDoCiclo', 'diaDaSemana', 'amanhaEmBrasilia', 'faixaDaLiberacao', 'textoDaFaixa'];
const DE_LISTA = ['map', 'flatMap', 'filter', 'reduce', 'forEach', 'some', 'every', 'find', 'findIndex', 'sort'];

function leRelogio(no: ts.Node): boolean {
  if (ts.isNewExpression(no)) return no.expression.getText() === 'Date' && !no.arguments?.length;
  if (!ts.isCallExpression(no)) return false;
  const nome = no.expression.getText();
  return nome === 'Date.now' || (!no.arguments.length && RELOGIOS.includes(nome));
}

/** Componente, hook ou `memo(...)`: o que o React chama para desenhar. */
function desenha(f: ts.SignatureDeclaration): boolean {
  const pai = f.parent;
  if (ts.isCallExpression(pai) && /(^|\.)(memo|forwardRef)$/.test(pai.expression.getText())) return true;
  const nome = ts.isVariableDeclaration(pai) ? pai.name.getText() : f.name?.getText();
  return !!nome && /^([A-Z]|use[A-Z0-9])/.test(nome);
}

/**
 * A leitura roda durante o desenho? Sobe pelas funções que rodam na hora (lista, `useMemo`, função com nome chamada no
 * desenho); parar em outra função é handler, efeito ou valor inicial preguiçoso, que leem o relógio quando acontecem.
 * shortcut: só segue a função chamada no mesmo arquivo; helper importado de outro arquivo passa.
 */
function noDesenho(no: ts.Node, chamadasDe: (nome: string) => ts.Node[], vistas = new Set<ts.Node>()): boolean {
  for (let filho = no, pai = no.parent; pai; filho = pai, pai = pai.parent) {
    // Valor inicial de campo (`useState(dataParaTela(hojeIso()))`): congelado de propósito, o preenchido não muda sozinho.
    if (ts.isCallExpression(pai) && /^(useState|useRef)$/.test(pai.expression.getText()) && pai.arguments[0] === filho) return false;
    if (!ts.isFunctionLike(pai)) continue;
    if (desenha(pai)) return true;
    const acima = pai.parent;
    const roda = ts.isParenthesizedExpression(acima) // IIFE
      || (ts.isCallExpression(acima) && (acima.expression.getText() === 'useMemo'
        || (ts.isPropertyAccessExpression(acima.expression) && DE_LISTA.includes(acima.expression.name.text))));
    if (roda) continue;
    const nome = ts.isVariableDeclaration(acima) ? acima.name.getText() : ts.isFunctionDeclaration(pai) ? pai.name?.text : undefined;
    if (!nome || vistas.has(pai)) return false;
    vistas.add(pai);
    return chamadasDe(nome).some((c) => noDesenho(c, chamadasDe, vistas));
  }
  return true; // constante de módulo
}

function leiturasNoDesenho(nome: string, codigo: string): string[] {
  const fonte = ts.createSourceFile(nome, codigo, ts.ScriptTarget.Latest, true, nome.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const nos: ts.Node[] = [];
  const visitar = (no: ts.Node) => { nos.push(no); ts.forEachChild(no, visitar); };
  visitar(fonte);
  const chamadasDe = (f: string) => nos.filter((n) => ts.isCallExpression(n) && n.expression.getText() === f);
  return nos.filter((n) => leRelogio(n) && noDesenho(n, chamadasDe))
    .map((n) => `${nome}:${fonte.getLineAndCharacterOfPosition(n.getStart()).line + 1} ${n.getText()}`);
}

const RAIZ = __dirname;
const fontes = (pasta: string): string[] => fs.readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
  const caminho = path.join(pasta, e.name);
  if (e.isDirectory()) return fontes(caminho);
  return /\.tsx?$/.test(e.name) && !/\.(test|d)\./.test(e.name) ? [caminho] : [];
});

describe('relógio lido no desenho', () => {
  it('a varredura pega o que congela e deixa o que roda depois', () => {
    const ruim = `const MES = hojeIso();
      function Tela({ hoje = hojeEmBrasilia() }) { const a = new Date(); const b = useMemo(() => Date.now(), []);
        const periodo = () => hojeIso(); periodo(); return lista.map((x) => hojeIso()); }
      const useAlgo = () => diaDeHojeEmBrasilia();`;
    const bom = `const ler = () => hojeIso();
      function Tela() { const [d] = useState(() => new Date()); const [t] = useState(para(hojeIso()));
        useEffect(() => { Date.now(); }, []); const salvar = () => hojeIso(); const c = new Date(ms); return hojeEmBrasilia(c); }`;
    expect(leiturasNoDesenho('r.tsx', ruim)).toHaveLength(7);
    expect(leiturasNoDesenho('b.tsx', bom)).toEqual([]);
  });

  it('nenhum componente ou hook lê o relógio no desenho, fora das exceções', () => {
    const porArquivo = new Map(fontes(RAIZ).map((f) => {
      const nome = path.relative(RAIZ, f).replace(/\\/g, '/');
      return [nome, leiturasNoDesenho(nome, fs.readFileSync(f, 'utf8'))] as const;
    }).filter(([, achadas]) => achadas.length));
    expect([...porArquivo].filter(([nome]) => !EXCECOES[nome]).flatMap(([, achadas]) => achadas)).toEqual([]);
    // Exceção que não lê mais o relógio sai da lista.
    expect(Object.keys(EXCECOES).filter((nome) => !porArquivo.has(nome))).toEqual([]);
  });
});
