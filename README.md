# RevelaSó

Uma aplicação simples de amigo secreto com Node.js e PostgreSQL. Cadastre as pessoas, informe os detalhes da troca e compartilhe um link individual com cada participante.

## Requisitos

- Node.js 20 ou superior e npm
- PostgreSQL acessível e um banco de dados vazio, por exemplo `revelaso`

## Executar localmente

1. Crie o banco no PostgreSQL, por exemplo com `createdb revelaso` ou com `CREATE DATABASE revelaso;` em um cliente SQL.
2. Copie `.env.example` para `.env` e ajuste `DATABASE_URL` com usuário, senha, endereço e nome do banco. Altere `PORT` se desejar.
3. Execute `npm install` e depois `npm start`.
4. Acesse `http://localhost:3000`. As tabelas e atualizações do esquema são aplicadas automaticamente na inicialização; o usuário do banco precisa ter permissão para criar e alterar tabelas e índices.

Para desenvolvimento, `npm run dev` reinicia o servidor quando os arquivos Node.js mudam.

Para executar o teste de integração, defina `TEST_DATABASE_URL` com a conexão PostgreSQL e execute `node --test`. O teste cria e remove um esquema isolado nesse banco.

## Executar com Docker Compose

É necessário ter Docker com o plugin Compose, um PostgreSQL acessível e um banco vazio. O Compose inicia apenas a aplicação e usa a rede externa `astlan_network`; crie-a com `docker network create astlan_network` se ela ainda não existir.

1. Copie `.env.example` para `.env` e configure `DATABASE_URL`. Se o PostgreSQL estiver em outro container conectado à `astlan_network`, use o nome do serviço ou container como host e a porta interna do PostgreSQL, em vez de `localhost`. O usuário deve ter permissão para criar e alterar tabelas e índices.
2. Ajuste `PORT` no `.env` se desejar alterar a porta publicada no host (padrão: `3000`).
3. Execute `docker compose up -d --build` e acesse `http://localhost:3000`, ou a porta escolhida. A porta é publicada apenas em `127.0.0.1`, como no modelo de referência.
4. Para acompanhar a inicialização, use `docker compose logs -f app`; para parar a aplicação, execute `docker compose down`.

Dentro do container, `localhost` aponta para a própria aplicação, não para o host ou outro container. Se o PostgreSQL estiver fora do Docker, configure um endereço acessível a partir da rede Docker. A rede externa e o banco não são removidos pelo `docker compose down`.

## Como funciona

1. Informe nome, e-mail e telefone com DDD e aceite o tratamento desses dados para criar e administrar o sorteio. A data do aceite é registrada para novos cadastros; registros anteriores não recebem aceite retroativo. **Copie o link do organizador** antes de avançar. Esses dados são armazenados com o evento e não são exibidos aos convidados. A validação verifica o formato, mas não confirma a titularidade do e-mail ou telefone. O link permite gerenciar a lista e compartilhar os resultados; guarde-o com cuidado, pois não há recuperação.
2. Escreva e salve, se desejar, uma descrição do evento, o valor sugerido e a data da revelação. A descrição aparece no convite; a data é apenas informativa e não impede a consulta ao resultado.
3. Compartilhe o **link de convite** para que as pessoas se cadastrem, ou adicione-as diretamente. São necessárias pelo menos três pessoas, com nome e e-mail ou número de WhatsApp com DDD. A sugestão de presente é opcional.
4. Ao se cadastrar pelo convite, cada pessoa recebe um link individual e deve guardá-lo. Após guardar o link, é possível cadastrar outra pessoa pelo mesmo convite. Esse link mostra que o sorteio está pendente até sua realização.
5. Realize o sorteio. Depois disso, as inscrições são encerradas e a lista e as configurações não podem ser alteradas.
6. Quem já guardou seu link pode consultá-lo novamente para descobrir o resultado. O organizador também pode copiar e enviar separadamente o link de cada pessoa. Para contatos telefônicos, a opção de WhatsApp abre uma mensagem pronta; confirme o envio no próprio WhatsApp. Números sem código de país e com 10 ou 11 dígitos recebem o código brasileiro 55; para outros países, inclua `+` e o código do país. Não há envio automático nem envio de e-mail pela aplicação.

Cada link individual mostra apenas o nome sorteado, sua sugestão de presente e os detalhes da troca. Qualquer pessoa com o link de convite pode se cadastrar antes do sorteio; qualquer pessoa com um link individual pode ver o respectivo resultado. Trate os links individuais e o do organizador como senhas e não os publique. Não há contas, expiração ou revogação de links. Para compartilhar fora da sua máquina é necessário hospedar a aplicação e o PostgreSQL em um endereço acessível, com HTTPS e controle adequado de acesso e backups.
