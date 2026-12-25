const R = '[redacted]';
const raw = String.raw;

// Every quantifier is bounded or anchored on a literal: transcripts hold megabyte strings.
const END = raw`(?:[\s"'\\,;&)}{.:]|$)`;
const ESCAPED = raw`\\{1,3}"(?!\[redacted\])(?:(?!\\{1,3}")[^\r\n]){1,8000}`;
const DOUBLE = raw`"(?!\[redacted\])(?:\\.|[^"\\\r\n]){1,8000}`;
const SINGLE = raw`'(?!\[redacted\])(?:\\.|[^'\\\r\n]){1,8000}`;
// A bare value runs to the next space. A backslash may escape a character of it, or start a line break written as text.
const BARE = raw`(?!\[redacted\]|\d{1,3}${END})(?:\\(?![nrtu"'\s])\S|[^\s"'\\]){4,8000}`;
const VALUE = `(${ESCAPED}|${DOUBLE}|${SINGLE}|${BARE})`;

const KEY = '(?:api|access|encryption|private|signing|account|master|auth|session|service|license|client|shared|storage|ssh|deploy|webhook|app)[_-]?key';
const NAME = raw`(?:pass(?:word|wd|phrase|code)|pwd|secret(?!smanager)\w{0,30}|token|${KEY}|(?<=[a-z0-9])[_-]pass)`;
const IS = raw`(?:\\{0,3}["'])?\]?\s{0,4}(?::\s{0,4}(?:str|string|SecretStr)\s{0,4}=|:=|=>|[:=]{1,3})\s{0,4}`;
const SCHEME = raw`(?:basic|bearer|token|digest|apikey|negotiate)\s{1,4}`;
const SAME_COMMAND = raw`[^\n|;&]{0,200}?\s`;

const hide = (match, before, value) => `${before}${/^\\*["']/.exec(value)?.[0] ?? ''}${R}`;

// A run with dots is only a signed token from the part that starts one. Searching from every "eyJ" would take quadratic time.
const hideJwt = run => {
  const parts = run.split('.');
  const i = parts.findIndex((part, n) => n + 2 < parts.length && part.includes('eyJ'));
  if (i < 0) return run;
  return [...parts.slice(0, i), parts[i].slice(0, parts[i].indexOf('eyJ')) + R].join('.');
};

const FORMATS = [
  'gh[pousr]_[A-Za-z0-9]{16,}', raw`github_pat_\w{20,}`, raw`sk-[\w-]{20,}`, '[sr]k_(?:live|test)_[A-Za-z0-9]{10,}', 'whsec_[A-Za-z0-9+/=]{16,}',
  raw`(?:AKIA|ASIA)[A-Z0-9]{16}\b`, raw`AIza[\w-]{30,}`, raw`ya29\.[\w-]{16,}`, '(?:xox[abeoprs]|xapp)-[A-Za-z0-9-]{10,}',
  raw`gl(?:pat|dt|rt|rtr|cbt|ptt|ft|soat|agent|oas)-[\w-]{20,}`, 'npm_[A-Za-z0-9]{30,}', 'hf_[A-Za-z0-9]{20,}', 'lin_(?:api|oauth)_[A-Za-z0-9]{16,}',
  raw`sntry[su]_[\w+/=-]{20,}`, raw`figd_[\w-]{20,}`, raw`dckr_pat_[\w-]{20,}`, raw`pypi-[\w-]{40,}`, raw`SG\.[\w-]{16,}\.[\w-]{16,}`,
  raw`\d{8,10}:[\w-]{35}(?![\w-])`,
];

// Key blocks come first, because a named value ends at its line. Formats come after names, so that no rest of a value is left.
const RULES = [
  [/-----BEGIN [A-Z0-9 ]{0,40}PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [A-Z0-9 ]{0,40}PRIVATE KEY(?: BLOCK)?-----|$)/g, R],
  [new RegExp(raw`(\bauthorization(?:\\{0,3}["'])?\s{0,4}[:=]\s{0,4}(?:\\{0,3}["'])?(?:${SCHEME})?)(?!\[redacted\]|${SCHEME})[^\s"'\\,]{4,8000}`, 'gi'), `$1${R}`],
  [/((?:--cookie\s{1,4}|\b(?:set-)?cookie(?:\\{0,3}["'])?\s{0,4}[:=]\s{0,4})(?:\\{0,3}["'])?)(?!\[redacted\])(?=[^\s=;"'\\]{1,100}=)[^"'\r\n\\]{3,8000}/gi, `$1${R}`],
  [new RegExp(raw`((?:sshpass${SAME_COMMAND}-p\s{0,4}|(?:mysql|mariadb)${SAME_COMMAND}-p|\blogin${SAME_COMMAND}-p\s{1,4}|redis-cli${SAME_COMMAND}-a\s{1,4}|\bcurl${SAME_COMMAND}-b\s{1,4}))${VALUE}`, 'g'), hide],
  [/((?:^|\s)(?:-u|--(?:proxy-)?user)[\s=]{0,4}[^\s:"'\\]{0,100}:)(?!\[redacted\]|\/\/|\d{1,6}(?:\s|$))[^\s"'\\]{1,500}/g, `$1${R}`],
  [/((?:^|\s)(?:-u|--(?:proxy-)?user)[\s=]{0,4}(\\{0,3}["'])[^\s:"'\\]{0,100}:)(?!\[redacted\]|\/\/)(?:(?!\2)[^\r\n]){1,500}/g, `$1${R}`],
  [new RegExp(raw`(--[a-z0-9-]{0,40}(?:pass(?:word|wd|phrase)?|pwd|secret|token|${KEY})\s{1,4})(?!-)${VALUE}`, 'gi'), hide],
  [new RegExp(`((?:${NAME}|_auth)${IS})${VALUE}`, 'gi'), hide],
  // With more words after it the name can also be a setting about a secret, and then a number is a size and not a value.
  [new RegExp(raw`(${NAME}_\w{0,30}${IS})(?!\d+${END})${VALUE}`, 'gi'), hide],
  [new RegExp(raw`([a-z0-9]Pass${IS})${VALUE}`, 'g'), hide],
  [/(<[\w:.-]{0,40}(?:password|passwd|passphrase|secret|token|api[_-]?key)[\w.-]{0,20}(?:\s[^<>]{0,200})?>)(?!\[redacted\])[^<]{1,2000}(?=<\/)/gi, `$1${R}`],
  [/([?&\s](?:X-Amz-Signature|X-Amz-Credential|X-Amz-Security-Token|X-Goog-Signature|Signature|sig)=)[^&\s"'<>)]{1,8000}/gi, `$1${R}`],
  [/\b(Bearer\s{1,4})[A-Za-z0-9._~+/=-]{8,}/gi, `$1${R}`],
  [/(?<![\w-])[\w-]{8,}(?:\.[\w-]*){2,8}/g, hideJwt],
  [new RegExp(`(?<![A-Za-z0-9])(?:${FORMATS.join('|')})`, 'g'), R],
  [/(hooks\.slack\.com\/(?:services|workflows|triggers)\/|discord(?:app)?\.com\/api\/webhooks\/)[^\s"'<>)\\]{1,500}/gi, `$1${R}`],
  [/\b([a-z][a-z0-9+.-]{1,20}:\/\/)(?:[^/\s:@"']{0,100}:[^/\s"']{1,200}|[^/\s:@"']{20,200})@/gi, `$1${R}@`],
  [/(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){0,6}\.[A-Za-z]{2,24}/g, R],
];

export function redact(text) {
  if (typeof text !== 'string') return '';
  let out = text;
  for (const [re, to] of RULES) out = out.replace(re, to);
  return out;
}
