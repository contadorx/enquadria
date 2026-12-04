/**
 * ETAPA 1 DO PROTOCOLO — "A ESCOLHA EXISTE?"
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * POR QUE ESTE ARQUIVO EXISTE, E POR QUE ELE NÃO É UM FILTRO
 *
 * A primeira etapa do protocolo de pesquisa classifica cada caso que chega
 * antes de qualquer cálculo. A tentação é tratá-la como um filtro: o que não
 * interessa sai e o resto segue. Isso DESTRUIRIA o estudo.
 *
 * O projeto mede, entre outras coisas, em que fração dos casos a escolha de
 * regime existe de fato. Essa fração precisa de um denominador, e o denominador
 * é TODO caso que chegou — inclusive os que foram excluídos, inclusive os que
 * não puderam ser classificados. Um filtro que descarta apaga o denominador e
 * com ele a pergunta.
 *
 * Por isso a função devolve `no_denominador: true` em todos os caminhos, e o
 * campo existe mesmo sendo constante: é a afirmação do desenho, no tipo, onde
 * ninguém a remove sem perceber. `segue` é outra coisa — diz se o estudo roda.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * AS CINCO CATEGORIAS, e por que são cinco e não as três do mock
 *
 *   excluido            o caso não é uma abertura de negócio (seção 4.2)
 *   sem_escolha_legal   a lei não permite a escolha — está fora do Simples
 *   falta_dado          não há como classificar: a premissa que decide está
 *                       em branco
 *   escolha_obvia       a escolha existe em lei e a resposta não está em dúvida
 *   ha_decisao          há decisão a tomar, e o estudo responde
 *
 * O MOCK TINHA TRÊS, e as duas que faltavam são as que mais importam:
 *
 * `falta_dado` separa "medimos e não há escolha" de "não foi perguntado". No
 * mock, um caso sem a resposta do aproveitamento de crédito cairia em
 * `escolha_obvia` — e o estudo registraria como achado uma coisa que é lacuna
 * de coleta. É o mesmo defeito que a M3 e a M4 corrigiram no documento e nas
 * frases de virada, aparecendo pela terceira vez: a afirmação correta no lugar
 * onde ela engana.
 *
 * `sem_escolha_legal` separada de `escolha_obvia` porque são achados
 * diferentes: a primeira é impossibilidade jurídica e a segunda é um resultado.
 * Juntá-las faria a taxa de "a escolha não existe" misturar lei com conta.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * O QUE É DECLARADO E O QUE É DERIVADO
 *
 * As três exclusões da seção 4.2 são FATOS que só o contador sabe — não há como
 * derivá-las dos números. Entram como declaração.
 *
 * Os demais critérios são derivados, e nenhum limiar foi arbitrado aqui:
 *
 *   · o teto do Simples vem de `TETOS.simples` (LC 123/2006);
 *   · o piso da parcela de PJ é `PJ_MINIMO`, que é o `rqMin` do motor — porque
 *     `rq = b2b × qual` com `qual ≤ 1` força `rq < rqMin` quando `b2b < rqMin`.
 *
 * O mock usava 20% como piso de PJ. Era um número escolhido, e a M2 já tinha
 * estabelecido o derivado; usar 20% aqui faria a tela dizer que a escolha é
 * óbvia num ponto diferente daquele em que o cálculo a descarta.
 */
/**
 * IMPORTA AS DUAS PEÇAS, NÃO O ESTUDO INTEIRO — e isso é estrutura, não economia.
 *
 * A primeira versão chamava `estudarAbertura()`. Funcionava, e fechava a porta:
 * para a classificação ser GRAVADA junto do estudo, `lib/abertura.ts` teria de
 * importar este arquivo — e aí `estudarAbertura` chamaria `classificarEtapa1`
 * que chamaria `estudarAbertura`. Não é um ciclo de import que o bundler
 * resolve: é recursão infinita.
 *
 * `decisaoDaAbertura` e `estudarFatorR` são as duas únicas coisas de que esta
 * classificação precisa, e nenhuma das duas chama de volta. Com isso a
 * composição pode acontecer em qualquer um dos lados.
 */
import {
  decisaoDaAbertura,
  estudarFatorR,
  fracaoPJ,
  premissasDoSetorDaAbertura,
  PJ_MINIMO,
  qualRespondido,
  type EntradaAbertura,
} from "./abertura";
import { TETOS, PREMISSAS_PADRAO, type Premissas } from "./comparativo";

/** as três exclusões da seção 4.2 — declaradas pelo contador, não derivadas */
export type MotivoExclusao = "filial" | "grupo" | "contratante_unico";

export const EXCLUSOES: { chave: MotivoExclusao; rotulo: string; descricao: string }[] = [
  {
    chave: "filial",
    rotulo: "É filial de empresa existente",
    descricao:
      "A opção de regime é do CNPJ matriz; a filial não escolhe. Não é abertura de negócio.",
  },
  {
    chave: "grupo",
    rotulo: "É nova empresa de um grupo já existente",
    descricao:
      "A decisão é tomada no contexto do grupo, com informação que um negócio novo não tem. Fora do objeto.",
  },
  {
    chave: "contratante_unico",
    rotulo: "É CNPJ para prestar serviço a um único contratante",
    descricao:
      "É contratação de trabalho tomando a forma de empresa, não criação de negócio. Fora do objeto.",
  },
];

export type CategoriaEtapa1 =
  | "excluido"
  | "sem_escolha_legal"
  | "falta_dado"
  | "escolha_obvia"
  | "ha_decisao";

export interface Etapa1 {
  categoria: CategoriaEtapa1;
  /**
   * chave estável do critério que decidiu, para o CSV da pesquisa.
   *
   * Separada do `motivo` de propósito: o texto muda com a redação e o critério
   * não pode mudar, senão a série temporal da pesquisa quebra no meio do campo.
   */
  criterio: string;
  /** o texto que vai à tela e ao registro */
  motivo: string;
  /**
   * SEMPRE true. Ver o cabeçalho: o denominador é todo caso que chegou, e o
   * campo constante é a afirmação do desenho no lugar onde ninguém a apaga sem
   * perceber.
   */
  no_denominador: true;
  /** o estudo de abertura roda para este caso? */
  segue: boolean;
}

/**
 * CLASSIFICA O CASO. A ordem das perguntas é a ordem da realidade.
 *
 * 1. É uma abertura de negócio? (declarado)
 * 2. A lei permite a escolha? (teto do Simples)
 * 3. Dá para classificar com o que foi respondido?
 * 4. A resposta está em dúvida?
 *
 * Inverter 2 e 3 faria o caso acima do teto aparecer como "falta dado" quando o
 * dado não muda nada — acima do teto não há escolha, respondida ou não.
 */
export function classificarEtapa1(
  e: EntradaAbertura,
  excluido?: MotivoExclusao | null,
  premissas: Premissas = PREMISSAS_PADRAO
): Etapa1 {
  if (excluido) {
    const x = EXCLUSOES.find((v) => v.chave === excluido);
    return {
      categoria: "excluido",
      criterio: `excluido:${excluido}`,
      motivo: `${x?.rotulo ?? excluido}. ${x?.descricao ?? ""} Entra no denominador do diagnóstico e fica fora da análise (seção 4.2).`.trim(),
      no_denominador: true,
      segue: false,
    };
  }

  const anual = e.receita_mensal * 12;
  if (anual > TETOS.simples) {
    return {
      categoria: "sem_escolha_legal",
      criterio: "acima_do_teto",
      motivo:
        `Receita projetada de ${moedaCurta(anual)} ao ano passa o teto do Simples ` +
        `(${moedaCurta(TETOS.simples)}). Fora do Simples por lei, então não há opção de ` +
        "IBS/CBS a fazer. Registrado e encerrado.",
      no_denominador: true,
      segue: false,
    };
  }

  /**
   * A LACUNA DE COLETA VEM ANTES DO VEREDITO, e é a categoria que o mock não
   * tinha.
   *
   * Sem a resposta de quanto dos clientes PJ aproveita crédito, `rq = 0` e o
   * motor devolve S1. Classificar isso como "escolha óbvia" registraria como
   * ACHADO uma coisa que é falta de pergunta — e inflaria a taxa de "a escolha
   * não existe", que é justamente um dos números que a pesquisa relata.
   *
   * A exceção é quando a parcela de PJ já está abaixo do piso: aí a resposta do
   * aproveitamento não muda nada (`rq = b2b × qual ≤ b2b < rqMin` para qualquer
   * `qual`), e o veredito é legítimo sem ela. Tratar os dois casos igual
   * obrigaria a perguntar o que não altera a conclusão.
   */
  const pj = fracaoPJ(e);
  const semQual = !qualRespondido(e);
  if (semQual && pj >= PJ_MINIMO) {
    return {
      categoria: "falta_dado",
      criterio: "sem_aproveitamento_de_credito",
      motivo:
        `${Math.round(pj * 100)}% da receita vai para outras empresas, mas não foi respondido ` +
        "quanto desses clientes aproveita crédito integral de IBS/CBS. Sem esse número não dá " +
        "para dizer se a escolha existe: não é conclusão, é pergunta em aberto.",
      no_denominador: true,
      segue: false,
    };
  }

  if (pj < PJ_MINIMO) {
    return {
      categoria: "escolha_obvia",
      criterio: "pj_abaixo_do_piso",
      motivo:
        `Só ${Math.round(pj * 100)}% da receita vai para outras empresas. Abaixo de ` +
        `${Math.round(PJ_MINIMO * 100)}% o crédito que o cliente aproveita não pesa na ` +
        "decisão — nem se todos eles aproveitassem integralmente. O regime unificado tende a " +
        "vencer em qualquer cenário. Registrado e encerrado.",
      no_denominador: true,
      segue: false,
    };
  }

  /**
   * E AQUI O VEREDITO VEM DO MOTOR, não de um limiar.
   *
   * O mock declarava "há decisão a tomar" para tudo que passasse dos 20% de PJ.
   * Depois da M3 o motor responde isso, e responde melhor: S3 é literalmente
   * "não decido, leve os dois cenários" — o caso em que a decisão mais existe.
   *
   * S1 aqui NÃO é falta de dado (a guarda acima já tratou disso): é o motor
   * dizendo, com a premissa respondida, que a conta não fecha. Isso é achado.
   */
  const dec = decisaoDaAbertura(e, premissas);
  const saida = dec.saida;
  const fr = estudarFatorR(e, premissasDoSetorDaAbertura(e, premissas));
  if (saida === "S1") {
    return {
      categoria: "escolha_obvia",
      criterio: "motor_s1",
      motivo:
        "Com as premissas respondidas, o cálculo diz que recolher IBS/CBS por fora do DAS " +
        "aumentaria a carga sem retorno equivalente. A escolha existe em lei e a resposta não " +
        "está em dúvida. Registrado, com a conta no estudo.",
      no_denominador: true,
      /* SEGUE, ao contrário dos outros encerramentos: aqui existe conta a
         mostrar, e é ela que sustenta o "não" diante do cliente. Encerrar sem o
         documento deixaria o fundador sem nada para consultar depois. */
      segue: true,
    };
  }

  const porque: string[] = [
    `${Math.round(pj * 100)}% da receita vai para outras empresas e ` +
      `${Math.round((e.clientes_credito ?? 0) * 100)}% desses clientes aproveita crédito: ` +
      "o crédito do adquirente entra na conta.",
  ];
  if (fr.aplicavel && fr.prolabore_extra_mensal > 0) {
    porque.push(
      "E a folha está perto do limiar do Fator R, o que move o anexo e portanto a conta."
    );
  }
  if (saida === "S3") {
    porque.push("O cálculo fica na fronteira: é o caso em que a decisão é do empresário.");
  }
  return {
    categoria: "ha_decisao",
    criterio: `motor_${saida.toLowerCase()}`,
    motivo: porque.join(" "),
    no_denominador: true,
    segue: true,
  };
}

/** R$ sem centavos, para texto corrido */
function moedaCurta(v: number): string {
  return `R$ ${Math.round(v).toLocaleString("pt-BR")}`;
}

/**
 * O RESUMO DE UM CONJUNTO DE CASOS — é ele que responde a pergunta da pesquisa.
 *
 * `denominador` é a contagem de TODOS os casos, e as taxas são sobre ele. Se
 * algum dia alguém calcular a taxa sobre os casos que seguiram, o número
 * resultante responde outra pergunta — e parece responder esta.
 */
export interface ResumoEtapa1 {
  denominador: number;
  por_categoria: Record<CategoriaEtapa1, number>;
  /** fração dos casos em que há decisão a tomar, sobre o denominador */
  taxa_com_decisao: number;
  /** fração que não pôde ser classificada por falta de resposta */
  taxa_falta_dado: number;
}

export function resumirEtapa1(casos: Etapa1[]): ResumoEtapa1 {
  const por: Record<CategoriaEtapa1, number> = {
    excluido: 0,
    sem_escolha_legal: 0,
    falta_dado: 0,
    escolha_obvia: 0,
    ha_decisao: 0,
  };
  for (const c of casos) por[c.categoria]++;
  const n = casos.length;
  return {
    denominador: n,
    por_categoria: por,
    taxa_com_decisao: n ? por.ha_decisao / n : 0,
    taxa_falta_dado: n ? por.falta_dado / n : 0,
  };
}
