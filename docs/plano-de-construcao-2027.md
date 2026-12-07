# Plano de construção — de dezembro de 2026 ao congelamento de julho de 2027

Vinte e duas rodadas em quatro trilhas, até o congelamento do instrumento no
fim de julho de 2027. Escrito em 03/12/2026.

Este documento **corrige** o sequenciamento do
`roadmap-abertura-wordpress.md`. O que mudou e por quê está na primeira seção.

---

## A correção: as telas não cabem em junho

O roadmap colocava as telas do plugin em junho e julho. Está errado, e o
cronograma do próprio projeto mostra onde:

> **Jun.–jul. 2027** — Avaliação por 8 a 12 contadores (etapa 2); ajustes;
> rubrica e versão do protocolo congeladas no fim de julho.

A etapa 2 é **oito a doze contadores aplicando o protocolo a três casos
fictícios, comentando em voz alta**. Isso exige o instrumento funcionando. Não
dá para avaliar em junho o que se está construindo em junho.

O prazo real, então, não é julho. É:

```
    instrumento completo .......... fim de MAIO
    etapa 2 com os contadores ..... junho
    ajustes do que a etapa 2 achar . julho
    congelamento .................. fim de julho
```

E há uma segunda inversão. O roadmap punha a casca do WordPress primeiro
(março) e o motor depois (abril–maio). Mas **as telas renderizam a saída do
motor** — a Etapa 2 do protocolo é literalmente a apresentação do que
`decidir()` devolve. Construir as telas antes de o motor devolver a coisa certa
é construir contra uma interface que vai mudar.

O motor vem primeiro. E ele **não depende de WordPress nenhum**: é TypeScript
puro, com 80 asserções, no repositório atual. Pode começar hoje.

---

## Como se roda cada rodada

Medido em 04/12/2026, porque a intuição apontava para o lugar errado. Uma
verificação completa custa 42 s, repartidos assim:

| etapa | tempo | o que pega |
|---|---|---|
| `tsc --noEmit` | 2,1 s | tipo |
| a suíte inteira (493 verificações) | 6,7 s | comportamento, texto, schema, UX |
| `next build` | **32,9 s** | prerender, fronteira servidor ↔ cliente, import do Next |

Cortar teste para ganhar tempo economizaria ~1 s de 42 e custaria cobertura. O
que custa é o build. Então:

```
npm run rodada     decide pelo diff: build só se a rodada tocou app/ ou components/
npm run completo   tudo, inclusive o build — no fim de cada bloco
npm run rapido     força pular o build
```

Numa rodada da trilha **M**, que toca só `lib/` e `testes/`, isso dá **8 s em
vez de 42**. Nas trilhas **W** e **T**, que tocam tela, o build roda sempre.

**O limite da regra, escrito porque ele existe:** uma função de `lib/` que
estoure ao ser importada por uma página só aparece no `next build`. A regra
aposta que isso é raro e que a rodada completa do fim do bloco pega. É aposta,
não teorema — e é por isso que `npm run completo` fecha cada bloco.

O modo rápido **não desliga seção nenhuma**. Ele encolhe as duas varreduras de
grade grande (4b e 4c), mantendo a dimensão `dDAS` variando — era o
congelamento dela que produziu a medição falsa da M1, e encolher pela dimensão
errada recriaria o mesmo defeito com a suíte passando. Conferido por sabotagem
nos dois modos.

---

## A A4 foi cancelada em 04/12/2026, e o motivo é uma contradição minha

A A4 era "projeto Supabase novo, rodar as migrations, criar o bucket, deploy".
Ela não deveria ter sido escrita, e eu a toquei até o meio antes de o Leandro
apontar: *"não iríamos pelo caminho do mysql?"*.

**O argumento inteiro do porte para WordPress é que o Supabase gratuito pausa.**
Está escrito no `roadmap-abertura-wordpress.md`:

> projetos gratuitos são pausados após 1 semana de inatividade, e o religamento
> é manual. [...] cada participante bate num link morto. Não é inconveniente de
> desenvolvimento: é o campo não acontecendo.

E a Fase 0 do MESMO documento mandava criar "projeto Supabase novo, grátis" —
exatamente a coisa que pausa, com a gambiarra "abrir o app uma vez antes de
mandar as cartas". Duas páginas de distância.

Na conta real nem a premissa se sustenta: a organização está no plano **Pro**,
onde projeto não pausa e **custa por mês**. "Grátis" era falso.

**E não havia pressa nenhuma.** O campo roda de agosto de 2027 a março de 2028.
O primeiro usuário externo é um contador em junho de 2027, na etapa 2, aplicando
o protocolo a **três casos fictícios** — que roda local ou já no WordPress.
Ninguém precisava do app Next hospedado em dezembro de 2026. O deploy era
herança do produto que se vendia.

### O que sobrou da A4, e não foi perdido

O que eu fiz antes de parar serve ao porte, não ao deploy:

- **migration 0070** cria o bucket `logos` em SQL, com sete políticas. Era um
  clique no painel. A W2 vai reproduzir essas regras em MySQL, e agora elas
  estão escritas em vez de estarem na memória de quem clicou;
- **`ferramentas/rodar-migrations.mjs`** roda as 52 migrations num Postgres real,
  duas vezes. É a referência de schema que a W2 tem de espelhar — e é o que
  sustenta a V1 (paridade entre as stacks);
- **três migrations não reaplicavam** (`negocio_escritorios()` recriada em 0020,
  0021 e 0042 com tipos de retorno diferentes). Em banco vazio a ordem
  resolvia; reaplicar a cadeia, que é o cenário da recuperação, dava erro.
  Consertado.

### Onde o deploy volta

Não volta como A4. O instrumento vai ao ar **no WordPress**, na trilha W, e a
paridade com o Next é a V1 em junho. Se em algum momento for preciso o Next no
ar — por exemplo para o próprio escritório usar com clientes abrindo empresa
agora, antes de 31/12 —, isso é uso comercial dele, não do instrumento, e entra
como decisão separada.

---

## A decisão de escopo de 07/12/2026: o instrumento é **só a abertura**

O site é **regimenaabertura.com.br** e o tema do projeto é a decisão de regime
na abertura. Só isso.

O Enquadria — importar carteira, triagem, laudo, termo com assinatura
eletrônica, cockpit, radar, curso, venda, proposta — **segue como produto
comercial em enquadria.com.br**. Não é o instrumento, e os dois se separam.

**O motivo não é arrumação de código.** Está na seção 5, e eu já a havia citado
no roadmap: *"sem ligação com atividade comercial do autor"*. Se o instrumento
é o mesmo código, a mesma marca e o mesmo deploy de um SaaS pago do
pesquisador, a seção de conflito de interesse fica mais difícil de escrever — e
é exatamente isso que o comitê de ética lê.

### O tamanho disso, medido

O instrumento é **12 módulos de 77** e **4.995 linhas de 21.278 — 23%**. Os
outros 65 módulos não são o projeto.

Antes da separação o fechamento tinha 6.540 linhas, porque dois módulos de
CARTEIRA entravam inteiros por uma peça cada: `laudo.ts` (1.322 linhas) para o
estudo usar `memoriaDeCalculo`, e `termo.ts` (592) para o termo da abertura usar
`CIENCIA_DOS_EFEITOS`. Eram 1.914 linhas carregadas por ~250 de conteúdo real —
e, pior para a pesquisa, o fechamento do instrumento continha o produto
comercial.

As duas peças **mudaram de casa**, para `lib/memoria.ts` e `lib/ciencia.ts`.
Movidas, não copiadas: a regra das duas verdades continua valendo, e a lista de
ciência é justamente a que já apareceu em três cópias divergentes — uma delas
impressa em 21 termos emitidos, dois deles assinados.

`memoria.ts` **declara a forma que lê** em vez de importar `AnaliseGravada` da
carteira. Importar o tipo recolocaria a dependência pelo tipo em vez da função:
ela sairia da medição e continuaria existindo.

### A fronteira é travada, não combinada

A suíte calcula o fechamento de dependências a partir das sementes de domínio e
compara com a lista declarada, **nos dois sentidos**: módulo que aparece sem
estar declarado falha (a fronteira foi furada), e módulo declarado que não
aparece mais também falha (lista que guarda o que já não existe deixa de ser
fronteira). Mais uma asserção que nomeia os módulos do produto comercial e
proíbe cada um.

As sementes são de **domínio, não de rota**: a rota do Next importa
`supabase-server`, a tela importa o cliente de navegador, e nada disso porta
para o WordPress — lá o PHP guarda e o motor roda no navegador. O que o
fechamento mede é o que tem de sobreviver ao porte.

### O que isso muda nas trilhas

- **W1 deixa de ser migração e passa a ser site novo**, em domínio novo, com um
  assunto só. O site atual é carteira-first em todas as páginas — contei: a home
  tem 23 menções a "carteira" contra 9 a "abertura"; `exemplo` e `reforma` não
  mencionam abertura nenhuma vez. Para regimenaabertura.com.br, o site inteiro
  está fora de tema, e reescrever é mais curto que adaptar.
- **A trilha T encolhe para as cinco etapas do protocolo.** Nada de cockpit, de
  importação de carteira, de proposta comercial.
- **O nome do instrumento não é "Enquadria".** O plugin em
  `wordpress/enquadria-abertura/` precisa ser renomeado, e as 74 referências a
  `enquadria.com.br` no código não vão para o instrumento.

---

## As quatro trilhas

| trilha | onde roda | depende de |
|---|---|---|
| **M · o motor** | TypeScript, repositório atual, com a suíte | nada |
| **W · a casca** | WordPress, PHP, MySQL | nada (só o contrato do bundle) |
| **T · as telas** | plugin | M3, M4 e W2, W4 |
| **V · validação** | ambos | tudo |

M e W correm em paralelo. T só começa quando as duas entregaram.

---

## Calendário

```
dez/26   A1 A2 A3  ·  A4 CANCELADA   grátis — bloco de 14/12
jan/27   M1 M2 M3                       o motor
fev/27   M4 M5 M6                       o motor
mar/27   W1 W2        M7 M8             ingresso · casca e site
abr/27   W3 W4        T1 T2             etapa 1 do projeto em paralelo
mai/27   T3 T4 T5 T6                    INSTRUMENTO COMPLETO
jun/27   V1  ·  etapa 2 com os contadores
jul/27   V2 V3  ·  CONGELAMENTO
```

**Oito meses, não cinco.** Começar em janeiro em vez de março dá folga de dois
meses antes do marco duro — e a única coisa que a aprovação ética trava é o
campo, não o código.

Se a seleção não vier, o trabalho de janeiro e fevereiro não se perde: a
ferramenta fica gratuita e aberta de qualquer forma, como o projeto já declara.

---

## Trilha M — o motor

TypeScript, repositório atual, cada rodada com teste. **Nenhuma depende de
WordPress.**

### M1 · Alíquota · ✅ FEITA em 04/12/2026, no cenário C′

O plano era o **cenário B**: TCU (11,3%) contra a efetivamente cobrada
(CBS 11,2% + IBS de teste 0,1%). Ele caiu antes de virar código, e vale
registrar por quê: o motor já modela `total = referência`, descontando 0,1 ponto
da CBS para compensar o IBS de teste. Os dois "cenários" do B eram **o mesmo
número**, com duas procedências. Uma banda de sensibilidade entre dois valores
iguais não mede nada.

O que foi feito, **cenário C′**: trabalho 11,3% (TCU, Acórdão 2933/2026) contra
banda 8,8% (estimativa anterior do Ministério da Fazenda). Os dois com fonte
publicada, divergindo em 2,5 pontos. O 9,4% de sensibilidade saiu — era
arbitrado, e número arbitrado ao lado de número com fonte contamina os dois.

`MARCOS_ALIQUOTA` corrigido: 31/10/2026 → 15/12/2026 e 30/09/2026 → 30/10/2026,
as duas datas revogadas pela 194/2026.

**O achado da rodada**, que não estava previsto: a primeira medição da banda
deu "a saída não muda em nenhum caso" e **estava errada** — a grade tinha o
`dDAS` fixo. Refeita sobre 50.400 casos, a saída muda em 3,85%, e as 1.940
mudanças vão todas para o mesmo lado: alíquota maior nunca melhora a
recomendação. Isso virou texto no documento de revisão e duas travas na suíte
(seções 4b e 4c de `testes/rodar-tudo.mjs`).

Efeito colateral a tratar: os números narrados no **Módulo 2 do curso** foram
todos calculados a 8,8% e ficaram inconsistentes com a ferramenta.

*Pronto quando:* ✅ o laudo e o estudo saem com os dois cenários e a fonte de
cada um; ✅ nenhuma data revogada no motor; ✅ a suíte verde (495 verificações);
✅ quatro sabotagens conferidas.

### M2 · `% de vendas a empresas` · ✅ FEITA em 04/12/2026

`vende_para_pj: boolean` virou `venda_pj: number`. Cinco faixas na tela ("quase
nada" a "quase tudo"), o número gravado e impresso, e três alertas em vez de
dois — o do meio é a razão da rodada: com o booleano, a empresa 50/50 recebia um
dos dois textos extremos e os dois mentiam sobre ela.

**O piso de 30% é derivado, não arbitrado.** `PJ_MINIMO` é o mesmo `rqMin` do
motor, e há uma trava cravando a igualdade. A aritmética: `rq = b2b × qual` com
`qual ≤ 1`, então `b2b < 0,30` força `rq < 0,30` em qualquer caso — abaixo disso
o crédito não pesa nem no melhor cenário de aproveitamento pelos clientes.

**O que a M2 NÃO entrega, e é importante não confundir:** a 0,49 e a 0,51 o
estudo difere no TEXTO, não na recomendação. A recomendação sai de
`compararRegimes()`, que pesa carga própria e ignora a parcela de PJ. Fazer a
parcela mudar a DECISÃO é a M3. A M2 entrega a entrada, o texto honesto e o
transporte: `venda_pj` já viaja em `EntradaComparativo` para a M3 não precisar
mexer na assinatura outra vez.

*Pronto quando:* ✅ a entrada aceita a parcela; ✅ o teste crava que 0,49 e 0,51
não produzem o mesmo estudo; ✅ registro antigo (booleano) continua legível —
o documento é renderizado do JSONB gravado, e ler só o campo novo faria todo
estudo já emitido imprimir vazio na linha da parcela; ✅ cinco sabotagens
conferidas.

### M3 · **A abertura chama `decidir()`** · ✅ FEITA em 04/12/2026

**Não substituiu o comparador, e isso foi a primeira coisa que eu quase fiz
errado.** As duas respondem perguntas diferentes:

| | pergunta | o que pesa |
|---|---|---|
| `compararRegimes()` | qual **família** de regime custa menos | carga própria |
| `decidir()` | dentro do Simples, vale recolher IBS/CBS **por fora** | também o que o cliente recupera |

Medido em cinco casos antes de escrever: o comparador respondeu "Simples
unificado" nos **cinco**. Não por erro — está certo na pergunta dele: o híbrido
custa mais para quem vende, sempre.

**A divergência que importa não é S1 contra "unificado"** — essas concordam em
substância. É o **S3**: o caso em que o motor se recusa a decidir e manda levar
os dois cenários à mesa. O comparador nunca diz isso; ele sempre tem um
vencedor, mesmo quando a diferença é menor que o erro das premissas.

#### As duas entradas que faltavam

`decidir()` precisa de `qual` (quanto dos clientes PJ aproveita crédito) e
`preco`. Nenhuma existia, e nenhuma pode ter padrão inventado:

- **`clientes_credito` padrão 0**, que é uma afirmação e não uma estimativa: com
  0, `rq = b2b × 0 = 0` e o motor devolve S1. Enquanto ninguém responder, o
  estudo **não recomenda optar** — e diz, em alerta e na conclusão, que não
  recomendou por falta de dado. Um meio-termo (0,5, 0,7) pareceria neutro e não
  é: faria o documento recomendar com base em número que ninguém informou;
- **`poder_preco` booleano**, antecipando a M5 de propósito. A escala 0–3 do
  motor tem uma divisa só (`≤1` contra `≥2`); construir quatro pontos para
  trocá-los por dois na M5 seria construir para jogar fora, e pior, ensinaria ao
  contador uma escala que o motor não usa.

#### O defeito que eu teria embarcado

Medindo o documento antes de fechar: `venda_pj = 0` com `clientes_credito`
**respondido** não é "sem resposta", é "não há ninguém do outro lado". Aí
`rq = 0`, `re = cl/0 = Infinity`, e a conclusão saía com

> "...a carga aumentaria sem retorno equivalente (**folga de -Infinity ponto**)."

num papel que o fundador assina. A saída S1 estava certa; o número ao lado dela
é que não existe. Agora há `sem_repasse`, e o documento diz o motivo em palavras.

A auditoria de UX pegou outro: `SAIDAS[dec.saida]` sem `?.` — a saída vem do
JSONB gravado, e chave inexistente derrubaria o documento inteiro.

#### A distribuição, que é achado de pesquisa

Varrendo 6.272 combinações: **S1 em 4.384 (70%)**, S2 em 944, S3 em 643, S4 em
301. Na abertura, a maioria esmagadora não tem decisão a tomar. Isso não é
defeito do motor — é a resposta da pergunta que o protocolo faz na Etapa 1.

*Pronto quando:* ✅ o estudo devolve S1–S5 com `re`, `re_liquido`, `fc` e
`folga`; ✅ um teste prova que os dois motores divergem onde devem (caso de
fronteira **medido**, não arbitrado — minha primeira tentativa arbitrou e deu
S1); ✅ cinco sabotagens conferidas.

### M4 · Ponto de virada como número · ✅ FEITA em 04/12/2026

Três eixos varridos — faturamento, parcela vendida a empresas, folha — com o
cruzamento mais próximo em cada sentido fechado por **bissecção de 12 passos**,
e a precisão devolvida junto. O estudo continua tendo `estavel` (que é sobre os
três cenários impressos na tabela) e ganhou `viradas` (que é sobre a varredura
contínua): respondem coisas diferentes.

**O mock fazia isso, e pior do que eu lembrava.** Varria a receita em 77 passos
de 5% e relatava o primeiro cruzamento. Três defeitos corrigidos: o passo de 5%
dava resposta com erro de 5% apresentada como exata; varria só receita, nunca
`venda_pj`, que é o eixo da pergunta da pesquisa; e olhava só o regime, quando
depois da M3 há duas respostas que viram em pontos diferentes do mesmo eixo.

#### Dois achados que a varredura produziu

**O regime não vira em eixo nenhum.** Em toda a faixa dos três eixos, o
comparador continua elegendo o Simples. Todos os pontos de virada encontrados
são da *decisão do híbrido*. Consistente com a M3: o comparador responde outra
pergunta.

**A folha muda o anexo e o dDAS pela metade, e não muda resposta nenhuma.** Num
serviço a R$ 60 mil/mês, subir a folha de 0 para R$ 14 mil troca o Anexo V pelo
III e o dDAS de 3,2897% para 1,8343% — e nem o regime nem a saída mudam. Há
trava nos dois sentidos: que o dDAS mude (o eixo está sendo exercitado) e que a
resposta não mude (o achado).

Por isso **o eixo estável é cidadão de primeira classe**: volta com o intervalo
varrido, e a frase diz *"varrido de R$ 0 a R$ 60.000/mês, a recomendação não
muda"*. Omiti-lo faria o leitor supor que ninguém mediu aquele eixo.

#### O defeito que as frases revelaram

Com `clientes_credito = 0`, `rq = 0` em todo ponto de todo eixo. A varredura
achava zero cruzamentos e as três frases saíam dizendo "a recomendação NÃO
muda". Cada uma verdadeira; as três juntas produzindo a crença falsa de que a
recomendação é robusta — quando ela é **indefinida**. Mesmo defeito do
`-Infinity` da M3: afirmação correta no lugar onde ela engana. Agora a varredura
se recusa a rodar sem a premissa, e o alerta é quem explica.

*Pronto quando:* ✅ devolve os três eixos com valor e sentido; ✅ um teste crava
o caso conhecido (87,4% da receita, S4 → S3, com tolerância de meio ponto e a
precisão da bissecção conferida); ✅ cinco sabotagens conferidas.

### M5 · `preco` em duas alternativas · `conc` e `exig` fora da árvore · ✅ FEITA em 04/12/2026

As três afirmações do plano foram remedidas a 11,3%, em 25.200 casos, e viraram
trava na seção 4d da suíte:

| | efeito na saída S1–S5 | efeito no selo `prioridade` |
|---|---|---|
| `preco` 0 vs 1 | **0,00%** | — |
| `preco` 2 vs 3 | **0,00%** | — |
| `preco` 1 vs 2 | **28,89%** | — |
| `conc` 0 vs 1 | **0,00%** | 13,33% |
| `exig` 0 vs 1 | **0,00%** | **100%** |

O plano dizia que `preco` responde por 15% das trocas; a 11,3% são 28,89%. A
divisa importa **mais** do que ele supunha, e os dois bits ao lado dela
importavam zero.

**O que o plano não dizia:** `conc` e `exig` não são inertes. Elas alimentam o
selo `prioridade`, que ordena a fila de trabalho da carteira — e `exig = 1` liga
o selo sozinho, por construção. Cravar só "não mudam a saída" deixaria alguém
concluir que dá para apagá-las, e apagar levaria a ordenação da fila. A trava
grava os dois lados.

#### O tipo continuou `number`, e isso é decisão

`analises.respostas` é JSONB com análises já emitidas na escala de quatro.
Reencodar para booleano faria toda análise antiga ser lida errada — o mesmo
defeito que a M2 evitou no `vende_para_pj`. O que mudou é **quem pergunta** (dois
botões, gravando 2 e 1) e **quem lê** (`podeRenegociar()`, num lugar só).

#### As travas encontraram quatro cópias da regra, não uma

A primeira versão da trava olhava só `lib/motor.ts` com o padrão errado, achou
zero leituras e me deu verde. Corrigindo padrão e alcance apareceram:

- `lib/laudo.ts`, duas vezes — uma como `<= 1` e outra como `> 1`, que é a
  negação escrita de outro jeito;
- `lib/termo.ts`, no documento que o empresário assina;
- e **duas** tabelas de quatro rótulos no laudo, em funções diferentes: consertei
  a primeira e a segunda passou.

#### Quatro tropeços do mesmo tipo, e o conserto comum

Varredura de código-fonte que acusa o comentário que explica a remoção. Já havia
acontecido com a trava das datas e com a do paywall; aconteceu de novo aqui. As
duas primeiras tentativas filtravam por **prefixo de linha**, o que falha no caso
comum — comentário de bloco em que só a primeira linha começa com o marcador.

Agora há `semComentarios()` num lugar só, e ele **preserva a numeração de
linha**: a primeira versão trocava cada bloco por um espaço, e a trava do paywall
passou a apontar a linha 40 para uma sabotagem na 58. Trava que mente o lugar
manda a pessoa procurar defeito onde não há.

*Pronto quando:* ✅ a escala é binária nas três superfícies (carteira, coleta,
laudo); ✅ as categóricas são gravadas e não entram na árvore, com os dois lados
medidos; ✅ um teste prova que variá-las não muda saída nenhuma; ✅ cinco
sabotagens conferidas.

### M6 · "A escolha existe?" · ✅ FEITA em 04/12/2026

`lib/etapa1.ts`, com **cinco** categorias — o mock tinha três, e as duas que
faltavam são as que mais importam:

| categoria | o que é |
|---|---|
| `excluido` | não é abertura de negócio (seção 4.2) — declarado, não derivado |
| `sem_escolha_legal` | acima do teto do Simples: a lei não permite a escolha |
| `falta_dado` | **não há como classificar**: a premissa que decide está em branco |
| `escolha_obvia` | a escolha existe em lei e a resposta não está em dúvida |
| `ha_decisao` | há decisão a tomar, e o estudo responde |

`falta_dado` separa "medimos e não há escolha" de "não foi perguntado". No mock,
um caso sem a resposta do aproveitamento de crédito cairia em `escolha_obvia` —
e o estudo registraria como **achado** o que é lacuna de coleta, inflando
justamente a taxa que a pesquisa relata. Terceira aparição do mesmo defeito
nesta semana (M3, M4, M6): a afirmação correta no lugar onde ela engana.

`sem_escolha_legal` separada de `escolha_obvia` porque juntá-las faria a taxa de
"a escolha não existe" misturar impossibilidade jurídica com resultado de conta.

**O denominador está no tipo.** `no_denominador: true` em todos os caminhos, e o
campo existe sendo constante de propósito: é a afirmação do desenho onde ninguém
a remove sem perceber. A trava central exige que todo caminho o devolva.

**O piso é o derivado, não os 20% do mock.** `PJ_MINIMO` = `rqMin`, com uma
exceção medida: abaixo do piso, a resposta do aproveitamento não muda nada
(`rq = b2b × qual ≤ b2b < rqMin`), então ali o veredito é legítimo sem ela —
cobrar a resposta seria pedir um número que não altera a conclusão.

#### O DEFEITO MAIS SÉRIO DA SEMANA, e ele era meu

A trava do registro não funcionava, e nem ela nem outras sete. Este arquivo de
plano registra, para não se repetir:

`testes/rodar-tudo.mjs` define `ok(nome, condicao)` — **mensagem primeiro**. Os
44 arquivos `*.test.mjs` definem `ok(c, m)` — **condição primeiro**. Eu levei o
hábito de um para dentro de dois dos outros:

```js
ok("nenhum dos 72 casos imprime Infinity", sujos.length === 0, sujos)
//  ↑ a condição avaliada é a STRING, sempre verdadeira
```

Oito asserções nessa forma, em suítes que escrevi hoje. **Duas delas eu havia
relatado como travas conferidas da M3 e da M4.** A medição que elas protegiam
continua certa; o que não existia era a proteção.

Agora há varredura sintática permanente (seção 1a2): em suíte de
condição-primeiro, chamada cujo primeiro argumento é literal de string é
invertida, sem exceção legítima. Ela também confere que está varrendo algo — 44
suítes —, senão passaria verde sem varrer nada.

#### O que fica para a W2

Um caso **excluído** encerra na Etapa 1 sem emitir estudo, então a gravação da
classificação junto do `resultado` não cobre o denominador inteiro. O registro
do caso excluído precisa de tabela própria, que é trabalho da W2 junto do
schema. O que a rota garante hoje é que todo caso que gerou documento carrega a
própria classificação, em vez de ela ser recalculada depois com premissas que já
mudaram.

*Pronto quando:* ✅ classifica nas cinco categorias, todas alcançáveis; ✅
registra — a rota grava a classificação no mesmo JSONB do estudo; ✅ as chaves de
critério são estáveis (vão para o CSV da pesquisa); ✅ sete sabotagens
conferidas, incluindo a que a primeira versão perdia.

### M7 · Código de caso, nome opcional · ✅ FEITA em 04/12/2026

`lib/caso.ts` + migration 0071. Oito caracteres em dois grupos de quatro, do
alfabeto sem I, O, 0 e 1 — o mesmo de `lib/coleta.ts` e pelo mesmo motivo: o
código é lido ao telefone.

**Quatro decisões de formato, cada uma com o defeito que evita:**

| decisão | o que ela evita |
|---|---|
| alfabeto sem os quatro ambíguos | "I" e "1" são o mesmo traço em metade das fontes |
| 32⁸ ≈ 1,1 × 10¹², com índice único | colisão, e o índice está lá para quando ela acontecer |
| **nada codificado dentro** | prefixo por escritório tornaria o código dado *indireto* |
| o `numero` sequencial continua existindo, separado | juntá-los diria ao pesquisador quantos casos cada escritório fez |

O índice único é **global**, não `(tenant_id, codigo)` — ao contrário de quase
toda tabela do schema. O código é a chave do CSV, que junta todos os
escritórios: dois casos com o mesmo código em escritórios diferentes virariam
**um** caso na análise, e o erro apareceria como dado estranho, não como colisão.

#### O achado: o nome nunca foi obrigatório, era substituído

A RPC fazia `coalesce(nullif(btrim(p_nome), ''), 'Novo negócio')`. Quem deixasse
o campo em branco recebia um documento afirmando chamar-se **"Novo negócio"** —
que parece um nome, e o fundador não tem como saber se foi ele que digitou ou o
sistema que preencheu. Agora o vazio vira NULL e o código identifica o caso.

O `drop function` antes do `create` é obrigatório: acrescentar parâmetro a
`create or replace` cria **sobrecarga**, não substituição. As duas assinaturas
coexistiriam e o PostgREST escolheria uma pela forma do corpo da requisição —
intermitentemente. É a classe de defeito que aparece em produção e não em teste.

#### Duas travas minhas que não afirmavam o que eu dizia

- `normalizarCodigo` tentava traduzir I↔1 e O↔0, com um comentário afirmando que
  "um O digitado só pode ter sido um 0 mal lido". **Falso:** o alfabeto não tem
  nenhum dos quatro — é por isso que foram excluídos. A cadeia de substituições
  era identidade disfarçada de conserto. Agora recusa, porque adivinhar
  devolveria o código de *outro* caso.
- a trava do "(opcional)" casava com a palavra em **outro campo** do mesmo
  arquivo ("Para quem é o estudo (opcional)") e passaria com o nome voltando a
  parecer obrigatório. Escopada ao bloco do rótulo — e a primeira tentativa de
  escopo cortava em 400 caracteres quando a explicação está a 537, falhando no
  arquivo certo. Janela arbitrária é a mesma classe de erro do padrão largo, do
  outro lado.

*Pronto quando:* ✅ o caso tem código único, global, sem nada codificado dentro;
✅ o nome é opcional na rota, na tela e no banco; ✅ o documento se identifica
pelo código quando não há nome; ✅ sete sabotagens conferidas.

### M8 · Bundle reproduzível · ✅ FEITA em 04/12/2026

`ferramentas/empacotar-motor.mjs` + `motor.manifesto.json`, ambos versionados.
O bundle sai em `public/motor/motor.js`: **20.044 bytes, 7,2 KB gzip, 39
exports**, e roda como IIFE com `EnqMotor` global.

```
npm run motor            compila e grava o manifesto
npm run motor:conferir   recompila e COMPARA, sem gravar
```

**Determinismo medido:** cinco compilações seguidas, um único hash. O que o
ameaçava, item por item: a versão do esbuild (pinada em `0.28.2`, sem `^`, e
gravada no manifesto), o sourcemap (desligado — embute caminho absoluto), o
caminho de entrada (relativo) e a hora (ausente do banner — é o erro clássico
do build "versionado", que produz hash novo a cada compilação).

**O manifesto guarda o hash de cada fonte, não só do bundle.** Guardar só o do
bundle responde "mudou?" e não responde "o quê?". E separa as duas causas que
têm a mesma aparência: trocar de bundler e alterar o cálculo produzem ambos um
hash diferente, com consequências opostas.

**O hash entra no carimbo da análise** (`parametros.motor_sha`), ao lado de
`MOTOR_VERSAO`. Os dois, porque respondem perguntas diferentes: a versão diz o
que mudou de propósito, o hash diz se este é mesmo aquele arquivo. Sem o
segundo, "refaz o cálculo" da seção 5 não é verificável — o terceiro recompila,
obtém um hash e não tem contra o que comparar.

Ele é lido do manifesto em tempo de execução, não gerado como constante: uma
constante no código seria circular (escrever o hash no fonte muda o hash). E
sem manifesto a análise ainda sai, com `null` — recusar a emissão transformaria
falha de build em falha de produto, no meio do atendimento.

#### A trava que faltaria se eu tivesse parado no hash

Hash igual garante que o **arquivo** é o mesmo; não garante que ele **funciona**.
Um bundle que carrega e devolve número diferente passaria em todas as seis
travas de reprodutibilidade. A sétima roda os dois motores — bundle e
TypeScript — em 216 casos exigindo saída e folga idênticas.

E ela lê o bundle **antes** do `--conferir`, porque o `--conferir` recompila e
sobrescreve o arquivo: lendo depois, a trava testaria o bundle recém-compilado e
não o que vai ao navegador. Descobri na sabotagem — adulterei o bundle,
recalculei o manifesto para o hash conferir, e o que acusou foi a recompilação.
A cobertura era completa por transitividade, mas a trava não afirmava o que o
nome dela dizia.

É também a trava que a **V1** vai usar: ela exige resultado idêntico entre as
duas stacks, e o bundle é o que vai rodar no WordPress.

*Pronto quando:* ✅ um terceiro recompila (`npm run motor:conferir`), confere o
hash e refaz o cálculo; ✅ seis sabotagens conferidas.

---

## Trilha W — a casca

### W1 · O site em **regimenaabertura.com.br**
Site NOVO, não migração — ver a decisão de escopo de 07/12/2026. Um assunto só:
a decisão de regime na abertura. Tema mínimo, home, o guia e as dúvidas.

O site atual do Enquadria não serve de base: ele é carteira-first em todas as
páginas, e adaptar texto que fala de carteira para falar de abertura dá mais
trabalho que escrever o que o instrumento precisa dizer — além de arrastar a
marca comercial para dentro da pesquisa.

### W2 · As quatro tabelas e **a classe de acesso** · ✅ FEITA em 04/12/2026
`casos`, `estudos`, `termos`, `revisoes`. E a peça de segurança inteira: uma
classe única, com `escritorio_id` vindo de `get_current_user_id()` e **nenhuma
forma de passá-lo por parâmetro**, mais um teste que falha se achar `$wpdb->`
fora dela.

É o que, em PHP, substitui o que a RLS fazia de graça no Postgres.

Em `wordpress/enquadria-abertura/`: o esqueleto do plugin, `inc/class-schema.php`
com o DDL das quatro tabelas, `inc/class-acesso.php` com as ~20 consultas, e
`testes/teste-acesso.php` com 131 asserções, rodada pela suíte principal.

**Três decisões que divergiram do roadmap, com motivo.**

1. **Cinco categorias, não um booleano.** O roadmap previa `escolha_existe
   (bool)`. A M6 estabeleceu cinco, e o booleano perderia exatamente a
   distinção que ela existe para preservar: `falta_dado` é pergunta em aberto e
   `escolha_obvia` é achado. Colapsar as duas INFLA a taxa de "a escolha não
   existe", que é um dos números que a pesquisa relata.

2. **Sem `dbDelta()`, que é o idiomático do WordPress.** Ele compara o CREATE
   declarado com o schema real por expressão regular, sob regras de formatação
   não documentadas (dois espaços depois de `PRIMARY KEY`, tipo em minúscula,
   `KEY` e não `INDEX`). Quebrada uma delas, ele não falha: reemite o mesmo
   ALTER a cada carregamento, em silêncio, para sempre. Falha silenciosa num
   instrumento que roda até 2033, mantido por quem não o escreveu, é o pior
   defeito disponível. DDL idempotente explícito mais opção de versão é
   auditável: dá para ler o SQL e saber o que ele faz. O preço, declarado:
   alterar coluna exige escrever a migração.

3. **Inserção em tabela-filha é `INSERT … SELECT`.** A forma óbvia seria
   conferir o dono e então inserir — duas linhas, duas chances: quem acrescentar
   método esquece a primeira e nada reclama, a inserção funciona e grava no caso
   de outro escritório. Com o escopo no `WHERE` do `SELECT`, `caso_id` forjado
   seleciona zero linhas e insere zero linhas. O escopo deixa de ser disciplina
   e passa a ser estrutura. Mesma razão para a trava da medida "antes"
   (`antes_registrado_em IS NULL`) e para o barramento de reaceite
   (`tm.aceite_em IS NULL`) morarem no `WHERE`.

**O que esta suíte NÃO prova, e está dito em vez de simulado.** Não há MySQL
neste ambiente nem candidato no apt, então não existe aqui o teste que põe duas
linhas de dois escritórios num banco e mostra que um não lê a do outro. O que
ela prova é ONDE O ESCOPO MORA: que o id do escritório entra no SQL final como
literal vindo de `get_current_user_id()`, que trocar o usuário troca o literal,
e que nenhuma consulta sai sem ele. SQLite como substituto daria passe falso —
ENUM, `INET6_ATON`, `SHA2` e UPDATE multi-tabela não existem lá, e eu estaria
testando a tradução. **A W3 roda na hospedagem, e é lá que o teste de duas
linhas tem de rodar antes de o campo começar.**

*Pronto quando:* ✅ o teste do SQL fora da classe existe e passa — e confere
quantos arquivos varreu, senão passaria cego (foi o que aconteceu: enquanto o
plugin tinha só a classe e o schema, a varredura olhava ZERO arquivos); ✅ as
quatro tabelas, idempotentes, sem nenhuma coluna de nome ou CNPJ (seção 4.3); ✅
o caso EXCLUÍDO é registrável — era a pendência que a M6 deixou para cá, e sem
ele não se conhece o denominador; ✅ as regras que o MySQL antigo não sustenta
(o CHECK da divergência, da 0052) subiram para a classe; ✅ a exportação anônima
é a única consulta não escopada, barrada por capability, com colunas enumeradas
e sem `codigo`; ✅ onze sabotagens conferidas.

### W3 · Auth e tenancy
Usuários do WordPress, `tenant_id` em `wp_usermeta`, papéis. A superfície é
pequena: das 70 chamadas de auth do app atual, 61 são a mesma — "quem está
logado".

### W4 · O motor como asset
Carregar o bundle, verificar o hash, e gravá-lo em cada estudo.

---

## Trilha T — as telas

Uma por etapa do protocolo. Começam quando M3, M4, W2 e W4 estiverem prontos.

| | tela | o que ela precisa ter |
|---|---|---|
| **T1** | Triagem | a medida "antes" **travada** ao gerar o estudo, com hora · a classificação "a escolha existe?" |
| **T2** | Estudo | a conta contada em seis passos, a régua da negociação, e a tabela técnica recolhida |
| **T3** | Reunião | o roteiro (hoje um `.docx` do curso) com os números do caso nas falas · a explicação do fundador |
| **T4** | Termo | os limites em **reais**, conferíveis pelo fundador sozinho — não "30%" |
| **T5** | Revisão | premissas contra realizado · **sem lembrete** (ver abaixo) |
| **T6** | Exportação | CSV anônimo com os horários de cada etapa — é a medida de fidelidade |

**T5 não manda lembrete, e isso é decisão de método.** A seção 4.3 diz que o
pesquisador não lembra escritório nem fundador da revisão, para que ela não
aconteça por causa da pesquisa. Se a ferramenta avisasse, a taxa de revisão
medida poderia ser atribuída ao aviso e não ao termo com gatilhos — perdendo a
proposição 3.

---

## Trilha V — validação e congelamento

### V1 · Paridade entre as stacks (junho)
Duzentos casos sintéticos no Next e no WordPress, exigindo resultado idêntico
campo por campo. Se divergir, o motor foi tocado por engano em algum lugar.

### V2 · Ajustes da etapa 2 (julho)
O que os oito a doze contadores apontarem. É a última janela em que mudar o
instrumento é barato.

### V3 · Congelamento (fim de julho)
Hash registrado. Daqui em diante, só correção de defeito, cada uma no carimbo.

---

## As três coisas que podem derrubar o plano

**A M3 é a rodada de risco.** É a única que muda o que o instrumento responde.
Se ela escorregar, escorrega tudo — as telas renderizam a saída dela. Por isso
está em janeiro, com cinco meses de folga até o congelamento, e não em maio.

**A etapa 2 pode pedir mudança estrutural.** Oito a doze contadores comentando
em voz alta podem concluir que uma etapa não cabe na rotina. O projeto já prevê:
*"uma etapa aplicada em menos da metade dos casos é revista ou retirada da
versão final"*. Julho é a janela para isso, e é apertada — mais uma razão para
o instrumento estar pronto em maio, não em junho.

**Porte e regra fiscal no mesmo artefato.** A trilha M acontece inteira em
TypeScript, no repositório atual, com a suíte. A trilha W não toca uma regra de
cálculo. Misturar as duas é como se produz um erro de cálculo que ninguém
localiza — e se ele aparecer em agosto, no meio do campo, contamina os casos já
coletados.
