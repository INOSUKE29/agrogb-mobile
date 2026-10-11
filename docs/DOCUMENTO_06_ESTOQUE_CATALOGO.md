# DOCUMENTO 06 – ESTOQUE, CATÁLOGO GERAL, PRODUTOS E BIBLIOTECA GLOBAL

## 1. OBJETIVO E FILOSOFIA
Este módulo gerencia todos os insumos (Fertilizantes, Defensivos, Biológicos, Sementes, etc.).
**Filosofia:** O produto deve ser cadastrado apenas uma vez. Após criado, ele abastece Estoque, Programas, Recomendações e Compras sem duplicação de cadastros.

---

## 2. A TRÍADE DE PRODUTOS
1.  **Estoque (Físico):** Controle de saldos, entradas, saídas (automáticas via Manejo), transferências e alertas de validade/baixo saldo.
2.  **Catálogo Geral (Local):** A base de produtos ativos da propriedade.
3.  **Biblioteca Global (Compartilhada):** O cérebro da plataforma onde produtos aprovados pelo ADM ficam disponíveis para todos os usuários do AgroGB.

---

## 3. ESTRUTURA DO CADASTRO DE PRODUTO
*   **Identificação:** Nome Comercial, Fabricante, Categoria (Ex: Fertilizante Foliar) e Subcategoria.
*   **Composição Química:** Estruturada (N=0%, P=0%, Zn=40%) ou Princípios Ativos (Ex: Azoxistrobina).
*   **Doses e Aplicação:** Foliar, Solo, Semente. Dose Mín/Máx/Recomendada.
*   **Anexos Visuais e Legais:** Upload de Bula (PDF), Ficha Técnica e Imagens do Rótulo/Embalagem.

---

## 4. FLUXO DA BIBLIOTECA GLOBAL E AUTOMAÇÃO
**Regra de Ouro:** Ninguém deve recriar um produto que já existe.
*   **Fluxo de Criação:** Consultar Biblioteca Global > Se não existir, Consultar Catálogo Local > Somente então, criar novo.
*   **Sustentação Operacional:** Quando o operador executa a F1 no Manejo da Lavoura, o sistema automaticamente debita as quantidades do Estoque com base na tabela de formulação do Catálogo. O alerta de "Estoque Baixo" dispara a sugestão de Compras.
