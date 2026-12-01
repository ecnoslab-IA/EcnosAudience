---
name: Auditoria Comercial & Boletim (Qua e Sáb 23:00 BRT — Janela 3 Dias)
assignee: auditor-comercial
recurring: true
---

Execute a rotina de auditoria multi-tenant no workspace do `EcnosAudience` toda **Quarta e Sábado às 23:00 BRT**, cobrindo estritamente os **últimos 3 dias civis (BRT)**:
- **Quarta 23:00:** Segunda + Terça + Quarta-feira.
- **Sábado 23:00:** Quinta + Sexta + Sábado.

1. Liste os clientes ativos/sprint:
   `npm run clients`
2. Para cada `<slug>` retornado, sincronize passivamente e colete apenas os leads com interação nos últimos 3 dias:
   `npm run sync -- --client <slug> --days 3`
   `npm run collect -- --client <slug> --days 3 --out outputs/<slug>-audit.json`
3. Se `shouldAudit` for `true`, avalie:
   - Quantos contatos chegaram (Meta Ads vs Orgânico/Outros);
   - Objetivo comercial da empresa e necessidade real de cada lead;
   - Se o atendimento conduziu de forma correta, parcial ou errada;
   - Gargalos e melhorias práticas de script;
   - **Anti-repetição:** confira `previousRecommendations` e atualize se foram `aplicada`/`resolvida`/`pendente`/`ignorada` antes de sugerir qualquer melhoria nova;
   - Taxa de Execução e Reengajamento do lote anterior.
4. Publique no Supabase (atualizando conversas e `audit_recommendations` isoladas por `client_id`):
   `npm run publish:audit -- --client <slug> --file outputs/<slug>-audit-result.json`
5. Nunca misture dados entre clientes diferentes e nunca dispare mensagens no WhatsApp. Entregue o resumo via `hand_off` antes das **23:30 BRT**.
