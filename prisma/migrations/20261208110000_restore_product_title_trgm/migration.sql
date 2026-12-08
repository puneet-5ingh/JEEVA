-- Restore JEEVA's custom PostgreSQL trigram product search index.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS product_title_trgm
ON public."Product"
USING GIN (title gin_trgm_ops);