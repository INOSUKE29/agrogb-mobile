# Configuração da Fábrica de APK (Mobile App)

Mudamos nosso foco para o **Aplicativo Mobile**. O primeiro problema detectado foi a dificuldade de acessar o aplicativo remotamente via Expo Local.

## O que foi construído e resolvido:

1. **Migração para Gradle (GitHub Actions):**
   - O arquivo de pipeline `android-build.yml` foi ativado para gerar os builds sem consumir a cota de servidores da Expo.
   - Forçamos a geração do `app-release.apk` diretamente nas máquinas do GitHub, transformando o Github na nossa "Fábrica de Aplicativos".

2. **Blindagem do APK de Release (Proguard Rules):**
   - Na versão de Release do Android, o compilador tenta otimizar o tamanho do aplicativo deletando códigos ("Dead Code Elimination"). Isso costuma quebrar o React Native.
   - Adicionamos regras estritas no arquivo `android/app/proguard-rules.pro` para proteger bibliotecas vitais de interface e animação (como `react-native-reanimated`, `react-native-gesture-handler` e `react-native-vector-icons`).

## Como acessar sua Build (APK)
1. Acesse o seu repositório do aplicativo pelo celular ou computador.
2. Na tela inicial do repositório, olhe na lateral direita em **Releases** (ou na aba Actions).
3. Procure por uma versão verde chamada **"📱 AgroGB Mobile - APK de Teste (Offline)"**.
4. Faça o download do arquivo `app-release.apk` anexado a essa release e instale-o no celular.

> [!IMPORTANT]
> Sempre que fizermos melhorias no visual ou funções daqui em diante, bastará um comando de push para o GitHub gerar automaticamente um novo APK pronto para uso.
