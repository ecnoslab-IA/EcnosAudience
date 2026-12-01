# AGENTS.md — EcnosAudience

## Fonte Única de Contexto
Antes de planejar ou escrever qualquer código neste repositório, leia integralmente:
1. [PROJECT_MEMORY.md](PROJECT_MEMORY.md) — arquitetura multi-tenant passiva, escopo negativo, banco de dados e roadmap.
2. [docs/BLUEPRINT-COMERCIAL.md](docs/BLUEPRINT-COMERCIAL.md) — oferta comercial, 4 entregáveis, divisão de responsabilidades e KPIs.
3. [docs/MATRIZ-PORTABILIDADE-AIRBNB.md](docs/MATRIZ-PORTABILIDADE-AIRBNB.md) — o que reutilizar e o que descartar do projeto `D:\projetos\AIRBNB`.

## Regras Invioláveis
1. **Modo 100% passivo:** este sistema **nunca** dispara mensagens automáticas no WhatsApp dos clientes. Toda mensagem sugerida é entregue para envio manual pela equipe do cliente.
2. **Privacidade em primeiro lugar (Blacklist):** grupos (`@g.us`), status e números da `client_blacklist` devem ser descartados no webhook **antes** de gravar texto ou baixar mídia.
3. **Isolamento Multi-Tenant:** todas as tabelas e execuções de IA são estritamente isoladas por `client_id`. Nunca misturar contexto, briefing ou memória entre clientes.
4. **Modo Enxuto (Ponytail / YAGNI):** menor diff funcional vence. Não construir portal SaaS complexo ou abstrações prematuras antes de validar os primeiros clientes pagantes.
