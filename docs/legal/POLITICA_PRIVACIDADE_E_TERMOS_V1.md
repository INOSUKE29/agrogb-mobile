# Documentos Legais — AgroGB (Política de Privacidade & Termos de Uso v1.0)

> **Nota de governança (`lgpd-skills` / ANPD Res. 2/2022 — ATPP):** minuta técnica estruturada sob a Lei nº 13.709/2018 (LGPD), Resolução CD/ANPD nº 2/2022 (Agentes de Tratamento de Pequeno Porte) e requisitos de *Segurança dos Dados (Data Safety)* e *Exclusão de Conta* da Google Play Store. Deve receber validação jurídica final antes de abertura de cobrança comercial.

---

## PARTE 1 — POLÍTICA DE PRIVACIDADE DO AGROGB (`v1.0`)

**Última atualização:** 20 de dezembro de 2026  
**Versão do documento:** `v1.0-2026-12-20`

### 1. Quem somos e enquadramento LGPD
O **AgroGB** é uma plataforma digital de gestão rural e caderno de campo (*Offline-First*) voltada a produtores rurais e engenheiros agrônomos. Para fins da Lei nº 13.709/2018 (LGPD) e da Resolução CD/ANPD nº 2/2022 (Agentes de Tratamento de Pequeno Porte — ATPP), o AgroGB atua como **Controlador** dos dados cadastrais de conta e como **Operador** dos registros operacionais de fazenda inseridos pelos usuários.

### 2. Quais dados coletamos e para qual finalidade
1. **Dados de Conta e Identificação:** nome completo, e-mail, telefone/WhatsApp, CPF ou CNPJ e endereço/município/UF — utilizados exclusivamente para autenticação, segurança da conta, isolamento de dados por titular e contextualização climática/regional.
2. **Dados Profissionais Autodeclarados (Modo Agrônomo):** número de registro CREA, UF do conselho e especialidade — coletados mediante autodeclaração expressa do profissional para identificação junto aos produtores que optarem por vincular seu atendimento.
3. **Dados Operacionais Rurais (Caderno de Campo):** talhões, plantios, colheitas, aplicações, estoque, custos, vendas e fotos de monitoramento de cultivo — armazenados localmente no aparelho (`SQLite`) para uso sem internet e sincronizados de forma criptografada com o servidor em nuvem (`Supabase`) quando há conexão.
4. **Permissões do Dispositivo:**
   - **Câmera e Galeria:** utilizadas somente quando o usuário aciona a captura de fotos de monitoramento, leitura de código de barras/QR Code ou exportação de relatórios. **O AgroGB não coleta áudio nem acessa o microfone.**
   - **Localização (GPS em uso):** utilizada para carregar a previsão meteorológica da propriedade na Central Climática (via API Open-Meteo, sem envio de identificação pessoal do usuário ao provedor climático).
   - **Biometria local:** processada exclusivamente pelo sistema operacional do aparelho (`Keychain` / `Keystore`) para desbloqueio local; nenhuma digital ou dado biométrico é transmitido aos servidores do AgroGB.

### 3. Compartilhamento e isolamento entre perfis
- **Não vendemos nem compartilhamos dados pessoais para fins publicitários.**
- **Sigilo Financeiro:** quando um produtor vincula voluntariamente um agrônomo à sua conta por código de convite, o agrônomo visualiza apenas os módulos técnicos/agronômicos de campo, ficando **bloqueado por regras de banco de dados (RLS)** de acessar lançamentos financeiros, vendas e contas do produtor.
- **Mídias Privadas:** fotos de monitoramento de campo ficam armazenadas em repositório privado, acessíveis apenas por links temporários assinados para o titular e, quando houver vínculo ativo, para seu agrônomo vinculado.

### 4. Armazenamento, segurança e retenção
Os tokens de sessão ficam protegidos em cofre criptografado do sistema (`SecureStore`), o tráfego ocorre exclusivamente sob `HTTPS/TLS` e o banco de dados aplica isolamento por linha (*Row Level Security*). Os dados são mantidos enquanto a conta estiver ativa ou pelo prazo necessário ao cumprimento de obrigações legais (Art. 16 da LGPD).

### 5. Direitos do titular e exclusão imediata de conta (Art. 18 da LGPD e Google Play)
A qualquer momento, você pode:
- **Exportar seus dados operacionais** diretamente em `Configurações > Exportar Dados`;
- **Revogar vínculos com agrônomos** em `Configurações / Meu Consultor`;
- **Excluir permanentemente sua conta e todos os seus dados** diretamente dentro do aplicativo em **`Configurações > Privacidade e Conta > Excluir Minha Conta`** (confirmando a palavra `EXCLUIR`). A exclusão apaga imediatamente sua conta de autenticação, registros sincronizados e mídias em nuvem, limpando também o banco local do aparelho.
- Caso não tenha mais o aplicativo instalado, você também pode solicitar a exclusão ou exercer qualquer direito do Art. 18 da LGPD pelo canal de atendimento ao titular informado na ficha oficial do aplicativo na Google Play Store.

---

## PARTE 2 — TERMOS DE USO DO AGROGB (`v1.0`)

**Última atualização:** 20 de dezembro de 2026  
**Versão do documento:** `v1.0-2026-12-20`

### 1. Natureza de ferramenta de gestão (Não emissão de Receituário Agronômico)
O **AgroGB** é exclusivamente um **software de organização, gestão rural e caderno de campo digital**.
- O AgroGB **não prescreve defensivos agrícolas**, **não substitui assistência técnica presencial** e **não emite Receituário Agronômico oficial** (que exige emissão própria pelo profissional habilitado nos sistemas legais competentes, com assinatura e ART conforme legislação federal e estadual vigente).
- Dados da Biblioteca Técnica e indicadores climáticos (incluindo janelas operacionais e **ET0 Estimada** por aproximação empírica) possuem caráter estritamente informativo e de apoio operacional.

### 2. Regime de CREA 100% Autodeclarado e Responsabilidade Exclusiva
1. O cadastro no **Modo Agrônomo** exige o preenchimento de CPF válido, número de registro CREA/RNP dentro do padrão formal, UF do conselho e aceite expresso da declaração sob as penas da lei.
2. **O AgroGB não atua como órgão fiscalizador nem certifica a regularidade cadastral junto ao Sistema CONFEA/CREA.** Todo perfil cadastrado nessa modalidade é exibido aos produtores de forma transparente como **"CREA Autodeclarado pelo profissional"**, acompanhado de atalho para consulta pública direta no portal oficial do CONFEA.
3. O usuário que se declara Engenheiro Agrônomo responde **integral, civil, administrativa e criminalmente** pela veracidade, titularidade e regularidade ativa de seu registro profissional, bem como por toda orientação técnica registrada na plataforma.
4. É dever do produtor rural conferir a identidade e a regularidade do profissional no portal público do CONFEA/CREA antes de contratar assistência técnica ou executar manejos.

### 3. Uso Offline e Sincronização
O aplicativo permite lançamentos sem internet com sincronização automática posterior. O usuário é responsável por manter cópias/sincronizações periódicas antes de formatar, trocar de aparelho ou desinstalar o aplicativo.
