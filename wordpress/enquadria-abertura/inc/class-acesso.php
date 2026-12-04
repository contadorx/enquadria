<?php
/**
 * ═══════════════════════════════════════════════════════════════════════════
 * A CLASSE DE ACESSO — o que, em PHP, substitui o que a RLS fazia de graça.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * No Postgres do SaaS, a Row Level Security garantia o isolamento no BANCO:
 * uma consulta sem o filtro de tenant simplesmente não devolvia linha. O MySQL
 * não tem isso. Então o isolamento passa a ser uma propriedade do CÓDIGO — e
 * propriedade de código que ninguém verifica é propriedade que se perde na
 * terceira alteração, feita por quem não escreveu isto, em 2031.
 *
 * As quatro regras, e cada uma tem trava na suíte:
 *
 *  1. TODO SQL DO PLUGIN MORA AQUI. `testes/teste-acesso.php` falha se achar
 *     `$wpdb->` em qualquer outro arquivo. Sem essa regra as outras três são
 *     decoração: bastaria uma consulta solta numa tela para furar tudo.
 *
 *  2. `escritorio_id` NUNCA CHEGA POR PARÂMETRO. Ele é lido de
 *     `get_current_user_id()` no construtor e mais nada o escreve. Nenhum
 *     método o aceita, nem com valor padrão — porque parâmetro com padrão é
 *     parâmetro que alguém preenche.
 *
 *  3. TODA CONSULTA É ESCOPADA. Nas tabelas-filhas, que não têm
 *     `escritorio_id`, o escopo vem de JOIN com `ea_casos`. A exceção única é
 *     a exportação anônima, declarada abaixo e barrada por capability.
 *
 *  4. NENHUM VALOR ENTRA EM SQL SEM `prepare`. Interpolação direta só de nome
 *     de tabela, que vem de `$wpdb->prefix` e não de requisição.
 *
 * ───────────────────────────────────────────────────────────────────────────
 * A DECISÃO QUE MAIS IMPORTA: INSERÇÃO EM TABELA-FILHA É `INSERT … SELECT`.
 *
 * A forma óbvia seria conferir o dono e então inserir:
 *
 *     if (!$this->caso_e_meu($caso_id)) return false;   // conferência
 *     $wpdb->insert($t, [...]);                          // inserção
 *
 * Duas linhas, duas chances: quem acrescentar um método novo esquece a
 * primeira, e nada reclama — a inserção funciona, só grava no caso de outro
 * escritório. `INSERT … SELECT … WHERE escritorio_id = %d` não tem como
 * esquecer: `caso_id` forjado seleciona zero linhas e insere zero linhas. O
 * escopo deixa de ser disciplina e passa a ser estrutura.
 *
 * ZERO REGRA FISCAL. Nenhuma alíquota, nenhum anexo, nenhuma conta. O que vem
 * do motor chega pronto em JSON e é guardado como chegou.
 */

if (!defined('ABSPATH')) {
    exit;
}

final class Enquadria_Acesso {

    /**
     * O único lugar onde o escritório é determinado.
     *
     * `private` e sem setter. Não é zelo: a tela de revisão da Etapa 5 vai
     * precisar listar casos de janelas antigas, e a tentação de passar o
     * escritório "só para esse caso" é exatamente como um instrumento de
     * pesquisa vira vazamento entre participantes.
     */
    private int $escritorio_id;

    /** as seis marcas de tempo que medem FIDELIDADE ao protocolo */
    const ETAPAS = ['triagem_em', 'estudo_em', 'reuniao_em', 'termo_em', 'revisao_em'];

    public function __construct() {
        $id = (int) get_current_user_id();
        if ($id <= 0) {
            /* sem usuário não há escopo, e sem escopo não se consulta. Devolver
               lista vazia seria pior: a tela mostraria "nenhum caso" para quem
               tem casos, e o escritório concluiria que perdeu o trabalho. */
            throw new RuntimeException('Enquadria: sem usuário autenticado não há escritório, e sem escritório não há consulta.');
        }
        $this->escritorio_id = $id;
    }

    /* ═══════════════════════════════════ ETAPA 1 — casos ════════════════ */

    /**
     * Os casos do escritório. TODOS, inclusive os excluídos e os que não geram
     * estudo — eles são o denominador da pesquisa, e esconder da lista o caso
     * encerrado na Etapa 1 faria o escritório achar que não registrou.
     */
    public function casos(): array {
        global $wpdb;
        $t = Enquadria_Schema::tabelas();
        return (array) $wpdb->get_results($wpdb->prepare(
            "SELECT id, codigo, apelido, setor, etapa1_categoria, etapa1_criterio, tipo_excluido,
                    regime_pretendido, antes_registrado_em, criado_em, triagem_em, estudo_em,
                    reuniao_em, termo_em, revisao_em
               FROM {$t['casos']}
              WHERE escritorio_id = %d
              ORDER BY criado_em DESC",
            $this->escritorio_id
        ));
    }

    public function caso_por_codigo(string $codigo): ?object {
        global $wpdb;
        $t = Enquadria_Schema::tabelas();
        $r = $wpdb->get_row($wpdb->prepare(
            "SELECT * FROM {$t['casos']} WHERE codigo = %s AND escritorio_id = %d",
            $codigo,
            $this->escritorio_id
        ));
        return $r ?: null;
    }

    /**
     * Registra o caso. `escritorio_id` e `criado_em` são postos aqui, não
     * recebidos: o primeiro pela regra 2, o segundo porque hora de criação
     * vinda do cliente é hora que o cliente escolhe — e essas marcas são a
     * medida de fidelidade da pesquisa.
     *
     * `etapa1_categoria` e `etapa1_criterio` vêm de `classificarEtapa1()`, no
     * navegador. Aqui só se confere que a categoria é uma das cinco: categoria
     * desconhecida gravada é linha que a exportação não sabe classificar, e o
     * ENUM do MySQL rejeitaria em silêncio (gravando '') na configuração
     * permissiva de parte das hospedagens.
     */
    public function registrar_caso(array $c): ?int {
        global $wpdb;
        $t = Enquadria_Schema::tabelas();

        $categoria = (string) ($c['etapa1_categoria'] ?? '');
        if (!in_array($categoria, Enquadria_Schema::CATEGORIAS, true)) {
            return null;
        }
        $excluido = $c['tipo_excluido'] ?? null;
        if ($excluido !== null && !in_array($excluido, Enquadria_Schema::EXCLUSOES, true)) {
            return null;
        }
        /* categoria `excluido` SEM motivo é registro que não se consegue
           classificar depois — e o motivo é um fato que só o contador sabe */
        if ($categoria === 'excluido' && $excluido === null) {
            return null;
        }

        $ok = $wpdb->query($wpdb->prepare(
            "INSERT INTO {$t['casos']}
                (codigo, escritorio_id, apelido, setor, perfil_clientes_pct_pj, clientes_credito_pct,
                 receita_projetada_mensal, folha_mensal, prolabore_mensal, anexo_pretendido,
                 etapa1_categoria, etapa1_criterio, etapa1_motivo, tipo_excluido, criado_em, triagem_em)
             VALUES (%s, %d, %s, %s, %f, %f, %f, %f, %f, %d, %s, %s, %s, %s, %s, %s)",
            $c['codigo'],
            $this->escritorio_id,
            $c['apelido'] ?? null,
            $c['setor'] ?? '',
            $c['perfil_clientes_pct_pj'] ?? null,
            $c['clientes_credito_pct'] ?? null,
            $c['receita_projetada_mensal'] ?? null,
            $c['folha_mensal'] ?? null,
            $c['prolabore_mensal'] ?? null,
            $c['anexo_pretendido'] ?? null,
            $categoria,
            $c['etapa1_criterio'] ?? '',
            $c['etapa1_motivo'] ?? null,
            $excluido,
            current_time('mysql'),
            current_time('mysql')
        ));
        return $ok ? (int) $wpdb->insert_id : null;
    }

    /**
     * A MEDIDA "ANTES", E A TRAVA DELA.
     *
     * Seção 4.3: o regime pretendido é registrado na triagem, ANTES de o
     * fundador ver o estudo. O valor da medida depende inteiramente disso: se
     * puder ser editada depois, deixa de ser "antes" e passa a ser memória do
     * depois — e a pesquisa mede a própria ferramenta convencendo o fundador.
     *
     * `antes_registrado_em IS NULL` no WHERE é a trava, e ela está no SQL de
     * propósito. Conferir em PHP e então gravar daria a mesma janela de duas
     * linhas que o `INSERT … SELECT` fecha: duas requisições simultâneas
     * passariam as duas pela conferência. No WHERE, a segunda afeta zero linhas.
     */
    public function travar_antes(string $codigo, string $regime, string $porque): bool {
        global $wpdb;
        $t = Enquadria_Schema::tabelas();
        $wpdb->query($wpdb->prepare(
            "UPDATE {$t['casos']}
                SET regime_pretendido = %s, regime_pretendido_porque = %s, antes_registrado_em = %s
              WHERE codigo = %s AND escritorio_id = %d AND antes_registrado_em IS NULL",
            $regime,
            $porque,
            current_time('mysql'),
            $codigo,
            $this->escritorio_id
        ));
        return (int) $wpdb->rows_affected === 1;
    }

    /**
     * Marca uma das cinco etapas. A coluna vem de lista fechada e é comparada
     * com `in_array(..., true)` — nome de coluna não pode passar por `prepare`,
     * então é a única defesa possível, e ela tem de ser estrita: sem o terceiro
     * argumento, `in_array(0, ['triagem_em'])` é verdadeiro em PHP.
     */
    public function marcar_etapa(string $codigo, string $coluna): bool {
        global $wpdb;
        if (!in_array($coluna, self::ETAPAS, true)) {
            return false;
        }
        $t = Enquadria_Schema::tabelas();
        $wpdb->query($wpdb->prepare(
            "UPDATE {$t['casos']} SET {$coluna} = %s WHERE codigo = %s AND escritorio_id = %d",
            current_time('mysql'),
            $codigo,
            $this->escritorio_id
        ));
        return (int) $wpdb->rows_affected === 1;
    }

    /* ═══════════════════════════════════ ETAPA 2 — estudos ══════════════ */

    /**
     * Grava o estudo. `INSERT … SELECT` com o escopo no WHERE: ver o cabeçalho.
     *
     * `motor_hash` é obrigatório e sem padrão. Estudo sem carimbo não é
     * verificável por terceiro em 2029, e é o que a seção 4.4 exige — aceitar
     * vazio aqui produziria exatamente as linhas que ninguém consegue refazer.
     */
    public function gravar_estudo(string $codigo, array $e): ?int {
        global $wpdb;
        $t = Enquadria_Schema::tabelas();
        if (empty($e['motor_hash']) || empty($e['motor_versao'])) {
            return null;
        }
        $ok = $wpdb->query($wpdb->prepare(
            "INSERT INTO {$t['estudos']}
                (caso_id, entrada_json, resultado_json, cenarios_aliquota_json,
                 ponto_de_virada_json, memoria_json, motor_versao, motor_hash, regras_versao, gerado_em)
             SELECT c.id, %s, %s, %s, %s, %s, %s, %s, %s, %s
               FROM {$t['casos']} c
              WHERE c.codigo = %s AND c.escritorio_id = %d",
            $e['entrada_json'],
            $e['resultado_json'],
            $e['cenarios_aliquota_json'] ?? null,
            $e['ponto_de_virada_json'] ?? null,
            $e['memoria_json'] ?? null,
            $e['motor_versao'],
            $e['motor_hash'],
            $e['regras_versao'] ?? null,
            current_time('mysql'),
            $codigo,
            $this->escritorio_id
        ));
        return $ok && (int) $wpdb->rows_affected === 1 ? (int) $wpdb->insert_id : null;
    }

    public function estudo_do_caso(string $codigo): ?object {
        global $wpdb;
        $t = Enquadria_Schema::tabelas();
        $r = $wpdb->get_row($wpdb->prepare(
            "SELECT e.* FROM {$t['estudos']} e
               JOIN {$t['casos']} c ON c.id = e.caso_id
              WHERE c.codigo = %s AND c.escritorio_id = %d
              ORDER BY e.gerado_em DESC LIMIT 1",
            $codigo,
            $this->escritorio_id
        ));
        return $r ?: null;
    }

    /* ═══════════════════════════════════ ETAPA 4 — termos ══════════════ */

    /**
     * Grava o termo. `divergir` sem motivo é recusado aqui, e não só na tela.
     *
     * No SaaS essa regra está no banco, como CHECK (migration 0052), e o
     * comentário dela diz por quê: "a tela já exige; o banco exige também,
     * porque a tela é uma das portas e a API é outra". O MySQL de hospedagem
     * compartilhada ignora CHECK até a 8.0.16 — então a regra sobe para cá, que
     * é a única porta que resta depois da regra 1.
     *
     * `length >= 15` e não `<> ''`: um ponto final não é motivo.
     */
    public function gravar_termo(string $codigo, array $x): ?int {
        global $wpdb;
        $t = Enquadria_Schema::tabelas();

        $tipo = (string) ($x['tipo_decisao'] ?? '');
        if (!in_array($tipo, ['seguir', 'divergir', 'adiar'], true)) {
            return null;
        }
        $motivo = trim((string) ($x['motivo_divergencia'] ?? ''));
        if ($tipo === 'divergir' && mb_strlen($motivo) < 15) {
            return null;
        }

        $ok = $wpdb->query($wpdb->prepare(
            "INSERT INTO {$t['termos']}
                (caso_id, regime_escolhido, tipo_decisao, motivo_divergencia, premissas_json,
                 ponto_de_virada_json, gatilho_receita_mensal, gatilho_perfil_clientes_pct,
                 gatilho_folha_mensal, proxima_janela, explicacao_do_fundador, documento_html, criado_em)
             SELECT c.id, %s, %s, %s, %s, %s, %f, %f, %f, %s, %s, %s, %s
               FROM {$t['casos']} c
              WHERE c.codigo = %s AND c.escritorio_id = %d",
            $x['regime_escolhido'] ?? '',
            $tipo,
            $motivo !== '' ? $motivo : null,
            $x['premissas_json'] ?? null,
            $x['ponto_de_virada_json'] ?? null,
            $x['gatilho_receita_mensal'] ?? null,
            $x['gatilho_perfil_clientes_pct'] ?? null,
            $x['gatilho_folha_mensal'] ?? null,
            $x['proxima_janela'] ?? null,
            $x['explicacao_do_fundador'] ?? null,
            $x['documento_html'] ?? null,
            current_time('mysql'),
            $codigo,
            $this->escritorio_id
        ));
        return $ok && (int) $wpdb->rows_affected === 1 ? (int) $wpdb->insert_id : null;
    }

    /**
     * O aceite. UPDATE multi-tabela com JOIN: o escopo não sai do SQL.
     *
     * `aceite_em IS NULL` impede reaceite — um termo aceito duas vezes teria
     * dois hashes e nenhum deles provaria nada.
     */
    public function aceitar_termo(string $codigo, string $documento_html, string $ip): bool {
        global $wpdb;
        $t = Enquadria_Schema::tabelas();
        $wpdb->query($wpdb->prepare(
            "UPDATE {$t['termos']} tm
               JOIN {$t['casos']} c ON c.id = tm.caso_id
                SET tm.documento_html = %s, tm.aceite_em = %s,
                    tm.aceite_ip = INET6_ATON(%s), tm.aceite_hash = SHA2(%s, 256)
              WHERE c.codigo = %s AND c.escritorio_id = %d AND tm.aceite_em IS NULL",
            $documento_html,
            current_time('mysql'),
            $ip,
            $documento_html,
            $codigo,
            $this->escritorio_id
        ));
        return (int) $wpdb->rows_affected === 1;
    }

    public function termo_do_caso(string $codigo): ?object {
        global $wpdb;
        $t = Enquadria_Schema::tabelas();
        $r = $wpdb->get_row($wpdb->prepare(
            "SELECT tm.* FROM {$t['termos']} tm
               JOIN {$t['casos']} c ON c.id = tm.caso_id
              WHERE c.codigo = %s AND c.escritorio_id = %d
              ORDER BY tm.criado_em DESC LIMIT 1",
            $codigo,
            $this->escritorio_id
        ));
        return $r ?: null;
    }

    /* ═══════════════════════════════════ ETAPA 5 — revisões ════════════ */

    /**
     * A revisão. `escolha_revista` sem `confronto_registrado` é recusado.
     *
     * Seção 4.3: "uma escolha mantida só conta como revista se o registro
     * mostrar o confronto entre premissas e realizado". Aceitar "revista" sem
     * confronto produziria a taxa de revisão que a pesquisa quer medir, inflada
     * pela própria ferramenta — o defeito mais caro possível aqui, porque o
     * número sai publicável e errado.
     */
    public function gravar_revisao(string $codigo, array $r): ?int {
        global $wpdb;
        $t = Enquadria_Schema::tabelas();

        $janela = (string) ($r['janela'] ?? '');
        if (!in_array($janela, Enquadria_Schema::JANELAS, true)) {
            return null;
        }
        $revista = !empty($r['escolha_revista']);
        $confronto = !empty($r['confronto_registrado']);
        if ($revista && !$confronto) {
            return null;
        }

        $ok = $wpdb->query($wpdb->prepare(
            "INSERT INTO {$t['revisoes']}
                (caso_id, janela, receita_realizada_media_mensal, meses_de_faturamento,
                 perfil_clientes_pct_pj_atual, folha_mensal_atual, gatilho_receita, gatilho_perfil,
                 gatilho_folha, confronto_registrado, escolha_revista, decisao_nova, observacao, registrado_em)
             SELECT c.id, %s, %f, %d, %f, %f, %d, %d, %d, %d, %d, %s, %s, %s
               FROM {$t['casos']} c
              WHERE c.codigo = %s AND c.escritorio_id = %d",
            $janela,
            $r['receita_realizada_media_mensal'] ?? null,
            $r['meses_de_faturamento'] ?? null,
            $r['perfil_clientes_pct_pj_atual'] ?? null,
            $r['folha_mensal_atual'] ?? null,
            !empty($r['gatilho_receita']) ? 1 : 0,
            !empty($r['gatilho_perfil']) ? 1 : 0,
            !empty($r['gatilho_folha']) ? 1 : 0,
            $confronto ? 1 : 0,
            $revista ? 1 : 0,
            $r['decisao_nova'] ?? null,
            $r['observacao'] ?? null,
            current_time('mysql'),
            $codigo,
            $this->escritorio_id
        ));
        return $ok && (int) $wpdb->rows_affected === 1 ? (int) $wpdb->insert_id : null;
    }

    public function revisoes_do_caso(string $codigo): array {
        global $wpdb;
        $t = Enquadria_Schema::tabelas();
        return (array) $wpdb->get_results($wpdb->prepare(
            "SELECT rv.* FROM {$t['revisoes']} rv
               JOIN {$t['casos']} c ON c.id = rv.caso_id
              WHERE c.codigo = %s AND c.escritorio_id = %d
              ORDER BY rv.janela",
            $codigo,
            $this->escritorio_id
        ));
    }

    /* ═══════════════════════════════ A EXPORTAÇÃO ANÔNIMA ══════════════ */

    /**
     * ═══════════════════════════════════════════════════════════════════════
     * A ÚNICA CONSULTA NÃO ESCOPADA DO PLUGIN — e por que ela é legítima.
     * ═══════════════════════════════════════════════════════════════════════
     *
     * A pesquisa precisa das quatro tabelas somadas, de TODOS os escritórios:
     * é o conjunto de dados da dissertação. Escopada por escritório, ela
     * devolveria a visão de um participante, que não é o dado.
     *
     * As três defesas, e as três têm trava:
     *
     *  1. BARRADA POR CAPABILITY. `manage_options` — o pesquisador, não o
     *     participante. Sem isso, qualquer escritório logado baixaria o
     *     conjunto inteiro, que é vazamento entre participantes.
     *
     *  2. COLUNAS ENUMERADAS, nunca `SELECT *`. `apelido`, `aceite_ip`,
     *     `explicacao_do_fundador` e `observacao` ficam fora — os dois
     *     primeiros identificam, os dois últimos são texto livre em que o
     *     fundador pode se nomear sem perceber. `SELECT *` aqui passaria a
     *     incluir qualquer coluna futura, calada.
     *
     *  3. SEM `codigo`. Ele é a chave do escritório para o caso: com ele, a
     *     linha anônima volta a ser identificável por quem tem a lista. O que
     *     vai é `caso_seq`, um número de ordem do próprio resultado.
     *
     * O que a exportação É: as entradas, a classificação da Etapa 1, o regime
     * pretendido ANTES, o escolhido DEPOIS, os gatilhos, a revisão, e **as seis
     * marcas de tempo** — que são a medida de fidelidade ao protocolo.
     */
    public function exportar_anonimo(): array {
        global $wpdb;
        if (!current_user_can('manage_options')) {
            return [];
        }
        $t = Enquadria_Schema::tabelas();
        return (array) $wpdb->get_results(
            "SELECT
                ROW_NUMBER() OVER (ORDER BY c.criado_em, c.id) AS caso_seq,
                c.setor, c.perfil_clientes_pct_pj, c.clientes_credito_pct,
                c.receita_projetada_mensal, c.folha_mensal, c.prolabore_mensal, c.anexo_pretendido,
                c.etapa1_categoria, c.etapa1_criterio, c.tipo_excluido,
                c.regime_pretendido, c.antes_registrado_em,
                c.criado_em, c.triagem_em, c.estudo_em, c.reuniao_em, c.termo_em, c.revisao_em,
                e.motor_versao, e.motor_hash, e.regras_versao, e.gerado_em,
                tm.regime_escolhido, tm.tipo_decisao, tm.aceite_em,
                tm.gatilho_receita_mensal, tm.gatilho_perfil_clientes_pct, tm.gatilho_folha_mensal,
                rv.janela, rv.receita_realizada_media_mensal, rv.meses_de_faturamento,
                rv.gatilho_receita, rv.gatilho_perfil, rv.gatilho_folha,
                rv.confronto_registrado, rv.escolha_revista, rv.decisao_nova
               FROM {$t['casos']} c
               LEFT JOIN {$t['estudos']} e ON e.caso_id = c.id
               LEFT JOIN {$t['termos']} tm ON tm.caso_id = c.id
               LEFT JOIN {$t['revisoes']} rv ON rv.caso_id = c.id
              ORDER BY c.criado_em, c.id, rv.janela"
        );
    }
}
