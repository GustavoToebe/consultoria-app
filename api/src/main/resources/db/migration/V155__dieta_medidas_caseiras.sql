-- Medidas caseiras do alimento (lote 3A "dieta avançada", D4 do plano de 14/12; docs/planos/dieta-avancada-14-12.md).
-- Lista JSON [{"nome":"colher de sopa","quantidade":25}], a quantidade na unidade da base do alimento (g ou ml).
-- Nula = nenhuma medida. A dieta continua guardando o peso real em `quantidade`; a medida só se mostra.
-- Número provisório: a integração renumera para o próximo livre depois da V154.
ALTER TABLE catalogo_alimento ADD COLUMN medidas_caseiras jsonb;
ALTER TABLE alimento ADD COLUMN medidas_caseiras jsonb;

ALTER TABLE catalogo_alimento ADD CONSTRAINT ck_catalogo_alimento_medidas_caseiras
    CHECK (medidas_caseiras IS NULL OR jsonb_typeof(medidas_caseiras) = 'array');
ALTER TABLE alimento ADD CONSTRAINT ck_alimento_medidas_caseiras
    CHECK (medidas_caseiras IS NULL OR jsonb_typeof(medidas_caseiras) = 'array');

-- Curadoria inicial para os alimentos comuns da TACO (nomes exatos do catálogo). Pesos aproximados de medidas caseiras de
-- referência pública (tabelas de medidas caseiras usadas com a TACO), arredondados; o treinador corrige na Biblioteca.
update catalogo_alimento as c set medidas_caseiras = v.medidas
from (values
  ('Arroz, tipo 1, cozido', '[{"nome":"colher de sopa","quantidade":25},{"nome":"escumadeira","quantidade":90}]'::jsonb),
  ('Arroz, tipo 2, cozido', '[{"nome":"colher de sopa","quantidade":25},{"nome":"escumadeira","quantidade":90}]'::jsonb),
  ('Arroz, integral, cozido', '[{"nome":"colher de sopa","quantidade":25},{"nome":"escumadeira","quantidade":90}]'::jsonb),
  ('Feijão, carioca, cozido', '[{"nome":"colher de sopa","quantidade":20},{"nome":"concha","quantidade":80}]'::jsonb),
  ('Feijão, preto, cozido', '[{"nome":"colher de sopa","quantidade":20},{"nome":"concha","quantidade":80}]'::jsonb),
  ('Ovo, de galinha, inteiro, cozido/10minutos', '[{"nome":"unidade","quantidade":50}]'::jsonb),
  ('Ovo, de galinha, inteiro, frito', '[{"nome":"unidade","quantidade":50}]'::jsonb),
  ('Ovo, de galinha, inteiro, cru', '[{"nome":"unidade","quantidade":50}]'::jsonb),
  ('Pão, trigo, francês', '[{"nome":"unidade","quantidade":50}]'::jsonb),
  ('Pão, trigo, forma, integral', '[{"nome":"fatia","quantidade":25}]'::jsonb),
  ('Pão, aveia, forma', '[{"nome":"fatia","quantidade":25}]'::jsonb),
  ('Aveia, flocos, crua', '[{"nome":"colher de sopa","quantidade":15}]'::jsonb),
  ('Azeite, de oliva, extra virgem', '[{"nome":"colher de sopa","quantidade":8},{"nome":"colher de chá","quantidade":2}]'::jsonb),
  ('Óleo, de soja', '[{"nome":"colher de sopa","quantidade":8}]'::jsonb),
  ('Açúcar, refinado', '[{"nome":"colher de sopa","quantidade":12},{"nome":"colher de chá","quantidade":5}]'::jsonb),
  ('Mel, de abelha', '[{"nome":"colher de sopa","quantidade":20}]'::jsonb),
  ('Banana, prata, crua', '[{"nome":"unidade","quantidade":70}]'::jsonb),
  ('Banana, nanica, crua', '[{"nome":"unidade","quantidade":90}]'::jsonb),
  ('Maçã, Fuji, com casca, crua', '[{"nome":"unidade","quantidade":130}]'::jsonb),
  ('Mamão, Papaia, cru', '[{"nome":"fatia","quantidade":100}]'::jsonb),
  ('Batata, inglesa, cozida', '[{"nome":"colher de sopa","quantidade":30}]'::jsonb),
  ('Batata, doce, cozida', '[{"nome":"colher de sopa","quantidade":40}]'::jsonb),
  ('Mandioca, cozida', '[{"nome":"pedaço","quantidade":50}]'::jsonb),
  ('Cuscuz, de milho, cozido com sal', '[{"nome":"colher de sopa","quantidade":25}]'::jsonb),
  ('Iogurte, natural', '[{"nome":"pote","quantidade":170}]'::jsonb),
  ('Queijo, mozarela', '[{"nome":"fatia","quantidade":15}]'::jsonb),
  ('Queijo, prato', '[{"nome":"fatia","quantidade":15}]'::jsonb),
  ('Queijo, minas, frescal', '[{"nome":"fatia","quantidade":30}]'::jsonb),
  ('Queijo, requeijão, cremoso', '[{"nome":"colher de sopa","quantidade":30}]'::jsonb),
  ('Manteiga, com sal', '[{"nome":"colher de chá","quantidade":5}]'::jsonb),
  ('Frango, peito, sem pele, grelhado', '[{"nome":"filé","quantidade":100}]'::jsonb),
  ('Carne, bovina, patinho, sem gordura, grelhado', '[{"nome":"bife","quantidade":100}]'::jsonb)
) as v(nome, medidas)
where c.nome = v.nome;

-- Os alimentos da biblioteca que vieram do catálogo ganham as medidas do item de mesmo nome (regra da V089: nome sem
-- diferença de caixa e espaços nas pontas, uma única correspondência no catálogo). Nunca sobrescreve.
update alimento as a
set medidas_caseiras = c.medidas_caseiras
from catalogo_alimento as c
where a.origem = 'CATALOGO'
  and a.medidas_caseiras is null
  and c.medidas_caseiras is not null
  and lower(btrim(a.nome)) = lower(btrim(c.nome))
  and (select count(*) from catalogo_alimento as c2 where lower(btrim(c2.nome)) = lower(btrim(a.nome))) = 1;
