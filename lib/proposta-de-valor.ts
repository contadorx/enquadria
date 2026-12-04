/**
 * A FRASE DO PRODUTO — uma, num lugar só. Decidida em 08/08/2026.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * O QUE ESTAVA ERRADO
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * O produto tinha SETE proposições de valor. A única frase idêntica nas seis
 * páginas públicas estava no RODAPÉ. O H1 da home, o de `/precos` ("uma análise
 * cobrada paga o ano") e o de `/como-funciona` ("da planilha ao laudo
 * assinado") vendiam três produtos diferentes — e a frase que de fato
 * diferenciava vivia no lead do hero e em nenhum outro lugar.
 *
 * Um contador decide em cinco segundos se aquilo é para ele. Sete versões
 * significam que nenhuma foi testada.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * POR QUE ESTA FRASE, E NÃO A DA TRIAGEM
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * A frase segue o SERVIÇO, não o contrário. E a escolha do serviço saiu de uma
 * conta, não de gosto:
 *
 * Rodando a triagem do próprio produto sobre a distribuição setorial real dos
 * pequenos negócios brasileiros, a carteira típica se reparte em ~45% que
 * precisam decidir (faixas A e B) e ~54% de permanência a documentar (C e D).
 * Numa carteira de 200 clientes isso dá:
 *
 *   · laudo completo:  ~91 documentos · ~137 horas de trabalho
 *   · laudo curto:     ~108 documentos · ~27 horas
 *
 * Cento e trinta e sete horas são dezessete dias úteis — dentro de uma janela
 * de TRINTA DIAS em que o contador também entrega folha, DAS e obrigação
 * acessória. O mercado do laudo completo não é limitado por demanda: é limitado
 * pela agenda de quem compra.
 *
 * Liderar pela triagem era pior ainda: triagem não é entregável que alguém
 * paga. É como o contador DESCOBRE o trabalho. Vender o produto pela descoberta
 * é o motivo de a frase ter ficado vaga.
 *
 * O que cabe nas horas que existem, cobre 100% da carteira e o produto executa
 * quase sozinho — sem depender de reunião com o empresário sobre venda para PJ,
 * aproveitamento de crédito e poder de preço — é a DOCUMENTAÇÃO DA CARTEIRA
 * INTEIRA: laudo curto para quem não tem decisão, laudo completo para quem tem,
 * termo assinado para os dois. O completo vira o entregável de maior ticket
 * dentro do serviço, não o serviço.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * COMO USAR
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * `TITULO` é o H1 e o `<title>`. `LEAD` é o parágrafo abaixo dele. `CURTA` é
 * para onde não cabe frase — menu, e-mail, muro do plano, assunto.
 *
 * Se alguém precisar de uma variação, ela entra AQUI, com nome. Frase escrita
 * direto na página é como as sete nasceram.
 *
 * Nada aqui promete economia, receita ou resultado: o entregável é documento, e
 * quem decide e responde tecnicamente é o contador que assina.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * REESCRITO EM 04/12/2026 — A FRASE SEGUIU O SERVIÇO OUTRA VEZ
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Duas coisas mudaram debaixo desta frase, e as duas são de fato, não de gosto.
 *
 * 1. A JANELA DA CARTEIRA FECHOU. A Resolução CGSN 194/2026 prorrogou o prazo
 *    geral para 30/10/2026, e ele passou. "Saia da janela com a carteira
 *    inteira documentada" descrevia um trabalho que não cabe mais no
 *    calendário: quem não decidiu naquela janela decide na próxima, e a
 *    próxima não tem data publicada.
 *
 *    O que continua VIVO é a abertura: a mesma resolução diz que as regras
 *    gerais de prazo não alcançam quem obteve CNPJ entre 31/10 e 31/12/2026, e
 *    nesse caso a opção pode valer desde o início da atividade. É a única
 *    hipótese em que a decisão ainda está em aberto — e é o objeto da pesquisa.
 *
 * 2. A FERRAMENTA DEIXOU DE SER VENDIDA. Ela é o instrumento de uma pesquisa
 *    de mestrado e fica gratuita e aberta até 2033. Uma frase de produto que
 *    disputa atenção com promessa de serviço mede a coisa errada: quem chega
 *    precisa entender o que a ferramenta faz E que participar é participar de
 *    uma pesquisa. Esconder a segunda metade contaminaria a primeira.
 *
 * O QUE NÃO MUDOU, e vale dizer porque a tentação era refazer tudo: a
 * distinção ("simulador calcula uma empresa") segue valendo, as três provas
 * seguem sendo as que convencem, e a regra de não prometer resultado agora
 * importa mais, não menos — num instrumento de pesquisa, prometer economia
 * seria enviesar a resposta que se quer medir.
 */

/** o H1 das páginas públicas e a espinha do `<title>` */
export const TITULO = "A escolha de regime na abertura, com a conta na mesa";

/**
 * O parágrafo de apoio. Ele carrega o que a manchete não cabe: que a maioria
 * dos clientes NÃO tem decisão a tomar, e que isso também é entregável — que é
 * justamente a parte que o mercado não enxerga.
 */
export const LEAD =
  "Quem abre empresa agora escolhe, já no primeiro mês, se vai recolher IBS e CBS dentro do " +
  "documento único do Simples ou por fora dele — e a escolha pode valer desde o início da " +
  "atividade. O Enquadria calcula essa decisão com os números do negócio, diz quando ela " +
  "não existe, e emite o estudo e o termo de ciência que o fundador assina. É gratuito: a " +
  "ferramenta é o instrumento de uma pesquisa de mestrado e fica aberta até 2033.";

/** onde não cabe frase: menu, assunto de e-mail, muro do plano */
export const CURTA = "A escolha de regime na abertura, calculada e documentada";

/**
 * A DISTINÇÃO, para quando a página tiver espaço para uma linha a mais.
 *
 * Ela nomeia o concorrente real — a planilha e o simulador —, que é contra o
 * que o contador compara na cabeça dele. Sem citar marca nenhuma: o que se
 * compara é a CATEGORIA de ferramenta, não um fornecedor.
 */
export const DISTINCAO =
  "Simulador devolve um número. O Enquadria diz se a escolha existe, calcula os dois caminhos " +
  "quando ela existe, e registra por escrito quem decidiu o quê — inclusive quando a decisão " +
  "é permanecer como está.";

/**
 * As três provas que sustentam a frase, na ordem em que convencem. Usadas nas
 * páginas que têm espaço para lista.
 */
export const PROVAS = [
  {
    titulo: "Diz quando a escolha NÃO existe",
    texto:
      "Boa parte dos negócios que abrem não tem decisão a tomar — não vendem a quem aproveita crédito, ou a conta não fecha de nenhum jeito. O estudo registra isso com o número, em vez de deixar a dúvida aberta. Saber que não há escolha também é resposta.",
  },
  {
    titulo: "Mostra a conta, não só o resultado",
    texto:
      "A memória de cálculo sai em seis passos, com a alíquota usada, a fonte dela e a data. Duas estimativas oficiais divergem em 2,5 pontos, e o estudo apresenta as duas — porque é a faixa do reajuste que o fundador terá de negociar com os clientes dele.",
  },
  {
    titulo: "Fica registrado, em reais",
    texto:
      "O termo de ciência traz os limites em reais, não em percentual: o fundador confere sozinho se a premissa continua valendo, sem precisar refazer conta nenhuma. Ele registra quem decidiu o quê, e quando.",
  },
] as const;
