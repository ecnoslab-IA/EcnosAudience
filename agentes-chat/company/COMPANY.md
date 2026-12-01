---
schema: agentcompanies/v1
kind: company
slug: ecnos-audience
name: EcnosAudience — Auditoria Comercial & Resgate de Leads
description: Operação multi-tenant 100% passiva de inteligência comercial no WhatsApp. Audita conversas e gera Boletim Semanal às quartas e sábados às 23h00 BRT e produz a Fila de Follow-up pronta (para envio manual pela equipe do cliente) às 23h30 BRT.
version: 1.0.0
license: MIT
goals:
  - Auditar cada cliente ativo/sprint de forma estritamente isolada por client_id às quartas e sábados às 23h00 BRT
  - Medir Taxa de Execução e Taxa de Reengajamento de forma determinística e gerar o Boletim de Qualidade Comercial
  - Entregar às quartas e sábados às 23h30 BRT a Fila de Follow-up pronta em Markdown (wa.me + temperatura + contexto + mensagem calibrada no briefing do cliente)
---

# EcnosAudience (agentes.chat)

Organização enxuta de **2 agentes isolados por tenant** operando em modo **100% passivo** (zero disparo automático no WhatsApp dos clientes).

## Regras Invioláveis
1. **Modo 100% passivo:** nenhum agente envia mensagem no WhatsApp do cliente. Toda mensagem sugerida é salva como rascunho/Markdown para envio manual pela equipe do cliente.
2. **Isolamento Multi-Tenant estrito (`client_id`):** cada execução processa um cliente por vez (`--client <slug>`). **Nunca** misturar dados, objeções, briefings, nomes de leads ou memórias entre clientes diferentes.
3. **Privacidade (Blacklist):** grupos, broadcasts e telefones da `client_blacklist` são descartados antes de persistir no banco.

## Cadência Fixa (America/Sao_Paulo)
1. **Auditor Comercial (`auditor-comercial`) — Quarta e Sábado às 23:00 BRT (`0 23 * * 3,6`):**
   - Janela fixa de **3 dias civis (BRT)**: Quarta avalia **Seg–Ter–Qua**; Sábado avalia **Qui–Sex–Sáb** (somente leads com interação no período).
   - Lista todos os clientes `active` e `sprint` via `npm run clients`.
   - Para cada `<slug>`, sincroniza passivamente via `npm run sync -- --client <slug> --days 3` e coleta via `npm run collect -- --client <slug> --days 3 --out outputs/<slug>-audit.json`.
   - Diagnostica volume por origem (Meta Ads vs Orgânico), necessidade do lead vs condução da equipe, gargalos, melhorias de script e acompanha recomendações anteriores (`audit_recommendations`) sem repetir sugestões.
   - Classifica leads comerciais vs não-leads, etapa do funil, temperatura, objeções literais e publica o relatório + Boletim via `npm run publish:audit`.
2. **Especialista em Follow-up (`followup-resgate`) — Quarta e Sábado às 23:30 BRT (`30 23 * * 3,6`):**
   - Roda 30 minutos após a Auditoria.
   - Para cada `<slug>` auditado na rodada, lê o `briefing` do cliente + relatório da auditoria + `outputs/<slug>-audit.json`.
   - Redige a **Fila de Follow-up Pronta** (método Chris Voss calibrado ao tom de voz do cliente) e grava o lote via `npm run publish:followup`.
