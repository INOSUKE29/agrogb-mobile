# Documentos Legais — AgroGB (Política de Privacidade & Termos de Uso v1.1 — RASCUNHO)

> **RASCUNHO TÉCNICO — VALIDAÇÃO JURÍDICA PENDENTE:** minuta atualizada em `24/12/2026` após auditoria LGPD (`relatorio-auditoria-lgpd-2026-12-24.md`) e confirmação da região real do banco em nuvem (`us-east-1`), sob a Lei nº 13.709/2018 (LGPD), Resoluções CD/ANPD nº 2/2022 (ATPP), nº 15/2024 e nº 19/2024 (Transferência Internacional), e requisitos de *Data Safety* e *Exclusão de Conta* da Google Play Store. Publicação provisória para piloto fechado, gratuito, no Brasil; a validação jurídica final por advogado permanece obrigatória antes de abertura comercial ou cobrança.

---

## PARTE 1 — POLÍTICA DE PRIVACIDADE DO AGROGB (`v1.1`)

**Última atualização:** 24 de dezembro de 2026  
**Versão do documento:** `v1.1-2026-12-24`  
**Escopo atual:** piloto fechado, sem cobrança, destinado a usuários no Brasil.

### 1. Identificação do Controlador, Enquadramento LGPD e Canal do Titular
- **Controlador:** **Bruno Pedro Santos** (pessoa física, sem CNPJ nesta fase de piloto fechado). *Por proteção de dados pessoais do responsável, não são publicados CPF nem endereço residencial neste documento; o canal oficial de contato é o e-mail abaixo.*
- **Enquadramento:** Para fins da Lei nº 13.709/2018 (LGPD) e da Resolução CD/ANPD nº 2/2022 (Agentes de Tratamento de Pequeno Porte — ATPP), o AgroGB atua como **Controlador** dos dados cadastrais de conta e como **Operador** dos registros operacionais de fazenda inseridos pelos usuários.
- **Encarregado (DPO) / Canal de Atendimento ao Titular (Art. 41 LGPD / Art. 11 Res. 2/2022):** **`bruno.p.santos100@gmail.com`** (canal direto do responsável para dúvidas, reclamações e solicitações do Art. 18 da LGPD).

### 2. Quais dados coletamos, finalidade e base legal (Art. 7º LGPD)

| Categoria de Dado | Exemplos | Finalidade | Base Legal (Art. 7º LGPD) |
| --- | --- | --- | --- |
| **Conta e Identificação** | Nome, e-mail, telefone/WhatsApp, CPF/CNPJ, município/UF, `codigo_ibge` | Autenticação, segurança da conta, isolamento por titular e contexto regional | Execução de contrato (V) e Obrigação legal (II) |
| **Perfil Profissional (Modo Agrônomo)** | Número CREA/RNP, UF, especialidade (autodeclarados) | Identificação junto aos produtores vinculados | Execução de contrato (V) e Exercício regular de direitos (VI) |
| **Operacionais Rurais (Caderno de Campo)** | Talhões, plantios, colheitas, aplicações, estoque, custos, vendas, fotos | Operação offline-first e sincronização em nuvem | Execução de contrato (V) |
| **Permissões do Dispositivo** | Câmera/galeria (sem áudio, sem `ACCESS_MEDIA_LOCATION`), GPS em uso, biometria local, `DETECT_SCREEN_CAPTURE` | Captura de fotos, QR/código de barras, clima local, desbloqueio local e aviso de segurança contra captura indevida de tela | Execução de contrato (V) / Legítimo interesse (IX) |
| **Aceites e Auditoria** | `user_consents` (versão/timestamp), `account_deletion_tombstones` (hash SHA-256 anonimizado) | Comprovação de ciência legal e atendimento ao Art. 18 VI | Obrigação legal (II) e Legítimo interesse (IX) |

- **O AgroGB não coleta áudio, não acessa o microfone e não utiliza `SYSTEM_ALERT_WINDOW`.**
- **Biometria local:** processada exclusivamente pelo sistema operacional (`Keychain` / `Keystore`); nenhuma digital é enviada aos servidores.

### 3. Maioridade (18+) e Dados de Crianças e Adolescentes (Art. 14 LGPD)
O AgroGB é destinado exclusivamente a **maiores de 18 anos** (produtores rurais, técnicos e engenheiros agrônomos). Não coletamos intencionalmente dados de crianças ou adolescentes. Caso seja identificada conta de menor sem base legal e autorização específica dos responsáveis, os dados serão excluídos mediante solicitação no canal do item 1.

### 4. Operadores, Suboperadores e Transferência Internacional (Art. 33 LGPD / Res. 19/2024)
Não vendemos nem compartilhamos dados pessoais para publicidade. **Há transferência internacional de dados** para os provedores de infraestrutura abaixo, protegida por criptografia em trânsito (`HTTPS/TLS`), controle de acesso restrito e cláusulas contratuais/termos de processamento de dados dos respectivos operadores (Art. 33, II, da LGPD):
- **Supabase Inc.** (autenticação, banco de dados PostgreSQL com RLS e armazenamento privado de mídias) — projetos hospedados na **AWS região `us-east-1` (Leste dos Estados Unidos — Virgínia do Norte)**.
- **Open-Meteo** (previsão meteorológica via coordenadas aproximadas da propriedade, sem envio de nome, CPF ou e-mail do titular).
- **Expo / EAS Updates** (distribuição de atualizações do aplicativo e metadados técnicos mínimos de versão).
- **Google Play Services / Store** (distribuição do app Android).

### 5. Isolamento entre perfis e segurança
- **Sigilo Financeiro:** quando um produtor vincula voluntariamente um agrônomo, o agrônomo visualiza apenas módulos técnicos autorizados, ficando bloqueado por regras de banco de dados (RLS) de acessar lançamentos financeiros e vendas do produtor.
- **Mídias Privadas:** armazenadas em buckets privados com acesso por links temporários assinados.
- **Armazenamento e Sessão:** tokens e sessões protegidos via `expo-secure-store` (cofre criptografado do sistema); tráfego exclusivamente via `HTTPS/TLS`; `allowBackup="false"` no Android; logs de erro com redação automática de e-mail, CPF e tokens; caches temporários com expiração (TTL) e limpeza completa no logout.

### 6. Prazos de retenção por categoria (Art. 15–16 LGPD)

| Categoria | Prazo de Retenção |
| --- | --- |
| Conta e dados operacionais sincronizados | Enquanto a conta estiver ativa; apagados imediatamente após solicitação de exclusão |
| Mídias de monitoramento (Storage) | Enquanto a conta estiver ativa; apagadas na exclusão da conta |
| Caches locais do aparelho | Clima: até 6 h; recomendações: até 24 h; recentes/favoritos: até 7 dias; limpeza total no logout |
| Registros de aceite (`user_consents`) e auditoria | Até 5 anos para cumprimento legal / defesa regular de direitos |
| Tombstone de exclusão (`account_deletion_tombstones`) | Até 5 anos (apenas hash SHA-256 anonimizado — Art. 12 LGPD) |

### 7. Direitos do titular e exclusão de conta (Art. 18 LGPD e Google Play)
A qualquer momento, você pode:
- **Exportar seus dados** em `Configurações > Exportar Relatórios` (com aviso para proteger dados de terceiros presentes nos arquivos exportados);
- **Revogar vínculos com agrônomos** em `Configurações / Meu Consultor`;
- **Excluir permanentemente sua conta** em **`Configurações > Privacidade e Conta > Excluir Minha Conta`** (confirmando a palavra `EXCLUIR`). A exclusão remove imediatamente conta de autenticação, registros sincronizados, mídias em nuvem e limpa os dados locais do aparelho (requer internet para efetivar no servidor).
- Sem o app instalado, solicite pelo e-mail **`bruno.p.santos100@gmail.com`** (prazo legal de resposta: até 15 dias — Art. 19 LGPD).

---

## PARTE 2 — TERMOS DE USO DO AGROGB (`v1.1` — RASCUNHO)

**Última atualização:** 24 de dezembro de 2026  
**Versão do documento:** `v1.1-2026-12-24`  
**Escopo atual:** piloto fechado, sem cobrança, usuários no Brasil.

### 1. Natureza de ferramenta de gestão (Não emissão de Receituário Agronômico)
O **AgroGB** é exclusivamente um **software de organização, gestão rural e caderno de campo digital**. Não prescreve defensivos agrícolas, não substitui assistência técnica presencial e não emite Receituário Agronômico oficial. Indicadores climáticos, **ET0 Estimada** e itens da Biblioteca Técnica têm caráter estritamente informativo.

### 2. Regime de CREA 100% Autodeclarado e Responsabilidade Exclusiva
O cadastro no **Modo Agrônomo** exige CPF válido, registro CREA/RNP em padrão formal, UF do conselho e declaração sob as penas da lei. O AgroGB **não fiscaliza nem certifica** a regularidade junto ao Sistema CONFEA/CREA; todo perfil é exibido como **"CREA Autodeclarado"** com link para consulta pública no CONFEA.

### 3. Uso Offline e Sincronização
O aplicativo permite lançamentos sem internet com sincronização posterior. O usuário é responsável por sincronizar periodicamente antes de formatar, trocar de aparelho ou desinstalar o app.

### 4. Lei Aplicável e Foro
Estes Termos e a Política de Privacidade são regidos pelas leis da República Federativa do Brasil (incluindo a LGPD — Lei nº 13.709/2018 e o Marco Civil da Internet — Lei nº 12.965/2014). Fica eleito o foro da comarca de **Munhoz-MG** (domicílio do controlador) para dirimir eventuais controvérsias, ressalvado o foro de domicílio do consumidor quando aplicável nos termos do Código de Defesa do Consumidor.
