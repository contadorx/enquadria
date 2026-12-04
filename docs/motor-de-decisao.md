# O motor de decisão do Enquadria

Descrição técnica do artefato de cálculo que sustenta o protocolo de escolha de
regime na abertura. Escrita para revisão por quem não vai ler o código-fonte.

Versão do motor descrita: `2026.08.05`. Documento de 03/12/2026.

---

## 1. O que o motor é, e o que ele não é

O motor responde **uma** pergunta: a empresa optante pelo Simples Nacional deve
recolher o IBS e a CBS **dentro** do documento único de arrecadação ou **pelo
regime regular**, por fora dele?

Ele **não** responde "qual regime tem a menor carga". Essa é outra pergunta, e
tem outra resposta: o regime regular quase sempre custa **mais** à empresa. O
que o justifica não é a carga própria — é o crédito que o cliente empresarial
passa a aproveitar. O motor existe para pesar uma coisa contra a outra.

Essa distinção é a razão de o artefato não ser um simulador de carga. Ele é um
**motor de negociação**: calcula o reajuste de preço que a empresa precisaria
obter para ficar indiferente, calcula o quanto o comprador ganha, e compara os
dois.

> **Atenção à nomenclatura.** O aplicativo tem dois módulos de cálculo. O
> `comparativo` compara a carga de quatro regimes (Simples unificado, Simples
> híbrido, Lucro Presumido, Lucro Real) e elege o de menor custo. O **motor de
> decisão**, descrito aqui, é outro. O módulo de estudo de abertura hoje chama
> o primeiro; a adequação prevista para abril–maio de 2027 é passá-lo a chamar
> o segundo. Ver a seção 8.

---

## 2. As entradas

Sete valores. Os quatro primeiros são frações da receita; os três últimos são
respostas categóricas.

| | entrada | o que é |
|---|---|---|
| Q1 | `b2b` | fração da receita vendida a pessoa jurídica |
| Q2 | `qual` | fração desses clientes PJ que aproveitam crédito integral |
| Q3 | `cred` | fração da receita gasta em compras que geram crédito de IBS/CBS |
| Q4 | `folha` | fração da receita em folha — conferência de consistência |
| Q5 | `preco` | poder de definir ou renegociar preço: 3 forte · 2 com esforço · 1 travado · 0 nenhum |
| Q6 | `conc` | concorrentes majoritariamente fora do Simples: 1 sim · 0 não |
| Q7 | `exig` | cliente já exigiu crédito integral: 1 sim · 0 não |

**Q6 e Q7 não entram na decisão.** Medição em 1.728 casos sintéticos, variando
as duas em todas as combinações: **nenhuma das 5.184 saídas mudou**. As duas
alimentam apenas um sinalizador de prioridade, que ordena a fila de atendimento
numa carteira — conceito que não existe na abertura, onde se atende um caso por
vez. O detalhe importa para a pesquisa e está na seção 8.

---

## 3. As seis contas

Todas em fração da receita. `a` é a alíquota de IBS+CBS do exercício.

```
rq         = b2b × qual                  receita qualificada
ch         = a × (1 − cred)              carga híbrida, líquida do crédito das compras
cl         = ch − dDAS                   custo líquido acrescido
re         = cl ÷ rq                     REPASSE DE EQUILÍBRIO, no preço
re_liquido = re × (1 − a)                o repasse como o comprador SENTE
fc         = a − dDAS                    ganho de crédito do comprador
folga      = fc − re_liquido             a margem da negociação, em pontos
re_unico   = cl                          o repasse com tabela de preço única
```

Três delas merecem explicação, porque são onde está o conteúdo do artefato.

### 3.1 `dDAS` — a parcela que sai do documento único

Ao optar pelo regime regular, a empresa deixa de recolher, dentro do DAS, a
fatia correspondente a PIS e Cofins — que na reforma dão lugar à CBS. O ICMS e
o ISS permanecem no DAS até o fim da transição.

`dDAS` não é uma constante: é calculado **por anexo e por faixa de receita**, a
partir da partilha oficial do Simples Nacional, e ponderado quando a empresa
segrega receita entre anexos. Uma empresa que fatura R$ 1,2 milhão no Anexo I
tem `dDAS` de 1,37%; a mesma receita dividida meio a meio entre os Anexos I e V
dá 2,51%. Calcular pelo anexo do cadastro quando a empresa segrega é o erro que
mais desloca a resposta, e subestima o `dDAS` em até 45%.

### 3.2 `re_liquido` — por que o repasse cheio é a conta errada

Quando a empresa reajusta o preço, o IBS e a CBS incidem sobre o preço **maior**,
e o comprador credita esse valor maior. Ele não sente o reajuste inteiro: parte
volta como crédito.

A conta fecha para o comprador quando `a(1 + re) − dDAS ≥ re`, o que equivale a
`re(1 − a) ≤ fc`. Não há iteração: a correção é uma constante, porque a alíquota
é constante. Comparar o repasse **cheio** com o ganho do comprador é ser mais
severo que a realidade — com alíquota de 11,3%, em 12,74% —, e recusa empresas
para as quais a conta fecharia.

### 3.3 `re_unico` — o cenário que o motor calcula e não usa

`re = cl ÷ rq` pressupõe **preço diferenciado**: sobe para quem credita, mantém
para quem não credita. Nem toda empresa consegue — tabela pública, contrato com
cláusula de reajuste, varejo.

Com tabela única, o custo se espalha por toda a receita e o reajuste necessário
passa a ser o próprio `cl`, **sempre menor**, porque `rq < 1`. O motor calcula
esse número e **não o usa na decisão**, de propósito: decide pelo cenário mais
difícil. O número vai ao laudo, porque em boa parte dos casos recusados pelo
repasse diferenciado a tabela única fecharia — e essa é uma conversa que o
empresário precisa ter, não uma que o motor deva encerrar sozinho.

---

## 4. A árvore de decisão

Cinco saídas. A ordem dos cortes **é** a regra de negócio: cada um só é
avaliado se os anteriores não decidiram.

| | corte | saída |
|---|---|---|
| 1 | `rq < 0,30` | **S1 · Não optar.** Sem receita qualificada não há a quem transferir crédito. Vale inclusive quando o híbrido sairia mais barato: o ganho não compensa apurar por fora. |
| 2 | `cl ≤ 0` | **S5 · Optar por vantagem direta.** O híbrido custa menos em termos absolutos, pelos créditos das próprias compras. Não depende de renegociar preço com ninguém. |
| 3 | `fc ≤ 0` | **S1.** O que sai do DAS alcança a alíquota: o comprador não ganha crédito extra. |
| 4 | `re_liquido > 1,2 × fc` | **S1.** O repasse necessário estoura o ganho do comprador. Não fecha para ninguém. |
| 5 | `preco ≤ 1` **e** `cl > 1%` | **S2 · Não optar nesta janela, preparar a próxima.** A conta fecha, a negociação não, e absorver custa demais. |
| 6 | `preco ≤ 1` **e** `cl ≤ 1%` | **S3 · Zona de fronteira.** Travado em preço, mas o custo cabe na margem: a decisão é do empresário. |
| 7 | `0,8 × fc ≤ re_liquido ≤ 1,2 × fc` | **S3.** Cabe, mas por pouco: a diferença é menor que a margem de erro das premissas. |
| 8 | RBT12 a ±5% do sublimite de R$ 3,6 mi | **S3.** A composição do DAS muda no meio do ano e ninguém sabe de que lado a empresa fecha. |
| 9 | caso contrário | **S4 · Optar, condicionado a repasse.** Há folga entre o ganho do comprador e o repasse de equilíbrio. |

Duas observações sobre o desenho:

**S3 não é indecisão, é um resultado.** O motor declara que não decide quando a
diferença entre os dois caminhos é menor que a incerteza das premissas. Um motor
que devolvesse um número único nessa faixa daria uma precisão que o dado não
tem.

**A prioridade é um selo, não uma saída.** Uma empresa pode ser prioridade de
atendimento e ainda assim receber "não optar" — descoberta da validação de
julho de 2026, quando as duas coisas estavam misturadas.

---

## 5. Os parâmetros, e de onde vêm

| parâmetro | valor | procedência |
|---|---|---|
| `aliquota` | 0,113 | **estimativa**, não norma. TCU, Acórdão 2933/2026. Ver abaixo. |
| `das` | 0,01473 | padrão de fallback; o valor real é calculado por anexo e faixa a partir da partilha oficial |
| `rqMin` | 0,30 | convenção do artefato: abaixo disso o repasse não tem a quem ser cobrado |
| `fronteiraMin` / `fronteiraMax` | 0,8 / 1,2 | largura da zona em que o motor declara não decidir |
| `absorcaoMax` | 0,01 | custo que uma empresa travada em preço ainda absorve sem negociar |
| `sublimite` | 3.600.000 | LC 123/2006 |
| `bandaSublimite` | 0,05 | convenção: ±5% em torno do sublimite |

**A alíquota é a premissa frágil, e o artefato diz isso.** Em 28/10/2026 o TCU
calculou a alíquota de referência da CBS para 2027 em 11,3468%, arredondada para
11,3% (Acórdão 2933/2026), mas quem a fixa é Resolução do Senado. Todo documento
emitido sai com **dois cenários de alíquota**, declarados como premissa, com
data e fonte, e os dois têm fonte publicada:

| cenário | valor | fonte |
|---|---|---|
| trabalho | 11,3% | TCU, Acórdão 2933/2026, de 28/10/2026 (11,3468% arredondado) |
| banda | 8,8% | Ministério da Fazenda, estimativa anterior, coerente com a referência de ~26,5% de IVA total |

A versão de agosto de 2026 usava 8,8% como valor de trabalho e 9,4% como
sensibilidade. O 9,4% foi **retirado em 03/12/2026**: era um número arbitrado, e
num instrumento de pesquisa um número arbitrado ao lado de um número com fonte
contamina os dois. A troca está registrada no carimbo de cada documento emitido.

**Quanto a decisão depende da alíquota — medido, e medido duas vezes.** A
primeira medição aqui dizia que a saída não mudava em nenhum caso. Estava
errada: a grade mantinha o `dDAS` fixo, e com o lado direito da comparação
congelado (`fc = a − dDAS`) o resultado era artefato da grade. A medição
refeita, sobre 50.400 casos sintéticos (`b2b × qual × cred × folha × RBT12 ×
dDAS × preco`), diz:

- entre 8,8% e 11,3%, a saída muda em **1.940 casos — 3,85%**;
- e **todas as 1.940 mudam na mesma direção**: alíquota maior produz saída mais
  conservadora, nunca menos. Nenhum caso melhorou. A transição mais frequente é
  `S3 → S2` (900 casos): a fronteira deixa de ser negociável no prazo da janela.

A decisão é, portanto, majoritariamente estável, mas com uma sensibilidade
medida e **unidirecional** — quem está na fronteira a 8,8% precisa saber que a
11,3% pode não estar mais. A **magnitude** é francamente sensível: no mesmo
caso, sobre R$ 480 mil de receita anual, a 8,8% a empresa absorve R$ 22.536/ano
e negocia 7,83% de reajuste; a 11,3%, R$ 30.336/ano e 10,53%. São duas conversas
diferentes na mesa com o cliente, e é assim que o documento as apresenta.

Dentro de uma faixa estreita a insensibilidade se mantém: variar entre 11,3% e
11,4% move a carga em 0,08 ponto percentual e não troca a saída.

O que troca a saída com mais força é `cred` — a fração das compras que gera
crédito —, que é estimada, não apurada. Isso é um achado do artefato e entra
como premissa declarada no documento entregue ao fundador.

As duas grades estão em `testes/rodar-tudo.mjs` (seções 4b e 4c) e rodam na
suíte, com travas que acusam se a contagem zerar ou se aparecer uma mudança na
direção contrária.

---

## 6. O que o motor declara não saber

Esta seção existe porque um artefato que não declara seus limites não é
auditável. Os itens abaixo estão registrados no próprio código-fonte.

**A antinomia do crédito.** O art. 23, §1º-A e o art. 47, §9º da LC 214/2025
admitem leituras divergentes quanto à extensão do crédito que o adquirente
aproveita. O motor adota uma leitura e **declara a concorrente** no documento,
ao lado da conclusão, consignando que a escolha é técnica de quem assina.

**A alíquota efetiva nas faixas baixas.** Há registro, no código, de que o uso
da alíquota nominal do topo da faixa superestima a efetiva em parte dos casos,
com erro medido de até 16% no `dDAS` em uma configuração específica (Anexo IV,
quinta faixa) e 2,7% das saídas trocando. É limitação conhecida e documentada.

**`rq = 0` produz infinito.** Sem receita qualificada, `re = cl ÷ 0` é infinito
— e isso está **correto**: nenhum número finito seria verdade. O valor é
convertido em nulo na fronteira de persistência, para não ser gravado como zero
nem impresso como "Infinity%".

**O regime é semestral e as regras mudam.** A Resolução CGSN 186/2026 fixou os
prazos de 2027; a 194/2026 os alterou cinco meses depois. O artefato separa a
decisão (premissas, ponto de virada, revisão) do cálculo, e **a versão usada em
cada caso fica registrada** — ver a seção seguinte.

---

## 7. Como um terceiro verifica

Três mecanismos, e os três são requisito da pesquisa, não zelo de engenharia.

**O carimbo.** Cada estudo emitido grava a versão do motor, o hash do arquivo
compilado servido naquele dia e a versão das regras vigentes. Com o repositório
público, um revisor recompila aquela versão, confere o hash e refaz o cálculo.

**O congelamento.** Os documentos emitidos guardam as premissas e os resultados
em instantâneo. Reimprimir um estudo de setembro em março devolve o documento de
setembro, mesmo que o motor e os parâmetros tenham mudado.

**A suíte.** O repositório roda 487 verificações automáticas, das quais 80 sobre
o motor. Parte delas são **travas de sabotagem**: o teste altera deliberadamente
o código e falha se a alteração não for detectada — é a forma de verificar que o
teste testa alguma coisa. A suíte não valida o conteúdo tributário; verifica que
o artefato faz o que está descrito aqui e que não regride.

**O código é aberto.** O módulo de abertura é publicado com licença aberta, e as
regras serão mantidas até o fim da transição, em 2033.

---

## 8. O que muda para a pesquisa

Duas adequações, as duas previstas no cronograma para abril–maio de 2027, antes
do congelamento.

### 8.1 O estudo de abertura precisa chamar o motor de decisão

Hoje o módulo de abertura usa o comparador de carga, que elege o regime de menor
custo próprio. Como o regime híbrido quase sempre custa mais, o resultado é quase
sempre "Simples unificado" — e a pergunta da pesquisa fica sem resposta.

Exemplo medido, mesmo caso, pelos dois módulos:

| | resposta |
|---|---|
| comparador de carga | "Simples Nacional unificado, estável nos três cenários" |
| motor de decisão | **S3 · zona de fronteira** — `re` 8,3%, `re_liquido` 7,6% contra `fc` 7,3%, folga de −0,28 ponto |

O segundo é o que instrumenta a proposição de design sobre o cliente na decisão.
O primeiro é silencioso justamente sobre ela.

### 8.2 As três entradas categóricas, na abertura

| entrada | situação na abertura | efeito na decisão |
|---|---|---|
| `exig` cliente já exigiu crédito | **não há cliente ainda** | nenhum — medido em 1.728 casos |
| `conc` concorrentes fora do Simples | respondível pelo setor | nenhum — idem |
| `preco` poder de preço | **mais respondível**: define-se o preço de lançamento, não se renegocia contrato | **único com efeito** |

A preocupação inicial — de que o motor dependeria de informação que não existe
na abertura — **não se confirmou na medição**. As duas entradas sem resposta não
afetam o resultado.

**Decisão de desenho adotada.** O instrumento coleta as três entradas, e usa
uma. `conc` e `exig` passam a ser **variáveis de pesquisa, não de decisão**:
ficam registradas no caso, não entram na árvore, e servem à comparação entre
casos prevista no método — por que casos com premissas parecidas decidiram
diferente. `exig` é reformulada para o contexto de abertura: em vez de "o
cliente já exigiu crédito integral", pergunta-se se **há cliente PJ identificado
que aproveite crédito**, respondível por quem já tem prospecção.

Custam duas perguntas de resposta imediata, não alteram nenhuma saída, e
entregam duas covariáveis baratas a um desenho com poucos casos. A alternativa
considerada e descartada era criar um modo "abertura" no motor, que exigiria
mudança de código e teste sem produzir nada que o registro simples não produza.

Resta um achado de medida, e ele é de instrumento, não de cálculo: **a escala de
`preco` oferece precisão falsa.** Os valores 0 e 1 produzem distribuições de
saída idênticas, assim como 2 e 3. O que a árvore lê é a fronteira `≤ 1` contra
`≥ 2`:

```
preco=0:  S1 1340 · S2 260 · S3 128 · S4  0
preco=1:  S1 1340 · S2 260 · S3 128 · S4  0     idêntico a 0
preco=2:  S1 1340 · S2   0 · S3 328 · S4 60
preco=3:  S1 1340 · S2   0 · S3 328 · S4 60     idêntico a 2
```

Pedir ao fundador que escolha numa escala de quatro pontos quando apenas uma
divisa importa introduz ruído numa entrada que responde por 15% das trocas de
saída — o que, num instrumento de pesquisa, é problema de medida. A escala é
substituída por uma pergunta de duas alternativas, com redação ajustada ao
contexto de abertura: define-se o preço de lançamento, não se renegocia contrato
vigente.

---

## Referências normativas

BRASIL. Emenda Constitucional nº 132, de 20 de dezembro de 2023.

BRASIL. Lei Complementar nº 214, de 16 de janeiro de 2025.

BRASIL. Lei Complementar nº 123, de 14 de dezembro de 2006.

COMITÊ GESTOR DO SIMPLES NACIONAL. Resolução CGSN nº 186, de 9 de abril de 2026.

COMITÊ GESTOR DO SIMPLES NACIONAL. Resolução CGSN nº 194, de 25 de setembro de
2026. Diário Oficial da União, 28 set. 2026.

TRIBUNAL DE CONTAS DA UNIÃO. Acórdão 2933/2026, de 28 de outubro de 2026.
Alíquota de referência da CBS para 2027.
