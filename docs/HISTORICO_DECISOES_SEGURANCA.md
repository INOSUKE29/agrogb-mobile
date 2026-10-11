# HISTÓRICO DE DECISÕES DE SEGURANÇA E ARQUITETURA

Este documento preserva o histórico de vulnerabilidades encontradas em versões antigas (Sprint Zero / Bloco 1) e como elas foram resolvidas, servindo como registro de decisões arquiteturais.

## SPRINT ZERO - BLOCO 1 (IDENTIDADE E ACESSO)

Durante a auditoria inicial, o aplicativo possuía as seguintes falhas críticas, que foram **corrigidas e mitigadas**:

1. **[RESOLVIDO] Senhas em Texto Puro e Bcrypt Local:** O banco SQLite local e o SecureStore armazenavam a senha real em texto puro ou hash bcrypt para login offline. 
   * **Solução:** O login offline por senha foi removido. A autoridade passou a ser o Token JWT emitido pela nuvem (Supabase), que possui mecanismos seguros de refresh offline e verificação criptográfica, sem armazenar senhas no dispositivo.

2. **[RESOLVIDO] Backdoor ADM (7 toques):** Havia um código hardcoded ("PIN Supremo": 29346702) acionado por 7 cliques no logo que gerava bypass total do banco, elevando o privilégio local para ADM (Sessão Suprema).
   * **Solução:** O backdoor e a capacidade da interface de autoconceder privilégios (Roles no SQLite) foram removidos. Apenas o Supabase via JWT Claims pode definir papéis de acesso.

3. **[RESOLVIDO] Biometria Baseada em UUID/SQLite:** A biometria consultava o SQLite local (`WHERE uuid = ?`) para recuperar a "role" e forjar uma sessão válida.
   * **Solução:** A biometria agora desbloqueia de forma segura o JWT criptografado e validado no SecureStore, garantindo que o token não foi adulterado.

4. **[RESOLVIDO] Autoridade Baseada no SQLite (Role local):** O SQLite local atuava como juiz de permissões (`userRow.role`).
   * **Solução:** O SQLite agora é tratado como cache. Toda validação de privilégios obedece às _claims_ embutidas no JWT autenticado remotamente.

5. **[RESOLVIDO] Inconsistência do Dispatcher (ADM caindo no Dashboard Cliente):** A Home não isolava o perfil ADM; apenas jogava tudo que não fosse 'AGRONOMO' para a Home do Produtor.
   * **Solução:** O Roteador de perfis (`App.js`) foi reescrito para analisar os tokens (JWT claims) e direcionar perfeitamente para as Homes especializadas.
