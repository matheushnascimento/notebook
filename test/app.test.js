// A sessão lacrada no cookie e as defesas do roteamento, sem rede: o app roda
// num servidor local, com o PGlite em memória, e o login não é chamado.

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";

const SEGREDO = randomBytes(32).toString("base64url");
process.env.SEGREDO_SESSAO = SEGREDO;
process.env.BASE_URL = "https://notebook.test";
process.env.BANCO = ":memory:";
process.env.CRON_SECRET = "segredo-do-cron-de-teste";
delete process.env.AUTENTICACAO;
delete process.env.DATABASE_URL;

const { tratar } = await import("../src/app.js");
const { chaveDe, lacrar } = await import("../src/cofre.js");
const CHAVE = chaveDe(SEGREDO);

let servidor;
let endereco;
before(async () => {
  servidor = createServer(tratar);
  await new Promise((pronto) => servidor.listen(0, "127.0.0.1", pronto));
  endereco = `http://127.0.0.1:${servidor.address().port}`;
});
after(() => servidor.close());

const sessao = (dado, nome = "__Host-notebook") => `__Host-notebook=${lacrar(CHAVE, nome, dado)}`;
const valida = (sub = "ana") => ({ sub, nome: "Ana", idToken: `token-${sub}`, expiraEm: Date.now() + 60_000 });
const pedir = (caminho, { cookie, metodo = "GET", corpo, origem, tipo } = {}) =>
  fetch(endereco + caminho, {
    method: metodo,
    redirect: "manual",
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(origem ? { origin: origem } : {}),
      ...(tipo ? { "content-type": tipo } : {}),
    },
    body: corpo,
  });

test("sem sessão: navegação vai pro login, API e POST respondem 401", async () => {
  let r = await pedir("/caderno/1");
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), "/entrar?volta=%2Fcaderno%2F1");
  r = await pedir("/api/caderno/1");
  assert.equal(r.status, 401);
  r = await pedir("/caderno/novo", { metodo: "POST", corpo: "nome=x", origem: "https://notebook.test", tipo: "application/x-www-form-urlencoded" });
  assert.equal(r.status, 401);
  assert.equal((await pedir("/_mhdn/eu")).status, 401);
});

test("sessão lacrada válida abre o notebook, e cada um vê só o seu", async () => {
  const ana = sessao(valida("ana"));
  let r = await pedir("/caderno/novo", { cookie: ana, metodo: "POST", corpo: "nome=Caderno+da+Ana", origem: "https://notebook.test", tipo: "application/x-www-form-urlencoded" });
  assert.equal(r.status, 303);
  const [, id] = r.headers.get("location").match(/^\/caderno\/(\d+)\/editar$/);

  r = await pedir("/", { cookie: ana });
  assert.equal(r.status, 200);
  assert.match(await r.text(), /Caderno da Ana/);
  assert.deepEqual(await (await pedir("/_mhdn/eu", { cookie: ana })).json(), { nome: "Ana", sair: "/sair", metodo: "POST" });

  const bia = sessao(valida("bia"));
  assert.doesNotMatch(await (await pedir("/", { cookie: bia })).text(), /Caderno da Ana/);
  assert.equal((await pedir(`/caderno/${id}`, { cookie: bia })).status, 404);
  assert.equal((await pedir(`/api/caderno/${id}`, { cookie: bia })).status, 404);
});

test("página da sessão: API em JSON, só do dono, e o ponto de montagem do React", async () => {
  const ana = sessao(valida("ana"));
  const origem = "https://notebook.test";
  let r = await pedir("/caderno/novo", { cookie: ana, metodo: "POST", corpo: "nome=Caderno+S", origem, tipo: "application/x-www-form-urlencoded" });
  const [, cid] = r.headers.get("location").match(/^\/caderno\/(\d+)\/editar$/);
  const operar = async (op) => (await pedir(`/api/caderno/${cid}`, { cookie: ana, metodo: "POST", corpo: JSON.stringify(op), origem, tipo: "application/json" })).json();
  let arvore = (await operar({ op: "acrescentar", tipo: "d", nome: "D" })).caderno;
  arvore = (await operar({ op: "acrescentar", tipo: "s", pai: arvore.disciplinas[0].id, nome: "S", modelo: "submódulos" })).caderno;
  const sid = arvore.disciplinas[0].sessoes[0].id;

  const pagina = await (await pedir(`/sessao/${sid}`, { cookie: ana })).text();
  assert.match(pagina, new RegExp(`<div id="sessao-app" data-sessao="${sid}">`));

  r = await pedir(`/api/sessao/${sid}`, { cookie: ana });
  assert.equal(r.status, 200);
  const lida = await r.json();
  assert.equal(lida.sessao.materiais.length, 4);

  const bia = sessao(valida("bia"));
  assert.equal((await pedir(`/api/sessao/${sid}`, { cookie: bia })).status, 404);
  assert.equal((await pedir(`/api/sessao/${sid}`)).status, 401);

  const marcar = JSON.stringify({ op: "marcar", id: lida.sessao.materiais[0].id });
  assert.equal((await pedir(`/api/sessao/${sid}`, { cookie: ana, metodo: "POST", corpo: marcar, origem: "https://outro.site", tipo: "application/json" })).status, 403);
  assert.equal((await pedir(`/api/sessao/${sid}`, { cookie: ana, metodo: "POST", corpo: marcar, origem, tipo: "text/plain" })).status, 415);
  r = await pedir(`/api/sessao/${sid}`, { cookie: ana, metodo: "POST", corpo: marcar, origem, tipo: "application/json" });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).sessao.feitos, 1);
  assert.equal((await pedir(`/api/sessao/${sid}`, { cookie: bia, metodo: "POST", corpo: marcar, origem, tipo: "application/json" })).status, 404);
});

test("página do caderno: o ponto de montagem do React, com o aviso escapado", async () => {
  const ana = sessao(valida("ana"));
  const r = await pedir("/caderno/novo", { cookie: ana, metodo: "POST", corpo: "nome=Caderno+C", origem: "https://notebook.test", tipo: "application/x-www-form-urlencoded" });
  const [, cid] = r.headers.get("location").match(/^\/caderno\/(\d+)\/editar$/);
  let pagina = await (await pedir(`/caderno/${cid}`, { cookie: ana })).text();
  assert.match(pagina, new RegExp(`<div id="caderno-app" data-caderno="${cid}">`));
  pagina = await (await pedir(`/caderno/${cid}?importado=%3Cb%3E&marcados=2`, { cookie: ana })).text();
  assert.match(pagina, /data-aviso="Importado: &lt;b&gt; materiais novos, 2 marcados como concluídos\."/);
  assert.doesNotMatch(pagina, /<b>/);
});

test("página de início: lista e cria cadernos pela API, só do dono, com o erro em JSON", async () => {
  const origem = "https://notebook.test";
  const cara = sessao(valida("cara"));
  const criar = (nome, { cookie = cara, de = origem, tipo = "application/json", corpo } = {}) =>
    pedir("/api/cadernos", { cookie, metodo: "POST", corpo: corpo ?? JSON.stringify({ nome }), origem: de, tipo });

  assert.deepEqual(await (await pedir("/api/cadernos", { cookie: cara })).json(), { cadernos: [] });
  let r = await criar("Caderno da Cara");
  assert.equal(r.status, 201);
  const { id } = await r.json();
  assert.ok(Number.isSafeInteger(id));

  r = await criar("caderno da cara");
  assert.equal(r.status, 422);
  assert.match((await r.json()).erro, /Já existe/);
  assert.equal((await criar("   ")).status, 422);
  assert.equal((await criar(null, { corpo: JSON.stringify({ nome: 5 }) })).status, 400);
  assert.equal((await criar(null, { corpo: "[]" })).status, 400);
  assert.equal((await criar("Outro", { de: "https://outro.site" })).status, 403);
  assert.equal((await criar("Outro", { tipo: "text/plain" })).status, 415);
  assert.equal((await pedir("/api/cadernos")).status, 401);

  const lista = (await (await pedir("/api/cadernos", { cookie: cara })).json()).cadernos;
  assert.deepEqual(lista.map((c) => [c.id, c.nome, c.quantasDisciplinas, c.sessoesTotal, c.proximo]), [[id, "Caderno da Cara", 0, 0, null]]);
  assert.equal(JSON.stringify(lista).includes("cara\""), false, "o sub não sai na resposta");
  assert.deepEqual(await (await pedir("/api/cadernos", { cookie: sessao(valida("davi")) })).json(), { cadernos: [] });

  const pagina = await (await pedir("/", { cookie: cara })).text();
  assert.match(pagina, /<div id="inicio-app">/);
});

test("lacre vencido, adulterado, de outra chave ou de outro cookie não é sessão", async () => {
  const vencida = { ...valida(), expiraEm: Date.now() - 1 };
  const boa = lacrar(CHAVE, "__Host-notebook", valida());
  const adulterada = boa.slice(0, -2) + (boa.at(-2) === "A" ? "BB" : "AA");
  const outraChave = lacrar(randomBytes(32), "__Host-notebook", valida());
  for (const cookie of [
    sessao(vencida),
    `__Host-notebook=${adulterada}`,
    `__Host-notebook=${outraChave}`,
    sessao(valida(), "__Host-notebook-login"),
    sessao({ nome: "sem sub", idToken: "t", expiraEm: Date.now() + 60_000 }),
    "__Host-notebook=lixo",
  ]) {
    const r = await pedir("/", { cookie });
    assert.equal(r.status, 303, cookie.slice(0, 60));
  }
});

test("POST de outra origem é recusado mesmo com sessão", async () => {
  const r = await pedir("/caderno/novo", { cookie: sessao(valida()), metodo: "POST", corpo: "nome=x", origem: "https://outro.site", tipo: "application/x-www-form-urlencoded" });
  assert.equal(r.status, 403);
});

test("id grande demais na URL é 404, não 500", async () => {
  const cookie = sessao(valida());
  assert.equal((await pedir("/caderno/99999999999", { cookie })).status, 404);
  assert.equal((await pedir("/sessao/2147483648", { cookie })).status, 404);
});

test("callback sem o lacre do login recomeça o login", async () => {
  const r = await pedir("/callback?code=x&state=y");
  assert.equal(r.status, 303);
  assert.equal(r.headers.get("location"), "/entrar");
});

test("/saude/banco (#23): só com o CRON_SECRET, e aí consulta o banco", async () => {
  const bater = (authorization) => fetch(endereco + "/saude/banco", { headers: authorization ? { authorization } : {} });
  for (const errado of [null, "Bearer errado", "segredo-do-cron-de-teste", "Bearer segredo-do-cron-de-teste-e-mais", "Basic segredo-do-cron-de-teste"]) {
    const r = await bater(errado);
    assert.equal(r.status, 401, String(errado));
    assert.equal(r.headers.get("cache-control"), "no-store");
  }
  // Com o segredo, consulta as tabelas e deixa uma linha no log (#27).
  const linhas = [];
  const log = console.log;
  console.log = (...args) => linhas.push(args.join(" "));
  let r;
  try {
    r = await fetch(endereco + "/saude/banco?hora=06", { headers: { authorization: "Bearer segredo-do-cron-de-teste" } });
  } finally {
    console.log = log;
  }
  assert.equal(r.status, 200);
  assert.equal(await r.text(), "ok\n");
  assert.deepEqual(linhas, ["ping do banco ok"]);
  // Uma sessão de navegador não substitui o segredo.
  assert.equal((await fetch(endereco + "/saude/banco", { headers: { cookie: sessao(valida("ana")) } })).status, 401);
});

test("seções recolhíveis (#25): caderno, edição e importar, sem JavaScript", async () => {
  const origem = "https://notebook.test";
  const gil = sessao(valida("gil-recolhe"));
  const form = new FormData();
  form.set("texto", "# Caderno R\n## Aberta\n### S1\n- [ ] a\n## Feita\n### S2\n- [x] b\n");
  const envio = new Request("http://x/", { method: "POST", body: form });
  const r = await pedir("/importar", { cookie: gil, metodo: "POST", corpo: Buffer.from(await envio.arrayBuffer()), origem, tipo: envio.headers.get("content-type") });
  const [, id] = r.headers.get("location").match(/^\/caderno\/(\d+)/);

  const caderno = await (await pedir(`/caderno/${id}`, { cookie: gil })).text();
  const disciplinas = [...caderno.matchAll(/<details class="recolhe" data-recolhe="caderno:d-\d+"( open)?>\s*<summary><span class="linha-titulo"><h2>([^<]+)<\/h2>/g)];
  assert.deepEqual(disciplinas.map((m) => [m[2], Boolean(m[1])]), [["Aberta", true], ["Feita", false]], "concluída chega recolhida");
  assert.match(caderno, /<details class="recolhe" data-recolhe="caderno:acoes" open>\s*<summary><h2>Caderno<\/h2><\/summary>/);
  // O "Excluir este caderno" continua dentro, no seu próprio <details>.
  assert.match(caderno, /<summary>Excluir este caderno<\/summary>/);

  const editar = await (await pedir(`/caderno/${id}/editar`, { cookie: gil })).text();
  assert.equal((editar.match(/<details class="recolhe sub" data-recolhe="editor:d-\d+" open><summary>1 sessão<\/summary>/g) ?? []).length, 2);
  assert.equal((editar.match(/<details class="recolhe sub" data-recolhe="editor:s-\d+" open><summary>1 material<\/summary>/g) ?? []).length, 2);

  const importar = await (await pedir("/importar", { cookie: gil })).text();
  assert.match(importar, /<details class="recolhe" data-recolhe="importar:formato" open>\s*<summary><h2>O formato<\/h2><\/summary>/);
});

test("vercel.json (#27): quatro pings por dia no /saude/banco, em horas diferentes", async () => {
  const { readFileSync } = await import("node:fs");
  const { crons } = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.equal(crons.length, 4);
  for (const c of crons) {
    assert.match(c.path, /^\/saude\/banco\?hora=\d{2}$/);
    // Hobby: no máximo uma vez por dia cada um.
    assert.match(c.schedule, /^0 \d{1,2} \* \* \*$/);
  }
  assert.equal(new Set(crons.map((c) => c.schedule)).size, 4);
  assert.equal(new Set(crons.map((c) => c.path)).size, 4);
});
