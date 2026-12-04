/**
 * O HASH DO MOTOR EMPACOTADO, LIDO DO MANIFESTO.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * POR QUE NÃO É UMA CONSTANTE ESCRITA NO CÓDIGO
 *
 * A tentação óbvia é gerar um `export const MOTOR_SHA = "849148…"` a partir do
 * manifesto, no build. Não funciona, e o motivo é circular: esse arquivo seria
 * um fonte do bundle, então escrever o hash dentro dele mudaria o hash, que
 * exigiria reescrever o arquivo, que mudaria o hash. Não há ponto fixo.
 *
 * Ler o manifesto em tempo de execução resolve, e só é possível NO SERVIDOR —
 * que é exatamente onde a análise é gravada. O manifesto não vai ao navegador.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * O QUE ESTE HASH ACRESCENTA AO `MOTOR_VERSAO`
 *
 * `MOTOR_VERSAO` é uma data escrita à mão, e depende de alguém lembrar de
 * incrementá-la. O comentário dela em `lib/motor.ts` admite o custo: "data da
 * mudança que altera RESULTADO, não da última linha editada".
 *
 * O hash não depende de ninguém. Os dois ficam gravados em cada análise porque
 * respondem perguntas diferentes:
 *
 *   MOTOR_VERSAO  →  o que mudou de propósito, e quando
 *   motor_sha     →  se este é mesmo aquele arquivo
 *
 * Sem o segundo, "refaz o cálculo" da seção 5 não é verificável: o terceiro
 * recompila, obtém um hash, e não tem contra o que comparar.
 */
import fs from "node:fs";
import path from "node:path";

const MANIFESTO = "motor.manifesto.json";

/**
 * Lido UMA vez por processo e guardado. O arquivo não muda enquanto o servidor
 * roda — e ler a cada análise transformaria uma leitura de disco numa operação
 * por requisição, sem nada em troca.
 */
let cache: { sha256: string; esbuild: string; bytes: number } | null | undefined;

export function motorEmpacotado(): { sha256: string; esbuild: string; bytes: number } | null {
  if (cache !== undefined) return cache;
  try {
    /* `process.cwd()` e não um caminho relativo a este módulo: em produção o
       bundle do Next move os arquivos, e o cwd é a raiz do projeto nos dois
       casos. */
    const bruto = fs.readFileSync(path.join(process.cwd(), MANIFESTO), "utf8");
    const m = JSON.parse(bruto) as { sha256?: string; esbuild?: string; bytes?: number };
    cache =
      typeof m.sha256 === "string" && m.sha256.length === 64
        ? { sha256: m.sha256, esbuild: String(m.esbuild ?? "?"), bytes: Number(m.bytes ?? 0) }
        : null;
  } catch {
    /**
     * SEM MANIFESTO, A ANÁLISE AINDA SAI — e isso é decisão.
     *
     * O hash serve à reprodutibilidade, não ao cálculo. Recusar a emissão por
     * falta dele transformaria uma falha de build numa falha de produto, no pior
     * momento possível: o contador no meio do atendimento. A análise sai com
     * `motor_sha: null`, que é a verdade — "não sei qual bundle era" —, e a
     * trava da suíte é que garante que isso não aconteça em produção.
     */
    cache = null;
  }
  return cache;
}

/** só o hash, para gravar no carimbo da análise */
export function motorSha(): string | null {
  return motorEmpacotado()?.sha256 ?? null;
}
