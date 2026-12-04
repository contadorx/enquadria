<?php
/**
 * OS DUBLÊS DO WORDPRESS — o mínimo para rodar a classe de acesso fora dele.
 *
 * O QUE ESTE ARQUIVO NÃO É: um MySQL. Ele não executa SQL, registra. A
 * propriedade que a suíte prova é ONDE O ESCOPO MORA — que o id do escritório
 * aparece no SQL final como literal vindo de `get_current_user_id()`, e que
 * nenhuma consulta sai sem ele. Isolamento de verdade, com duas linhas de dois
 * escritórios num banco, exige MySQL, que não existe neste ambiente; está dito
 * no relatório em vez de simulado, porque banco simulado dá passe falso.
 *
 * `prepare` é fiel o suficiente para a trava: substitui %s, %d e %f pelos
 * valores com aspas e escape, e preserva %% como literal. Se ele fosse
 * permissivo demais, a trava do `prepare` passaria a aceitar interpolação
 * direta — então ele RECUSA template sem placeholder quando há argumento, que é
 * o erro que o WordPress real também comete em silêncio.
 */

define('ABSPATH', __DIR__ . '/');

final class WPDB_Dublê {
    public string $prefix = 'wp_';
    public int $insert_id = 0;
    public int $rows_affected = 0;

    /** cada entrada: ['template' => ..., 'sql' => ..., 'args' => [...]] */
    public array $registro = [];
    /** o que get_results/get_row devolvem na próxima chamada */
    public $proximo = null;

    public function prepare(string $template, ...$args): string {
        $n = preg_match_all('/%[sdf]/', $template);
        if ($n === 0 && count($args) > 0) {
            throw new RuntimeException("prepare() sem placeholder com " . count($args) . " argumento(s): " . substr($template, 0, 80));
        }
        if ($n !== count($args)) {
            throw new RuntimeException("prepare() com $n placeholder(s) e " . count($args) . " argumento(s): " . substr($template, 0, 80));
        }
        $i = 0;
        $sql = preg_replace_callback('/%[sdf%]/', function ($m) use (&$i, $args) {
            if ($m[0] === '%%') return '%';
            $v = $args[$i++];
            if ($v === null) return 'NULL';
            if ($m[0] === '%d') return (string) (int) $v;
            if ($m[0] === '%f') return (string) (float) $v;
            return "'" . str_replace("'", "''", (string) $v) . "'";
        }, $template);
        $this->registro[] = ['template' => $template, 'sql' => $sql, 'args' => $args];
        return $sql;
    }

    public function query(string $sql) { $this->rows_affected = 1; $this->insert_id = 42; return 1; }
    public function get_results(string $sql) { $this->anota($sql); return $this->proximo ?? []; }
    public function get_row(string $sql) { $this->anota($sql); return $this->proximo; }

    /** consulta que chega sem passar por prepare é registrada do mesmo jeito */
    private function anota(string $sql): void {
        foreach ($this->registro as $r) if ($r['sql'] === $sql) return;
        $this->registro[] = ['template' => $sql, 'sql' => $sql, 'args' => []];
    }

    public function sqls(): array { return array_column($this->registro, 'sql'); }
    public function zerar(): void { $this->registro = []; $this->proximo = null; }
}

$GLOBALS['wpdb'] = new WPDB_Dublê();

/* o usuário logado, que a suíte troca para medir o escopo */
$GLOBALS['__uid'] = 0;
$GLOBALS['__caps'] = [];

function get_current_user_id() { return (int) $GLOBALS['__uid']; }
function current_user_can(string $cap): bool { return !empty($GLOBALS['__caps'][$cap]); }
function current_time(string $tipo) { return '2027-08-15 10:30:00'; }
function get_option(string $k, $padrao = false) { return $GLOBALS['__opcoes'][$k] ?? $padrao; }
function update_option(string $k, $v) { $GLOBALS['__opcoes'][$k] = $v; return true; }

$GLOBALS['__opcoes'] = [];
