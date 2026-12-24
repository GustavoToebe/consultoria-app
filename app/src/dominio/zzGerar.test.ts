import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ajustarTexto, type TextoDaArte } from './arte';
import { arteDaComparacao, problemaDoTitulo, type OpcoesDaArte } from './comparacaoDeFotos';
it('gera', () => {
  const lugar = { x: 64, y: 32, largura: 952, altura: 132 };
  const base = { tipo: 'texto', lugar, cor: '#FFFFFF', maximo: 100, minimo: 36, linhas: 2 } as const;
  const textos = ([
    { ...base, texto: '90 dias de evolução', fonte: 'PADRAO' },
    { ...base, texto: 'Antes e depois', fonte: 'METAL' },
    { ...base, texto: '  Três   meses\u00a0de evolução ', fonte: 'ELEGANTE' },
    { ...base, texto: 'Consultoria com um nome comprido de quarenta', fonte: 'FUTURISTA' },
    { ...base, texto: 'Otorrinolaringologistaotorrinolaringologista', fonte: 'IMPACTO' },
    { ...base, texto: 'Equipe Fictícia de Treinamento e Nutrição do Litoral Norte e Vale do Exemplo', fonte: 'UNIVERSITARIA', maximo: 48, minimo: 24, linhas: 1, lugar: { x: 240, y: 984, largura: 600, altura: 76 } },
    { ...base, texto: 'uma palavra depois outra e mais outra até não caber de jeito nenhum no espaço que existe aqui para o texto todo', fonte: 'TEXTO' },
    { ...base, texto: 'Depois', fonte: 'TEXTO', maximo: 30, minimo: 30, linhas: 1, lugar: { x: 571, y: 250, largura: 142, altura: 52 } },
  ] as TextoDaArte[]).map((entrada) => ({ entrada, esperado: ajustarTexto(entrada) }));
  const o: OpcoesDaArte = { moldura: null, titulo: null, antes: null, comMarca: false, logoLargura: 0, logoAltura: 0, nomeDaMarca: 'Equipe Fictícia', corDaMarca: '#E11D48', fonteDaMarca: 'ESPORTIVA' };
  const artes = ([
    ['QUADRADO', 2, { ...o, moldura: 'MARCA', titulo: '90 dias de evolução', antes: 0, comMarca: true }],
    ['FEED', 2, { ...o, moldura: 'CLARA', titulo: 'Antes e depois', antes: 1, comMarca: true, logoLargura: 800, logoAltura: 300 }],
    ['STORIES', 2, { ...o, moldura: 'ESCURA', titulo: '3 meses de evolução', antes: 0, comMarca: true, logoLargura: 300, logoAltura: 300 }],
    ['STORIES', 2, { ...o, antes: 0, comMarca: true, logoLargura: 640, logoAltura: 214 }],
    ['FEED', 4, { ...o, comMarca: true, logoLargura: 100, logoAltura: 40 }],
    ['QUADRADO', 3, { ...o, moldura: 'ESCURA' }],
    ['QUADRADO', 1, { ...o, titulo: null, antes: 0 }],
    ['STORIES', 4, { ...o, moldura: 'MARCA', corDaMarca: '#FACC15', comMarca: true }],
    ['FEED', 2, { ...o, moldura: 'MARCA', corDaMarca: '#0EA5E9', antes: 1 }],
  ] as [Parameters<typeof arteDaComparacao>[0], number, OpcoesDaArte][]).map(([formato, quantidade, opcoes]) => ({ formato, quantidade, opcoes, esperado: arteDaComparacao(formato, quantidade, opcoes) }));
  const titulos = [
    ['90 dias de evolução', 'PADRAO'], ['De 80 kg para 72 kg', 'PADRAO'], ['Menos 10kg', 'PADRAO'], ['-12% de gordura', 'METAL'],
    ['Perdeu 8 centímetros', 'PADRAO'], ['Kgeral em forma', 'PADRAO'], ['Força e constância!', 'GOTICA'], ['Evolução 🔥', 'PADRAO'],
    ['Um título muito comprido que passa dos quarenta', 'PADRAO'], ['Foco na cintura', 'PADRAO'],
  ].map(([titulo, fonte]) => ({ titulo, fonte, esperado: problemaDoTitulo(titulo, fonte as 'PADRAO') }));
  writeFileSync(resolve(__dirname, '../../../api/src/test/resources/paridade-arte/arte-casos.json'), JSON.stringify({ textos, artes, titulos }, null, 1) + '\n');
});
