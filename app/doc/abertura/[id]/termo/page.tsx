import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase-server";
import { FolhaTermoAbertura } from "@/components/FolhaTermoAbertura";
import type { EstudoAbertura } from "@/lib/abertura";
import type { Escritorio } from "@/lib/escritorio";

/**
 * O TERMO DA ABERTURA, pela porta do contador — a RLS de `aberturas` decide.
 *
 * NÃO HÁ PORTA PÚBLICA, e isso é escolha. O estudo tem link público porque é
 * peça de convencimento; o termo é para imprimir e assinar na mesa. Um link
 * público para um documento de assinar sem tabela, token com prazo e hash
 * seria prometer prova que não existe — ver o comentário da folha.
 *
 * LÊ A MESMA LINHA DO ESTUDO. Não há tabela de termos de abertura: o termo é
 * DERIVADO do estudo congelado em `aberturas.resultado`. Consequência honesta
 * e declarada: o conteúdo acompanha o estudo, e é o estudo que está congelado.
 */
export const dynamic = "force-dynamic";

export default async function TermoDaAberturaDoc({ params }: { params: { id: string } }) {
  const supabase = createClient();

  const { data: doc } = await supabase
    .from("aberturas")
    .select("numero, emitido_em, nome_negocio, codigo, responsavel, resultado, escritorio")
    .eq("id", params.id)
    .maybeSingle();
  if (!doc) notFound();

  /**
   * SEM CÓDIGO NÃO HÁ TERMO — e é 404, não um termo com o campo vazio.
   *
   * As aberturas emitidas antes de 04/12/2026 não têm `codigo` (migration
   * 0071), e o nome passou a ser opcional na mesma data. Um termo sem nenhum
   * dos dois é papel que não identifica o caso de que fala: não serve como
   * prova nem para o escritório nem para a pesquisa.
   */
  const codigo = (doc.codigo as string | null) ?? null;
  if (!codigo) notFound();

  return (
    <FolhaTermoAbertura
      dados={{
        numero: doc.numero as number,
        emitido_em: doc.emitido_em as string,
        nome_negocio: (doc.nome_negocio as string | null) ?? null,
        codigo,
        responsavel: (doc.responsavel as string | null) ?? null,
        estudo: doc.resultado as unknown as EstudoAbertura,
        escritorio: (doc.escritorio as Escritorio | null) ?? null,
        estudo_url: `/doc/abertura/${params.id}`,
      }}
    />
  );
}
