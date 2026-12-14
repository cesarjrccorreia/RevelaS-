# RevelaSó

Uma aplicação simples de amigo secreto com Node.js e PostgreSQL. Cadastre as pessoas, informe os detalhes da troca e compartilhe um link individual com cada participante.

## Requisitos

- Node.js 20 ou superior e npm
- PostgreSQL acessível e um banco de dados vazio, por exemplo `revelaso`

## Executar localmente

1. Crie o banco no PostgreSQL, por exemplo com `createdb revelaso` ou com `CREATE DATABASE revelaso;` em um cliente SQL.
2. Copie `.env.example` para `.env` e ajuste `DATABASE_URL` com usuário, senha, endereço e nome do banco. Altere `PORT` se desejar.
3. Execute `npm install` e depois `npm start`.
4. Acesse `http://localhost:3000`. As tabelas são criadas automaticamente na primeira inicialização; o usuário do banco precisa ter permissão para criá-las.

Para desenvolvimento, `npm run dev` reinicia o servidor quando os arquivos Node.js mudam.

## Como funciona

1. Crie o sorteio e **copie o link do organizador**. Ele permite gerenciar a lista e compartilhar os resultados. Guarde-o com cuidado: não há recuperação de link.
2. Cadastre pelo menos três pessoas, com nome e e-mail ou número de WhatsApp com DDD. A sugestão de presente é opcional.
3. Opcionalmente informe valor sugerido e data da revelação. A data é apenas informativa e não impede a consulta ao resultado.
4. Realize o sorteio. Depois disso, a lista e as configurações não podem ser alteradas.
5. Copie e envie separadamente o link de cada pessoa. Para contatos telefônicos, a opção de WhatsApp abre uma mensagem pronta; confirme o envio no próprio WhatsApp. Números sem código de país e com 10 ou 11 dígitos recebem o código brasileiro 55; para outros países, inclua `+` e o código do país. Não há envio automático nem envio de e-mail pela aplicação.

Cada link individual mostra apenas o nome sorteado, sua sugestão de presente e os detalhes da troca. Qualquer pessoa com um link pode acessá-lo; trate os links como senhas e não publique o link do organizador. Não há contas, expiração ou revogação de links. Para compartilhar fora da sua máquina é necessário hospedar a aplicação e o PostgreSQL em um endereço acessível, com HTTPS e controle adequado de acesso e backups.
