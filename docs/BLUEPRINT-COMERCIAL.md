# Blueprint do Serviço: Auditoria Comercial e Recuperação de Leads no WhatsApp

## 1. Definição do Negócio (O que estamos vendendo)
- **O que é:** Um serviço recorrente de **Inteligência Comercial e Resgate de Vendas no WhatsApp** (modelo *Tech-Enabled Service*, onde a tecnologia faz o trabalho pesado nos bastidores, mas o cliente contrata uma assessoria especializada).
- **O que NÃO é:** Não é venda de software (SaaS), não é chatbot de atendimento automático e não é contratação de vendedor terceirizado.
- **Promessa Central:** *"Nós monitoramos o WhatsApp comercial da sua empresa para encontrar dinheiro parado em conversas esfriadas, apontar onde o atendimento está perdendo vendas e entregar todo dia, na mão da sua equipe, a lista exata de quem retomar e a mensagem pronta para enviar."*

---

## 2. O Problema que Resolvemos (Os 3 Vazamentos)
Toda empresa que vende pelo WhatsApp sofre com três perdas invisíveis:
1. **Leads esquecidos (o maior vazamento):** O cliente chama, pede orçamento ou tira uma dúvida, para de responder e o vendedor nunca mais dá follow-up porque a conversa desceu na tela.
2. **Atendimento reativo e "tirador de pedido":** Vendedores que jogam o preço seco sem gerar valor, demoram horas para responder ou não conduzem o cliente para o fechamento.
3. **Cegueira do dono:** O empresário paga caro em anúncios/indicações, mas não tem tempo de ler 100 conversas por dia para saber se a equipe está atendendo bem ou queimando leads.

---

## 3. Jornada do Cliente (Passo a Passo)

### Etapa 1: Setup e Calibragem (Dias 1 e 2)
- **Conexão do número:** Vinculação do WhatsApp comercial à infraestrutura (Evolution API) em **modo passivo** (apenas leitura/escuta, sem disparos automáticos).
- **Blindagem de privacidade (Blacklist):** Cadastro dos números pessoais, familiares, fornecedores e grupos internos que o sistema deve ignorar completamente.
- **Mapeamento comercial (Briefing rápido de 30 min):** Coleta de produtos/serviços principais, faixa de preço, diferenciais, objeções mais comuns e tom de voz da marca (mais formal, mais próximo, uso ou não de emojis) para que as mensagens sugeridas pareçam escritas pela própria equipe.

### Etapa 2: Raio-X Inicial e Primeiros Resgates (Dias 3 a 7)
- O sistema processa o histórico recente sincronizado e acompanha a primeira semana ao vivo (incluindo transcrição de áudios).
- Ao final da primeira semana, entrega do **Diagnóstico Inicial**: principais erros detectados no atendimento + primeiro lote de leads quentes parados com mensagens prontas de retomada.
- **Objetivo estratégico:** Gerar as primeiras vendas recuperadas logo nos primeiros 10 dias para o serviço "se pagar" imediatamente.

### Etapa 3: Rotina Contínua (Operação Semanal/Mensal)
- A partir da segunda semana, o cliente entra na esteira fixa de entregáveis recorrentes.

---

## 4. Os 4 Entregáveis do Serviço

### 1. Fila de Follow-up Pronta (Diária ou 3x por semana — Seg/Qua/Sex)
Enviada em um canal dedicado (grupo de WhatsApp com o gestor/equipe ou painel simples/planilha atualizada) sempre no início da manhã:
- **Quem abordar:** Nome e link direto da conversa (`wa.me/...`).
- **Temperatura do lead:** Quente (pediu preço/orçamento/agendamento) ou Morno (demonstrou interesse, mas travou em alguma dúvida).
- **Resumo do contexto (1 linha):** Ex.: *"Perguntou valor do procedimento X na terça, recebeu o preço e não respondeu mais."*
- **Mensagem pronta para copiar e enviar:** Texto personalizado para aquele contexto, pronto para o vendedor colar no WhatsApp do cliente e disparar manualmente.

### 2. Auditoria de Execução (O "Controle de Disciplina")
- No ciclo seguinte, o sistema verifica automaticamente se a equipe realmente enviou o follow-up para os leads indicados na lista anterior.
- Reporta ao dono a **Taxa de Execução** (ex.: *"Entregamos 15 oportunidades de resgate na segunda; a equipe abordou 11 e deixou 4 sem contato"*).
- **Por que isso é vital:** Garante que o resultado aconteça e impede que o cliente culpe o serviço se a equipe dele não fizer a parte dela.

### 3. Boletim Semanal de Qualidade Comercial (Toda Segunda-feira)
Um resumo executivo curto (1 página ou áudio/vídeo de 3 a 5 minutos direto para o dono):
- **Indicadores da semana:** Volume de novos leads, tempo médio de primeira resposta, leads sem retorno e taxa de follow-up da equipe.
- **Onde o dinheiro vazou:** Principais objeções da semana (preço, prazo, localização) e onde as conversas estão morrendo.
- **Análise real (2 exemplos práticos):** 1 atendimento real que poderia ter fechado (mostrando o que dizer diferente) + 1 atendimento bom que serve de modelo para o time.

### 4. Reunião Mensal de Alinhamento e Playbook (1x por mês — 30 a 45 min)
- Revisão dos resultados do mês (quantos leads foram reativados e quanto voltou para o caixa).
- Atualização de scripts de vendas e respostas-padrão para as objeções que mais travaram a equipe naquele mês.

---

## 5. Divisão Clara de Responsabilidades (Regra de Ouro)

| O que NÓS fazemos (Sua Operação) | O que o CLIENTE faz (Equipe do Cliente) |
|---|---|
| Monitorar continuamente o histórico de atendimento (textos e áudios). | Manter o WhatsApp conectado e avisar se trocar de aparelho/número. |
| Filtrar curiosos e identificar leads reais que esfriaram. | Copiar e enviar manualmente as mensagens de follow-up sugeridas. |
| Escrever a sugestão de mensagem personalizada para cada lead. | Conduzir a negociação, enviar orçamentos e fechar a venda quando o lead responder. |
| Auditar a qualidade do atendimento e cobrar a taxa de execução. | Aplicar as melhorias de script recomendadas e informar vendas recuperadas. |
| Entregar relatórios práticos e orientar ajustes de script. | Gerenciar diretamente a equipe comercial (cobrança interna/RH). |

---

## 6. Operação nos Bastidores (O Motor)
1. **Captação:** Evolution API recebe mensagens em tempo real via webhook e salva no banco de dados (ignorando a blacklist).
2. **Enriquecimento:** Áudios são transcritos automaticamente para texto; mídias/PDFs enviados pelo cliente ou vendedor são registrados para não perder o contexto.
3. **Processamento por IA (Automático — ex.: toda madrugada):**
   - Classifica cada conversa ativa/parada (Lead comercial vs. Não-lead; Etapa do funil; Temperatura).
   - Identifica conversas com potencial paralisadas há mais de X horas/dias (24h, 48h, 5 dias).
   - Avalia critérios de atendimento (tempo de resposta, postura, quebra de objeção, tentativa de fechamento).
   - Gera rascunho da mensagem de follow-up seguindo o tom de voz cadastrado daquela empresa.
   - Verifica se os follow-ups sugeridos no dia anterior foram de fato enviados pela equipe.
4. **Curadoria Humana (15 a 20 min/dia por cliente):** Revisão rápida da lista gerada pela IA para garantir zero erro grosseiro ou mensagem fora de tom.
5. **Entrega:** Disparo da lista pronta para o cliente e consolidação automática dos dados para o relatório de segunda-feira.

---

## 7. Estrutura Comercial (Proposta em 2 Degraus)

### Degrau 1 (Porta de Entrada): Sprint de Auditoria e Resgate (15 dias)
- **Objetivo:** Provar valor rápido com risco mínimo para o cliente.
- **Inclui:** Conexão + análise de 15 dias + 3 a 5 lotes de follow-up prontos + Diagnóstico completo de atendimento em reunião de entrega.
- **Faixa sugerida:** **R$ 800 a R$ 1.500** (pagamento único — podendo ser abatido se fechar o plano mensal).

### Degrau 2 (Negócio Principal): Assessoria Mensal de Auditoria e Recuperação
- **Objetivo:** Manter a torneira de vendas fechada para vazamentos todos os meses.
- **Inclui:** Todos os 4 entregáveis (Fila recorrente de follow-up + Auditoria de execução + Boletim semanal + Reunião mensal de playbook).
- **Formatos de cobrança:**
  - **Plano Fixo:** **R$ 1.500 a R$ 2.500/mês** (por operação / até 2 números de WhatsApp).
  - **Plano Híbrido (opcional para ticket alto):** Fixo menor (**R$ 1.000 a R$ 1.500/mês**) + **5% a 10%** sobre vendas comprovadamente recuperadas de leads que estavam parados há mais de 5–7 dias.

### Perfil Ideal de Cliente (ICP para Ticket R$ 1.500–2.500/mês)
- Empresas com **ticket médio alto (> R$ 1.000–2.000)** e volume mínimo de **10+ novos leads/dia no WhatsApp**.
- Exemplos prioritários: clínicas estéticas/odontológicas, lojas de móveis planejados, energia solar, imobiliárias, concessionárias/revendas, advocacia/consultorias e serviços técnicos de ticket alto.

---

## 8. Os 4 Indicadores que Mantêm o Cliente Pagando Todo Mês
1. **Leads Quentes Identificados sem Retorno** (prova o tamanho do vazamento).
2. **Taxa de Execução de Follow-up** (prova se o time está fazendo a lição de casa).
3. **Taxa de Reengajamento** (quantos leads "mortos" voltaram a responder após a mensagem sugerida).
4. **Estimativa de Receita Recuperada** (o número que faz o contrato parecer barato).
