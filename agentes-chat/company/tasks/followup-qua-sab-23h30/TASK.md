---
name: Fila de Follow-up & Resgate (Qua e Sáb 23:30 BRT)
assignee: followup-resgate
recurring: true
---

Execute a rotina de follow-up multi-tenant no workspace do `EcnosAudience` toda **Quarta e Sábado às 23:30 BRT** (após a auditoria das 23:00):

1. Liste os clientes ativos/sprint:
   `npm run clients`
2. Para cada `<slug>`, leia `outputs/<slug>-audit.json` e `outputs/<slug>-audit-result.json` gerados às 23:00.
3. Se houver oportunidades elegíveis (`quente` ou `morno`, `contactStatus: "ativo"`), redija a **Fila de Follow-up Pronta** usando exclusivamente o `briefing` daquele cliente + método Chris Voss.
4. Salve o lote em `followup_batches` (`status: "rascunho"`) e gere o Markdown pronto para envio manual:
   `npm run publish:followup -- --client <slug> --file outputs/<slug>-followup-input.json --out outputs/<slug>-fila-followup.md`
5. Modo 100% passivo: nunca envie mensagens no WhatsApp. Entregue o resumo da fila pronta para revisão humana via `hand_off`.
