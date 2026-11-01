import { test } from "node:test";
import assert from "node:assert/strict";
import { isLocalDatabaseUrl, localDatabaseProblem } from "./local-guard";

test("only loopback hosts count as local", () => {
  assert.equal(isLocalDatabaseUrl("postgresql://u@localhost:54329/d"), true);
  assert.equal(isLocalDatabaseUrl("postgresql://u:p@127.0.0.1/d"), true);
  assert.equal(isLocalDatabaseUrl("postgresql://u:p@[::1]:5432/d"), true);
  assert.equal(isLocalDatabaseUrl("postgresql://u:p@aws-0-ap-south-1.pooler.supabase.com:5432/postgres"), false);
  assert.equal(isLocalDatabaseUrl("postgresql://localhost:p@db.example.com/d"), false);
  assert.equal(isLocalDatabaseUrl("not a url"), false);
});

test("a remote database or a live email key is refused", () => {
  const local = "postgresql://u@localhost/d";
  assert.equal(localDatabaseProblem({ DATABASE_URL: local }), null);
  assert.match(localDatabaseProblem({}) ?? "", /not set/);
  assert.match(localDatabaseProblem({ DATABASE_URL: "postgresql://u@db.example.com/d" }) ?? "", /not local/);
  assert.match(localDatabaseProblem({ DATABASE_URL: local, RESEND_API_KEY: "re_x" }) ?? "", /RESEND/);
});

test("the override has to be exact", () => {
  const remote = "postgresql://u@db.example.com/d";
  assert.equal(localDatabaseProblem({ DATABASE_URL: remote, ALLOW_NON_LOCAL_DB: "yes" }), null);
  assert.notEqual(localDatabaseProblem({ DATABASE_URL: remote, ALLOW_NON_LOCAL_DB: "1" }), null);
});
