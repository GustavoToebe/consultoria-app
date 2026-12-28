import type { AlertaDoPost, GeracaoDoPost, Post } from '../api/posts';
import {
  alertasDoTexto, comDestaques, comOQueChegou, ideiaDasRespostas, nomeDaIdeia, numerosSemFonte, temTexto, textoDoAndamento, textoDoPronto, textosDoPost, tituloDaFalha,
} from './geracaoDoPost';
import { novoPost, rascunhoDe } from './post';

const MARCA = { nome: 'Consultoria Fictícia', corPrimaria: '#C8102E', fonteTitulo: 'PADRAO', logoUrl: null } as const;
const GERANDO: GeracaoDoPost = { situacao: 'GERANDO', chave: 'c', pagina: null, paginas: 3, prontas: 0, creditos: null, codigo: null, mensagem: null };
const DADOS = novoPost(MARCA, { titulo: 'Post', legenda: 'Minha legenda', paginas: [{ titulo: 'A' }, { titulo: 'B' }] });
const post = (geracao: Partial<GeracaoDoPost> | null, titulos = ['A', 'B'], alertas: AlertaDoPost[] = []): Post => ({
  ...novoPost(MARCA, { titulo: 'Post', legenda: 'Do servidor', paginas: titulos.map((titulo) => ({ titulo })) }),
  id: '1', versao: 1, atualizadoEm: '2026-12-24T12:00:00Z', escritoPorIa: true, revisadoEm: null, alertas, geracao: geracao && { ...GERANDO, ...geracao },
});
const titulos = (d: { documento: { paginas: { titulo: string }[] } }) => d.documento.paginas.map((p) => p.titulo);
const alerta = (mudanca: Partial<AlertaDoPost>): AlertaDoPost => ({ pagina: 0, campo: 'titulo', tipo: 'NUMERO', trecho: '70%', bloqueia: true, ...mudanca });

test('sem ideia: cada resposta entra na frase, em qualquer combinação', () => {
  expect(ideiaDasRespostas([null, null, null])).toBe('');
  expect(ideiaDasRespostas(['Rotina de treino', 'Erros comuns', 'Quem está começando'])).toBe('Erros comuns sobre rotina de treino, para quem está começando.');
  expect(ideiaDasRespostas(['Meu atendimento', null, null])).toBe('Meu atendimento.');
  expect(ideiaDasRespostas([null, 'Passo a passo', 'Meus alunos'])).toBe('Passo a passo, para meus alunos.');
  expect(ideiaDasRespostas([null, null, 'Meus alunos'])).toBe('Um post para meus alunos.');
});

test('o nome do post sai da ideia, sem cortar palavra', () => {
  expect(nomeDaIdeia('  Vagas de janeiro. Com desconto\npara quem voltar')).toBe('Vagas de janeiro');
  const longo = nomeDaIdeia('Erros comuns sobre organização da semana para quem parou de treinar e quer voltar');
  expect(longo.length).toBeLessThanOrEqual(60);
  expect(longo).toBe('Erros comuns sobre organização da semana para quem parou de');
  expect(nomeDaIdeia('a'.repeat(90))).toHaveLength(60);
});

test('post em branco não tem texto a perder', () => {
  expect(temTexto(novoPost(MARCA, { titulo: 'Novo post' }))).toBe(false);
  expect(temTexto(DADOS)).toBe(true);
});

test('as páginas só trocam quando a primeira fica pronta; no fim e na falha vale o que está no servidor', () => {
  const r = rascunhoDe(DADOS);
  expect(comOQueChegou(r, post(null, ['X']))).toBe(r);
  expect(comOQueChegou(r, post({ prontas: 0 }, ['X']))).toBe(r);
  expect(titulos(comOQueChegou(r, post({ prontas: 1 }, ['X'])))).toEqual(['X']);
  expect(comOQueChegou(r, post({ situacao: 'CONCLUIDA', prontas: 3 }, ['X', 'Y', 'Z'])).legenda).toBe('Do servidor');
  // O servidor voltou ao que o post era: a tela larga as páginas que tinham chegado.
  const noMeio = comOQueChegou(r, post({ prontas: 1 }, ['X']));
  expect(titulos(comOQueChegou(noMeio, post({ situacao: 'FALHOU', prontas: 1 }, ['A', 'B'])))).toEqual(['A', 'B']);
  expect(titulos(comOQueChegou(noMeio, post({ situacao: 'RECUSADA', prontas: 0 }, ['A', 'B'])))).toEqual(['A', 'B']);
});

test('refazer troca só a página pedida e guarda o que a pessoa mudou nas outras', () => {
  const r = rascunhoDe(DADOS);
  const mexido = { ...r, legenda: 'Editada', documento: { ...r.documento, paginas: r.documento.paginas.map((p, i) => (i === 0 ? { ...p, titulo: 'Mexi aqui' } : p)) } };
  const depois = comOQueChegou(mexido, post({ situacao: 'CONCLUIDA', pagina: 1, paginas: 1, prontas: 1 }, ['A', 'B nova']));
  expect(titulos(depois)).toEqual(['Mexi aqui', 'B nova']);
  expect(depois.legenda).toBe('Editada');
});

test('os textos do andamento, do fim e da falha', () => {
  expect(textoDoAndamento(GERANDO)).toBe('Escrevendo a página 1 de 3');
  expect(textoDoAndamento({ ...GERANDO, prontas: 3 })).toBe('Escrevendo a legenda');
  expect(textoDoPronto({ ...GERANDO, prontas: 3, creditos: 48 })).toBe('Post pronto, com 3 páginas. Gastou 48 créditos.');
  expect(textoDoPronto({ ...GERANDO, pagina: 1, prontas: 1, creditos: 1 })).toBe('Página 2 refeita. Gastou 1 crédito.');
  expect(tituloDaFalha({ ...GERANDO, situacao: 'FALHOU', pagina: 1 })).toBe('O Over não terminou de escrever a página 2');
  expect(tituloDaFalha({ ...GERANDO, situacao: 'RECUSADA' })).toBe('O Over não escreve sobre isso');
});

test('os campos têm os nomes que a API usa nos alertas', () => {
  const d = novoPost(MARCA, { titulo: 'Post', legenda: 'L', paginas: [
    { tipo: 'LISTA', titulo: 'T', texto: 'não sai', itens: ['um', 'dois'], textoAlternativo: 'alt' },
    { tipo: 'COMPARACAO', titulo: '', colunas: [{ titulo: 'c', itens: ['x'] }, { titulo: '', itens: ['y'] }] },
  ] });
  d.documento.hashtags = ['treino'];
  expect(textosDoPost(d).map((t) => [t.pagina, t.campo])).toEqual([
    [0, 'titulo'], [0, 'itens[0]'], [0, 'itens[1]'], [0, 'textoAlternativo'],
    [1, 'colunas[0].titulo'], [1, 'colunas[0].itens[0]'], [1, 'colunas[1].itens[0]'], [null, 'legenda'], [null, 'hashtags[0]'],
  ]);
  expect(alertasDoTexto(textosDoPost(d)[7], [alerta({ pagina: null, campo: 'legenda' }), alerta({})])).toHaveLength(1);
});

test('número sem fonte some da tela quando a pessoa edita o campo', () => {
  const salvo = post(null, ['70% desistem', 'B'], [alerta({}), alerta({ tipo: 'SAUDE', trecho: 'dor', bloqueia: false })]);
  const r = rascunhoDe(salvo);
  expect(numerosSemFonte(r, salvo).map((a) => a.nome)).toEqual(['Título']);
  r.documento.paginas[0].titulo = 'Muita gente desiste';
  expect(numerosSemFonte(r, salvo)).toEqual([]);
});

test('destaca cada trecho no lugar certo, sem confundir com parte de outro número', () => {
  const pedacos = comDestaques('São 13 dias e 3 séries, depois 3 pausas', [alerta({ trecho: '3' }), alerta({ trecho: '3' }), alerta({ tipo: 'SAUDE', trecho: 'séries', bloqueia: false })]);
  expect(pedacos.map((p) => p.texto).join('')).toBe('São 13 dias e 3 séries, depois 3 pausas');
  expect(pedacos.filter((p) => p.alerta).map((p) => p.texto)).toEqual(['3', 'séries', '3']);
  expect(pedacos[0].texto).toBe('São 13 dias e ');
  expect(comDestaques('Nada aqui', [alerta({})])).toEqual([{ texto: 'Nada aqui', alerta: null }]);
});
