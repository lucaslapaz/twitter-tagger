# x-tagger

Userscript que permite adicionar etiquetas e anotações pessoais em usuários do Twitter/X, visíveis diretamente na timeline enquanto você navega.

---

## Screenshots

| Badge ao lado do nome | Tooltip com anotação |
|---|---|
| ![Badge visível na timeline](images/badge.png) | ![Tooltip ao hover](images/tooltip.png) |

| Modal de edição | Painel de anotações |
|---|---|
| ![Modal de edição](images/modal.png) | ![Painel com lista e busca](images/panel.png) |

| Badge no perfil |
|---|
| ![Badge no perfil do usuário](images/profile.png) |

---

## Funcionalidades

- **Título visível** ao lado do nome do usuário em tweets, respostas, perfis e hover cards
- **Tooltip com anotação completa** ao passar o mouse sobre o título, com suporte a quebras de linha
- **Adicionar, editar e remover** anotações com um clique
- **Cores personalizadas** para cada etiqueta
- **Filtro de busca** por @usuário, título ou texto da anotação
- **Exportar** todas as anotações como arquivo `.json`
- **Importar** anotações de um arquivo `.json` (útil para backup ou migração)
- Funciona na **timeline**, **perfis**, **hover cards** e **listas de usuários**
- Segue o **visual nativo** do Twitter/X, adaptando automaticamente ao tema claro ou escuro
- Botão **Anotações** integrado à barra de navegação lateral, responsivo (oculta o texto quando a sidebar encolhe, exatamente como os botões nativos)
- Dados salvos **localmente** no seu navegador via storage do Tampermonkey — nada é enviado para nenhum servidor

---

## Pré-requisitos: instalar um gerenciador de userscripts

Para rodar o x-tagger você precisa de uma extensão que execute userscripts no navegador. O script utiliza a função `GM_addStyle`, suportada pelo **Tampermonkey** e pelo **Violentmonkey** — escolha uma das opções abaixo:

| Extensão | Chrome | Firefox | Edge |
|---|---|---|---|
| **Tampermonkey** (recomendado) | [Instalar](https://chrome.google.com/webstore/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo) | [Instalar](https://addons.mozilla.org/firefox/addon/tampermonkey/) | [Instalar](https://microsoftedge.microsoft.com/addons/detail/tampermonkey/iikmkjmpaadaobahmlepeloendndfphd) |
| **Violentmonkey** | [Instalar](https://chrome.google.com/webstore/detail/violentmonkey/jinjaccalgkegedbjjn7dondkmiegfos) | [Instalar](https://addons.mozilla.org/firefox/addon/violentmonkey/) | [Instalar](https://microsoftedge.microsoft.com/addons/detail/violentmonkey/eeagobfjdenkkddmbclomhiblgggliao) |

> **Greasemonkey não é compatível** — a versão 4+ removeu suporte à função `GM_addStyle` utilizada pelo script.

---

## Como instalar o script

### Opção 1 — Instalação direta (mais rápido)

1. Clique no arquivo [`twitter-anotacoes.user.js`](./twitter-anotacoes.user.js) neste repositório
2. Clique em **Raw**
3. O Tampermonkey/Violentmonkey detectará automaticamente que é um userscript e abrirá uma tela de instalação
4. Clique em **Instalar**

### Opção 2 — Manualmente

1. Copie o conteúdo do arquivo [`twitter-anotacoes.user.js`](./twitter-anotacoes.user.js)
2. Abra o painel do Tampermonkey clicando no ícone da extensão no navegador
3. Clique em **Criar novo script**
4. Apague o conteúdo padrão e cole o código copiado
5. Pressione `Ctrl+S` para salvar

---

## Como usar

### Adicionar uma anotação

Em qualquer tweet, resposta ou perfil, você verá um pequeno botão **`+`** ao lado do @username. Clique nele para abrir o modal de anotação.

No modal você preenche:
- **Título** — aparece sempre visível ao lado do nome (ex: `Bot`, `Troll`, `Jornalista`)
- **Anotação** — texto livre que aparece ao passar o mouse (suporta quebras de linha)
- **Cor** — escolha uma cor para a etiqueta

### Ver uma anotação

Passe o mouse sobre a etiqueta colorida ao lado do nome de um usuário. Um tooltip aparece com o título, @username e o texto completo da anotação.

### Editar ou remover

Clique na etiqueta colorida para abrir o modal de edição. Lá você encontra os botões **Salvar**, **Cancelar** e **Remover**.

### Gerenciar todas as anotações

Clique no item **Anotações** que aparece na barra de navegação lateral do Twitter. O painel exibe todos os usuários anotados com busca em tempo real por @usuário, título ou texto.

### Exportar dados

No painel de anotações, clique em **⬇ Exportar** para baixar um arquivo `.json` com todas as suas anotações.

### Importar dados

No painel de anotações, clique em **⬆ Importar** e selecione um arquivo `.json` exportado anteriormente. Os dados são mesclados com as anotações existentes.

---

## Formato do arquivo de exportação

```json
{
  "username": {
    "title": "Título da etiqueta",
    "text": "Texto da anotação",
    "color": "#ef4444",
    "updatedAt": "2025-01-01T00:00:00.000Z"
  }
}
```

---

## Script parou de funcionar? Verifique os seletores

O Twitter pode alterar os atributos `data-testid` dos seus elementos em qualquer atualização, fazendo com que partes do script parem de funcionar. Caso isso aconteça, **não é preciso entender o código inteiro** — basta atualizar um único objeto no topo do arquivo.

No início do arquivo `twitter-anotacoes.user.js`, logo após a linha `'use strict';`, você encontrará o objeto `SEL`:

```js
const SEL = {
  // Bloco de nome+@handle dentro de tweets e respostas (contém <a> links)
  tweetUserName:   '[data-testid="User-Name"]',

  // Bloco de nome+@handle na página de perfil (contém apenas <span>, sem <a>)
  profileUserName: '[data-testid="UserName"]',

  // Linha de sugestão de usuário (ex: "Quem seguir")
  userCell:        '[data-testid="UserCell"]',

  // Hover card que aparece ao passar o mouse sobre um nome
  hoverCard:       '[data-testid="HoverCard"]',

  // Link "Home" na barra de navegação lateral (usado como âncora para inserir o botão)
  navHomeLink:     '[data-testid="AppTabBar_Home_Link"]',
};
```

Cada chave corresponde a uma parte do script:

| Chave | Onde é usada |
|---|---|
| `tweetUserName` | Badge ao lado do nome em tweets e respostas |
| `profileUserName` | Badge ao lado do nome na página de perfil |
| `userCell` | Badge nas sugestões de usuários ("Quem seguir") |
| `hoverCard` | Badge dentro do balão que aparece ao passar o mouse sobre um nome |
| `navHomeLink` | Âncora para inserir o botão "Anotações" na barra lateral |

### Como encontrar o seletor correto

1. Abra o Twitter no navegador e pressione `F12` para abrir o DevTools
2. Clique no ícone de **inspeção de elemento** (cursor com quadrado, canto superior esquerdo do DevTools)
3. Clique sobre o elemento que parou de funcionar (ex: o nome de um usuário em um tweet)
4. No painel HTML à direita, procure o atributo `data-testid` no elemento destacado ou em algum de seus elementos pai
5. Copie o valor encontrado e substitua o valor correspondente no objeto `SEL`

---

## Compatibilidade

Testado no **Twitter/X** (`twitter.com` e `x.com`) com Tampermonkey no Chrome e Firefox.

---

## Licença

[Unlicense](https://unlicense.org/) — domínio público. Faça o que quiser, sem necessidade de dar créditos.