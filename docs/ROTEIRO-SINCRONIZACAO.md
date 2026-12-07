# Sincronização da família (Supabase, plano gratuito)

Faça uma vez, em cerca de 10 minutos, de preferência pelo computador.

1. Entre em **supabase.com**, crie a conta e clique em **New project**. Escolha um nome, uma senha do banco (guarde) e a região **South America (São Paulo)**.
2. No menu da esquerda abra **SQL Editor** → **New query**. Cole todo o conteúdo do arquivo `supabase.sql` e clique em **Run**. Deve aparecer "Success".
3. Abra **Authentication → Sign In / Providers** e desligue **Allow new users to sign up** (ninguém de fora cria conta). Em **Email**, desligue **Confirm email**.
4. Em **Authentication → Users → Add user → Create new user**: e-mail qualquer seu (ex.: familia@seudominio.com) e a **senha da família** (a que todos vão digitar). Marque **Auto Confirm User**.
5. Abra **Project Settings → API**. Copie a **Project URL** e a chave **anon / public**. Nunca use a chave `service_role`.
6. Publique a nova versão do app (os 7 arquivos do MinhaVida-celular.zip no Netlify ou GitHub).
7. No app, toque no ícone ☁️ no alto → **Sou eu quem configurou o servidor**: cole URL, chave anon, e-mail, senha da família e escolha quem você é → **Conectar**. O app envia os dados deste aparelho.
8. Toque em ☁️ → **Código de conexão** e mande o código para a família pelo WhatsApp. Cada pessoa instala o app, toca em ☁️, cola o código, digita a senha da família e escolhe o próprio nome.

## Como funciona
- Quem tem o código e a senha da família vê tudo da Família. Só a área Meu Financeiro da Tamara continua privada, com senha própria, só no aparelho dela.
- Em **Compras não identificadas**, "Essa compra é minha" coloca a compra direto no nome da pessoa e ela some da lista dos outros assim que sincroniza (alguns segundos).
- Se duas pessoas pegarem a mesma compra ao mesmo tempo, vale quem gravou primeiro. O outro recebe um aviso.
- Todas as trocas de responsável ficam em Família → Ajustes → Histórico de alterações, com quem fez, quando e de quem para quem.
- Sem internet o app funciona e sincroniza quando voltar a conexão.
- O banco guarda as compras em texto no servidor Supabase, protegido pelo login da família. Se a senha da família vazar, troque-a em Authentication → Users.
- O arquivo único offline (MinhaVidaFinanceira.html) e a prévia não sincronizam: só a versão publicada (https).
