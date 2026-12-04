/**
 * O TERMO — recomendação de um lado, decisão do outro.
 *
 * O DEFEITO QUE ISTO CORRIGE: o termo dizia "Decisão: Permanecer" e mais nada.
 * O caso em que todos concordaram e o caso em que o contador recomendou optar e
 * o empresário decidiu o contrário produziam o MESMO documento. A divergência
 * ciente é a única coisa que um termo de ciência precisa capturar, e era
 * exatamente a que faltava.
 *
 * O que esta suíte guarda, em ordem de dano:
 *
 *  1. S5 é recomendação de OPTAR. A função antiga (`decisaoSugerida`) devolvia
 *     "optar" só para S4, e S5 — custo líquido NEGATIVO — voltava como
 *     "permanecer". Era o caso mais forte de optar do produto inteiro.
 *  2. divergir SEM motivo é recusado. Um termo que documenta o conflito e não
 *     a razão é pior que o termo antigo.
 *  3. os pontos a observar são DERIVADOS. Lista genérica em todo termo não é
 *     lida, e a assinatura embaixo dela deixa de significar algo.
 *  4. o cadeado do art. 41 § 5º está na ciência dos efeitos — o termo é o que
 *     se assina.
 */
import {
  recomendacaoDoTermo, pontosAObservar, resolverDecisao, validarDecisao,
  fraseDaDecisao, CIENCIA_DOS_EFEITOS, ROTULO_TIPO,
  nomeCorrompido, AVISO_NOME_CORROMPIDO,
  blocoDoTermo, ehTipoDecisao, decisaoDoSnapshot,
  cienciaDefasada, avisoCienciaDefasada, faltamEssenciais,
} from "./termo.js";
import { PARAMETROS_2027, ehOptar, SAIDAS } from "./motor.js";
/* o conteúdo canônico é o que vira hash e vira assinatura — testar o termo sem
   testar o texto assinado é testar a metade que não é prova */
import { conteudoCanonico, conteudoDaProposta, sha256 } from "./esign.js";

let f = 0;
const ok = (c, m, e) => {
  if (!c) { f++; console.log("FALHOU:", m, e === undefined ? "" : JSON.stringify(e)); }
  else console.log("ok:", m);
};
const A = PARAMETROS_2027.aliquota;

const analise = (x = {}) => ({
  id: "a1", rq: 0.72, ch: 0.0572, cl: 0.0321, re: 0.0446, fc: 0.0629,
  saida: "S4", prioridade: false,
  respostas: { b2b: .8, qual: .9, cred: .35, folha: .2, preco: 3, conc: 0, exig: 0 },
  calculado_em: "2026-08-05T12:00:00Z",
  parametros: { aliquota: A, das: 0.0251, motivo: "Repasse de 4,5% com folga de 2,2 pontos." },
  ...x,
});

/* ═══════════ 1 · a recomendação, e o S5 que voltava errado ═════════════ */
ok(recomendacaoDoTermo(analise({ saida: "S4" })).decisao === "optar", "S4 recomenda optar");
/**
 * A ASSERÇÃO QUE JUSTIFICA TER APAGADO A OUTRA FUNÇÃO. `decisaoSugerida()`
 * devolvia "optar" só para S4 — S5 voltava como "permanecer". S5 é custo
 * líquido NEGATIVO: a empresa paga menos no regime regular sem depender de
 * negociar com ninguém. É o caso mais forte de optar que existe.
 */
ok(recomendacaoDoTermo(analise({ saida: "S5", cl: -0.0093 })).decisao === "optar",
   "S5 TAMBÉM recomenda optar — era o bug da função antiga");
for (const s of ["S1", "S2", "S3"]) {
  ok(recomendacaoDoTermo(analise({ saida: s })).decisao === "permanecer", `${s} recomenda permanecer`);
}
/* a recomendação e o motor não podem discordar sobre o que é "optar" */
for (const s of ["S1", "S2", "S3", "S4", "S5"]) {
  ok((recomendacaoDoTermo(analise({ saida: s })).decisao === "optar") === ehOptar(s),
     `${s}: o termo e o ehOptar() do motor concordam — uma fonte só`);
}

/* ═══════════ 2 · o "baseado em" ════════════════════════════════════════ */
{
  const r = recomendacaoDoTermo(analise());
  ok(r.baseado_em.length >= 2, "a recomendação vem com os fatos que a sustentam", r.baseado_em.length);
  ok(r.baseado_em.some((x) => /Receita qualificada de 72,0%/.test(x)), "com a receita qualificada", r.baseado_em[0]);
  ok(r.baseado_em.some((x) => /Repasse de preço necessário de 4,5%/.test(x)), "e o repasse contra o crédito");
  ok(r.baseado_em.some((x) => /folga de 2,2 pontos/.test(x)),
     "o motivo congelado na análise entra: é a frase mais específica que existe");
  ok(r.titulo.length > 0, "e o título da saída");
}
{
  /* S5 fala de custo negativo, não de repasse — são conversas diferentes */
  const r = recomendacaoDoTermo(analise({ saida: "S5", cl: -0.0093 }));
  ok(r.baseado_em.some((x) => /paga MENOS/.test(x)), "S5: o baseado-em fala do custo negativo");
  ok(!r.baseado_em.some((x) => /Repasse de preço necessário/.test(x)),
     "…e NÃO fala em repasse, que é justamente o que S5 não precisa");
}

/* ═══════════ 3 · os pontos a observar são DERIVADOS ═══════════════════ */
{
  const semPoder = pontosAObservar(analise({ respostas: { ...analise().respostas, preco: 0 } }));
  ok(semPoder.some((x) => /poder de renegociar preço foi declarado como baixo/.test(x)),
     "sem poder de preço, o ponto aparece");
  const comPoder = pontosAObservar(analise());
  ok(!comPoder.some((x) => /declarado como baixo/.test(x)),
     "com poder de preço, NÃO aparece — lista igual em todo termo não é lida");
}
{
  const comConc = pontosAObservar(analise({ respostas: { ...analise().respostas, conc: 1 } }));
  ok(comConc.some((x) => /não cria vantagem — reduz uma desvantagem/.test(x)),
     "concorrente fora do Simples vira ponto, e com a leitura certa");
}
{
  const p = pontosAObservar(analise());
  ok(p.some((x) => /receita vendida a quem aproveita crédito/i.test(x)),
     "as condições de validade do LAUDO entram aqui — uma fonte só, sem chance de divergir");
}
{
  /* faturamento entra quando ele é o que pode virar a resposta */
  const comProj = pontosAObservar(analise({
    parametros: { ...analise().parametros, projecao: { divergem: false, muda_faixa: true, faixa: 3, faixa_projetada: 4, cruza_teto: false } },
  }));
  ok(comProj.some((x) => /da faixa 3 para a 4/.test(x)), "mudança de faixa projetada vira ponto");
  const teto = pontosAObservar(analise({
    parametros: { ...analise().parametros, projecao: { divergem: false, muda_faixa: false, cruza_teto: true } },
  }));
  ok(teto.some((x) => /perde objeto/.test(x)),
     "e cruzar o teto do Simples diz que a decisão perde objeto — não é agravante, é outra conversa");
}

/* ═══════════ 4 · os três estados ═══════════════════════════════════════ */
{
  const rOptar = recomendacaoDoTermo(analise({ saida: "S4" }));
  const rFicar = recomendacaoDoTermo(analise({ saida: "S1" }));
  ok(resolverDecisao("seguir", rOptar) === "optar", "seguir + recomendação de optar = optar");
  ok(resolverDecisao("seguir", rFicar) === "permanecer", "seguir + recomendação de ficar = permanecer");
  ok(resolverDecisao("divergir", rOptar) === "permanecer", "divergir inverte a recomendação");
  ok(resolverDecisao("divergir", rFicar) === "optar", "…nos dois sentidos");
  /**
   * `adiar` resolve para permanecer porque é o que a LEI faz com quem não opta.
   * Mas o tipo fica gravado: no papel os dois dão o mesmo regime; na conversa de
   * março, não dão a mesma conversa.
   */
  ok(resolverDecisao("adiar", rOptar) === "permanecer", "adiar resolve para permanecer — é o que a lei faz");
  ok(resolverDecisao("adiar", rFicar) === "permanecer", "…independentemente do que foi recomendado");
  ok(Object.keys(ROTULO_TIPO).length === 3, "são três estados, e os três têm rótulo");
}

/* ═══════════ 5 · o motivo obrigatório na divergência ══════════════════ */
ok(validarDecisao({ tipo: "seguir", decisao: "optar" }).ok, "seguir não pede motivo");
ok(validarDecisao({ tipo: "adiar", decisao: "permanecer" }).ok, "adiar não exige motivo — mas aceita");
{
  const v = validarDecisao({ tipo: "divergir", decisao: "permanecer" });
  ok(!v.ok, "divergir SEM motivo é recusado");
  ok(/palavras de quem decidiu, não com as suas/.test(v.erro),
     "e o erro diz de quem têm de ser as palavras — é a razão de o campo existir", v.erro);
}
ok(!validarDecisao({ tipo: "divergir", decisao: "permanecer", motivo: "   " }).ok,
   "espaço em branco não é motivo");
ok(!validarDecisao({ tipo: "divergir", decisao: "permanecer", motivo: "não quis" }).ok,
   "e um motivo curto demais também não — ponto final não explica nada");
ok(validarDecisao({ tipo: "divergir", decisao: "permanecer",
                    motivo: "Vamos vender a empresa em 2027 e o comprador pediu para não mexer no regime." }).ok,
   "com uma frase inteira, passa");

/* ═══════════ 6 · a frase do termo ══════════════════════════════════════ */
{
  const rOptar = recomendacaoDoTermo(analise({ saida: "S4" }));
  ok(/acompanha a recomendação/.test(fraseDaDecisao({ tipo: "seguir", decisao: "optar" }, rOptar)),
     "seguir: a frase é simples");
  const div = fraseDaDecisao({ tipo: "divergir", decisao: "permanecer", motivo: "x" }, rOptar);
  ok(/A recomendação técnica foi optar/.test(div), "divergir: a frase registra o que foi recomendado", div);
  ok(/ciente disso, decide permanecer/.test(div), "…e o que foi decidido");
  ok(/O motivo é da empresa/.test(div), "declarando de quem é a razão");
  ok(!/errad|contra a orientação|apesar/i.test(div),
     "e NÃO julga a decisão — termo que soa como reprovação não é assinado");
  const ad = fraseDaDecisao({ tipo: "adiar", decisao: "permanecer" }, rOptar);
  ok(/escolha registrada, e não\s+uma omissão/.test(ad.replace(/\s+/g, " ")) || /não\s*uma omissão/.test(ad),
     "adiar: a frase separa escolha de esquecimento — era o estado que não deixava rastro", ad);
}

/* ═══════════ 7 · a ciência dos efeitos, com o cadeado ═════════════════ */
{
  const txt = CIENCIA_DOS_EFEITOS.join(" ");
  ok(/art\. 41, § 5º/.test(txt), "o cadeado do ressarcimento está no TERMO, não só no laudo");
  ok(/mão única/.test(txt), "dito de forma que quem lê entenda o efeito, não só o dispositivo");
  ok(/crédito integral passa ao cliente AUTOMATICAMENTE/.test(txt), "a regra de sequência está lá");
  ok(/Negocie o reajuste ANTES de optar/.test(txt), "com a instrução, não só o diagnóstico");
  ok(/responsabilidade técnica do profissional/.test(txt) && /decisão e risco da empresa/.test(txt),
     "e a fronteira entre a conta e a negociação");
  /* 15/12 e não 31/10: a Resolução CGSN 194/2026 revogou o prazo antigo, e esta
     trava CRAVAVA o revogado — num documento que o cliente assina. Reapontada
     em 04/12/2026. */
  ok(/15\/12\/2026/.test(txt), "mais a data em que a alíquota é fixada — depois desta janela");
  ok(!/31\/10\/2026/.test(txt), "...e a data revogada NÃO aparece no termo assinado");
  ok(CIENCIA_DOS_EFEITOS.length >= 6, "a lista não encolheu ao ser movida para o módulo", CIENCIA_DOS_EFEITOS.length);
}

/* ═══════════ 8 · nada aqui recalcula ══════════════════════════════════ */
{
  const entrada = analise();
  const copia = JSON.stringify(entrada);
  recomendacaoDoTermo(entrada);
  pontosAObservar(entrada);
  ok(JSON.stringify(entrada) === copia, "montar o termo não altera a análise");
}
{
  /* análise antiga, sem os campos novos, não pode derrubar a folha */
  const velha = { id: "x", rq: null, ch: null, cl: null, re: null, fc: null, saida: null,
                  prioridade: false, respostas: null, calculado_em: null };
  const r = recomendacaoDoTermo(velha);
  ok(r.decisao === "permanecer" && Array.isArray(r.baseado_em),
     "análise sem nada devolve recomendação conservadora e lista vazia, sem lançar");
  ok(Array.isArray(pontosAObservar(velha)), "e os pontos também");
}

/* ═══════════ 9 · o nome corrompido ════════════════════════════════════
 * Encontrado em produção: 6 de 95 empresas com "Ribeir\uFFFDo" no lugar de
 * "Ribeirão". O nome entra no conteúdo que é HASHEADO e assinado — a assinatura
 * garante que ninguém mexeu depois, não que estava certo.
 * ══════════════════════════════════════════════════════════════════════════ */
ok(nomeCorrompido("Cabos e Condutores Ribeir\uFFFDo Ltda"), "pega o caractere de substituição");
ok(nomeCorrompido("Gr\u00C3\u00A1fica Ipiranga"), "e o UTF-8 lido como latin-1 (Ã seguido de alto)");
ok(!nomeCorrompido("Cabos e Condutores Ribeirão Ltda"), "acento CORRETO não é acusado — falso positivo aqui seria pior");
ok(!nomeCorrompido("Padaria Pão da Vila Ltda") && !nomeCorrompido("Gráfica Ipiranga Indústria Ltda"),
   "nem ã, á, ú, ç — a empresa brasileira tem acento e isso é normal");
ok(!nomeCorrompido("") && !nomeCorrompido(null) && !nomeCorrompido(undefined),
   "vazio e nulo não são corrupção");
ok(/entra no conteúdo que é\s+assinado/.test(AVISO_NOME_CORROMPIDO.replace(/\s+/g, " ")) ||
   /entra no conteúdo que é assinado/.test(AVISO_NOME_CORROMPIDO),
   "o aviso diz POR QUE importa — sem isso vira mais um alerta ignorado");
ok(/não que ele estava certo/.test(AVISO_NOME_CORROMPIDO),
   "e desfaz a ilusão de que a assinatura conserta o conteúdo");


/* ═══════════ 10 · O BLOCO CONGELADO — a ligação que faltava ═══════════════
 *
 * As funções deste módulo existiam e NÃO CHEGAVAM AO PAPEL: `FolhaTermo`
 * aceitava `recomendacao`, `pontos`, `tipo_decisao` e `motivo_divergencia`, e
 * nenhuma das três páginas passava. A rota nunca gravou as colunas. Deploy do
 * jeito que estava mostraria só a lista de ciência crescendo de 4 para 7 itens.
 *
 * O que quebrou não foi o cálculo — foi o FIO. Esta seção guarda o fio.
 * ══════════════════════════════════════════════════════════════════════════ */
{
  const optar = analise({ saida: "S4" });

  ok(ehTipoDecisao("seguir") && ehTipoDecisao("divergir") && ehTipoDecisao("adiar"),
     "os três estados são aceitos");
  ok(!ehTipoDecisao("optar") && !ehTipoDecisao("") && !ehTipoDecisao(null) && !ehTipoDecisao(undefined),
     "e nada mais é — corpo de requisição não é fonte confiável de tipo");

  const seguir = blocoDoTermo(optar);
  ok(seguir.tipo_decisao === "seguir" && seguir.decisao === "optar",
     "sem tipo, o padrão é seguir a recomendação");
  ok(seguir.recomendacao.decisao === "optar" && seguir.recomendacao.baseado_em.length > 0,
     "e o bloco traz a recomendação inteira, com o baseado em");
  ok(seguir.pontos.length > 0, "e os pontos a observar vêm junto");

  const div = blocoDoTermo(optar, "divergir", "A empresa está em negociação de venda.");
  ok(div.decisao === "permanecer" && div.recomendacao.decisao === "optar",
     "divergir INVERTE a decisão sem mexer na recomendação — é esse par que o termo precisa registrar");
  ok(div.motivo_divergencia === "A empresa está em negociação de venda.", "e guarda o motivo");

  const adiar = blocoDoTermo(optar, "adiar");
  ok(adiar.decisao === "permanecer" && adiar.tipo_decisao === "adiar",
     "adiar resolve para permanecer (é o que a lei faz com quem não opta) e o TIPO sobrevive");
  ok(blocoDoTermo(optar, "adiar", "   ").motivo_divergencia === null,
     "motivo só de espaço vira nulo — string em branco no banco finge que houve razão");

  /* a decisão NUNCA é recebida pronta: derivar é o que impede gravar o
     contrário da recomendação sem registrar que houve divergência */
  const permanecer = analise({ saida: "S1" });
  ok(blocoDoTermo(permanecer, "divergir", "quero entregar crédito ao cliente grande").decisao === "optar",
     "e a inversão vale nos dois sentidos — divergir de 'permanecer' é optar");
}

/* ═══════════ 11 · LER O SNAPSHOT — uma função, três páginas ═══════════════
 * O dossiê do contador, a via do cliente e a tela de assinatura leem o MESMO
 * snapshot. Se cada uma ler do seu jeito, o cliente lê uma coisa e assina
 * outra — que foi exatamente o estrago da lista de ciência duplicada.
 * ══════════════════════════════════════════════════════════════════════════ */
{
  const bloco = blocoDoTermo(analise({ saida: "S5" }), "divergir", "o sócio quer esperar o balanço");
  const snap = {
    congelado_em: "2026-08-05T12:00:00Z",
    decisao: bloco.decisao,
    recomendacao: bloco.recomendacao,
    pontos: bloco.pontos,
    tipo_decisao: bloco.tipo_decisao,
    motivo_divergencia: bloco.motivo_divergencia,
    laudo: { token: "abc-123", numero: 4 },
  };
  const lido = decisaoDoSnapshot(snap);
  ok(lido.recomendacao?.decisao === "optar" && lido.tipo_decisao === "divergir",
     "o que foi congelado é o que volta");
  ok(lido.motivo_divergencia === "o sócio quer esperar o balanço", "inclusive o motivo");
  ok(lido.pontos.length === bloco.pontos.length, "e os pontos, na mesma quantidade");
  ok(lido.laudo_url === "/laudo/abc-123" && lido.laudo_numero === 4,
     "o laudo vira link — o termo sem a memória de cálculo é opinião");

  /* TERMO ANTIGO: emitido antes de 05/08, sem nada disso. Ele NÃO pode ser
     completado com o que sabemos hoje — é prova do que foi assinado. */
  const velho = decisaoDoSnapshot({ decisao: "permanecer", clausulas: ["x"], empresa: {} });
  ok(velho.recomendacao === null && velho.tipo_decisao === null && velho.pontos.length === 0,
     "termo anterior volta vazio, e a folha sai como saía — sem inventar recomendação");
  ok(decisaoDoSnapshot(null).recomendacao === null && decisaoDoSnapshot(undefined).pontos.length === 0,
     "snapshot ausente não derruba a página");

  /* meia recomendação no papel é PIOR que nenhuma, porque parece completa */
  ok(decisaoDoSnapshot({ recomendacao: { decisao: "optar" } }).recomendacao === null,
     "recomendação sem o baseado_em é recusada inteira");
  ok(decisaoDoSnapshot({ recomendacao: "optar" }).recomendacao === null,
     "e string no lugar do objeto também");
  ok(decisaoDoSnapshot({ tipo_decisao: "qualquer", pontos: [1, "vale", null] }).tipo_decisao === null &&
     decisaoDoSnapshot({ pontos: [1, "vale", null] }).pontos.length === 1,
     "tipo inválido vira nulo e só texto sobrevive na lista de pontos");
  ok(decisaoDoSnapshot({ laudo: { numero: 7 } }).laudo_url === null,
     "laudo sem token não vira link quebrado");
}

/* ═══════════ 12 · O MOTIVO ENTRA NO HASH ═════════════════════════════════
 *
 * É o ponto do documento novo. Um termo que registra "decidiu diferente do
 * recomendado" com a razão FORA do conteúdo assinado deixa de fora justamente
 * a linha contestável: o empresário assina a decisão e não assina o motivo.
 * Seis meses depois, o motivo é o único trecho que alguém questiona.
 * ══════════════════════════════════════════════════════════════════════════ */
{
  const base = { empresa: "Padaria Pão da Vila Ltda", cnpj: "11222333000181", clausulas: ["um", "dois"] };

  /* O GABARITO ESCRITO À MÃO, conferido de fora. Sem ele, um refactor do
     construtor passaria despercebido — e ele produz o texto que vira assinatura. */
  const esperado = [
    "TERMO DE CIÊNCIA E DECISÃO — IBS/CBS",
    "EMPRESA: Padaria Pão da Vila Ltda",
    "CNPJ: 11222333000181",
    "DECISÃO: PERMANECER no regime tradicional do Simples Nacional",
    "CIÊNCIA:",
    "1. um",
    "2. dois",
  ].join("\n");
  ok(conteudoCanonico({ ...base, decisao: "permanecer" }) === esperado,
     "sem os campos novos, a string sai byte a byte como saía antes de 05/08 — assinatura antiga continua fechando");

  const semMotivo = conteudoCanonico({
    ...base, decisao: "permanecer", recomendacao: "optar", tipo_decisao: "divergir",
  });
  const comA = conteudoCanonico({
    ...base, decisao: "permanecer", recomendacao: "optar", tipo_decisao: "divergir",
    motivo: "a empresa está em negociação de venda",
  });
  const comB = conteudoCanonico({
    ...base, decisao: "permanecer", recomendacao: "optar", tipo_decisao: "divergir",
    motivo: "o banco exige o regime atual até o fim do covenant",
  });

  ok(semMotivo.includes("RECOMENDAÇÃO TÉCNICA: OPTAR") && semMotivo.includes("TIPO DA DECISÃO: divergir"),
     "a recomendação e o tipo entram no texto assinado");
  ok(semMotivo.indexOf("RECOMENDAÇÃO") < semMotivo.indexOf("DECISÃO:"),
     "e a recomendação vem ANTES da decisão — é a ordem de leitura do papel");
  ok(sha256(comA) !== sha256(comB),
     "motivos diferentes produzem hashes diferentes — trocar a razão depois quebra a assinatura");
  ok(sha256(comA) !== sha256(semMotivo), "e acrescentar o motivo também muda o hash");
  ok(sha256(comA) === sha256(conteudoCanonico({
       ...base, decisao: "permanecer", recomendacao: "optar", tipo_decisao: "divergir",
       motivo: "  a empresa está em negociação de venda  ",
     })),
     "espaço nas pontas não muda o documento — o mesmo termo não pode ter dois hashes");
  ok(sha256(conteudoCanonico({ ...base, decisao: "permanecer" })) ===
     sha256(conteudoCanonico({ ...base, decisao: "permanecer", motivo: "   ", tipo_decisao: null })),
     "motivo em branco e tipo nulo não vazam para o texto");
}

/* ═══════════ 13 · A LISTA DE CIÊNCIA CONGELADA ═══════════════════════════
 *
 * O DEFEITO, visto numa tela de assinatura em 05/08/2026. As três superfícies
 * imprimiam a constante VIVA em vez da lista gravada no snapshot. No dia em que
 * a lista cresceu de 4 para 7 itens, os 21 termos já emitidos passaram a ser
 * EXIBIDOS com 7 cláusulas — e o hash deles cobre 4.
 *
 * DOIS JÁ ESTAVAM ASSINADOS. O papel passou a mostrar que o signatário deu
 * ciência do cadeado do art. 41 § 5º, e ele não deu: aquele texto não existia
 * quando ele assinou. O erro anda na PIOR direção — o documento diz mais do que
 * foi aceito.
 * ══════════════════════════════════════════════════════════════════════════ */
{
  const QUATRO = ["um", "dois", "três", "quatro"];

  ok(decisaoDoSnapshot({ clausulas: QUATRO }).clausulas.length === 4,
     "a lista congelada volta como foi gravada, não como está hoje");
  ok(decisaoDoSnapshot({ clausulas: QUATRO }).clausulas.join("|") === QUATRO.join("|"),
     "e com o texto exato — é ele que entrou no hash");
  ok(decisaoDoSnapshot({}).clausulas === null && decisaoDoSnapshot({ clausulas: [] }).clausulas === null,
     "termo anterior ao snapshot volta nulo, e aí a constante viva é o que há");
  ok(decisaoDoSnapshot({ clausulas: "quatro" }).clausulas === null &&
     decisaoDoSnapshot({ clausulas: [1, "vale", null] }).clausulas.length === 1,
     "lixo no lugar da lista não vira cláusula");

  /* o aviso é para o CONTADOR, e muda conforme já tenha assinatura */
  ok(cienciaDefasada(QUATRO), "4 itens contra os 7 de hoje é lista defasada");
  ok(!cienciaDefasada(CIENCIA_DOS_EFEITOS), "a lista atual não é defasada");
  ok(!cienciaDefasada(null), "termo sem lista congelada não é acusado de defasado");

  const pendente = avisoCienciaDefasada(QUATRO, false);
  const assinadoJa = avisoCienciaDefasada(QUATRO, true);
  ok(/emita um novo antes de colher a assinatura/.test(pendente),
     "pendente: o conselho é emitir de novo ANTES da assinatura");
  ok(/não deve ser substituído nem reescrito/.test(assinadoJa),
     "assinado: o documento continua valendo e NÃO se reescreve — reescrever prova é destruí-la");
  ok(/cadeado do ressarcimento/.test(pendente) && /cadeado do ressarcimento/.test(assinadoJa),
     "e os dois dizem O QUE ficou de fora, senão o aviso não ajuda a decidir");
  ok(!/\d+ itens/.test(pendente),
     "e NÃO contam itens: '5 de 8' não ajuda ninguém a decidir se vale reemitir");
  ok(avisoCienciaDefasada(CIENCIA_DOS_EFEITOS, false) === null &&
     avisoCienciaDefasada(null, true) === null,
     "sem defasagem não há aviso — alerta que aparece sempre não é lido");
}


/* ═══════════ 14 · A DECISÃO É DE QUEM ASSINA ══════════════════════════════
 *
 * 05/08/2026. O termo chegava ao cliente já dizendo "Seguir a recomendação. A
 * empresa acompanha a recomendação técnica e decide optar" — escolhido pelo
 * CONTADOR na emissão. A empresa assinava embaixo de uma decisão que nunca
 * declarou, e o papel voltava a não distinguir quem decidiu o quê, que é o
 * defeito inteiro que o termo existe para resolver.
 *
 * O selo se parte em dois: a PROPOSTA é congelada na emissão (a recomendação e
 * as cláusulas — para ninguém alegar depois que a recomendação era outra), e o
 * DOCUMENTO é selado na assinatura, com a decisão dentro.
 * ══════════════════════════════════════════════════════════════════════════ */
{
  const base = { empresa: "Metalúrgica São Bernardo Ltda", cnpj: "11222333000181", clausulas: ["um", "dois"] };

  const proposta = conteudoDaProposta({ ...base, recomendacao: "optar", saida: "S5" });
  ok(/DECISÃO: a ser declarada pela empresa no ato da assinatura\./.test(proposta),
     "a proposta diz, no próprio texto, que a decisão ainda não existe");
  ok(/RECOMENDAÇÃO TÉCNICA: OPTAR/.test(proposta) && /SAÍDA DA ANÁLISE: S5/.test(proposta),
     "e sela a recomendação e a saída — é o que ela serve para provar");
  ok(/1\. um/.test(proposta) && /2\. dois/.test(proposta), "as cláusulas entram no selo da proposta");

  /* os dois selos respondem a perguntas diferentes e NÃO podem colidir */
  const documento = conteudoCanonico({
    ...base, decisao: "optar", recomendacao: "optar", tipo_decisao: "seguir",
  });
  ok(sha256(proposta) !== sha256(documento),
     "o selo da proposta e o do documento assinado são diferentes — provam coisas diferentes");
  ok(!proposta.startsWith("TERMO DE CIÊNCIA"),
     "e o texto da proposta não se apresenta como termo assinado");

  /* a proposta NÃO muda com a decisão: ela é o que o contador congelou */
  ok(sha256(conteudoDaProposta({ ...base, recomendacao: "optar", saida: "S5" })) ===
     sha256(proposta),
     "o mesmo estado produz o mesmo selo — sem data de render dentro");
  ok(sha256(conteudoDaProposta({ ...base, recomendacao: "permanecer", saida: "S5" })) !== sha256(proposta),
     "recomendação diferente, selo diferente");

  /* a decisão do signatário produz documentos diferentes a partir da MESMA proposta */
  const rec = { decisao: "optar", saida: "S5", titulo: "", baseado_em: [] };
  const selar = (tipo, motivo) => sha256(conteudoCanonico({
    ...base, decisao: resolverDecisao(tipo, rec), recomendacao: "optar",
    tipo_decisao: tipo, motivo,
  }));
  const h = [selar("seguir"), selar("adiar"), selar("divergir", "a empresa está em venda")];
  ok(new Set(h).size === 3,
     "seguir, adiar e divergir produzem TRÊS selos distintos — inclusive adiar, que dá o mesmo regime de permanecer");
  ok(resolverDecisao("adiar", rec) === resolverDecisao("divergir", rec),
     "…e é justamente por isso que o tipo precisa entrar no texto: os dois resolvem para permanecer");
}


/* ═══════════ 15 · O QUE TORNA UM TERMO DEFEITUOSO ════════════════════════
 *
 * A auditoria externa de 05/08 pediu a cláusula do cancelamento até 30/11. Ela
 * entrou — e quase levou junto um efeito colateral ruim: o critério de "ciência
 * defasada" era o TAMANHO da lista, então a oitava cláusula marcaria como
 * defeituosos 6 termos que já avisam do cadeado do art. 41 § 5º e da ordem de
 * negociar antes de optar.
 *
 * Alarme que acende no documento certo é o que faz ninguém ler o alarme. O
 * critério passou a ser PRESENÇA das cláusulas sem as quais o signatário não
 * podia ter decidido informado — e as duas são sobre coisas irreversíveis.
 * ══════════════════════════════════════════════════════════════════════════ */
{
  const ATUAL = CIENCIA_DOS_EFEITOS;
  ok(ATUAL.length === 8, "a lista atual tem 8 cláusulas", ATUAL.length);
  /* precisada em 07/08 (Resolução CGSN 186/2026): além da data, a cláusula
     precisa carregar a DIREÇÃO da porta — irretratável, só saída. Um termo que
     diz "pode ser revista" promete um caminho de volta que a norma não dá. */
  /* A JANELA DO CANCELAMENTO MUDOU, e esta trava cravava a antiga.
     A 194/2026 trocou "até 30/11" por "03/11 a 20/12, irretratável". A direção
     da porta continua sendo o que importa — e continua travada abaixo. */
  ok(ATUAL.some((c) => /CANCELADA, de forma irretrat\u00e1vel, de 03\/11 a 20\/12\/2026/.test(c)),
     "a do cancelamento entrou com a janela da 194/2026 — e diz que é irretratável");
  ok(!ATUAL.some((c) => /30 de novembro de 2026/.test(c)),
     "...e a data revogada saiu do documento assinado");
  ok(ATUAL.some((c) => /somente de sa\u00edda|n\u00e3o h\u00e1 ades\u00e3o nova/.test(c)),
     "a cláusula nega a adesão tardia — a porta tem um sentido só");
  ok(!ATUAL.some((c) => /pode ser revista/.test(c)),
     "a palavra de dois sentidos saiu do documento assinado");
  /* a data da alíquota também mudou: 15/12, dentro da janela do cancelamento
     (03/11 a 20/12) — que é exatamente o que torna essa janela útil. */
  ok(ATUAL.some((c) => /15\/12\/2026/.test(c)),
     "e ela explica POR QUE a data importa: a alíquota é fixada dentro dessa janela");

  /* os 6 termos com 7 cláusulas do banco: têm as duas essenciais */
  const SETE = ATUAL.slice(0, 7);
  ok(!cienciaDefasada(SETE),
     "termo de 7 cláusulas NÃO vira defeituoso quando a 8ª entra — o efeito colateral que quase passou");
  ok(avisoCienciaDefasada(SETE, false) === null, "e não gera aviso nenhum");

  /* os 17 termos com 4 cláusulas do banco: não têm nenhuma das duas */
  const QUATRO = [ATUAL[0], ATUAL[1], ATUAL[4], ATUAL[5]];
  ok(cienciaDefasada(QUATRO), "termo de 4 cláusulas CONTINUA defeituoso — e é o certo");
  ok(faltamEssenciais(QUATRO).length === 2, "faltam as duas essenciais", faltamEssenciais(QUATRO).length);

  /* o critério é PRESENÇA, não contagem: lista curta com as duas essenciais passa */
  const CURTA = [ATUAL[2], ATUAL[3]];
  ok(!cienciaDefasada(CURTA),
     "lista de 2 itens com as DUAS essenciais não é defeituosa — o critério não conta, verifica");
  ok(cienciaDefasada([ATUAL[2]]) && faltamEssenciais([ATUAL[2]])[0].ancora.includes("Negocie"),
     "e falta uma só quando falta uma só");

  const av = avisoCienciaDefasada(QUATRO, true);
  ok(/cadeado do ressarcimento/.test(av) && /ordem da negocia\u00e7\u00e3o/.test(av),
     "o aviso NOMEIA o que falta");
  ok(/n\u00e3o deve ser substitu\u00eddo nem reescrito/.test(av),
     "e em termo já assinado manda NÃO reescrever — reescrever prova é destruí-la");
  ok(cienciaDefasada(null) === false && cienciaDefasada([]) === false,
     "termo anterior ao snapshot não é acusado: não há lista para julgar");
}

/* ═══════════ 16 · O MÊS DA SEGUNDA JANELA NÃO É CARIMBADO ════════════════
 *
 * A auditoria apontou que o rótulo do S2 dizia "preparar março" e a janela seria
 * abril. Fomos ao texto: o art. 41 da LC 123/2006, na consolidação da LC 214/2025
 * com a redação da LC 227/2026, traz DOIS parágrafos consecutivos com meses
 * DIFERENTES — § 10 diz março, § 11 diz abril.
 *
 * Ou seja: nem o produto nem o auditor estavam errados. O texto é que é
 * contraditório, e documento assinado não escolhe entre duas redações da lei.
 * ══════════════════════════════════════════════════════════════════════════ */
{
  ok(SAIDAS.S2.titulo === "Não optar nesta janela — preparar a próxima",
     "o rótulo do S2 não carimba mês nenhum", SAIDAS.S2.titulo);
  for (const s of ["S1","S2","S3","S4","S5"]) {
    ok(!/mar\u00e7o|abril/i.test(SAIDAS[s].titulo + " " + SAIDAS[s].descricao),
       `${s}: nenhum mês de segunda janela no rótulo nem na descrição`);
  }
}


console.log(f === 0 ? "\nOK" : `\n${f} FALHA(S)`);
process.exit(f === 0 ? 0 : 1);
