# Roadmap & Checklist de Pendências (AgroGB Mobile)

*Correção: As ferramentas da Jornada do Agricultor (Irrigação, Colheita, Financeiro, Estoque, etc.) já estão desenvolvidas e conectadas. O foco das pendências reais está nas ferramentas exclusivas do Agrônomo que ainda estão como atalho provisório (apontando para a Home).*

---

## 🔬 1. Jornada do Agrônomo (Módulo de Gestão Técnica)
Atualmente na `SidebarAgronomo.js`, os seguintes itens estão como `screen="Home"` aguardando suas telas físicas:

### Gestão de Clientes e Propriedades
- [x] **Propriedades (Fazendas)**: Tela para selecionar em qual fazenda do cliente ele está trabalhando hoje (puxando da tabela `farms`).
- [x] **Áreas / Talhões (Técnico)**: Painel de visualização global das áreas/talhões de clientes (V2 `fields` + `farms`).

### Ferramentas de Campo (Core)
- [x] **Diagnósticos**: Tela para o técnico registrar uma ocorrência em campo (`v2_monitoramentos`).
- [x] **Manejo e Aplicações (Visão Técnico)**: Integrado ao histórico do painel de Receitas Agronômicas.
- [x] **Receitas**: Tela de emissão formal (`NovaReceitaScreen`) e histórico (`ReceitasScreen`) de prescrições injetados na tabela `recommendations`.

### Gestão do Próprio Consultor
- [ ] **Indicadores (Consultor)**: Dashboard de acompanhamento (visitas realizadas vs. pendentes, clientes atendidos no mês).

---

## ⚙️ 2. Infraestrutura & Sincronização (Foco em Diagnóstico)
Para que os Diagnósticos do Agrônomo funcionem corretamente offline:
- [x] **Fila de Upload de Mídias (Imagens)**: O `sync_outbox` faz upload automático para o Supabase Storage e salva o caminho físico de nuvem na `v2_monitoramentos_midia`, sem depender de base64 no banco de dados relacional.

## 🚀 3. Entrega do MVP V1 (Preview de Campo)
- [x] **Preparação de Build Android:** Ajustes de versão (`app.json`), supressão de chaves hardcoded e migração para variáveis de ambiente.
- [x] **Ocultação de Módulos (V1):** Funcionalidades além do Core do Agricultor ocultadas da UI de forma segura (`{false && (...) }`) para evitar crashes no Metro Bundler.
- [x] **Auditoria de Integridade (Regra 8):** Expurgo total de Mocks (Zero Fake Data). Serviços de IA e Clima e todas as listas agora retornam estados de "vazio elegante" ou falha graciosa caso offline, assegurando que o usuário nunca verá diagnósticos fictícios.
- [x] **Geração de APK:** Build validado via GitHub Actions e gerado em nuvem (Expo EAS). O aplicativo `AgroGB Mobile 1.0.0` está entregue para testes em campo.

---

## 🎯 Próximos Passos (Frentes de Batalha)
Agora que o agricultor já pode testar o app em campo e a fundação de Propriedades/Áreas foi consolidada:

1. [x] **Painel de Bolso Admin (Mobile):** Criação e ativação da interface corporativa (`HomeAdmScreen`) com atalhos de métricas, auditoria e sincronização.
2. [x] **Consolidação Módulo 1 (Propriedades & Áreas/Fields):** Migration V1 ativada em `initDB`, resolução dinâmica de fazendas em `AreasScreen`, leitura unificada de `v2_clientes` em `PropriedadesScreen`, e `TalhaoLibraryService` priorizando `fields`.
3. [ ] **Relatórios Financeiros V2 (Desktop):** Expansão e finalização dos relatórios na plataforma web, conectando aos novos contratos e DRE da arquitetura V2.
4. [ ] **Indicadores do Consultor (Mobile):** Dashboard de atividades para o Agrônomo (Visitas x Pendências).
