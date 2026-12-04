import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";
import { estudarAbertura, type EntradaAbertura } from "@/lib/abertura";
import { classificarEtapa1, type MotivoExclusao } from "@/lib/etapa1";
import { novoCodigoDeCaso } from "@/lib/caso";
import { randomBytes } from "node:crypto";
import { PREMISSAS_PADRAO, type Premissas } from "@/lib/comparativo";
import { COLUNAS_ESCRITORIO, type Escritorio } from "@/lib/escritorio";
import { responsavelDoTenant } from "@/lib/escritorio-server";

/**
 * Emite o ESTUDO DE ABERTURA como documento numerado e arquivado.
 *
 * Mesma regra do laudo e do comparativo: a TELA é livre — o contador simula à
 * vontade, inclusive na frente do prospecto — e o DOCUMENTO com a marca dele é
 * o que exige plano pago. É o documento que ganha o cliente, não a simulação.
 *
 * E O CÁLCULO É REFEITO AQUI. O navegador manda a ENTRADA, nunca o resultado:
 * um número que vai para um papel assinado pelo contador não pode ter passado
 * por um lugar onde qualquer pessoa consegue editá-lo.
 */
export async function POST(req: Request) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ erro: "não autenticado" }, { status: 401 });

  let corpo: {
    entrada?: EntradaAbertura;
    /** exclusão declarada da seção 4.2, se houver — ver lib/etapa1.ts */
    excluido?: MotivoExclusao | null;
    premissas?: Premissas;
    responsavel?: string;
    email?: string;
  };
  try {
    corpo = await req.json();
  } catch {
    return NextResponse.json({ erro: "corpo inválido" }, { status: 400 });
  }

  const entrada = corpo?.entrada;
  if (!entrada || !(entrada.receita_mensal > 0)) {
    return NextResponse.json({ erro: "informe o faturamento mensal esperado" }, { status: 400 });
  }
  /**
   * O NOME DEIXOU DE SER OBRIGATÓRIO — M7, 04/12/2026, seção 4.3.
   *
   * Aqui havia uma recusa com 400: "dê um nome ao negócio — é ele que vai na
   * capa do estudo". A seção 4.3 manda registrar SEM nome nem CNPJ, e a 4.5
   * diz que nenhum dado que identifique a empresa sai do escritório. Com nome
   * obrigatório, todo registro era dado pessoal de terceiro por construção.
   *
   * O que identifica o caso agora é o `codigo`. O nome, quando o contador
   * quiser pôr, continua indo à capa — primeiro, porque é o que o fundador
   * reconhece.
   */

  /**
   * O GATE SAIU AQUI EM 04/12/2026 (A2), e esta rota era a pior das cinco.
   *
   * O bloqueio era `if (!situacao.ilimitado)` — ou seja, no plano grátis o
   * estudo impresso NUNCA saía, não é que saísse duas vezes. Esta é a rota do
   * estudo de abertura, que é o objeto da pesquisa: sem documento não há termo
   * de ciência, e sem termo não há proposição 3. O instrumento não rodava
   * completo para quem não pagava.
   */
  const premissas = { ...PREMISSAS_PADRAO, ...(corpo.premissas ?? {}) };
  const estudo = estudarAbertura(entrada, premissas);

  /**
   * A CLASSIFICAÇÃO DA ETAPA 1 É GRAVADA COM O ESTUDO — M6, 04/12/2026.
   *
   * "Classifica e registra": registrar e excluir são coisas diferentes, e sem o
   * registro não se conhece o denominador da pesquisa. A classificação entra no
   * mesmo JSONB do resultado porque é lá que ela sobrevive: `aberturas.resultado`
   * é o que o documento lê e o que uma exportação futura vai varrer.
   *
   * `excluido` vem do corpo, não é derivado: filial, empresa de grupo e CNPJ
   * para contratante único são FATOS que só o contador sabe.
   *
   * O CASO EXCLUÍDO NÃO CHEGA AQUI, e por isso esta gravação não é o
   * denominador inteiro. Um caso excluído encerra na Etapa 1, sem emitir
   * estudo, e o registro dele precisa de destino próprio — tabela de casos, que
   * é trabalho da W2 junto do schema. O que esta linha garante é que todo caso
   * que GEROU documento carrega a própria classificação, em vez de ela ser
   * recalculada depois com premissas que já mudaram.
   */
  const etapa1 = classificarEtapa1(entrada, corpo.excluido ?? null, premissas);
  const resultado = { ...estudo, etapa1 };

  // a identidade do escritório é congelada aqui: a via pública lê só o snapshot
  const { data: perfil } = await supabase
    .from("profiles")
    .select(`tenant_id, tenants(${COLUNAS_ESCRITORIO})`)
    .eq("id", user.id)
    .maybeSingle();
  const tenant = (perfil?.tenants as Escritorio | null) ?? null;
  const escritorio = tenant
    ? { ...tenant, responsavel: await responsavelDoTenant(supabase, (perfil?.tenant_id as string) ?? null) }
    : null;

  /**
   * O CÓDIGO É GERADO AQUI, com retry em colisão.
   *
   * A probabilidade de colisão em 32⁸ para centenas de casos é desprezível, e o
   * retry não existe para ela: existe porque o índice único é a única coisa que
   * garante a chave da pesquisa, e um erro de unicidade sem tratamento perderia
   * o estudo inteiro depois de o contador ter respondido tudo. Dois casos com o
   * mesmo código no CSV viram UM caso na análise — por isso o índice é global e
   * não por tenant, e por isso ele tem de ser respeitado em vez de contornado.
   *
   * Três tentativas, e não um laço: se três códigos aleatórios de 1,1 × 10¹²
   * colidirem, o problema não é sorte — é o gerador, e insistir esconderia isso.
   */
  let doc: { id: string; numero: number; codigo: string | null } | null = null;
  let ultimoErro: { message: string; code?: string } | null = null;
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const codigo = novoCodigoDeCaso(randomBytes(8));
    const { data, error } = await supabase
      .rpc("emitir_abertura", {
        p_nome: entrada.nome_negocio?.trim() || null,
        p_responsavel: corpo.responsavel ?? null,
        p_email: corpo.email ?? null,
        p_entrada: entrada,
        p_premissas: resultado.premissas,
        p_resultado: resultado,
        p_escritorio: escritorio,
        p_codigo: codigo,
      })
      .single();
    if (!error) {
      doc = data as { id: string; numero: number; codigo: string | null };
      break;
    }
    ultimoErro = error as { message: string; code?: string };
    /* 23505 = unique_violation. Qualquer outro erro não melhora com retry, e
       insistir só atrasaria a mensagem que o contador precisa ler. */
    if (error.code !== "23505") break;
  }

  if (!doc) {
    return NextResponse.json(
      { erro: ultimoErro?.message ?? "não consegui gravar o estudo" },
      { status: 500 }
    );
  }
  return NextResponse.json({
    ok: true,
    abertura_id: doc.id,
    numero: doc.numero,
    codigo: doc.codigo,
  });
}
