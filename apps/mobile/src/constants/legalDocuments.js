/**
 * AgroGB Mobile — Textos Oficiais Offline/Online de Política de Privacidade e Termos de Uso (v1.1 — RASCUNHO)
 * Cobre LGPD (Lei nº 13.709/2018), Resoluções CD/ANPD nº 2/2022 (ATPP), 15/2024 e 19/2024,
 * Google Play Data Safety e cláusula expressa de CREA 100% Autodeclarado.
 * RASCUNHO provisório para piloto fechado (Brasil, sem cobrança) — validação jurídica final pendente por advogado.
 */

export const LEGAL_DOCUMENTS_VERSION = 'v1.1-2026-12-24';
export const CONFEA_PUBLIC_SEARCH_URL = 'https://consultaprofissional.confea.org.br/';

export const TERMS_OF_USE_TEXT = `TERMOS DE USO DO AGROGB (${LEGAL_DOCUMENTS_VERSION} — RASCUNHO)

1. NATUREZA DE FERRAMENTA DE GESTÃO RURAL
O AgroGB é exclusivamente um software de organização, gestão rural e caderno de campo digital (Offline-First), em piloto fechado gratuito no Brasil. O aplicativo não prescreve defensivos agrícolas, não substitui assistência técnica presencial e NÃO emite Receituário Agronômico oficial. Indicadores climáticos, Biblioteca Técnica e ET0 Estimada possuem caráter estritamente informativo.

2. REGIME DE CREA 100% AUTODECLARADO
O cadastro no Modo Agrônomo exige CPF válido, registro CREA/RNP em formato oficial, UF do conselho e declaração sob as penas da lei. O AgroGB não atua como órgão fiscalizador nem certifica a regularidade junto ao Sistema CONFEA/CREA. Todo perfil cadastrado nessa modalidade é exibido aos produtores como "CREA Autodeclarado", acompanhado de atalho para consulta pública no portal oficial do CONFEA.

3. USO OFFLINE E SINCRONIZAÇÃO
O aplicativo permite lançamentos sem internet com sincronização automática posterior. Mantenha seus dados sincronizados periodicamente antes de trocar de aparelho ou desinstalar o aplicativo.

4. LEI APLICÁVEL E FORO
Regido pelas leis brasileiras (LGPD nº 13.709/2018 e Marco Civil da Internet nº 12.965/2014). Foro eleito: comarca de Munhoz-MG (domicílio do controlador), ressalvado o foro do consumidor quando aplicável.`;

export const PRIVACY_POLICY_TEXT = `POLÍTICA DE PRIVACIDADE DO AGROGB (${LEGAL_DOCUMENTS_VERSION} — RASCUNHO)

1. CONTROLADOR, ENCARREGADO E MAIORIDADE (18+)
Controlador: Bruno Pedro Santos (pessoa física, sem CNPJ neste piloto fechado gratuito no Brasil). Em conformidade com a LGPD (Lei nº 13.709/2018) e Res. CD/ANPD nº 2/2022 (ATPP), o canal do Encarregado/Titular é bruno.p.santos100@gmail.com (sem publicação de CPF ou endereço residencial). O aplicativo destina-se exclusivamente a maiores de 18 anos.

2. DADOS, BASES LEGAIS (ART. 7º) E PERMISSÕES
• Conta, identificação, perfil CREA autodeclarado e caderno de campo: Execução de contrato (Art. 7º, V) e Obrigação legal (II).
• Câmera e Arquivos: apenas para fotos de monitoramento, QR/códigos e relatórios. O AgroGB NÃO coleta áudio nem acessa o microfone, não usa SYSTEM_ALERT_WINDOW e não habilita ACCESS_MEDIA_LOCATION.
• Localização (em uso): previsão climática local (Open-Meteo, sem envio de nome, CPF ou e-mail).
• Biometria: processada apenas localmente pelo sistema operacional.
• DETECT_SCREEN_CAPTURE: detecção de captura de tela para proteção de dados exibidos.

3. OPERADORES, TRANSFERÊNCIA INTERNACIONAL (ART. 33) E SEGURANÇA
Não vendemos dados para publicidade. Há transferência internacional protegida por HTTPS/TLS e garantias contratuais (Art. 33, II, LGPD): Supabase (AWS região us-east-1, Estados Unidos — banco com RLS e Storage privado), Open-Meteo (clima), Expo/EAS Updates (atualizações) e Google Play. Tokens/sessões ficam protegidos em SecureStore, com allowBackup desativado, redação de PII em logs, caches com TTL (6h clima, 24h recomendações, 7d recentes) e limpeza total no logout.

4. RETENÇÃO, DIREITOS DO TITULAR E EXCLUSÃO (ART. 15–19)
Dados ativos permanecem enquanto a conta existir; registros de aceite e tombstone anonimizado (SHA-256) até 5 anos para obrigação legal. Você pode exportar relatórios ou EXCLUIR PERMANENTEMENTE SUA CONTA em Configurações > Privacidade e Conta > Excluir Minha Conta (confirmando EXCLUIR). Sem o app, escreva para bruno.p.santos100@gmail.com (prazo legal: até 15 dias).`;
