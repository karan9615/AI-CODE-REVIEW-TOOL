/**
 * What never leaves for an AI provider: files that exist to hold secrets, and
 * secret values that ended up in other files.
 */
const PRIVATE_FILES = [
  /^\.env(rc)?([._-].*)?$/, // .env, .env.local, .envrc. Examples too: they often hold real values
  /\.env$/, // prod.env
  /\.(pem|key|p8|p12|pfx|jks|keystore|ppk|kdbx|asc|gpg)$/,
  /^id_(rsa|dsa|ecdsa|ed25519)/,
  /^\.(npmrc|yarnrc\.yml|netrc|pypirc|pgpass|htpasswd|git-credentials|dockercfg)$/,
  /^(credentials|secrets?)([._-].*)?\.(json|ya?ml|toml|ini|txt|properties|xml|env)$/,
  /^credentials$/,
  /^(service[-_]?account|client[-_]secret|google-services).*\.json$/,
  /\.(tfvars|tfstate)(\.json|\.backup)?$/,
  /^kubeconfig/,
];
const PRIVATE_FOLDERS = new Set([".ssh", ".aws", ".gnupg", ".kube"]);

export function isPrivateFile(path) {
  const parts = String(path || "").toLowerCase().split("/");
  const name = parts.pop();
  return parts.some((folder) => PRIVATE_FOLDERS.has(folder)) || PRIVATE_FILES.some((pattern) => pattern.test(name));
}

/** Split an MR's diffs into what the AI may see and the paths it may not. */
export function withoutPrivateFiles(diffs) {
  const isPrivate = (diff) => isPrivateFile(diff.new_path) || isPrivateFile(diff.old_path);
  return { diffs: diffs.filter((diff) => !isPrivate(diff)), withheld: diffs.filter(isPrivate).map((d) => d.new_path) };
}

export const REMOVED = "[secret removed]";

const SECRET_NAME =
  "(?:password|passwd|pwd|passphrase|secret|token|api[_-]?key|access[_-]?key|private[_-]?key|auth[_-]?key|credentials?)";

const SECRETS = [
  // A key can be cut off, because the AI only gets part of a file
  /-----BEGIN [A-Z ]*PRIVATE KEY-----(?:[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----|(?:\\n|\s|[A-Za-z0-9+/=:,-])*)/g,
  /(?<=^(?:[NO]\d+ )?[+\- ]?[ \t]*)[A-Za-z0-9+/]{60,76}={0,2}$/gm, // Lines from the middle of a key
  /\bglpat-[\w-]{16,}/g, // GitLab
  /\b(?:gh[pousr]_\w{30,}|github_pat_\w{30,})/g,
  /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g, // AWS
  /\bAIza[\w-]{30,}/g, // Google
  /\bsk[-_](?:[\w-]{20,})/g, // OpenAI, Anthropic, Stripe
  /\bxox[abeoprs]-[\w-]{10,}/g, // Slack
  /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/g, // JWT
];

// The password in postgres://user:password@host
const URL_PASSWORD = /(\b[a-z][a-z0-9+.-]{0,30}:\/\/[^\s:/@"'`]*:)([^\s/@"'`$<{]{3,})(?=@)/gi;
// password = "value". The quotes may be escaped, because some prompts contain JSON
const QUOTED = new RegExp(`(${SECRET_NAME}[\\w-]{0,40}\\\\?["'\`]?\\s*[:=]\\s*\\\\?["'\`])([^\\s"'\`\\\\$<{]{8,})(?=\\\\?["'\`])`, "gi");
// PASSWORD=value and password: value. Needs a digit, and is not a call or a property such as config.token1
const UNQUOTED = new RegExp(
  `(${SECRET_NAME}[\\w-]{0,40}[ \\t]*[:=][ \\t]*)(?![\\d_.]+\\b)(?![a-z_$][\\w$]*[.([])(?=[^\\s"'\`\\\\]*\\d)([^\\s"'\`\\\\(){}<>,;$[\\]]{8,})`,
  "gi",
);

/** Replace secret values. This finds common shapes, not every possible secret. */
export function redactSecrets(text) {
  let result = String(text ?? "");
  for (const pattern of SECRETS) result = result.replace(pattern, REMOVED);
  for (const pattern of [URL_PASSWORD, QUOTED, UNQUOTED]) result = result.replace(pattern, `$1${REMOVED}`);
  return result;
}
