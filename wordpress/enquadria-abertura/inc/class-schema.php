<?php
/**
 * ═══════════════════════════════════════════════════════════════════════════
 * AS QUATRO TABELAS — W2.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Quarenta e nove tabelas do SaaS viram quatro, derivadas das cinco etapas do
 * protocolo (seção 2.2) e dos instrumentos (seção 4.3). O schema de referência
 * é `supabase/migrations/0001_baseline_reconstruido.sql`, que aplica 52 de 52
 * migrations num Postgres limpo duas vezes — é ele que isto espelha em MySQL.
 *
 * ───────────────────────────────────────────────────────────────────────────
 * POR QUE NÃO `dbDelta()`, que é o idiomático do WordPress.
 *
 * `dbDelta` compara o CREATE TABLE declarado com o schema real e emite os
 * ALTERs da diferença — e faz isso lendo o SQL com expressão regular, sob
 * regras de formatação que não estão documentadas em lugar nenhum visível:
 * dois espaços depois de `PRIMARY KEY`, tipo em minúscula, `KEY` e não `INDEX`,
 * uma definição por linha. Quebrada uma delas, `dbDelta` não falha: ele reemite
 * o mesmo ALTER a cada carregamento, em silêncio, para sempre.
 *
 * Falha silenciosa num instrumento que precisa rodar até 2033, mantido por quem
 * não escreveu isto, é o pior defeito disponível. Com quatro tabelas e uma
 * escala de 15 a 25 aberturas, DDL idempotente explícito mais uma opção de
 * versão é mais auditável: dá para ler o SQL e saber o que ele faz.
 *
 * O PREÇO, declarado: alterar coluna exige escrever a migração. Com quatro
 * tabelas isso é um arquivo, não um sistema.
 *
 * ───────────────────────────────────────────────────────────────────────────
 * ZERO REGRA FISCAL AQUI. É a regra que não se quebra em nenhum arquivo PHP
 * deste plugin: alíquota, partilha por anexo, fator R, cenários e ponto de
 * virada são calculados pelo bundle de `lib/motor.ts` no NAVEGADOR. O PHP
 * recebe resultado pronto e guarda. Por isso os campos de cálculo são JSON
 * congelado, e não colunas que alguém somaria em SQL.
 */

if (!defined('ABSPATH')) {
    exit;
}

final class Enquadria_Schema {

    /** sobe de 1 em 1; cada passo ganha um método `migrar_para_N()` */
    const VERSAO = 1;

    const OPCAO_VERSAO = 'enquadria_ea_schema_versao';

    /**
     * As cinco categorias da Etapa 1 — e são cinco, não um booleano.
     *
     * O roadmap previa `escolha_existe (bool)`. A M6 (lib/etapa1.ts) estabeleceu
     * cinco, e o booleano perderia exatamente a distinção que ela existe para
     * preservar: `falta_dado` é pergunta em aberto e `escolha_obvia` é achado.
     * Colapsar as duas em "não existe escolha" INFLA a taxa de "a escolha não
     * existe", que é um dos números que a pesquisa relata.
     *
     * A ordem e as chaves são as de `CategoriaEtapa1`, e precisam continuar
     * sendo: elas vão para o CSV e a série temporal quebra se mudarem no meio
     * do campo.
     */
    const CATEGORIAS = ['excluido', 'sem_escolha_legal', 'falta_dado', 'escolha_obvia', 'ha_decisao'];

    /** os motivos de exclusão da seção 4.2 — `EXCLUSOES` em lib/etapa1.ts */
    const EXCLUSOES = ['filial', 'grupo', 'contratante_unico'];

    /** as janelas de revisão da Etapa 5 */
    const JANELAS = ['2027-09', '2028-03', '2028-09'];

    public static function tabelas(): array {
        global $wpdb;
        $p = $wpdb->prefix;
        return [
            'casos'    => $p . 'ea_casos',
            'estudos'  => $p . 'ea_estudos',
            'termos'   => $p . 'ea_termos',
            'revisoes' => $p . 'ea_revisoes',
        ];
    }

    /**
     * Roda na ativação do plugin e em cada carregamento, barato: só compara a
     * opção de versão. Idempotente por construção — todo CREATE é
     * `IF NOT EXISTS`, de modo que aplicar duas vezes é aplicar uma.
     */
    public static function instalar(): void {
        global $wpdb;
        foreach (self::ddl() as $sql) {
            $wpdb->query($sql);
        }
        update_option(self::OPCAO_VERSAO, self::VERSAO);
    }

    public static function precisa_instalar(): bool {
        return (int) get_option(self::OPCAO_VERSAO, 0) < self::VERSAO;
    }

    /**
     * O DDL, em declarações separadas.
     *
     * `utf8mb4_unicode_ci` e não o padrão da hospedagem: razão social e
     * explicação do fundador vêm com acento, e hospedagem compartilhada ainda
     * entrega `latin1` por padrão em 2026. Acento virando `?` num texto que a
     * pesquisa vai citar é perda de dado que não volta.
     *
     * `DECIMAL` e não `FLOAT` em dinheiro: o estudo é reimpresso em 2028 e tem
     * de sair igual. Nenhuma conta é feita aqui, mas o número guardado tem de
     * ser o mesmo que entrou.
     *
     * SEM CHAVE ESTRANGEIRA PARA `wp_users`. A tabela do WordPress é MyISAM em
     * parte das hospedagens compartilhadas, e FK para MyISAM é ignorada em
     * silêncio — o pior dos dois mundos. O vínculo é por `escritorio_id` com
     * índice, e a integridade é garantida pela classe de acesso, que é o único
     * caminho de escrita.
     */
    public static function ddl(): array {
        $t = self::tabelas();
        $cs = 'DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci';

        $cat = "'" . implode("','", self::CATEGORIAS) . "'";
        $exc = "'" . implode("','", self::EXCLUSOES) . "'";
        $jan = "'" . implode("','", self::JANELAS) . "'";

        return [

            /**
             * ea_casos — A ETAPA 1, E A MEDIDA "ANTES".
             *
             * Toda abertura que chegou entra aqui, INCLUSIVE a excluída e a que
             * não gera estudo. É o denominador da pesquisa, e era o que faltava:
             * no SaaS a classificação vive no JSONB do estudo, então o caso
             * excluído — que encerra na Etapa 1 sem emitir estudo — não ficava
             * registrado em lugar nenhum. Sem ele não se conhece o denominador.
             *
             * SEM NOME E SEM CNPJ. Seção 4.3, literal. O que identifica é
             * `codigo`, gerado no alfabeto de lib/caso.ts, sem I/O/0/1. `apelido`
             * existe porque o escritório precisa reconhecer o caso na própria
             * tela; ele NÃO vai à exportação, e a coluna diz isso no comentário
             * para que ninguém o inclua por distração.
             */
            "CREATE TABLE IF NOT EXISTS {$t['casos']} (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(8) NOT NULL COMMENT 'alfabeto de lib/caso.ts, sem I O 0 1',
  escritorio_id BIGINT UNSIGNED NOT NULL COMMENT 'wp_users.ID — sem FK de proposito, ver o cabecalho',
  apelido VARCHAR(120) NULL COMMENT 'NUNCA vai a exportacao: e o reconhecimento interno do escritorio',

  setor VARCHAR(20) NOT NULL,
  perfil_clientes_pct_pj DECIMAL(5,4) NULL COMMENT 'fracao 0..1',
  clientes_credito_pct DECIMAL(5,4) NULL COMMENT 'fracao 0..1; NULL = pergunta sem resposta, 0 = nenhum aproveita',
  receita_projetada_mensal DECIMAL(14,2) NULL,
  folha_mensal DECIMAL(14,2) NULL,
  prolabore_mensal DECIMAL(14,2) NULL,
  anexo_pretendido TINYINT UNSIGNED NULL,

  etapa1_categoria ENUM({$cat}) NOT NULL,
  etapa1_criterio VARCHAR(60) NOT NULL COMMENT 'chave estavel: vai ao CSV, nao pode mudar no meio do campo',
  etapa1_motivo TEXT NULL COMMENT 'o texto, que pode mudar de redacao',
  tipo_excluido ENUM({$exc}) NULL COMMENT 'secao 4.2',

  regime_pretendido VARCHAR(40) NULL COMMENT 'a medida ANTES',
  regime_pretendido_porque TEXT NULL,
  antes_registrado_em DATETIME NULL COMMENT 'nao-nulo = travado contra edicao',

  criado_em DATETIME NOT NULL,
  triagem_em DATETIME NULL,
  estudo_em DATETIME NULL,
  reuniao_em DATETIME NULL,
  termo_em DATETIME NULL,
  revisao_em DATETIME NULL,

  PRIMARY KEY (id),
  UNIQUE KEY ea_casos_codigo (codigo),
  KEY ea_casos_escritorio (escritorio_id),
  KEY ea_casos_categoria (etapa1_categoria)
) ENGINE=InnoDB {$cs}",

            /**
             * ea_estudos — A ETAPA 2, COM O CARIMBO.
             *
             * `resultado_json` é o retorno INTEIRO do motor, congelado. É o que
             * reimprime igual em 2028, e é a razão de o PHP não ter regra
             * fiscal: ele não recalcula, ele devolve o que guardou.
             *
             * O CARIMBO É REQUISITO DO PROJETO, não zelo. Seção 4.4, tabela de
             * riscos: "a ferramenta é atualizada e a versão usada em cada caso
             * fica registrada". `motor_hash` é o que torna isso verificável por
             * terceiro: em 2029, com o repositório público, qualquer um
             * recompila o bundle daquela versão, compara o sha256 e refaz o
             * estudo. Ver `lib/motor-hash.ts` e `ferramentas/empacotar-motor.mjs`.
             */
            "CREATE TABLE IF NOT EXISTS {$t['estudos']} (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  caso_id BIGINT UNSIGNED NOT NULL,

  entrada_json LONGTEXT NOT NULL,
  resultado_json LONGTEXT NOT NULL COMMENT 'o retorno inteiro do motor, congelado',
  cenarios_aliquota_json LONGTEXT NULL COMMENT 'os DOIS cenarios de aliquota, secao 4.4',
  ponto_de_virada_json LONGTEXT NULL COMMENT 'receita, %% PJ e folha em que a resposta muda',
  memoria_json LONGTEXT NULL COMMENT 'a conta em seis passos, congelada — ver EstudoAbertura.memoria',

  motor_versao VARCHAR(40) NOT NULL,
  motor_hash CHAR(64) NOT NULL COMMENT 'sha256 do bundle servido naquele dia',
  regras_versao VARCHAR(40) NULL,
  gerado_em DATETIME NOT NULL,

  PRIMARY KEY (id),
  KEY ea_estudos_caso (caso_id),
  KEY ea_estudos_hash (motor_hash)
) ENGINE=InnoDB {$cs}",

            /**
             * ea_termos — A ETAPA 4.
             *
             * OS GATILHOS SÃO EM REAIS, não em por cento. T4 do plano: "os
             * limites em reais, conferíveis pelo fundador sozinho — não 30%".
             * Quem acabou de abrir não tem histórico com que converter 30% em
             * nada; tem extrato. As colunas guardam o valor absoluto, e o
             * percentual que o gerou fica no JSON do ponto de virada.
             *
             * `explicacao_do_fundador` é instrumento, não enfeite: a seção 2.2
             * manda pedir que ele explique a escolha com as próprias palavras. É
             * texto livre e por isso NÃO vai à exportação anônima.
             *
             * `documento_html` congela o que foi aceito. Pela mesma razão das
             * cláusulas do termo da carteira: imprimir a versão viva faria o
             * documento mostrar o que o signatário não aceitou.
             */
            "CREATE TABLE IF NOT EXISTS {$t['termos']} (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  caso_id BIGINT UNSIGNED NOT NULL,

  regime_escolhido VARCHAR(40) NOT NULL,
  tipo_decisao ENUM('seguir','divergir','adiar') NOT NULL COMMENT 'ver lib/termo.ts',
  motivo_divergencia TEXT NULL COMMENT 'obrigatorio quando divergir — exigido pela classe de acesso',
  premissas_json LONGTEXT NULL,
  ponto_de_virada_json LONGTEXT NULL,

  gatilho_receita_mensal DECIMAL(14,2) NULL COMMENT 'em REAIS, nao em %',
  gatilho_perfil_clientes_pct DECIMAL(5,4) NULL,
  gatilho_folha_mensal DECIMAL(14,2) NULL COMMENT 'em REAIS',
  proxima_janela DATE NULL,

  explicacao_do_fundador TEXT NULL COMMENT 'texto livre: NAO vai a exportacao',

  documento_html LONGTEXT NULL COMMENT 'congelado no aceite',
  aceite_em DATETIME NULL,
  aceite_ip VARBINARY(16) NULL COMMENT 'NAO vai a exportacao',
  aceite_hash CHAR(64) NULL,
  criado_em DATETIME NOT NULL,

  PRIMARY KEY (id),
  KEY ea_termos_caso (caso_id)
) ENGINE=InnoDB {$cs}",

            /**
             * ea_revisoes — A ETAPA 5.
             *
             * `confronto_registrado` é a coluna que decide se a revisão CONTA.
             * Seção 4.3: "uma escolha mantida só conta como revista se o
             * registro mostrar o confronto entre premissas e realizado". Sem
             * ela, "mantive" e "não olhei" ficam indistinguíveis — e são
             * respostas opostas para a pesquisa.
             *
             * As quatro situações da seção 4.4 saem de `gatilho_* ×
             * escolha_revista`, CALCULADAS NA LEITURA. Não são gravadas, de
             * propósito: valor derivado que se grava é valor que pode divergir
             * do que o derivou.
             */
            "CREATE TABLE IF NOT EXISTS {$t['revisoes']} (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  caso_id BIGINT UNSIGNED NOT NULL,
  janela ENUM({$jan}) NOT NULL,

  receita_realizada_media_mensal DECIMAL(14,2) NULL,
  meses_de_faturamento TINYINT UNSIGNED NULL,
  perfil_clientes_pct_pj_atual DECIMAL(5,4) NULL,
  folha_mensal_atual DECIMAL(14,2) NULL,

  gatilho_receita TINYINT(1) NOT NULL DEFAULT 0,
  gatilho_perfil TINYINT(1) NOT NULL DEFAULT 0,
  gatilho_folha TINYINT(1) NOT NULL DEFAULT 0,
  confronto_registrado TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'sem isto, mantida e nao-olhada ficam iguais',

  escolha_revista TINYINT(1) NOT NULL DEFAULT 0,
  decisao_nova VARCHAR(40) NULL,
  observacao TEXT NULL COMMENT 'texto livre: NAO vai a exportacao',
  registrado_em DATETIME NOT NULL,

  PRIMARY KEY (id),
  UNIQUE KEY ea_revisoes_caso_janela (caso_id, janela),
  KEY ea_revisoes_janela (janela)
) ENGINE=InnoDB {$cs}",
        ];
    }
}
