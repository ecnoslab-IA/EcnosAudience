# Matriz de Portabilidade: `D:\projetos\AIRBNB` → `D:\projetos\EcnosAudience`

Este guia mapeia exatamente qual lógica validada do repositório `AIRBNB` deve ser portada para o novo sistema **EcnosAudience** (banco, infra e workspace próprios) e o que deve ser descartado.

---

## 1. O que PORTAR (Engenharia já provada em produção)

| Origem em `D:\projetos\AIRBNB` | O que faz | Adaptação necessária no `EcnosAudience` |
|---|---|---|
| `src/features/evolution/webhook.ts` | Parser puro de eventos da Evolution/Baileys (`conversation`, `extendedTextMessage`, legendas de imagem/vídeo/doc, `vCard`, `quotedMessageId`, `@lid` / `remoteJidAlt` / `senderPn`, comparação de segredo em tempo constante). | Portar quase intacto. Remover dependência de `meta-ads/origem` se não for usada no MVP. |
| `src/app/api/evolution/webhook/route.ts` | Recepção do webhook, deduplicação por hash, resolução de `@lid`, detecção de queda de conexão (`evento.tipo === 'conexao'`). | **Inverter a lógica de filtro:** trocar whitelist de carteira (`COMMERCIAL_OWNER`) por **multi-tenant (`whatsapp_instances`) + Blacklist (`client_blacklist`) antes de salvar texto**. Remover 100% do disparo de IA (`processarTurno`). |
| `src/features/conversas/ia/transcricao.ts` | Download de áudio do Storage + transcrição via Gemini ou OpenAI (`gpt-4o-mini-transcribe`), salvando o texto uma única vez para entrada e saída (`fromMe: true`). | Portar quase intacto, rodando no fluxo passivo para todo áudio novo de conversa não-blacklisted. |
| `paperclip/bridge/lib/evolution-reader.ts` | Leitura direta da Evolution API (saúde de instância + conferência de chats não capturados). | Trocar lista fixa `CANAIS_AUDITORIA_PERMITIDOS` por consulta dinâmica na tabela `whatsapp_instances`. |
| `paperclip/bridge/coletar-auditoria.mts` | Coleta incremental por janela (`deveAuditar: false` para economizar cota quando não há movimento) + agregação de contexto das conversas. | Parametrizar por `--client <slug>`, remover filtro `pet_hotel` e adicionar o cálculo determinístico de **Taxa de Execução** e **Taxa de Reengajamento**. |
| `agentes-chat/company/agents/auditoria-evolution/AGENTS.md` e `prefechamento-closer/AGENTS.md` | Pipeline em 2 passos (Auditoria → Follow-up), classificação rigorosa (`nao_contatar`, `pausa`, `sem_resposta`, `oportunidade`) e redação calibrada no método Chris Voss. | Remover 100% de referências a EcnosPet (`R$ 690 + R$ 187`, Portal do Tutor, regra da 2ª etapa). Injetar `clients.briefing` por cliente e **proibir memória compartilhada entre clientes diferentes**. |

---

## 2. O que NÃO PORTAR (Descartar)
- Prospecção outbound (`pesquisa-ecnospet`, `commercial_abordagem_slots`, janelas de captura de número `whatsapp_capture_windows`).
- Disparo automático de mensagens (`disparar-prefechamentos.mts`, `auto_envio`, bot de resposta automática).
- Lógica single-tenant (`COMMERCIAL_OWNER`, variáveis fixas `EVOLUTION_SECONDARY_INSTANCE_NAME`, `EVOLUTION_VINICIUS_*`).
- Módulos de portfólio Airbnb, SEO, Meta Ads e nichos comerciais do CRM antigo.

---

## 3. O que nasce NOVO no `EcnosAudience`
1. **Tabela `client_blacklist`** verificada no webhook antes de qualquer persistência de texto/mídia.
2. **Módulo de Auditoria de Execução:** cruza `followup_items` da fila entregue com `messages (from_me = true)` posteriores para medir disciplina da equipe e reengajamento.
3. **Gerador de Saída Acionável:** formata a Fila Diária (com links `wa.me/...`, temperatura, resumo de 1 linha e mensagem pronta) e o Boletim Semanal de segunda-feira.
4. **Alerta de Queda de Conexão:** notifica o operador se qualquer instância Evolution de cliente desconectar.
