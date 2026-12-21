<img src="assets/icon.svg" width="64" height="64" alt="">

# Impacto Modas — site

Site estático de apresentação da loja. Sem build, sem dependências.

## Estrutura

| Arquivo | Papel |
|---|---|
| `index.html` | marcação, estilos e textos visíveis (em português) |
| `js/data.js` | dados da loja — **é o único arquivo a editar** quando mudar endereço, telefone, horário ou fotos da galeria |
| `js/app.js` | funções puras (link do Maps, link do WhatsApp, estado aberto/fechado, tabela) + render |
| `js/app.test.js` | testes das funções puras (`node --test js/app.test.js`) |

Convenção: **interface em português, código em inglês** (`whatsappLink`, `openState`, `buildHoursTable`).

## Galeria

As fotos ficam em `assets/galeria/` e são listadas em `GALLERY` (`js/data.js`),
cada uma com `src` e `alt` em português. Sem fotos na lista, a grelha fica vazia.

## Atualizar os dados pelo GitHub

Membros da organização podem mudar telefone, Instagram, endereço e horários
sem clonar o repositório:

1. Abra **Issues → New issue** e escolha **Atualizar dados da loja**.
2. Preencha só o que mudou (o que ficar em branco continua igual) e envie.
3. O robô confere os dados, roda os testes, grava `js/data.js`, comenta no issue
   o que mudou e fecha o issue. O site no ar mostra os dados novos em seguida.

Se algum campo estiver inválido, o robô explica no próprio issue e não altera
nada; basta editar o issue para corrigir. Fotos da galeria ainda entram por
pull request. O fluxo fica em `.github/ISSUE_TEMPLATE/dados-da-loja.yml`,
`.github/workflows/dados-da-loja.yml` e `scripts/update-store-data.mjs`.

## Como ver

Servir a pasta (o módulo ES no inicializa abrindo o arquivo diretamente):

```
python3 -m http.server 8000
# visitar http://localhost:8000
```

## Como testar

```
node --test js/app.test.js
node --test js/app.render.test.js
```

`js/app.test.js` prueba las funciones puras. `js/app.render.test.js` levanta un
servidor local y abre la página en Chromium/Chrome headless para comprobar que
el render rellena el DOM; se salta si no hay navegador (se puede forzar con
`CHROMIUM=/ruta/al/binario`) y falla en CI si no encuentra ninguno.
