# EcnosAudience — Fase 1 MVP

Motor enxuto, **100% passivo** e **multi-tenant** (isolado por `client_id`) para Auditoria Comercial e Recuperação de Leads no WhatsApp.

## Regras Invioláveis
- **Modo 100% passivo:** zero disparo automático no WhatsApp dos clientes.
- **Blacklist antes de gravar:** grupos (`@g.us`), broadcasts e números em `client_blacklist` são descartados no webhook antes de persistir qualquer texto ou baixar mídia.
- **Isolamento multi-tenant:** toda coleta, transcrição e auditoria roda estritamente por `client_id`.

## Setup Rápido

1. Aplique a migration inicial no novo projeto Supabase:
   - `supabase/migrations/202612010001_initial_schema.sql`
2. Copie `.env.example` para `.env` e preencha `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `EVOLUTION_*` e `GEMINI_API_KEY` (ou `OPENAI_API_KEY`).
3. Instale dependências e valide:
   ```bash
   npm install
   npm run typecheck
   npm test
   ```

## Comandos Operacionais

- **Subir servidor de webhook passivo:**
  ```bash
  npm run start
  ```
  - `GET /health`
  - `POST /webhooks/evolution` (cabeçalho `x-ecnos-webhook: <webhook_secret>`)

- **Transcrever áudios pendentes (entrada e saída):**
  ```bash
  npm run transcribe -- --client <slug-do-cliente> --limit 30
  ```

- **Coletar delta incremental + auditar Taxa de Execução e Reengajamento (0 tokens de IA):**
  ```bash
  npm run collect -- --client <slug-do-cliente> --days 7 --out outputs/<slug>-audit.json
  ```
