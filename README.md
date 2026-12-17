<img src="assets/icon.svg" width="64" height="64" alt="">

# Impacto Modas — site

Site estático de apresentação da loja. Sem build, sem dependências.

## Estrutura

| Arquivo | Papel |
|---|---|
| `index.html` | marcação, estilos e textos visíveis (em português) |
| `js/data.js` | dados da loja — **é o único arquivo a editar** quando mudar endereço, telefone ou horário |
| `js/app.js` | funções puras (link do Maps, link do WhatsApp, estado aberto/fechado, tabela) + render |
| `js/app.test.js` | testes das funções puras (`node --test js/app.test.js`) |

Convenção: **interface em português, código em inglês** (`whatsappLink`, `openState`, `buildHoursTable`).

## Como ver

Servir a pasta (o módulo ES no inicializa abrindo o arquivo diretamente):

```
python3 -m http.server 8000
# visitar http://localhost:8000
```

## Como testar

```
node --test js/app.test.js
```

## Dados pendentes de confirmação

O dono da loja precisa confirmar; enquanto isso o site não mente:

- **Telefone/WhatsApp** — campo `phone` em `js/data.js` está vazio, então o botão do WhatsApp fica oculto.
- **Horários** — seg a sex `09:00–18:00` é estimativa; sábado e domingo estão `null` e aparecem como "Não informado".
- **Instagram** — campo `instagram` ainda não usado na interface.