# Resolução: Acesso Web da Inteligência Artificial

Bom dia, Chefe! ☕🚜

Ontem à noite o nosso assistente cibernético não conseguiu acessar a página do GitHub porque o navegador do seu computador barrou a entrada dele por questões de segurança. 

Para que eu (ou o comando `/browser`) consiga "enxergar" as páginas web no seu computador, o Google Chrome precisa estar com a **porta de depuração remota aberta**.

### Como resolver isso em 1 minuto:

1. Feche **totalmente** todas as janelas do Google Chrome que estiverem abertas.
2. Abra o seu **PowerShell** (ou pressione a tecla Windows + R para abrir o "Executar").
3. Cole o seguinte comando mágico e aperte Enter:
   ```bash
   & "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222
   ```
   *(Nota: Se o seu Chrome estiver instalado em outro caminho, ajuste conforme necessário).*

4. O Chrome vai abrir normalmente. A partir desse momento, a "porta" está aberta. Sempre que você me pedir para ler um site ou usar o comando `/browser`, eu vou conseguir entrar por essa porta e fazer o serviço na hora!

Pode deixar esse guia salvo aí para quando precisar que eu navegue na web pra você. Bom trabalho hoje e me avisa como ficou o app no celular!
