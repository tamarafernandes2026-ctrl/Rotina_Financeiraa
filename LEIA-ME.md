# Minha Vida Financeira

## No computador (mais rápido)
1. Abra `MinhaVidaFinanceira.html` no Chrome ou no Edge (duplo clique).
2. Crie uma senha ou toque em **Usar sem senha**.
3. Mantenha o arquivo sempre no mesmo lugar: o navegador guarda os dados ligados a ele.

## No celular Android (instalar como app)
O Android só instala um app web aberto por um endereço **https**.
1. Descompacte `MinhaVida-celular.zip`.
2. Envie o conteúdo para uma hospedagem de arquivos estáticos (GitHub Pages, Netlify, Cloudflare Pages).
   Vai para a hospedagem apenas o código do app. Seus dados financeiros ficam no aparelho.
3. Abra o endereço no Chrome do celular e toque em ⋮ → "Instalar app" (ou "Adicionar à tela inicial").
Depois do primeiro acesso, funciona sem internet.

## Celular e computador
Não há sincronização. Cada aparelho (e cada forma de abrir) guarda os próprios dados.
Para levar os dados: Configurações → Fazer backup, e Restaurar no outro. A restauração substitui os dados.

## Menu (versão enxuta)
Só três abas: **Família**, **Taxas** e **Meu Financeiro**. Importar extrato/fatura está no botão da tela Família. O ícone ⚙️ no alto abre backup, senha do app e demonstração.

## Meu Financeiro e Taxas (área privada da Tamara)
- Taxas e Meu Financeiro ficam atrás da **senha própria da Tamara**; as demais telas abrem sem ela. A senha é criada por ela no primeiro acesso, pode ser trocada em Meu Financeiro → Segurança e é pedida de novo ao sair da área, após 2 min parada ou com o app em segundo plano por 1 min.
- **Recuperação:** no cadastro aparece um código de recuperação (uma vez só). Com ele ela define nova senha ("Esqueci a senha") e recebe outro código. Sem a senha e sem o código, ninguém abre os dados.
- **Segurança real:** os dados dela são cifrados (AES-256-GCM) com chave própria protegida pela senha; não são apenas escondidos. Ficam fora do backup geral; use Segurança → Baixar backup (arquivo cifrado).
- **Conta:** salário + taxas + rendas − descontos − despesas fixas − gastos pessoais − cartão do pai = saldo disponível. Despesas fixas iniciais já cadastradas (total R$ 564,80), repetem todo mês, com status Pendente, Paga e Atrasada.
- **Cartão do pai:** vem do cadastro da Tamara em Família; nada é digitado de novo. Uma cobrança fixa que já está no cartão (ex.: Pet Love) é contada uma vez só.
- **Taxas:** calendário; um toque marca o dia (R$ 150,00), outro toque desmarca. Mostra total do mês e do ano.
- **Limite desta versão:** o app roda só no aparelho, sem servidor. Por isso não há logins separados de familiares nem permissões em servidor: a proteção é a criptografia no próprio aparelho. Cada aparelho guarda seus próprios dados.

## Sincronização entre celulares (opcional)
Para a família ver as mesmas compras em vários aparelhos, siga o `ROTEIRO-SINCRONIZACAO.md` (usa o `supabase.sql`). Em Compras não identificadas, o botão "Essa compra é minha" coloca a compra direto no nome da pessoa. As alterações ficam no histórico (Família → Ajustes). Meu Financeiro da Tamara nunca sincroniza.

## Primeiros passos
1. Extratos → Importar. Prefira OFX; depois CSV ou Excel; PDF por último.
2. Confira a prévia. Se o arquivo não informar o saldo, use Bancos → Corrigir saldo.
3. Configurações → informe seu nome como aparece no banco (ajuda a achar transferências entre suas contas).
4. Orçamento → Contas e recorrências: cadastre salário e contas fixas.
5. Taxas → Diária padrão.
6. Faça um backup.

## Controle familiar (menu Família)
Para quem paga o cartão e acompanha os gastos da família.
- **Pessoas:** Tatiane (Apple), Tamara (Pet Love), Damaris (Total Pass), Marilza e Levico já vêm cadastradas. Em Família → Ajustes você muda nomes, limites e contas fixas, e adiciona novas pessoas.
- **Responsável pela compra:** na prévia da importação cada compra tem um seletor de responsável. “Não identificado” é aceito; resolva depois em Família → Não identificadas (uma escolha vale para todas as compras do mesmo estabelecimento). Ao editar uma compra, o campo Observação aceita o nome de um familiar (“compra da Marilza”) e a compra é atribuída a ele. Toda troca de responsável fica no histórico da compra.
- **Contas fixas:** as palavras cadastradas (ex.: “apple, icloud”) vinculam a compra à pessoa automaticamente, todo mês, sem você atribuir.
- **Limite:** R$ 800,00 por pessoa por mês (editável por pessoa). Alertas: 🟡 a partir de 70%, 🟠 a partir de 90%, 🔴 acima de 100%. O app mostra gasto, restante e excedente.
- **Água e luz:** aba própria. Informe mês, vencimento, valor total e situação; o app divide entre os participantes (padrão: 4 pessoas, 25% cada) e soma a parcela no registro de cada um. Participantes e proporções são editáveis. O pagamento da conta no extrato do banco não vira outra despesa.
- **Sem duplicidade:** pagamento de fatura e transferências entre contas não entram como gasto das pessoas; reimportar o mesmo arquivo não duplica compras.
- **Categorias da família:** Mercado, Farmácia, Loja online, Alimentação, Vestuário, Pet shop, Assinaturas, Transporte, Saúde, Educação, Contas fixas e Outros. Você cria subcategorias, palavras-chave e novas categorias em Ajustes.
- Quem divide água e luz: por padrão as quatro primeiras pessoas (Tatiane, Tamara, Damaris, Marilza). Troque em Água e luz → Participantes.

## Segurança
- Dados cifrados com AES-256-GCM; chave protegida pelo PIN/senha (PBKDF2, 600 mil iterações).
- A política de segurança da página impede conexões a outros servidores.
- A senha é opcional. Sem ela, quem tiver acesso ao aparelho vê os dados (a chave fica guardada nele).
- Para retirar ou ativar: Configurações → Segurança.
- Esqueceu a senha: só um backup recupera os dados.
- Um PIN curto só de números é mais fácil de quebrar se alguém copiar os dados. Prefira uma senha.
- Backups são protegidos por senha. Os relatórios exportados (PDF, Excel, CSV) NÃO são.
- Limpar os dados do navegador apaga tudo.

## Limitações
- Testado com extratos de exemplo criados para o teste, não com arquivos reais de bancos. Confira a prévia.
- PDF escaneado ou foto não é lido (não há OCR).
- Biometria depende de suporte do aparelho e navegador (WebAuthn PRF) e de endereço https.
- Notificações aparecem quando o app é aberto. Para alarme com o app fechado: Calendário → Lembretes → exportar para a agenda.
- O assistente funciona por regras no próprio aparelho: responde os temas sugeridos, não conversa livremente.
- Categorias, conciliações, previsões e alertas são sugestões e estimativas.

## Código-fonte
`codigo-fonte.zip`: `src/` (lógica e telas), `test/`, `build.mjs`.
Para gerar de novo: instalar esbuild, sharp, jszip, pdfjs-dist e pdf-lib e rodar `NM=./node_modules node build.mjs`.
