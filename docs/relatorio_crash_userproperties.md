# Investigação: Erro "Cannot set UserProperties"

Olá Ian,

Li atentamente o seu relatório técnico sobre o erro de build:
> `Exception: Cannot set UserProperties. Token hasn't been set yet.`

Embora esse erro não conste nos arquivos JavaScript locais (`src/`), ele tem uma assinatura muito clássica no ecossistema mobile nativo.

## Diagnóstico Principal

A mensagem **"Cannot set UserProperties. Token hasn't been set yet."** é gerada internamente pela SDK do **Firebase Analytics** na plataforma Android. 

Mas como o Firebase Analytics pode estar sendo chamado se ele não está no `package.json`?

1. **Dependência Transitiva via Notifications:** 
   O projeto utiliza o pacote `expo-notifications`. Em builds do EAS, o `expo-notifications` integra nativamente o Firebase Cloud Messaging (FCM) para push notifications. Em algumas versões, o FCM pode invocar a inicialização paralela do Firebase Analytics. Se o aplicativo tenta disparar um evento na inicialização ou se a própria SDK tenta registrar dados do dispositivo (UserProperties) sem um arquivo `google-services.json` configurado, essa exceção nativa é lançada.
   
2. **Impacto pós-login:**
   Como a exceção só ocorre após o login, é muito provável que, no fluxo de sucesso do login, o app tente inicializar ou registrar o dispositivo no serviço de push notifications (em `HomeScreen.js` ou em `App.js` com o `AutoSyncService`), ativando a SDK nativa e causando o crash imediato do `ErrorBoundary`.

## Plano de Ação Recomendado (Ian)

Para resolver esse problema no EAS Build, siga estes passos:

1. **Adicionar o Google Services:** 
   Caso você pretenda usar o Expo Notifications, você precisará gerar um arquivo `google-services.json` no Console do Firebase e referenciá-lo no `app.json`:
   ```json
   "android": {
     "googleServicesFile": "./google-services.json",
     // ...
   }
   ```

2. **Isolamento de Erro:**
   Se você não usa o `expo-notifications` ativamente neste momento, ou quer apenas confirmar se ele é o culpado, comente temporariamente as chamadas ao `NotificationService.js` (como o `requestPermissionsAsync()` ou chamadas de push na entrada do Dashboard) e gere uma build rápida de preview para atestar se o crash desaparece.

### Atualização das Tarefas Anteriores
Aproveito para informar que **já apliquei a correção dos imports esquecidos** apontados na auditoria técnica (o import do `useTheme` no `LoginScreen.js` e do `Platform` no `OnboardingTour.js`), eliminando o risco de `ReferenceError` na V2.

Estou à disposição para ajudá-lo a configurar os tokens do EAS ou a isolar o sistema de notificações!
