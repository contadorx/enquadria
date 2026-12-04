import Link from "next/link";
import { BotaoImprimir } from "@/components/BotaoImprimir";
import { assinaturaTecnica, mostrarNomeEscrito, type Escritorio } from "@/lib/escritorio";
import { CSS_IMPRESSAO } from "@/lib/impressao";
import { MARCOS, dataDoMarco } from "@/lib/janela";
import { moeda, pct, SAIDAS } from "@/lib/motor";
import { rotuloDoCaso } from "@/lib/caso";
import { ROTULO_SETOR } from "@/lib/comparativo";
import {
  conclusaoDaAbertura,
  memoriaDaAbertura,
  fracaoPJ,
  fraseDaVirada,
  FATOR_R_LIMITE,
  type EstudoAbertura,
} from "@/lib/abertura";

/**
 * A FOLHA DO ESTUDO DE ABERTURA — a peça que ganha o cliente.
 *
 * Quem recebe este documento AINDA NÃO É CLIENTE do escritório: é alguém que
 * pediu uma opinião sobre abrir empresa. Isso muda o desenho em três pontos:
 *
 *  1. A CONCLUSÃO VEM ANTES DA TABELA. Um prospecto não lê quatro regimes para
 *     descobrir o que fazer; ele lê a primeira linha e decide se continua.
 *
 *  2. OS TRÊS CENÁRIOS SÃO O PRODUTO. Qualquer um simula um faturamento. O que
 *     o contador entrega aqui é a resposta à pergunta que o sócio não sabe
 *     fazer: "e se vier menos do que eu espero?".
 *
 *  3. AS PREMISSAS FICAM VISÍVEIS. O faturamento é projeção DELE, a margem é
 *     estimativa, a alíquota da CBS ainda não foi publicada. Documento que
 *     esconde isso vira promessa — e promessa em matéria tributária volta.
 *
 * Mesmo componente nas duas portas (a do contador e a do link público), pelo
 * mesmo motivo do laudo: duas montagens divergiriam na primeira alteração.
 */

export interface DadosAbertura {
  numero: number;
  emitido_em: string;
  /** OPCIONAL desde a M7 (seção 4.3) — pode vir null de registro novo */
  nome_negocio: string | null;
  /** o código do caso; null nas aberturas emitidas antes de 04/12/2026 */
  codigo?: string | null;
  responsavel?: string | null;
  estudo: EstudoAbertura;
  escritorio: Escritorio | null;
  /**
   * O LINK PARA O TERMO — só na porta do contador, e por isso é prop.
   *
   * Sem ele a rota do termo é inalcançável pela interface, e rota que ninguém
   * encontra é código que apodrece. Na porta PÚBLICA ele não vem: o estudo é
   * peça de convencimento e o termo é para imprimir e assinar na mesa.
   */
  termo_url?: string | null;
}

export function FolhaAbertura({
  dados,
  publico = false,
}: {
  dados: DadosAbertura;
  publico?: boolean;
}) {
  const { escritorio: t, estudo } = dados;
  const e = estudo.entrada;
  const p = estudo.premissas;
  const dec = estudo.decisao;
  /* a conta em seis passos (T2) — a MESMA função do laudo de carteira, para
     não haver duas memórias divergindo. Vazia quando a premissa decisiva está
     em branco: ver `memoriaDaAbertura`. */
  /* CONGELADA no estudo. O fallback é só para os estudos emitidos antes do
     campo: recalcular ao lado de uma conclusão congelada produz documento com
     duas verdades. Ver `EstudoAbertura.memoria`. */
  const memoria = estudo.memoria ?? memoriaDaAbertura(e, p);
  /* A NUMERAÇÃO DAS SEÇÕES PASSOU A SER CALCULADA. Ela era `fr.aplicavel ? "5"
     : "4"` escrito na linha do título — com duas seções opcionais (fator R e
     agora a decisão) isso viraria quatro combinações à mão, e a primeira que
     alguém esquecesse daria dois títulos com o mesmo número no mesmo
     documento. */
  const secFatorR = 4;
  const secDecisao = 4 + (estudo.fator_r.aplicavel ? 1 : 0);
  const secAlertas = secDecisao + (dec ? 1 : 0);
  const secViradas = secAlertas + (estudo.alertas.length ? 1 : 0);
  const numero = String(dados.numero).padStart(4, "0");
  const dataEmissao = new Date(dados.emitido_em).toLocaleDateString("pt-BR");
  const base = estudo.cenarios.find((c) => c.chave === "base");
  const fr = estudo.fator_r;

  return (
    <div className="doc">
      <div className="no-print mb-4 flex items-center justify-between">
        {publico ? <span /> : <Link href="/painel/abertura" className="text-sm text-accentdeep">← voltar</Link>}
        <span className="flex items-center gap-3">
          {!publico && dados.termo_url && (
            <Link href={dados.termo_url} className="text-sm font-semibold text-accentdeep">
              Termo de ciência para assinar →
            </Link>
          )}
          <BotaoImprimir />
        </span>
      </div>

      <div className="sheet">
        <div className="brand">
          <div className="firmwrap">
            {t?.logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={t.logo_url} alt="" className="logo" />
            )}
            <div>
              {mostrarNomeEscrito(t) && <div className="firm">{t?.nome ?? "Escritório"}</div>}
              {t?.crc && <div className="crc">{t.crc}</div>}
            </div>
          </div>
          <div className="wm">
            ESTUDO {numero}
            <br />
            {dataEmissao}
          </div>
        </div>

        <h1>Estudo de abertura — em que regime este negócio deve nascer</h1>
        {/* ═══════════════════════════════════════════════════════════════════
            A IDENTIFICAÇÃO DO CASO — M7, 04/12/2026.

            Imprimia `dados.nome_negocio` cru. Com o nome agora opcional
            (seção 4.3), isso daria uma capa começando por vazio.

            E havia coisa pior no caminho antigo: a RPC fazia
            `coalesce(nullif(btrim(p_nome), ''), 'Novo negócio')`. Quem deixasse
            o campo em branco recebia um documento afirmando chamar-se "Novo
            negócio" — que parece um nome, e o fundador não tem como saber se
            foi ele que digitou ou o sistema que preencheu.

            `rotuloDoCaso` põe o nome primeiro quando ele existe (é o que o
            fundador reconhece) e o código sempre; sem nome, o código é o
            título. O fallback para registro antigo sem código é o nome, que é
            o que aqueles documentos sempre tiveram.
            ═══════════════════════════════════════════════════════════════════ */}
        <div className="meta">
          {dados.codigo
            ? rotuloDoCaso(dados.codigo, dados.nome_negocio)
            : (dados.nome_negocio?.trim() || "Estudo sem identificação de caso")}
          {dados.responsavel ? ` · ${dados.responsavel}` : ""} · {ROTULO_SETOR[e.setor]} ·
          faturamento projetado de {moeda(e.receita_mensal)}/mês
        </div>

        {/* A CONCLUSÃO PRIMEIRO — ver nota no topo do arquivo */}
        <div className="box">
          <b>{conclusaoDaAbertura(estudo)}</b>
        </div>

        <div className="sec">1. O que foi considerado</div>
        <table className="tb small">
          <tbody>
            <tr>
              <td>Faturamento projetado</td>
              <td className="r">{moeda(e.receita_mensal)}/mês · {moeda(e.receita_mensal * 12)}/ano</td>
            </tr>
            <tr>
              <td>Salários previstos (sem pró-labore)</td>
              <td className="r">{moeda(e.folha_mensal)}/mês</td>
            </tr>
            <tr>
              <td>Pró-labore previsto</td>
              <td className="r">{moeda(e.prolabore_mensal)}/mês</td>
            </tr>
            <tr>
              <td>Compras que geram crédito de IBS/CBS</td>
              <td className="r">{pct(e.compras_credito)} da receita</td>
            </tr>
            <tr>
              <td>Lucro esperado</td>
              <td className="r">{pct(e.margem_lucro)} da receita</td>
            </tr>
            <tr>
              <td>Quanto da receita vai para outras empresas</td>
              {/* `fracaoPJ` e não `e.venda_pj`: este documento é renderizado a
                  partir do JSON gravado, e estudo emitido antes de 04/12/2026
                  traz o booleano `vende_para_pj`. Ler o campo novo direto faria
                  todo documento já emitido imprimir vazio nesta linha —
                  calado, num papel assinado. */}
              {/* inteiro, e não `pct()`: ele imprime "75,0%", e a casa decimal
                  afirma uma precisão que a entrada não tem — quem está abrindo
                  escolheu "a maior parte" numa faixa, não mediu 75,0. */}
              <td className="r">{Math.round(fracaoPJ(e) * 100)}% da receita</td>
            </tr>
          </tbody>
        </table>
        <p className="org" style={{ marginTop: 6 }}>
          Estes números são projeção de quem está abrindo o negócio, não histórico. É por isso que o
          estudo roda três cenários em vez de um.
        </p>

        <div className="sec">2. A conta em três cenários</div>
        <table className="tb">
          <thead>
            <tr>
              <th>Cenário</th>
              <th>Faturamento/ano</th>
              <th>Regime de menor carga</th>
              <th className="r">Carga anual</th>
              <th className="r">% da receita</th>
            </tr>
          </thead>
          <tbody>
            {estudo.cenarios.map((c) => (
              <tr key={c.chave} className={c.chave === "base" ? "best" : undefined}>
                <td>
                  {c.rotulo}
                  {c.chave === "base" && <span className="org"> · o projetado</span>}
                </td>
                <td className="r">{moeda(c.receita_anual)}</td>
                <td>{c.menor?.nome ?? "—"}</td>
                <td className="r">{c.menor ? moeda(c.menor.total) : "—"}</td>
                <td className="r">{c.menor ? pct(c.menor.sobre_receita) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="org" style={{ marginTop: 6 }}>
          {estudo.estavel
            ? "A resposta é a mesma nos três cenários: a escolha do regime não depende de o faturamento se confirmar."
            : "Atenção: a resposta MUDA conforme o faturamento. O regime escolhido na abertura precisa ser revisto assim que os primeiros meses reais aparecerem."}
        </p>

        {base && (
          <>
            <div className="sec">3. Todos os regimes, no cenário projetado</div>
            <table className="tb">
              <thead>
                <tr>
                  <th>Regime</th>
                  <th className="r">Carga anual</th>
                  <th className="r">% da receita</th>
                  <th className="r">Crédito ao cliente PJ</th>
                </tr>
              </thead>
              <tbody>
                {base.comparativo.regimes.map((r) => (
                  <tr key={r.regime} className={r.regime === base.menor?.regime ? "best" : undefined}>
                    <td>
                      {r.nome}
                      {r.impedimento && <div className="imp">{r.impedimento}</div>}
                    </td>
                    <td className="r">{moeda(r.total)}</td>
                    <td className="r">{pct(r.sobre_receita)}</td>
                    <td className="r">{r.credito_ao_cliente ? moeda(r.credito_ao_cliente) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="org" style={{ marginTop: 6 }}>
              Anexo do Simples considerado no cenário projetado: {base.anexo}.
            </p>
          </>
        )}

        {fr.aplicavel && (
          <>
            <div className="sec">{secFatorR}. Fator R — a escolha que ainda está na sua mão</div>
            <p>{fr.frase}</p>
            {fr.prolabore_extra_mensal > 0 && (
              <table className="tb small">
                <tbody>
                  <tr>
                    <td>Folha atual sobre a receita</td>
                    <td className="r">{pct(fr.atual)}</td>
                  </tr>
                  <tr>
                    <td>Necessário para o Anexo III</td>
                    <td className="r">{pct(FATOR_R_LIMITE)} · {moeda(fr.folha_alvo_anual)}/ano</td>
                  </tr>
                  <tr>
                    <td>Pró-labore a acrescentar</td>
                    <td className="r">{moeda(fr.prolabore_extra_mensal)}/mês</td>
                  </tr>
                  <tr>
                    <td>INSS do sócio sobre esse acréscimo</td>
                    <td className="r">{moeda(fr.custo_extra_anual)}/ano</td>
                  </tr>
                  <tr>
                    <td>Economia de DAS ao entrar no Anexo III</td>
                    <td className="r">{moeda(fr.economia_anual)}/ano</td>
                  </tr>
                </tbody>
              </table>
            )}
            <p className="org" style={{ marginTop: 6 }}>
              O IRPF sobre o pró-labore depende da situação pessoal do sócio e não entra nesta
              conta — ela é deliberadamente conservadora.
            </p>
          </>
        )}

        {/* ═══════════════════════════════════════════════════════════════════
            A DECISÃO DO HÍBRIDO — seção nova da M3 (04/12/2026).

            Ela vem DEPOIS da comparação de regimes e ANTES dos alertas, e a
            ordem é a do trabalho: primeiro qual família de regime, depois a
            opção dentro do Simples. Não se decide a opção de quem não vai para
            o Simples.

            A memória de cálculo sai por extenso porque é o que o fundador leva
            para a mesa com os clientes dele: `re` é o reajuste que ele vai
            pedir, e `fc` é o que o comprador ganha. Imprimir só a saída S1–S5
            daria um veredito sem a conta — que é exatamente o que o termo de
            ciência existe para não ser.
            ═══════════════════════════════════════════════════════════════════ */}
        {dec && (
          <>
            <div className="sec">{secDecisao}. Recolher IBS e CBS por fora do documento único</div>
            {dec.sem_resposta_qual ? (
              <p>
                <b>Este estudo não responde essa pergunta.</b> Falta saber quanto dos clientes
                empresa aproveita crédito integral de IBS/CBS. Sem esse número, a receita
                qualificada é zero por construção e qualquer conclusão aqui seria falta de dado
                apresentada como cálculo.
              </p>
            ) : (
              <>
                <p>
                  <b>{dec.titulo}.</b> {SAIDAS[dec.saida]?.descricao_cliente}
                </p>
                <table className="tb small">
                  <tbody>
                    <tr>
                      <td>Receita qualificada (quanto da receita gera crédito aproveitável)</td>
                      <td className="r">{pct(dec.resultado.rq)}</td>
                    </tr>
                    <tr>
                      <td>Custo líquido de apurar por fora, sobre a receita</td>
                      <td className="r">{pct(dec.resultado.cl)}</td>
                    </tr>
                    {/* AS TRÊS LINHAS DO REPASSE SÓ EXISTEM SE HOUVER A QUEM
                        REPASSAR. Com rq = 0 elas são Infinity, e `pct()`
                        imprimiria "Infinity%" num documento assinado. */}
                    {dec.sem_repasse ? (
                      <tr>
                        <td colSpan={2}>
                          Não há reajuste a calcular: a receita projetada não vai para clientes que
                          aproveitem o crédito, então não existe o outro lado da conta.
                        </td>
                      </tr>
                    ) : (
                      <>
                        <tr>
                          <td>Reajuste de preço que equilibra a conta</td>
                          <td className="r">{pct(dec.resultado.re)}</td>
                        </tr>
                        <tr>
                          <td>…o que o cliente sente, já descontado o crédito que ele recupera</td>
                          <td className="r">{pct(dec.resultado.re_liquido)}</td>
                        </tr>
                        <tr>
                          <td>Folga do comprador (o quanto ele ganha em crédito)</td>
                          <td className="r">{pct(dec.resultado.fc)}</td>
                        </tr>
                        <tr>
                          <td>
                            <b>Sobra</b> (folga do comprador menos o reajuste que ele sente)
                          </td>
                          <td className="r">
                            <b>{(dec.resultado.folga * 100).toFixed(2).replace(".", ",")} p.p.</b>
                          </td>
                        </tr>
                      </>
                    )}
                    <tr>
                      <td>Alíquota efetiva do Simples usada (Anexo {dec.anexo}, pela receita projetada)</td>
                      <td className="r">{pct(dec.das)}</td>
                    </tr>
                  </tbody>
                </table>
                {/*
                  ═══════════════════════════════════════════════════════════
                  A CONTA EM SEIS PASSOS — T2, 04/12/2026.
                  ═══════════════════════════════════════════════════════════

                  A tabela acima dá os RESULTADOS. É o que um relatório de
                  sistema entrega, e é insuficiente pelo critério que
                  `memoriaDeCalculo` declara em lib/laudo.ts: "um fiscal precisa
                  conseguir refazer no papel". Com resultado e sem fórmula nem
                  substituição não se refaz nada — confere-se ou não se confere.

                  Aqui pesa mais que na carteira porque TODOS os números de
                  entrada são projeção de quem está abrindo. A defesa contra
                  "esse número saiu de onde?" é mostrar a conta com os valores
                  dele dentro dela.

                  A NOTA DO RBT12 NÃO É RODAPÉ DECORATIVO. A função é a da
                  carteira — de propósito, para não haver duas memórias de
                  cálculo divergindo — e ela rotula o divisor como "RBT12".
                  Aqui aquele número é a receita ANUAL PROJETADA: não há doze
                  meses de nada. A conta do Simples é a mesma; a origem do
                  número não é, e o papel diz qual é.
                  ═══════════════════════════════════════════════════════════ */}
                {memoria.length > 0 && (
                  <>
                    <div className="sec" style={{ marginTop: 18 }}>
                      {secDecisao}.1 A conta, passo a passo
                    </div>
                    <p className="org" style={{ marginBottom: 8 }}>
                      Onde se lê <b>RBT12</b>, o valor é a <b>receita anual projetada</b> — o
                      negócio não tem doze meses de faturamento para apurar. A fórmula do Simples é
                      a mesma; a origem do número é projeção informada por quem está abrindo.
                    </p>
                    <table className="tb">
                      <tbody>
                        {memoria.map((p) => (
                          <tr key={p.passo}>
                            <td>
                              <b>{p.passo}</b>
                              <div className="org">{p.formula}</div>
                              <div className="subst">{p.substituicao}</div>
                            </td>
                            <td className="r">{p.resultado}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}
                <p className="org" style={{ marginTop: 6 }}>
                  Esta conta responde se vale recolher IBS e CBS <b>por fora</b> do documento
                  único, e é diferente da comparação de regimes acima: lá o que pesa é quanto a
                  empresa paga; aqui pesa também o que o cliente dela recupera. Os dois cenários de
                  alíquota da seção de premissas valem igualmente para esta conta.
                </p>
              </>
            )}
          </>
        )}

        {estudo.alertas.length > 0 && (
          <>
            <div className="sec">{secAlertas}. O que a conta de carga não mostra</div>
            <ul>
              {estudo.alertas.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </>
        )}

        {/* ═══════════════════════════════════════════════════════════════════
            ONDE A RESPOSTA MUDA — seção da M4.

            A dimensão 3 da rubrica de escolha informada pede o NÚMERO, e o
            documento trazia um booleano ("nos três cenários a resposta é a
            mesma"). Três pontos concordando não medem estabilidade.

            O EIXO QUE NÃO VIRA APARECE IGUAL, com o intervalo varrido. Omiti-lo
            faria o leitor supor que ninguém mediu aquele eixo — e, no da folha,
            o achado é justamente que ela muda o anexo e o dDAS pela metade sem
            mudar nenhuma das duas respostas.
            ═══════════════════════════════════════════════════════════════════ */}
        {estudo.viradas.length > 0 && (
          <>
            <div className="sec">{secViradas}. A partir de onde a resposta muda</div>
            <ul>
              {estudo.viradas.map((ex) => (
                <li key={ex.eixo}>{fraseDaVirada(ex)}</li>
              ))}
            </ul>
            <p className="org" style={{ marginTop: 6 }}>
              Cada eixo foi varrido variando um número por vez e mantendo os outros como
              projetados. Os limites de cada varredura estão na frase. Onde há mais de um ponto de
              troca no mesmo sentido, isso está dito — a resposta não é
              necessariamente \u201cvira uma vez e pronto\u201d.
            </p>
          </>
        )}

        <div className="sec">Premissas declaradas</div>
        <table className="tb small">
          <tbody>
            <tr>
              <td>CBS (estimativa — alíquota ainda não publicada)</td>
              <td className="r">{pct(p.cbs)}</td>
            </tr>
            <tr>
              <td>IBS (simbólico até 2028)</td>
              <td className="r">{pct(p.ibs)}</td>
            </tr>
            <tr>
              <td>ICMS efetivo médio · ISS do município</td>
              <td className="r">{pct(p.icms)} · {pct(p.iss)}</td>
            </tr>
            <tr>
              <td>Presunção de IRPJ · CSLL</td>
              <td className="r">{pct(p.presuncao_irpj)} · {pct(p.presuncao_csll)}</td>
            </tr>
            <tr>
              <td>Encargo patronal sobre a folha</td>
              <td className="r">{pct(p.cpp)}</td>
            </tr>
          </tbody>
        </table>

        {/*
          NÃO PROMETER VERIFICAÇÃO PÚBLICA AQUI.
          O laudo e o termo são conferíveis em /verificar porque têm âncora: o
          número mais o CNPJ, ou o hash do que foi assinado. O estudo de
          abertura não tem CNPJ — a empresa não existe — e escrever "confira em
          enquadria.com.br/verificar" seria mandar o leitor a uma tela onde ele
          não conseguiria confirmar nada. Promessa que o produto não cumpre no
          documento que abre a relação é o pior lugar possível para uma.
        */}
        <div className="verif">
          <b>Registro.</b> Estudo nº {numero}, emitido em {dataEmissao} e arquivado no escritório
          responsável. O conteúdo foi congelado na emissão: revisões posteriores geram um novo
          estudo, com número novo.
        </div>

        <div className="foot">
          Comparativo de cenários elaborado a partir de projeções informadas por quem está abrindo o
          negócio. Não constitui apuração nem garantia de resultado: não considera substituição
          tributária, benefícios setoriais, Imposto Seletivo, regimes específicos, obrigações
          acessórias nem o custo de conformidade de cada regime. A alíquota de referência de IBS/CBS
          só é fixada por Resolução do Senado até {dataDoMarco(MARCOS.aliquota_ate)}. A
          responsabilidade técnica é do
          profissional que assina.
        </div>
        <div className="sign">{assinaturaTecnica(t)}</div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        .doc { max-width: 820px; margin: 0 auto; padding: 24px; }
        .sheet { background: #fff; border: 1px solid #E2E8F0; border-radius: 8px; padding: 44px 46px; color: #334155; font-size: 12.5px; line-height: 1.6; }
        .brand { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0B1220; padding-bottom: 12px; margin-bottom: 22px; }
        .firmwrap { display: flex; align-items: center; gap: 12px; }
        .logo { max-height: 40px; max-width: 140px; object-fit: contain; }
        .firm { font-weight: 800; font-size: 17px; color: #0F172A; letter-spacing: -.01em; }
        .crc { font-size: 11px; color: #64748B; text-transform: uppercase; letter-spacing: .06em; margin-top: 3px; }
        .wm { font-family: 'IBM Plex Mono', monospace; font-size: 10px; color: #94A3B8; text-align: right; letter-spacing: .08em; }
        h1 { font-size: 19px; color: #0F172A; letter-spacing: -.02em; margin: 0 0 4px; }
        .meta { font-family: 'IBM Plex Mono', monospace; font-size: 11px; color: #64748B; margin-bottom: 18px; }
        .subst { font-family: 'IBM Plex Mono', monospace; font-size: 10.5px; color: #475569; margin-top: 2px; }
        .sec { font-family: 'IBM Plex Mono', monospace; font-size: 9.5px; letter-spacing: .14em; text-transform: uppercase; color: #0E7490; margin: 20px 0 7px; }
        ul { margin: 0 0 4px 18px; padding: 0; }
        li { margin-bottom: 5px; }
        .tb { width: 100%; border-collapse: collapse; font-size: 12px; }
        .tb th { text-align: left; border-bottom: 1px solid #E2E8F0; padding: 5px 6px; font-family: 'IBM Plex Mono', monospace; font-size: 9px; text-transform: uppercase; letter-spacing: .1em; color: #64748B; font-weight: 500; }
        .tb td { border-bottom: 1px solid #EEF2F7; padding: 6px; vertical-align: top; }
        .tb .r { text-align: right; font-family: 'IBM Plex Mono', monospace; }
        .tb tr.best td { background: #ECFDF5; }
        .tb.small td { padding: 4px 6px; font-size: 11.5px; }
        .org { font-size: 10px; color: #94A3B8; line-height: 1.4; }
        .imp { font-size: 10.5px; color: #DC2626; }
        .box { border: 1px solid #0E7490; background: #ECFEFF; border-radius: 6px; padding: 11px 13px; font-size: 13px; margin-top: 12px; }
        .verif { margin-top: 16px; border: 1px dashed #A5F3FC; background: #ECFEFF; border-radius: 6px; padding: 9px 12px; font-size: 10.5px; color: #0E7490; line-height: 1.55; }
        .foot { margin-top: 26px; padding-top: 12px; border-top: 1px solid #EEF2F7; font-size: 10px; color: #64748B; line-height: 1.6; }
        .sign { margin-top: 40px; padding-top: 8px; border-top: 1px solid #334155; width: 280px; font-size: 11px; color: #64748B; }
        ${CSS_IMPRESSAO}
      ` }} />
    </div>
  );
}
