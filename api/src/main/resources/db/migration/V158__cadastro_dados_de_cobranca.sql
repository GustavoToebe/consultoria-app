-- Cadastro de treinador com os dados de cobrança (15/12/2026, docs/planos/cadastro-em-teste.md, contrato 6.8 estendido).
-- (1) O pedido guarda, até a confirmação, WhatsApp, tipo, CPF/CNPJ, nome de cobrança e endereço já validados, num JSON só: são
-- dado pessoal e saem com a linha (confirmação e limpeza diária). Nula = pedido gravado pela versão anterior (vai à Central sem eles).
-- (2) O que a Central respondeu no registro do teste: o e-mail já tinha usado o teste grátis (o app mostra o aviso próprio).
-- Só colunas novas, sem constraint: o código anterior continua gravando e lendo as duas tabelas como antes (blue-green).
ALTER TABLE cadastro_pendente ADD COLUMN dados_cobranca text;
ALTER TABLE direitos_locais ADD COLUMN teste_ja_usado boolean NOT NULL DEFAULT false;
