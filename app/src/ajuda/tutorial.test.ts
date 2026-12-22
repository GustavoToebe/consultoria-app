import fs from 'node:fs';
import path from 'node:path';

import { ALVO_CONTA_NO_INICIO } from '../dominio/passeio';
import { GRUPOS_DO_MENU, MENU_DO_TREINADOR } from '../dominio/gruposDoMenu';
import { ALVOS_DO_TUTORIAL } from '../dominio/tutorial';
import { GUIAS, type Publico } from './conteudo';
import { EXTRAS_DO_TUTORIAL, passosDoTutorial } from './tutorial';

// Os ícones são ESM: aqui só importa que cada ponto tenha um.
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

/** Os passos, a ordem e o que cada um ensina não mudam (pedido de 11/12): só a forma de mostrar. */
const TITULOS: Record<Publico, string[]> = {
  treinador: [
    'Boas-vindas', 'Menu e busca', 'Alunos', 'Interessados', 'Ficha do aluno', 'Pastas de plano', 'Atualizações', 'Agenda', 'Comunidade', 'Satisfação', 'Automações',
    'Números', 'Editores de plano', 'Biblioteca', 'Importar planilhas', 'Planejamento', 'Marca, Equipe e Auditoria', 'Sua conta e Ajuda',
  ],
  aluno: [
    'Boas-vindas', 'Início', 'Treino', 'Registrar uma série', 'Descanso', 'Dieta', 'Mobilidade', 'Comunidade', 'Histórico', 'Atualização', 'Compromissos',
    'Sem internet', 'Meus dados', 'Conta e Ajuda',
  ],
};

const PUBLICOS: Publico[] = ['treinador', 'aluno'];

/** O código do app (sem testes e sem os textos da Ajuda), sem comentários: onde os rótulos de tela, botão e aba moram. */
function codigoDoApp(): string {
  const raiz = path.join(__dirname, '..');
  const fora = new Set([path.join(raiz, 'ajuda', 'conteudo.ts'), path.join(raiz, 'ajuda', 'tutorial.ts')]);
  const lidos: string[] = [];
  const andar = (pasta: string) => {
    for (const e of fs.readdirSync(pasta, { withFileTypes: true })) {
      const completo = path.join(pasta, e.name);
      if (e.isDirectory()) andar(completo);
      else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && !fora.has(completo)) lidos.push(fs.readFileSync(completo, 'utf8'));
    }
  };
  andar(raiz);
  // Comentário não é rótulo: um nome que só sobrou num comentário não conta como existente.
  return lidos.join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

const escapar = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const comoPalavra = (nome: string) => new RegExp(`(^|[^\\p{L}\\p{N}])${escapar(nome)}($|[^\\p{L}\\p{N}])`, 'u');

describe('conteúdo do tutorial passo a passo', () => {
  it.each(PUBLICOS)('%s: os mesmos passos, na mesma ordem', (publico) => {
    expect(GUIAS[publico].tutorial.map((p) => p.titulo)).toEqual(TITULOS[publico]);
    // Nada sobrando: todo extra é de um passo que existe.
    expect(Object.keys(EXTRAS_DO_TUTORIAL[publico]).sort()).toEqual([...TITULOS[publico]].sort());
  });

  it.each(PUBLICOS)('%s: todo passo tem título, resumo de uma frase, de 3 a 5 pontos e os detalhes', (publico) => {
    for (const p of passosDoTutorial(publico)) {
      expect(p.titulo.trim()).not.toBe('');
      expect(p.texto.trim().length).toBeGreaterThan(p.resumo.length); // "Ver detalhes" traz o texto completo
      expect(p.resumo).toMatch(/^\S.*[.?]$/);
      expect(p.resumo).not.toMatch(/[.?!] \p{Lu}/u); // uma frase só
      expect(p.pontos.length).toBeGreaterThanOrEqual(3);
      expect(p.pontos.length).toBeLessThanOrEqual(5);
      for (const ponto of p.pontos) {
        expect(typeof ponto.texto).toBe('string'); // a ListaComIcones aceita ReactNode; no tutorial é sempre texto
        const texto = String(ponto.texto);
        expect(texto.trim()).not.toBe('');
        expect(texto.length).toBeLessThanOrEqual(130); // frase curta, uma ideia por ponto
        expect(typeof ponto.icone).not.toBe('undefined');
      }
      expect(new Set(p.pontos.map((x) => x.texto)).size).toBe(p.pontos.length);
    }
  });

  it.each(PUBLICOS)('%s: todo nome citado está no passo e existe no app', (publico) => {
    const codigo = codigoDoApp();
    const faltando: string[] = [];
    for (const p of passosDoTutorial(publico)) {
      const textoDoPasso = [p.resumo, ...p.pontos.map((x) => x.texto), p.texto].join('\n');
      for (const nome of [...p.nomes, ...(p.grupos ?? [])]) {
        if (!comoPalavra(nome).test(textoDoPasso)) faltando.push(`${p.titulo}: "${nome}" não aparece no texto do passo`);
      }
      for (const nome of p.nomes) {
        if (!comoPalavra(nome).test(codigo)) faltando.push(`${p.titulo}: "${nome}" não existe em nenhum rótulo do app`);
      }
      for (const grupo of p.grupos ?? []) {
        if (!(GRUPOS_DO_MENU as readonly string[]).includes(grupo)) faltando.push(`${p.titulo}: o grupo "${grupo}" não está no menu`);
      }
    }
    expect(faltando).toEqual([]);
  });

  it('o passo do menu cita todos os grupos do menu de agora, no resumo e nos detalhes', () => {
    const menu = passosDoTutorial('treinador').find((p) => p.titulo === 'Menu e busca');
    expect(menu?.grupos).toEqual(GRUPOS_DO_MENU);
    for (const grupo of GRUPOS_DO_MENU) {
      expect(menu?.pontos.map((x) => x.texto).join(' ')).toContain(grupo);
      expect(menu?.texto).toContain(grupo);
    }
  });

  it('todo destaque aponta para algo que o app registra', () => {
    const codigo = codigoDoApp();
    const caminhosDoMenu = new Set([...MENU_DO_TREINADOR.map((m) => m.caminho), '/aluno', '/aluno/treino', '/aluno/dieta', '/aluno/comunidade', '/aluno/historico', '/aluno/conta']);
    const conhecidos = new Set<string>(['menu:busca', 'menu:conta', ALVO_CONTA_NO_INICIO, ...Object.values(ALVOS_DO_TUTORIAL)]);
    for (const publico of PUBLICOS) {
      for (const p of passosDoTutorial(publico)) {
        for (const alvo of p.alvos ?? []) {
          const ok = conhecidos.has(alvo) || (alvo.startsWith('menu:') && caminhosDoMenu.has(alvo.slice(5)));
          expect(`${p.titulo}: ${alvo} ${ok ? 'ok' : 'desconhecido'}`).toBe(`${p.titulo}: ${alvo} ok`);
        }
      }
    }
    // Cada elemento da tela que o tutorial aponta é registrado por alguma tela.
    for (const chave of Object.keys(ALVOS_DO_TUTORIAL)) expect(codigo).toContain(`ALVOS_DO_TUTORIAL.${chave}`);
  });
});
