ALTER TABLE exercicio ADD COLUMN criado_na_montagem boolean NOT NULL DEFAULT false;
ALTER TABLE alimento ADD COLUMN criado_na_montagem boolean NOT NULL DEFAULT false;
ALTER TABLE alimento ADD COLUMN estado_preparo varchar(8);
ALTER TABLE exercicio ADD COLUMN finalidade varchar(12);
