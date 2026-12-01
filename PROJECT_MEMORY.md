# PROJECT_MEMORY.md — EcnosAudience (Auditoria Comercial e Recuperação de Leads no WhatsApp)

> **REGRA PARA AGENTES DE IA / ANTIGRAVITY:**
> Leia este documento integralmente antes de planejar, criar arquivos, alterar banco de dados ou desenvolver features. Nenhuma decisão técnica pode violar o isolamento multi-tenant (`client_id`), o modo **100% passivo** (zero disparo automático no WhatsApp do cliente) ou a **blindagem de privacidade (Blacklist antes de persistir)**.

---

## 1. Definição do Negócio
- **Produto/Serviço:** **EcnosAudience** — serviço recorrente de **Inteligência Comercial e Resgate de Vendas no WhatsApp** no modelo **Tech-Enabled Service** (tecnologia faz coleta, transcrição, classificação e auditoria nos bastidores; o cliente contrata uma assessoria especializada).
- **Promessa Central:** *"Nós monitoramos o WhatsApp comercial da sua empresa para encontrar dinheiro parado em conversas esfriadas, apontar onde o atendimento está perdendo vendas e entregar todo dia, na mão da sua equipe, a lista exata de quem retomar e a mensagem pronta para enviar."*
- **Escopo Negativo (O que NÃO é e NÃO construir):**
  - NÃO é SaaS self-service complexo (no MVP, o cliente não precisa de painel robusto — recebe a fila no grupo de WhatsApp dedicado ou link simples).
  - NÃO é chatbot de atendimento automático.
  - NÃO faz disparos automáticos no WhatsApp do cliente (reduz risco de banimento a quase zero).
  - NÃO é terceirização de vendedor/SDR.

---

## 2. Os 4 Entregáveis Recorrentes
1. **Fila de Follow-up Pronta (Diária ou Seg/Qua/Sex pela manhã):**
   - Nome + link direto `wa.me/<numero>`.
   - Temperatura (`quente` ou `morno`).
   - Resumo de 1 linha do contexto.
   - Mensagem pronta para o vendedor copiar e enviar manualmente (calibrada no tom de voz da empresa + método Chris Voss).
2. **Auditoria de Execução ("Controle de Disciplina"):**
   - Cruzamento automático no ciclo seguinte: *leads sugeridos na fila anterior* × *mensagens `from_me = true` enviadas após a entrega*.
   - Gera **Taxa de Execução** (ex.: 11 de 15 abordados) e **Taxa de Reengajamento** (quantos voltaram a responder).
3. **Boletim Semanal de Qualidade Comercial (Toda Segunda-feira):**
   - Indicadores da semana: volume de novos leads, tempo médio de 1ª resposta, leads sem retorno e taxa de execução.
   - Principais objeções da semana e onde as conversas morrem.
   - 2 exemplos reais: 1 oportunidade perdida (com sugestão do que dizer) + 1 atendimento modelo.
4. **Reunião Mensal de Alinhamento e Playbook (30–45 min):**
   - Revisão dos 4 KPIs de retenção: *Leads Quentes sem Retorno*, *Taxa de Execução*, *Taxa de Reengajamento* e *Estimativa de Receita Recuperada*.
   - Atualização de scripts e respostas para as objeções reais do mês.

---

## 3. Arquitetura Técnica (Multi-Tenant, Passiva e Isolada)

> Este sistema é **100% independente** do CRM `AIRBNB`/EcnosPet (banco novo, servidor/workspace novo). Reaproveita apenas a **engenharia validada** (parser Baileys/Evolution, resolução `@lid`, transcrição de áudio, coleta incremental e pipeline de 2 agentes).

### Fluxo do Motor em 5 Etapas
1. **Captação Passiva (Evolution API → Webhook):**
   - Cada empresa cliente tem sua própria instância Evolution (somente leitura/escuta).
   - **Regra de Blacklist (antes de gravar texto):** ignora automaticamente grupos (`@g.us`), status/broadcast e qualquer telefone cadastrado na `client_blacklist` (família, pessoal, sócios, fornecedores).
   - Monitora eventos de `conexao` para alertar imediatamente se o WhatsApp do cliente desconectar.
2. **Enriquecimento (Áudios + Mídias):**
   - Áudios recebidos (`from_me = false`) e enviados pelo vendedor (`from_me = true`) são baixados e transcritos automaticamente via Gemini/OpenAI, salvos uma única vez sem reprocessar.
   - PDFs, imagens e documentos têm legenda/nome registrados para preservar contexto de orçamento enviado.
3. **Processamento Incremental por IA (Madrugada / Janela Fixa):**
   - **Passo A — Coletor Determinístico (Script, 0 tokens):** puxa apenas conversas com movimento na janela ou com follow-up pendente de auditoria; calcula métricas objetivas (tempo de 1ª resposta, taxa de execução da fila anterior, reengajamento). Se não houver movimento, encerra sem chamar IA.
   - **Passo B — Agente Auditor (por cliente, isolado):** classifica `lead_comercial` vs `nao_lead`, etapa do funil, temperatura (`quente`/`morno`/`frio`), status de contato (`nao_contatar`, `pausa`, `sem_resposta`, `oportunidade`), critérios de atendimento e objeções literais.
   - **Passo C — Agente de Follow-up (por cliente, isolado):** lê o **Briefing do Cliente** (produtos, faixa de preço, diferenciais, objeções, tom de voz) + saída da auditoria e redige a fila pronta com link `wa.me/...` e mensagem pronta.
   - **Isolamento Estrito:** jamais compartilhar memória ou wiki entre clientes diferentes. Cada execução recebe exclusivamente o briefing e o delta daquele `client_id`.
4. **Curadoria Humana (15–20 min/dia/cliente):**
   - Operador revisa rapidamente a lista gerada, ajusta eventuais nuances e marca como aprovada/entregue.
5. **Entrega:**
   - Texto pronto para envio no canal dedicado do cliente (grupo de WhatsApp com o dono/equipe) e consolidação automática dos dados para o Boletim Semanal.

---

## 4. Modelagem Enxuta do Banco de Dados (Supabase / PostgreSQL)

Todas as tabelas operacionais carregam `client_id` (UUID, FK → `clients.id`):

- `clients`: `id`, `name`, `slug`, `status` (`onboarding`, `sprint`, `active`, `paused`), `ticket_medio_cents`, `whatsapp_group_entrega`, `briefing` (jsonb: `produtos`, `faixa_preco`, `diferenciais`, `objecoes_comuns`, `tom_de_voz`, `regras_proibidas`), `created_at`.
- `whatsapp_instances`: `id`, `client_id`, `instance_name` (unique), `webhook_secret`, `connection_status`, `last_seen_at`, `created_at`.
- `client_blacklist`: `id`, `client_id`, `phone_e164`, `label` (ex.: "Esposa", "Fornecedor X"), `created_at` — **consultada no webhook antes de salvar qualquer texto**.
- `conversations`: `id`, `client_id`, `instance_id`, `remote_jid`, `lid_jid`, `phone_e164`, `contact_name`, `is_commercial_lead` (bool), `temperature` (`quente`, `morno`, `frio`, `descartado`), `funnel_stage`, `contact_status` (`ativo`, `pausa`, `nao_contatar`, `encerrado`), `first_inbound_at`, `first_response_at`, `last_inbound_at`, `last_outbound_at`, `last_message_at`.
- `messages`: `id`, `client_id`, `conversation_id`, `external_id` (unique por instância), `from_me` (bool), `msg_type` (`texto`, `audio`, `imagem`, `video`, `documento`, `vcard`, `outro`), `text_content`, `media_path`, `media_mime`, `transcription_status` (`na`, `pendente`, `ok`, `erro`), `occurred_at`.
- `followup_batches`: `id`, `client_id`, `batch_date`, `status` (`rascunho`, `aprovado`, `entregue`), `delivered_at`, `summary_metrics` (jsonb).
- `followup_items`: `id`, `batch_id`, `client_id`, `conversation_id`, `temperature`, `context_summary`, `suggested_message`, `wa_link`, `executed` (bool — preenchido automaticamente na rodada seguinte se houver `from_me = true` após `delivered_at`), `executed_at`, `reengaged` (bool — preenchido se houver `from_me = false` após `executed_at`), `reengaged_at`, `recovered_value_cents`.
- `audit_reports`: `id`, `client_id`, `period_type` (`diario`, `semanal`, `sprint`), `period_start`, `period_end`, `metrics` (jsonb), `objections` (jsonb), `highlights` (jsonb), `markdown_content`, `created_at`.

---

## 5. Roadmap Enxuto (Regra: Vender Primeiro, Construir o Mínimo)

### Fase 1 — MVP Operacional para os 1–3 Primeiros Clientes Piloto (Sprint 15 dias)
- [ ] Schema SQL inicial no novo Supabase + Storage bucket privado para áudios.
- [ ] Webhook Evolution multi-instância 100% passivo com **Blacklist antes de gravar** + resolução `@lid` + alerta de desconexão.
- [ ] Worker/serviço de transcrição automática de áudio (entrada e saída).
- [ ] Script de coleta incremental por `--client <slug>` (incluindo cálculo automático de **Taxa de Execução** e **Taxa de Reengajamento**).
- [ ] Prompts/agentes isolados (`auditor` + `followup`) consumindo `clients.briefing` e gerando a **Fila Pronta em Markdown** (com `wa.me/...`) e o **Boletim Semanal**.

### Fase 2 — Operação com 4–10 Clientes
- [ ] Mini-painel interno de curadoria (15 min/dia: revisar fila, editar 1 linha, clicar "Copiar para Grupo" e marcar `entregue`).
- [ ] VPS dedicada exclusivamente para instâncias Evolution dos clientes (evitar gargalo de RAM).
- [ ] Exportação automática do Boletim Semanal (PDF/página limpa com link protegido por token).

---

## 6. Documentos Relacionados
- `docs/BLUEPRINT-COMERCIAL.md` — Documento-base completo da oferta, entregáveis, limites e precificação.
- `docs/MATRIZ-PORTABILIDADE-AIRBNB.md` — Mapeamento técnico exato do que reutilizar (e descartar) do projeto `D:\projetos\AIRBNB`.
