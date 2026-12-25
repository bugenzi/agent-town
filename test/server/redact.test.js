import test from 'node:test';
import assert from 'node:assert/strict';
import { redact } from '../../server/redact.js';

const gone = (input, secret) => {
  const out = redact(input);
  assert.ok(!out.includes(secret), `${input} -> ${out}`);
  assert.ok(out.includes('[redacted]'));
};
const x = n => 'Ab1'.repeat(40).slice(0, n);

test('redacts GitHub tokens', () => {
  for (const p of ['ghp_', 'gho_', 'ghs_', 'github_pat_']) gone(`use ${p}${x(36)} now`, x(36));
});
test('redacts OpenAI and Anthropic keys', () => {
  gone(`sk-ant-api03-${x(40)}`, x(40));
  gone(`key sk-proj-${x(40)}`, x(40));
});
test('redacts AWS, Slack and JWT', () => {
  gone(`id AKIA${'ABCD1234'.repeat(2)}`, 'ABCD1234ABCD');
  gone(`xoxb-12345-${x(20)}`, x(20));
  gone(`eyJ${x(20)}.eyJ${x(20)}.${x(20)}`, x(20));
});
test('redacts private key blocks, also when cut off', () => {
  gone('-----BEGIN RSA PRIVATE KEY-----\nMIIEsecretbody\n-----END RSA PRIVATE KEY-----', 'secretbody');
  gone('-----BEGIN PRIVATE KEY-----\nMIIEsecretbody', 'secretbody');
});
test('redacts bearer headers and assignments', () => {
  gone(`Authorization: Bearer ${x(30)}`, x(30));
  for (const k of ['password', 'PASSWORD', 'client_secret', 'token', 'api_key', 'apiKey', 'DB_PASSWORD']) {
    gone(`${k}=hunter2hunter2`, 'hunter2');
    gone(`"${k}": "hunter2hunter2"`, 'hunter2');
  }
});
test('redacts URL credentials and signatures', () => {
  gone('postgres://admin:s3cretpw@db.invalid:5432/x', 's3cretpw');
  gone('see /f?X-Amz-Signature=deadbeef1234&a=1', 'deadbeef1234');
  gone('see /f?a=1&sig=deadbeef1234', 'deadbeef1234');
  gone('see /f?Signature=deadbeef1234', 'deadbeef1234');
});
test('redacts email addresses', () => gone('write to jane.doe+x@example.org today', 'jane.doe'));
test('redacts passwords given on the command line', () => {
  for (const line of [
    'curl -u user:hunter2x https://a.test', 'curl --user "user:my hunter2x" https://a.test', 'curl -uuser:hunter2x a.test',
    'tool --password hunter2x --force', "tool --password 'my hunter2x'", 'tool --api-key hunter2x', 'tool --db-token=hunter2x',
    'sshpass -p hunter2x ssh host', 'mysql -h db -phunter2x shop', 'docker login -u me -p hunter2x registry.test', 'redis-cli -h db -a hunter2x ping',
  ]) gone(line, 'hunter2x');
});
test('redacts sign-in headers and cookies', () => {
  gone('Authorization: Basic dXNlcjpodW50ZXIy', 'dXNlcjpodW50ZXIy');
  gone('"authorization": "Token hunter2hunter2"', 'hunter2');
  gone('-H "Authorization: hunter2hunter2"', 'hunter2');
  gone('Cookie: theme=dark; sid=hunter2hunter2', 'hunter2');
  gone('"set-cookie": "sid=hunter2hunter2; Path=/"', 'hunter2');
});
test('redacts by the name of a setting, whatever stands before or after it', () => {
  for (const k of [
    'secretKey', 'SECRET_KEY', 'SECRET_KEY_BASE', 'secretAccessKey', 'ENCRYPTION_KEY', 'PRIVATE_KEY', 'signingKey', 'DB_PASS', 'dbPass',
    'passphrase', 'AccountKey', 'TOKEN_PROD', 'API_KEY_PROD', 'npm_config__auth',
  ]) {
    gone(`${k}=hunter2hunter2`, 'hunter2');
    gone(`${k}: "hunter2hunter2"`, 'hunter2');
    gone(`{\\"${k}\\":\\"hunter2hunter2\\"}`, 'hunter2');
  }
  gone('<password>hunter2hunter2</password>', 'hunter2');
  gone('<db:clientSecret type="x">hunter2hunter2</db:clientSecret>', 'hunter2');
  gone('config.token := hunter2hunter2', 'hunter2');
  gone(":password => 'hunter2hunter2'", 'hunter2');
});
test('redacts the whole password, whatever characters it has', () => {
  for (const value of [
    '123-hunter2hunter2', '"ab&hunter2hunter2"', 'ab&hunter2hunter2', '"a(b,hunter2hunter2"', "'x;hunter2hunter2'", '"correct horse hunter2"',
    '"ab\\"hunter2hunter2"', 'ab\\&hunter2hunter2', '"a b hunter2',
  ]) gone(`password=${value}`, 'hunter2');
  gone('postgres://admin:p@sshunter2@db.invalid:5432/x', 'hunter2');
});
test('redacts the token formats of common services', () => {
  for (const [start, n] of [
    ['sk_live_', 24], ['rk_test_', 24], ['whsec_', 32], ['AIza', 35], ['ya29.', 40], ['glpat-', 20], ['npm_', 36], ['hf_', 34], ['lin_api_', 40],
    ['xapp-1-', 30], ['sntrys_', 40], ['figd_', 40], ['dckr_pat_', 27], ['pypi-', 60], ['SG.', 22], ['https://hooks.slack.com/services/T0/B0/', 24],
    ['https://discord.com/api/webhooks/123/', 40], ['12345678:', 35],
  ]) gone(`use ${start}${start === 'SG.' ? `${x(22)}.` : ''}${x(n)} now`, x(n));
  gone(`-----BEGIN PGP PRIVATE KEY BLOCK-----\n${x(40)}\n-----END PGP PRIVATE KEY BLOCK-----`, x(40));
  gone(`eyJ${x(20)}..${x(16)}.${x(30)}.${x(22)}`, x(16));
  gone(`cookie_eyJ${x(20)}.eyJ${x(20)}.${x(20)}`, x(20));
});
test('leaves ordinary text alone', () => {
  for (const s of [
    'Edit layout.js, then run npm test. Token count: 12 in the parser. @types/node',
    'mkdir -p src/app && docker run -p 4321:4321 -u 1000:1000 shop', 'docker run --user 1000:1000 shop', 'cp -p a.txt b.txt',
    'pass 359, fail 0, tests pass: 359', 'tokensOut: 21130, max_tokens=4096, token_count: 21130', 'primary_key=order_id, foreign_key: user_id',
    'docker login --password-stdin registry.test', 'npm_config_cache is set', 'Basic authentication is off', 'a cookie: small and sweet',
    'VITE_AUTH_DOMAIN=app.example.test', 'arn:aws:secretsmanager:eu-west-1:1:x', 'sentry-token-check: passed', '--pass-soft: #ffee00',
    'bypass: some reason', 'the <token> tag', 'server/store.test.js at 10:30:15', 'const key = item.key;', 'release v1.2.3.4 of some-long-name.min.js',
  ]) assert.equal(redact(s), s);
});
test('redacting twice changes nothing', () => {
  for (const s of ['password=hunter2hunter2 x', '{"token":"hunter2hunter2"}', 'Authorization: Bearer hunter2hunter2', 'Cookie: sid=hunter2hunter2', 'curl -u a:hunter2x b', '--password "a hunter2x"']) {
    assert.equal(redact(redact(s)), redact(s));
  }
});
test('non strings become empty', () => assert.equal(redact(undefined), ''));
test('long input without secrets stays fast', () => {
  const t = Date.now();
  redact('a'.repeat(200000) + ' ' + 'b.'.repeat(100000));
  assert.ok(Date.now() - t < 500);
  for (const piece of ['eyJabcdefg-', 'password=', 'password="', '<password>', '--token ', 'mysql -p', 'login ', 'curl -u ', 'Cookie: a', 'authorization: ', '"', '-----BEGIN PRIVATE KEY-----', 'a_', 'a.']) {
    const from = Date.now();
    redact(piece.repeat(Math.ceil(256000 / piece.length)));
    assert.ok(Date.now() - from < 700, `${piece} took ${Date.now() - from} ms`);
  }
});
