/**
 * O CÓDIGO DE CASO — como a pesquisa identifica um caso sem identificar ninguém.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * O QUE A SEÇÃO 4.3 EXIGE, E POR QUE ELA EXIGE
 *
 *   "Registro da abertura: ... sem nome nem CNPJ" — seção 4.3
 *   "nenhum valor em reais ou dado que identifique a empresa sai do
 *    escritório" — seção 4.5
 *
 * O instrumento não guarda carteira de clientes: guarda CASOS
 * de-identificados. Isso não é zelo com a LGPD apenas — é o que permite ao
 * projeto declarar, na seção de ética, que o dado que circula não identifica
 * ninguém. Um campo de nome obrigatório transformaria cada registro em dado
 * pessoal de terceiro, e com ele o consentimento necessário muda de natureza.
 *
 * Então o caso precisa de uma chave que seja: única, estável, legível em voz
 * alta, e sem nada dentro.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * AS QUATRO DECISÕES DO FORMATO, cada uma com o defeito que ela evita
 *
 * 1. ALFABETO SEM I, O, 0 E 1. O mesmo de `lib/coleta.ts`, e pelo mesmo
 *    motivo: o código é lido no telefone e digitado por quem recebeu um
 *    e-mail. "I" e "1" são o mesmo traço em metade das fontes.
 *
 * 2. OITO CARACTERES, EM DOIS GRUPOS DE QUATRO. 32⁸ ≈ 1,1 × 10¹² — para a
 *    ordem de grandeza desta pesquisa (centenas de casos), a chance de colisão
 *    é desprezível, e ainda assim há conferência no banco (índice único). O
 *    hífen existe porque grupo de oito é lido errado e grupo de quatro não.
 *
 * 3. NADA CODIFICADO DENTRO. Nenhuma data, nenhum sequencial, nenhuma
 *    inicial do escritório. A tentação é forte — um prefixo por escritório
 *    ajudaria a depurar —, e é exatamente o que transformaria o código em dado
 *    indireto: com o prefixo, qualquer um que veja dois códigos sabe se são do
 *    mesmo escritório, e a de-identificação do CSV deixa de valer.
 *
 * 4. O NÚMERO SEQUENCIAL CONTINUA EXISTINDO, e é OUTRA coisa. `aberturas.numero`
 *    é por escritório e serve ao contador ("estudo nº 0007"); o código serve à
 *    pesquisa. Juntar os dois daria ao pesquisador um número que diz quantos
 *    casos aquele escritório já fez — informação que ele não precisa e que
 *    permite inferência sobre o escritório.
 */

/** sem I, O, 0 e 1 — o código é lido em voz alta */
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** dois grupos de quatro */
const TAMANHO = 8;

/**
 * Gera o código a partir de bytes aleatórios fornecidos por quem chama.
 *
 * Recebe os bytes em vez de sortear aqui, como `novoToken` em `lib/coleta.ts`:
 * é o que mantém esta função pura e testável. Quem chama usa
 * `crypto.randomBytes` no servidor ou `crypto.getRandomValues` no navegador.
 *
 * `Math.random()` NÃO serve, e o motivo é de pesquisa e não de segurança: um
 * gerador previsível produz colisão em lote quando vários casos nascem na mesma
 * sessão, e duas linhas com o mesmo código no CSV são dois casos que viram um.
 */
export function novoCodigoDeCaso(bytes: Uint8Array): string {
  if (bytes.length < TAMANHO) {
    throw new Error(`código de caso precisa de ${TAMANHO} bytes, recebeu ${bytes.length}`);
  }
  let s = "";
  for (let i = 0; i < TAMANHO; i++) s += ALFABETO[bytes[i] % ALFABETO.length];
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}

/** o formato, para validar o que vem de fora (URL, CSV, campo digitado) */
export const FORMATO_CODIGO = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/;

export function codigoValido(s: unknown): boolean {
  return typeof s === "string" && FORMATO_CODIGO.test(s);
}

/**
 * NORMALIZA O QUE A PESSOA DIGITOU — e NÃO tenta adivinhar o ambíguo.
 *
 * Quem recebe o código por telefone digita em minúscula e esquece o hífen. Essas
 * duas correções são seguras e é o que esta função faz.
 *
 * O QUE ELA NÃO FAZ, e a primeira versão fazia errado: traduzir I, O, 0 e 1 um
 * no outro. Eu havia escrito que "um O digitado só pode ter sido um 0 mal
 * lido" — e isso é falso: o alfabeto não tem NENHUM dos quatro. É justamente
 * por isso que eles foram excluídos. A cadeia de substituições que eu escrevi
 * era identidade disfarçada de conserto.
 *
 * A exclusão resolve a ambiguidade na ORIGEM: um código válido nunca contém os
 * quatro, então vê-los na entrada significa erro de digitação ou de leitura —
 * e não há como saber qual caractere era. Adivinhar devolveria o código de
 * OUTRO caso, que é o pior resultado possível: o contador abriria um registro
 * que não é o dele e não teria como perceber.
 *
 * Devolve null, e quem chama diz "confira o código" em vez de "caso não
 * encontrado" — são erros diferentes e a pessoa age diferente em cada um.
 */
export function normalizarCodigo(bruto: string): string | null {
  const s = bruto.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (s.length !== TAMANHO) return null;
  /* os quatro ambíguos: presença deles é erro irrecuperável, não entrada a
     consertar. Ver o cabeçalho. */
  if (/[IO01]/.test(s)) return null;
  const c = `${s.slice(0, 4)}-${s.slice(4)}`;
  return codigoValido(c) ? c : null;
}

/**
 * O RÓTULO DO CASO NO DOCUMENTO E NA TELA.
 *
 * O nome do negócio é OPCIONAL (seção 4.3). Quando existe, ele vem primeiro,
 * porque é o que o fundador reconhece; o código vem junto, sempre, porque é a
 * chave que liga o papel ao registro.
 *
 * Quando não existe, o código é o título — e isso tem de ficar legível, não
 * parecer erro. Um documento cuja capa diz "—" faz o fundador achar que algo
 * falhou na emissão.
 */
export function rotuloDoCaso(codigo: string, nome?: string | null): string {
  const n = (nome ?? "").trim();
  return n ? `${n} · ${codigo}` : `Caso ${codigo}`;
}

/** só o nome, quando houver, para onde não cabe o código */
export function nomeOuCaso(codigo: string, nome?: string | null): string {
  const n = (nome ?? "").trim();
  return n || `Caso ${codigo}`;
}
