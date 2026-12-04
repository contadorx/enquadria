# Roadmap — a ferramenta de estudo de abertura em WordPress + PHP

Documento de arquitetura e cronograma para migrar o módulo de abertura do
Enquadria (Next.js + Supabase) para uma stack WordPress + PHP + MySQL, como
instrumento da pesquisa descrita em `projeto-enquadria-v13`.

Escrito em 03/12/2026. Decisões tomadas com o projeto v13 à vista.

---

## Por que WordPress, e o argumento que decide

Eu era contra, e mudei de posição ao ler duas frases do projeto.

> "o código aberto permite que um escritório ou entidade contábil assuma a
> manutenção" — seção 5
>
> "O autor mantém as regras atualizadas até o fim da transição, em **2033**" — seção 5

Isso não é promessa de software: é promessa de **manutenibilidade por sete anos,
com entrega a não-especialistas**. E aí a pergunta deixa de ser "qual stack é
melhor" e passa a ser "qual stack uma entidade contábil consegue assumir em
2031".

Quem mantém Next.js + Supabase em 2031? Precisa contratar especialista.
Quem mantém PHP + MySQL em hospedagem compartilhada? Qualquer freelancer do
país. **WordPress é a stack mais transferível do Brasil**, e a transferência
está escrita no projeto como entregável.

Os outros dois argumentos são menores, mas somam:

- **escala minúscula** — 4 a 6 escritórios, 15 a 25 aberturas, mínimo de 8 casos
  completos (seção 4.2). Não há argumento de desempenho para nada sofisticado.
- **sem vínculo com fornecedor** — "sem ligação com atividade comercial do autor"
  (seção 5). Hospedagem própria é mais limpa na seção de conflito de interesse
  do que um projeto gratuito num SaaS que pode mudar de política.

### E o que estava me travando: o Supabase gratuito pausa

Conferido em 03/12/2026 na página de preços da Supabase: **projetos gratuitos
são pausados após 1 semana de inatividade**, e o religamento é **manual**, pelo
painel.

Para um instrumento cujos participantes chegam esparsos de agosto a dezembro de
2027, isso significa que **cada participante bate num link morto**. Não é
inconveniente de desenvolvimento: é o campo não acontecendo.

---

## A arquitetura, e a divisão que a torna segura

```
WordPress  (hospedagem compartilhada já paga)
│
├── site público · guia · curso ........ WP nativo — onde ele ganha de qualquer
│                                        coisa que a gente escreva
├── auth: cadastro, login, senha ........ WP nativo
│
└── plugin  enquadria-abertura
    ├── motor.min.js  (7,8 KB gzip) .... roda NO NAVEGADOR, intocado
    ├── PHP ............................. guarda e renderiza. ZERO regra fiscal.
    └── MySQL ........................... 4 tabelas
```

**A regra que não se quebra: nenhuma regra fiscal em PHP.** Nunca. A alíquota, a
partilha por anexo e faixa, o fator R, os três cenários, o ponto de virada, o
crédito do adquirente — tudo isso é calculado pelo JavaScript compilado do
`lib/motor.ts`, no navegador. O PHP recebe o resultado pronto e o guarda.

### Por que essa divisão resolve as três objeções que eu tinha

**1. A reescrita do motor arruinaria a pesquisa — então não se reescreve.**

Medido em 03/12/2026: `lib/motor.ts` + `lib/abertura.ts` + `lib/triagem.ts` +
`lib/projecao.ts` + `lib/comparativo.ts` compilam para **5 arquivos JS
autocontidos, 98 KB, com zero import externo**. Em bundle único: **22,9 KB
minificado, 7,8 KB com gzip**.

Rodado fora do Next, sem banco e sem rede, devolve exatamente o que a Etapa 2 do
protocolo pede:

| o que o protocolo pede (seção 2.2) | o que o motor já devolve |
|---|---|
| três cenários de receita | `cenarios[3]` — "Se vier 40% menos", "Como você projetou", "Se crescer 50%" |
| a carga própria em cada regime | `recomendado.total`, `.sobre_receita`, `.composicao` |
| **o crédito do cliente** | `recomendado.credito_ao_cliente` |
| o fator R | `fator_r` — `atual`, `folha_alvo_anual`, `prolabore_extra_mensal`, `custo_extra_anual`, `economia_anual` |
| as premissas marcadas | `premissas` — `cbs`, `ibs`, `icms`, `iss`, `presuncao_irpj`, `presuncao_csll` |
| o ponto de virada | `estavel` (booleano) — **é o que falta virar número; ver Fase 2** |

**2. A suíte de 487 verificações sobreviveria?** As que importam, sim — porque
testam o motor, e o motor não é portado. As 80 asserções da suíte do motor, mais
as de abertura, projeção e triagem, continuam rodando em Node contra o mesmo
código-fonte TypeScript. O que morre é o que audita rotas e páginas do SaaS, que
não vai existir.

Isso é ativo de método: "o instrumento tem N verificações automáticas, incluindo
travas que sabotam o próprio código e exigem ser pegas" é frase para capítulo de
método. "Confie em mim" não é.

**3. A RLS, que o MySQL não tem.** Era a minha objeção mais forte, e o projeto a
desarma — não por engenharia, por desenho de pesquisa:

> "nenhum valor em reais ou dado que identifique a empresa sai do escritório"
> — seção 4.5
>
> "Registro da abertura: ... **sem nome nem CNPJ**" — seção 4.3

O instrumento **não guarda carteira de clientes**. Guarda casos
de-identificados. O risco de vazamento entre escritórios cai de "a carteira de
terceiros" para "registros anônimos de caso" — grave ainda, mas de outra ordem.
E o número de consultas a proteger cai de 485 para cerca de 20, todas numa
classe de acesso única e obrigatória (ver Fase 1).

---

## As quatro tabelas

Derivadas das cinco etapas do protocolo (seção 2.2) e dos instrumentos
(seção 4.3). Quarenta e nove tabelas do SaaS viram quatro.

### `ea_casos` — a Etapa 1, e a medida "antes"

```
id, codigo (único, sem nome nem CNPJ), escritorio_id (wp_users.ID),
setor, perfil_clientes_pct_pj, receita_projetada_mensal,
folha_mensal, prolabore_mensal, anexo_pretendido,

-- a classificação automática: a escolha existe?
escolha_existe (bool), escolha_motivo (text),
  -- não existe quando: vende só ao consumidor, fora do Simples por lei, MEI
  -- ou quando os critérios de exclusão da seção 4.2 se aplicam
tipo_excluido (text, nulo)
  -- 'filial', 'grupo_existente', 'cnpj_contratante_unico'

-- A MEDIDA "ANTES" (seção 4.3): preenchida na triagem, ANTES de o fundador
-- ver o estudo. Travada contra edição depois que o estudo é gerado.
regime_pretendido, regime_pretendido_porque, antes_registrado_em,

criado_em, triagem_em, estudo_em, reuniao_em, termo_em, revisao_em
  -- os seis horários medem FIDELIDADE ao protocolo (seção "para a pesquisa")
```

### `ea_estudos` — a Etapa 2, com o carimbo

```
id, caso_id, entrada_json, resultado_json,
  -- o resultado INTEIRO do motor, congelado. É o que reimprime igual em 2028.
cenarios_aliquota_json,  -- os DOIS cenários (seção 4.4, riscos)
ponto_de_virada_json,    -- receita, % PJ e folha em que a resposta muda
motor_versao,            -- 'MOTOR_VERSAO' do bundle
motor_hash,              -- sha256 do motor.min.js servido naquele dia
regras_versao,           -- a versão das regras vigentes
gerado_em
```

> **O carimbo é requisito do projeto, não zelo meu.** Seção 4.4, tabela de
> riscos: *"a ferramenta é atualizada e a versão usada em cada caso fica
> registrada"*. O `motor_hash` é o que faz isso ser verificável por terceiro: em
> 2029, com o repositório público, qualquer um recompila o bundle daquela versão,
> compara o hash e refaz o estudo.

### `ea_termos` — a Etapa 4

```
id, caso_id, regime_escolhido, premissas_json, ponto_de_virada_json,
gatilho_receita_pct (30), gatilho_perfil_clientes, gatilho_folha_fator_r,
proxima_janela (date),

-- "pede ao fundador que explique a escolha com as próprias palavras" (2.2)
explicacao_do_fundador (text),

aceite_em, aceite_ip, aceite_hash, documento_html (congelado)
```

Aceite simples, como o plano previu. ZapSign fica opcional e fora do caminho
crítico — a seção 4.5 não exige assinatura qualificada, exige registro.

### `ea_revisoes` — a Etapa 5

```
id, caso_id, janela ('2027-09' | '2028-03' | '2028-09'),
receita_realizada_media_mensal, meses_de_faturamento,
perfil_clientes_pct_pj_atual, folha_mensal_atual,

gatilho_receita (bool), gatilho_perfil (bool), gatilho_folha (bool),
confronto_registrado (bool),
  -- "Uma escolha mantida só conta como revista se o registro mostrar o
  --  confronto entre premissas e realizado" (seção 4.3)
escolha_revista (bool), decisao_nova, observacao,
registrado_em
```

As quatro situações da seção 4.4 saem de `gatilho_* × escolha_revista`,
calculadas na leitura — não gravadas, para não poderem divergir.

### A exportação anônima

Uma view somando as quatro tabelas, em CSV: entradas, cenários, regime
escolhido, termo, revisão, **os horários de cada etapa** e o tempo por abertura.
Sem `codigo` reversível, sem IP, sem texto livre que possa identificar.

---

> **⚠ O sequenciamento abaixo foi corrigido em 03/12/2026.** As fases punham as
> telas em junho e julho, e o motor em abril e maio. As duas coisas estão
> erradas: a etapa 2 do projeto avalia o instrumento em junho, então ele precisa
> estar pronto em maio; e as telas renderizam a saída do motor, então o motor
> vem antes, não depois. A arquitetura deste documento continua valendo — o
> calendário não. Ver `plano-de-construcao-2027.md`.

## As fases, encaixadas no cronograma do projeto

O cronograma da seção 7 é a restrição, não uma sugestão. As fases abaixo caem
dentro dele.

### Fase 0 · até 14/12/2026 — **nada de porte**

Só o bloco que já está em andamento no Next + Supabase: tirar cobrança, tirar o
muro, atualizar o calendário, a alíquota com fonte, o texto.

> **CORRIGIDO EM 04/12/2026.** Este parágrafo mandava criar um "projeto Supabase
> novo, grátis" e, antes de mandar as cartas, "abrir o app uma vez para acordar
> o projeto pausado".
>
> Isso contradiz a seção que justifica este documento inteiro, duas páginas
> acima: o porte existe PORQUE o Supabase gratuito pausa e o participante bate
> num link morto. Resolver com "abrir o app antes" é confiar que ninguém chega
> fora da hora — que é precisamente o risco que o porte remove.
>
> E a premissa era falsa nesta conta: a organização está no plano **Pro**, onde
> projeto não pausa e **custa por mês**.
>
> Além disso não havia prazo. O campo é ago/2027 a mar/2028 e o primeiro usuário
> externo é de junho/2027, sobre casos fictícios. **Nenhum projeto Supabase novo
> será criado.** O que sobrou de útil — o bucket em migration e a validação da
> cadeia — está em `plano-de-construcao-2027.md`, na seção da A4 cancelada.

O `0001_baseline_reconstruido.sql` segue sendo a referência de schema: ele
aplica 52 de 52 migrations num Postgres limpo, duas vezes, e é o que a W2 tem de
espelhar em MySQL.

Começar o porte agora gastaria os 10 dias que o projeto reserva para o texto.

### Fase 1 · mar/2027 — a casca, sem regra nenhuma

Coincide com "Ingresso; disciplinas; submissão ao Comitê de Ética". Período de
risco baixo, e o campo não depende disso.

1. WordPress na hospedagem, tema mínimo, site público migrado (home, guia, FAQ,
   como funciona). Sem painel ainda.
2. Esqueleto do plugin: as 4 tabelas, a classe de acesso, as telas vazias.
3. **A classe de acesso, e ela é a peça de segurança inteira.** Uma só, com
   `escritorio_id` injetado de `get_current_user_id()` e nenhuma forma de
   passá-lo por parâmetro. Mais um teste que proíbe SQL fora dela — o
   equivalente, em PHP, do que a RLS fazia de graça.
4. O motor como asset: build do bundle no repositório TypeScript, hash gravado.

### Fase 2 · abr–mai/2027 — o motor, **no repositório TypeScript**

O cronograma já reserva este período: *"ajuste do motor de regras e atualização
da ferramenta às regras vigentes"*.

**Aqui está a decisão mais importante deste roadmap:** o ajuste do motor
acontece em TypeScript, no repositório atual, com a suíte rodando — e **não** em
PHP, e **não** junto com o porte. Porte e mudança de regra fiscal no mesmo
artefato, na mesma janela, é como se produz um erro de cálculo que ninguém
localiza. Depois do ajuste, recompila o bundle e o plugin passa a servir o novo
hash.

O que entra neste período, pela lista de adequações:

- **o ponto de virada como número**, não como `estavel` booleano: em que
  receita, em que % de vendas a PJ e em que folha a resposta muda. É a dimensão
  3 da rubrica (seção 3.4) e a proposição 1 (seção 3.5) — sem ele, a pesquisa
  mede uma coisa que a ferramenta não mostra.
- **os dois cenários de alíquota** (11,3% de referência do TCU × a efetivamente
  cobrada), com data e fonte. Já decidido e em execução na Fase 0.
- **`% de vendas a empresas`** em vez de sim/não: a entrada hoje é
  `vende_para_pj: boolean`, e a rubrica e a análise pedem a parcela
  (seções 3.4, 4.4).
- **o nome do negócio opcional**: `ENTRADA_PADRAO` já aceita vazio; a exigência
  está na interface. Seção 4.3 manda registrar sem nome nem CNPJ.
- **a classificação "a escolha existe?"**, incluindo os critérios de exclusão da
  seção 4.2 (filial, grupo existente, CNPJ de contratante único).

### Fase 3 · jun–jul/2027 — as telas, e o congelamento

Coincide com a Etapa 2 do projeto: 8 a 12 contadores aplicam o protocolo a três
casos fictícios, comentando em voz alta.

As telas, nessa ordem — cada uma é uma etapa do protocolo:

1. triagem + a medida "antes"
2. estudo de uma página (o motor no navegador; PHP só grava)
3. roteiro de reunião — hoje é um `.docx` do curso, vira tela
4. termo com os três gatilhos + a explicação do fundador
5. revisão (fica pronta, usada só em 2028)
6. exportação anônima em CSV

**Congelamento no fim de julho**, com o hash do motor registrado. Da Etapa 3 em
diante, só correção de defeito — e cada correção vira uma linha no carimbo.

### Fase 4 · ago/2027 a mar/2028 — campo, código parado

Nada de funcionalidade nova. O instrumento avaliado tem de ser o mesmo do começo
ao fim do campo.

### Fase 5 · depois da defesa — a entrega

Repositório público com licença MIT, instruções de instalação para hospedagem
compartilhada, e o relatório técnico com DOI. É aqui que a promessa de 2033 se
cumpre ou não.

---

## O que NÃO se porta

Pela própria lista do plano, e vale repetir porque é o que torna o porte viável:

**Sai:** cobrança e planos · agente de vendas · propostas comerciais · régua de
indicação · e-mails de venda · NPS · anuário.

**Fica de fora do escopo, sem precisar apagar:** triagem da carteira · laudos de
carteira · radar de normas. Continuam no repositório Next, que segue existindo
para o que não é pesquisa.

Quarenta e nove tabelas viram quatro porque três quartos do produto não é o
instrumento.

---

## Três coisas do projeto que precisam de decisão sua

### 1. ⚠️ O lembrete da revisão contradiz o método

O plano de adequações prevê: *"Etapa 5 – Revisão: um lembrete para o contador na
janela de março."*

O projeto diz o contrário, na seção 4.3:

> "O registro é coletado depois do fim da janela, e **o pesquisador não lembra
> escritório nem fundador da revisão, para que ela não aconteça por causa da
> pesquisa**."

Se a ferramenta — que é o instrumento do pesquisador — manda o e-mail em março de
2028, a taxa de revisão medida pode ser atribuída ao lembrete, e não ao termo com
gatilhos. É exatamente a proposição 3 que se perde: *"um termo com as premissas,
o ponto de virada e a data da próxima janela cria um ponto marcado de revisão"*.
O termo é a intervenção; o lembrete seria uma segunda, não descrita no projeto.

**Dois caminhos, e a escolha é sua:**

**A.** O lembrete fica **desligado** na versão da pesquisa. O termo informa a data
e é só isso que atua. Mede a proposição como ela está escrita.

**B.** O lembrete faz parte do artefato, e o projeto passa a dizer isso — algo
como *"o termo e o lembrete automático na janela seguinte compõem o ponto marcado
de revisão"*. Aí a intervenção é maior, e o resultado também.

**Recomendo A**, por dois motivos: é o que o texto atual sustenta, e é o
resultado mais defensável — se a revisão acontece só com o termo, o achado é mais
forte do que se acontecer com termo mais e-mail. E A é uma decisão de dez minutos
agora; B é uma reescrita de método depois de 14/12.

### 2. A janela de março de 2028 pode não ser a certa

A seção 4.1 diz: *"acompanhamento até a janela de opção de março de 2028, que
vale para julho a dezembro de 2028"*. A seção 2.2 e a introdução tratam as
janelas de setembro e março como regra.

Mas a Resolução CGSN 194/2026 moveu a janela geral de 2026 de 30/09 para 30/10, e
**não achei norma publicada fixando março de 2028**. O código do Enquadria trata
a próxima janela como `proxima_prevista` com `proxima_confirmada: false`, que é o
tratamento honesto.

Como o cronograma inteiro do campo pende dessa data, vale uma frase no projeto
dizendo que a data da janela seguinte depende de publicação e que o desenho
absorve o deslocamento — o que a própria tabela de riscos já antecipa para a
regra da opção.

### 3. A citação à USP

A regra que você adotou — *"projeto de pesquisa de mestrado, sem citar a USP até
a aprovação"* — vale para **o aplicativo e o site**. Este documento é a inscrição,
e nomear o programa nele é correto. Não há conflito; registro aqui só para que a
distinção fique escrita antes de alguém aplicar a regra no lugar errado.

---

## O que medir para saber se o porte deu certo

Não "funciona" — isso é fraco. Três critérios verificáveis:

1. **O mesmo caso produz o mesmo estudo nas duas stacks.** Rodar 200 casos
   sintéticos no Next e no WordPress e exigir resultado idêntico, campo por
   campo. Se divergir, o motor foi tocado por engano em algum lugar.
2. **A classe de acesso não tem fuga.** Um teste varre o plugin e falha se
   achar `$wpdb->` fora dela.
3. **O hash do motor servido é o hash registrado.** Uma verificação que compara
   o arquivo em produção com o hash gravado nos estudos daquele dia. É isso que
   sustenta a reprodutibilidade prometida na seção 5.
