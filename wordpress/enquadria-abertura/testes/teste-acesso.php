<?php
/**
 * ═══════════════════════════════════════════════════════════════════════════
 * A SUÍTE DA W2 — o que, em PHP, substitui a RLS, e a prova de que substitui.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * O "pronto quando" da W2, no plano: *o teste do SQL fora da classe existe e
 * passa*. Ele é a seção 1 aqui. As outras cinco existem porque aquela sozinha
 * não basta: proibir SQL fora da classe não garante que o SQL de DENTRO esteja
 * escopado.
 *
 * O QUE ESTA SUÍTE NÃO PROVA, e está dito para não ser confundido: ela não
 * executa SQL. Não há MySQL neste ambiente — nem no apt — então não existe aqui
 * o teste que põe duas linhas de dois escritórios num banco e mostra que um não
 * lê a do outro. O que ela prova é ONDE O ESCOPO MORA: que o id do escritório
 * aparece no SQL final como literal vindo de `get_current_user_id()`, que
 * trocar o usuário troca o literal, e que nenhuma consulta sai sem ele. É a
 * propriedade verificável sem banco, e é onde o defeito moraria.
 */

require __DIR__ . '/stub-wp.php';
require __DIR__ . '/../inc/class-schema.php';
require __DIR__ . '/../inc/class-acesso.php';

$falhas = 0;
function ok($c, string $m, $e = null): void {
    global $falhas;
    if (!$c) { $falhas++; echo "FALHOU: $m" . ($e === null ? '' : ' ' . json_encode($e, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)) . "\n"; }
    else { echo "ok: $m\n"; }
}
function entrar(int $uid, array $caps = []): Enquadria_Acesso {
    $GLOBALS['__uid'] = $uid;
    $GLOBALS['__caps'] = $caps;
    $GLOBALS['wpdb']->zerar();
    return new Enquadria_Acesso();
}
function sql_unico(): string {
    $s = $GLOBALS['wpdb']->sqls();
    return count($s) === 1 ? $s[0] : implode(' ;; ', $s);
}

$RAIZ = dirname(__DIR__);
$FONTE_ACESSO = file_get_contents($RAIZ . '/inc/class-acesso.php');
$FONTE_SCHEMA = file_get_contents($RAIZ . '/inc/class-schema.php');
/* sem comentário: o histórico DEVE poder citar o padrão proibido */
$semCom = fn(string $s) => preg_replace('~/\*[\s\S]*?\*/|//[^\n]*~', '', $s);

/* ═══════════ 1. A REGRA DA W2: nenhum $wpdb-> fora da classe ═══════════ */
{
    $fora = [];
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($RAIZ));
    $vistos = 0;
    foreach ($it as $f) {
        if (!$f->isFile() || $f->getExtension() !== 'php') continue;
        $rel = str_replace($RAIZ . '/', '', $f->getPathname());
        if ($rel === 'inc/class-acesso.php') continue;
        /* o schema cria as tabelas: DDL não é consulta de dado e não tem escopo
           a respeitar — mas ele é a ÚNICA exceção, e está declarada aqui */
        if ($rel === 'inc/class-schema.php') continue;
        /* os dublês da suíte implementam o $wpdb, não o usam */
        if (str_starts_with($rel, 'testes/')) continue;
        $vistos++;
        $src = $semCom(file_get_contents($f->getPathname()));
        if (preg_match('/\$wpdb\s*->/', $src)) $fora[] = $rel;
    }
    ok(count($fora) === 0, 'nenhum \$wpdb-> fora da classe de acesso', $fora);
    ok($vistos >= 1, "a varredura olhou $vistos arquivo(s) PHP fora da classe — zero seria passe cego", $vistos);
}

/* ═══════════ 2. escritorio_id NUNCA chega por parâmetro ════════════════ */
{
    $r = new ReflectionClass('Enquadria_Acesso');
    $suspeitos = [];
    foreach ($r->getMethods() as $m) {
        foreach ($m->getParameters() as $p) {
            if (preg_match('/escritorio|tenant|usuario|user_id|uid|dono/i', $p->getName())) {
                $suspeitos[] = $m->getName() . '($' . $p->getName() . ')';
            }
        }
    }
    ok(count($suspeitos) === 0, 'nenhum método aceita o escritório por parâmetro', $suspeitos);

    $prop = $r->getProperty('escritorio_id');
    ok($prop->isPrivate(), 'escritorio_id é privado');
    ok(!$r->hasMethod('set_escritorio_id') && !$r->hasMethod('definir_escritorio'),
       'não há setter para o escritório');

    /* e ele é escrito UMA vez, de get_current_user_id() */
    $atribuicoes = preg_match_all('/\$this->escritorio_id\s*=/', $semCom($FONTE_ACESSO));
    ok($atribuicoes === 1, 'escritorio_id é atribuído exatamente uma vez', $atribuicoes);
    ok((bool) preg_match('/\$id\s*=\s*\(int\)\s*get_current_user_id\(\)/', $semCom($FONTE_ACESSO)),
       '...e o valor vem de get_current_user_id()');
}

/* ═══════════ 3. sem usuário não há consulta ════════════════════════════ */
{
    $GLOBALS['__uid'] = 0;
    $erro = null;
    try { new Enquadria_Acesso(); } catch (RuntimeException $e) { $erro = $e->getMessage(); }
    ok($erro !== null, 'sem usuário autenticado a classe se recusa a existir', $erro);
    ok(str_contains((string) $erro, 'escritório'), '...e diz por quê');
}

/* ═══════════ 4. TODA consulta é escopada, e o escopo segue o usuário ═══ */
{
    $CHAMADAS = [
        'casos'             => fn($a) => $a->casos(),
        'caso_por_codigo'   => fn($a) => $a->caso_por_codigo('ABCD2345'),
        'registrar_caso'    => fn($a) => $a->registrar_caso([
            'codigo' => 'ABCD2345', 'setor' => 'servicos', 'etapa1_categoria' => 'ha_decisao',
            'etapa1_criterio' => 'motor_s4', 'perfil_clientes_pct_pj' => 0.8,
        ]),
        'travar_antes'      => fn($a) => $a->travar_antes('ABCD2345', 'simples_unificado', 'o contador achava que sim'),
        'marcar_etapa'      => fn($a) => $a->marcar_etapa('ABCD2345', 'estudo_em'),
        'gravar_estudo'     => fn($a) => $a->gravar_estudo('ABCD2345', [
            'entrada_json' => '{}', 'resultado_json' => '{}',
            'motor_versao' => '1.0.0', 'motor_hash' => str_repeat('a', 64),
        ]),
        'estudo_do_caso'    => fn($a) => $a->estudo_do_caso('ABCD2345'),
        'gravar_termo'      => fn($a) => $a->gravar_termo('ABCD2345', [
            'regime_escolhido' => 'hibrido', 'tipo_decisao' => 'seguir',
        ]),
        'aceitar_termo'     => fn($a) => $a->aceitar_termo('ABCD2345', '<html></html>', '203.0.113.9'),
        'termo_do_caso'     => fn($a) => $a->termo_do_caso('ABCD2345'),
        'gravar_revisao'    => fn($a) => $a->gravar_revisao('ABCD2345', [
            'janela' => '2027-09', 'confronto_registrado' => 1, 'escolha_revista' => 1,
            'decisao_nova' => 'hibrido', 'meses_de_faturamento' => 7,
        ]),
        'revisoes_do_caso'  => fn($a) => $a->revisoes_do_caso('ABCD2345'),
    ];
    /* as tabelas-filhas não têm escritorio_id: o escopo delas vem de ea_casos */
    $FILHAS = ['gravar_estudo', 'estudo_do_caso', 'gravar_termo', 'aceitar_termo',
               'termo_do_caso', 'gravar_revisao', 'revisoes_do_caso'];

    /**
     * DUAS FORMAS DE ESCOPO, e a primeira versão desta trava tratava as duas
     * igual — então acusava `registrar_caso`, que estava certo.
     *
     *   escopo em WHERE  · a consulta só alcança linha do escritório logado.
     *                      É a forma de tudo que LÊ ou ALTERA, e o SQL final
     *                      contém `escritorio_id = 7`.
     *   escopo em VALOR  · a inserção do caso ESCREVE o escritório logado na
     *                      coluna. Não há WHERE a conferir: o que se confere é
     *                      que a coluna está na lista e que o valor gravado é o
     *                      do usuário logado, não um recebido.
     *
     * `registrar_caso` é a única do segundo tipo, porque é a única que cria a
     * linha-raiz. Se aparecer uma segunda, ela entra aqui por decisão, e não
     * por a trava ter afrouxado para caber.
     */
    $ESCOPO_VALOR = ['registrar_caso'];

    foreach ([7, 9] as $uid) {
        foreach ($CHAMADAS as $nome => $chamar) {
            $a = entrar($uid);
            $chamar($a);
            $sql = sql_unico();
            if (in_array($nome, $ESCOPO_VALOR, true)) {
                $reg = $GLOBALS['wpdb']->registro[0] ?? ['template' => '', 'args' => []];
                $pos = array_search('escritorio_id', preg_split('/[\s,]+/',
                    trim(preg_match('/\(([^)]+)\)\s*VALUES/', $reg['template'], $cl) ? $cl[1] : '')), true);
                ok($pos !== false, "uid {$uid} · {$nome}: escritorio_id está na lista de colunas");
                ok(($reg['args'][$pos] ?? null) === $uid,
                   "uid {$uid} · {$nome}: o valor gravado é o do usuário logado, não um recebido",
                   $reg['args'][$pos] ?? null);
            } else {
                ok(str_contains($sql, "escritorio_id = {$uid}"),
                   "uid {$uid} · {$nome}: o escopo está no WHERE, com o id do usuário logado",
                   substr($sql, 0, 150));
            }
            ok(!preg_match('/%[sdf]/', $sql), "uid {$uid} · {$nome}: nada de placeholder solto no SQL final");
            if (in_array($nome, $FILHAS, true)) {
                ok(str_contains($sql, 'wp_ea_casos'),
                   "uid {$uid} · {$nome}: tabela-filha escopada por ea_casos", substr($sql, 0, 150));
            }
        }
    }

    /* COBERTURA: método público novo não pode escapar da auditoria acima */
    $publicos = [];
    foreach ((new ReflectionClass('Enquadria_Acesso'))->getMethods(ReflectionMethod::IS_PUBLIC) as $m) {
        if ($m->getName() === '__construct') continue;
        $publicos[] = $m->getName();
    }
    $auditados = array_merge(array_keys($CHAMADAS), ['exportar_anonimo']);
    $fora = array_values(array_diff($publicos, $auditados));
    ok(count($fora) === 0, 'todo método público passou pela auditoria de escopo', $fora);
    ok(count($publicos) >= 12, 'e há ' . count($publicos) . ' métodos públicos a auditar', count($publicos));
}

/* ═══════════ 5. As regras que subiram da tela e do banco para a classe ═ */
{
    $a = entrar(7);
    ok($a->gravar_termo('ABCD2345', ['tipo_decisao' => 'divergir']) === null,
       'divergir SEM motivo é recusado — a regra do CHECK da 0052, que o MySQL antigo ignora');
    $a = entrar(7);
    ok($a->gravar_termo('ABCD2345', ['tipo_decisao' => 'divergir', 'motivo_divergencia' => 'não.']) === null,
       '...e um ponto final não é motivo (length >= 15)');
    $a = entrar(7);
    ok($a->gravar_termo('ABCD2345', ['tipo_decisao' => 'divergir', 'motivo_divergencia' => 'vai vender a empresa em 2028']) !== null,
       '...mas motivo de verdade passa');
    $a = entrar(7);
    ok($a->gravar_termo('ABCD2345', ['tipo_decisao' => 'qualquer']) === null, 'tipo de decisão fora dos três é recusado');

    $a = entrar(7);
    ok($a->gravar_revisao('ABCD2345', ['janela' => '2027-09', 'escolha_revista' => 1]) === null,
       'revisão "revista" SEM confronto registrado é recusada — seção 4.3');
    $a = entrar(7);
    ok($a->gravar_revisao('ABCD2345', ['janela' => '2030-01', 'confronto_registrado' => 1]) === null,
       'janela fora das três é recusada');
    $a = entrar(7);
    ok($a->gravar_revisao('ABCD2345', ['janela' => '2027-09', 'confronto_registrado' => 1]) !== null,
       'revisão mantida COM confronto é aceita — mantida não é o mesmo que não olhada');

    $a = entrar(7);
    ok($a->registrar_caso(['codigo' => 'X', 'etapa1_categoria' => 'inventada']) === null,
       'categoria fora das cinco da M6 é recusada');
    $a = entrar(7);
    ok($a->registrar_caso(['codigo' => 'X', 'etapa1_categoria' => 'excluido']) === null,
       'caso excluído SEM o motivo da seção 4.2 é recusado');
    $a = entrar(7);
    ok($a->registrar_caso(['codigo' => 'X', 'etapa1_categoria' => 'excluido', 'tipo_excluido' => 'filial']) !== null,
       '...e COM o motivo é registrado: o excluído entra no denominador');

    $a = entrar(7);
    ok($a->gravar_estudo('ABCD2345', ['entrada_json' => '{}', 'resultado_json' => '{}', 'motor_versao' => '1']) === null,
       'estudo sem motor_hash é recusado — sem carimbo ninguém refaz em 2029');

    $a = entrar(7);
    ok($a->marcar_etapa('ABCD2345', 'escritorio_id') === false, 'coluna fora da lista de etapas é recusada');
    ok(count($GLOBALS['wpdb']->sqls()) === 0, '...e nenhuma consulta é emitida nesse caso');
    ok((bool) preg_match('/in_array\(\$coluna,\s*self::ETAPAS,\s*true\)/', $semCom($FONTE_ACESSO)),
       '...e a comparação é estrita: sem o true, in_array(0, [...]) é verdadeiro em PHP');

    /**
     * As duas travas que moram no WHERE, e não em PHP.
     *
     * ESTAS TRÊS ASSERÇÕES VARRIAM O FONTE COM COMENTÁRIO, e a sabotagem pegou:
     * tirei `AND antes_registrado_em IS NULL` do SQL e a trava continuou verde,
     * porque o comentário logo acima do método CITA a cláusula para explicar
     * por que ela está no WHERE. A trava media o meu texto explicativo.
     *
     * `$semCom` resolve, e o histórico continua podendo citar o que mudou — que
     * é a razão de o comentário existir.
     */
    $acessoSemCom = $semCom($FONTE_ACESSO);
    ok((bool) preg_match('/antes_registrado_em IS NULL/', $acessoSemCom),
       'a medida ANTES é travada no WHERE, não por conferência em PHP');
    ok((bool) preg_match('/tm\.aceite_em IS NULL/', $acessoSemCom),
       'o reaceite do termo é barrado no WHERE');
    ok((bool) preg_match('/INSERT INTO [^\n]*\n[\s\S]{0,900}?SELECT c\.id/', $acessoSemCom),
       'inserção em tabela-filha é INSERT … SELECT: caso_id forjado insere zero linhas');
}

/* ═══════════ 6. A exportação anônima — a única não escopada ════════════ */
{
    $a = entrar(7);                       // participante, sem manage_options
    ok($a->exportar_anonimo() === [], 'participante não exporta o conjunto da pesquisa');
    ok(count($GLOBALS['wpdb']->sqls()) === 0, '...e nem chega a consultar');

    $a = entrar(7, ['manage_options' => true]);
    $a->exportar_anonimo();
    $sql = sql_unico();
    ok($sql !== '', 'o pesquisador exporta');
    ok(!str_contains($sql, 'SELECT *'), '...sem SELECT *: coluna futura não entra calada');
    foreach (['apelido', 'aceite_ip', 'explicacao_do_fundador', 'observacao'] as $proibida) {
        ok(!preg_match('/\b' . $proibida . '\b/', $sql), "...e sem {$proibida}");
    }
    ok(!preg_match('/\bc\.codigo\b/', $sql),
       '...e sem o código: com ele a linha anônima volta a ser identificável por quem tem a lista');
    ok(str_contains($sql, 'caso_seq'), '...usando número de ordem no lugar do código');
    foreach (['criado_em', 'triagem_em', 'estudo_em', 'reuniao_em', 'termo_em', 'revisao_em'] as $marca) {
        ok(str_contains($sql, $marca), "...com a marca de tempo {$marca} — a medida de fidelidade");
    }
    ok(str_contains($sql, 'motor_hash'), '...e com o carimbo do motor, que torna o caso refazível');
}

/* ═══════════ 7. O schema, e a deriva entre ele e a classe ══════════════ */
{
    $ddl = Enquadria_Schema::ddl();
    ok(count($ddl) === 4, 'quatro tabelas, não quarenta e nove', count($ddl));
    foreach ($ddl as $sql) {
        ok(str_contains($sql, 'CREATE TABLE IF NOT EXISTS'), 'todo CREATE é IF NOT EXISTS — aplicar duas vezes é aplicar uma');
        ok(str_contains($sql, 'ENGINE=InnoDB'), '...InnoDB, para a chave estrangeira valer');
        ok(str_contains($sql, 'utf8mb4'), '...utf8mb4, senão acento vira ? em texto que a pesquisa cita');
    }
    foreach (['ha_decisao', 'falta_dado', 'escolha_obvia', 'sem_escolha_legal', 'excluido'] as $cat) {
        ok(str_contains($ddl[0], "'{$cat}'"), "a categoria {$cat} da M6 está no ENUM de ea_casos");
    }
    ok(!preg_match('/\bnome_negocio\b|\bcnpj\b|\brazao_social\b/i', implode(' ', $ddl)),
       'nenhuma coluna de nome ou CNPJ em lugar nenhum — seção 4.3');

    /**
     * A DERIVA: toda coluna que a classe INSERE tem de existir no DDL.
     *
     * É o defeito que mais provavelmente aparece aqui — alguém acrescenta campo
     * na classe e esquece a migração, e o erro só aparece em produção, no meio
     * do campo, com o fundador na frente. Sem MySQL não dá para executar; dá
     * para conferir nome por nome.
     */
    $colunas = [];
    foreach ($ddl as $sql) {
        preg_match('/CREATE TABLE IF NOT EXISTS (\S+) \(([\s\S]*)\) ENGINE/', $sql, $m);
        foreach (explode("\n", $m[2]) as $linha) {
            /* `[a-z0-9_]+` e não `[a-z_]+`: a primeira versão desta trava
               perdia `etapa1_categoria`, `etapa1_criterio` e `etapa1_motivo`
               por causa do dígito, contava 21 colunas em vez de 24 e acusava o
               DDL de estar incompleto. Trava que mede errado acusa o código
               certo, e é assim que ela acaba desligada. */
            if (preg_match('/^\s{2}([a-z0-9_]+)\s/', $linha, $c)) $colunas[$m[1]][] = $c[1];
        }
    }
    ok(count($colunas) === 4 && count($colunas['wp_ea_casos']) === 24,
       'o DDL foi lido: ' . implode(', ', array_map(fn($k) => $k . ':' . count($colunas[$k]), array_keys($colunas))));

    $derivadas = [];
    preg_match_all('/INSERT INTO (\S+)\s*\n\s*\(([^)]+)\)/', $semCom($FONTE_ACESSO), $ins, PREG_SET_ORDER);
    ok(count($ins) === 4, 'quatro INSERTs encontrados na classe', count($ins));
    /* o nome da tabela no fonte é `{$t['casos']}`, interpolado em tempo de
       execução: resolver é o que faz a conferência olhar a tabela certa em vez
       de uma chave que não existe no DDL */
    $resolver = function (string $bruto): string {
        if (preg_match("/\\\$t\\['([a-z]+)'\\]/", $bruto, $mm)) {
            return Enquadria_Schema::tabelas()[$mm[1]] ?? $bruto;
        }
        return $bruto;
    };
    foreach ($ins as $i) {
        $tab = $resolver($i[1]);
        foreach (preg_split('/[\s,]+/', trim($i[2])) as $col) {
            if ($col === '') continue;
            if (!in_array($col, $colunas[$tab] ?? [], true)) $derivadas[] = "{$tab}.{$col}";
        }
    }
    ok(count($derivadas) === 0, 'toda coluna inserida pela classe existe no DDL', $derivadas);
}

echo $falhas === 0 ? "W2 OK\n" : "{$falhas} FALHA(S)\n";
exit($falhas === 0 ? 0 : 1);
