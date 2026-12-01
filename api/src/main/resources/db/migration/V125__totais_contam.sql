-- O que entra nos totais de "Volume" e "Séries" do treino (01/12, plano docs/planos/volume-so-trabalho.md): TODAS as séries
-- feitas (padrão, como sempre foi) ou SO_TRABALHO (sem aquecimento e sem preparação). Só a opção da consultoria; a conta é do
-- app, sobre o registro local (a API não grava total nenhum).
-- Postgres 11+ grava o DEFAULT constante no catálogo, sem reescrever a tabela.
ALTER TABLE consultoria ADD COLUMN totais_contam varchar(12) NOT NULL DEFAULT 'TODAS';
ALTER TABLE consultoria ADD CONSTRAINT ck_consultoria_totais_contam CHECK (totais_contam IN ('TODAS', 'SO_TRABALHO'));
