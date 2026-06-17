const { execSync } = require('child_process');
const { read: readCfg } = require('./config.js');

function get(url, token) {
  try { return JSON.parse(execSync(`curl -k -s "${url}" -H "Authorization: Bearer ${token}"`,{timeout:15000}).toString()); } catch { return null; }
}

async function main() {
  const cfg = readCfg();
  if (!cfg) { console.log('Run config.js init first'); return; }
  const T = cfg.token, A = cfg.accountId;
  const local = (cfg.projects||[]).map(p => p.name);
  const localKv = (cfg.projects||[]).filter(p => p.kvNamespaceId).map(p => p.kvNamespaceId);

  console.log('\n=== Pages Projects ===');
  const pp = get(`https://api.cloudflare.com/client/v4/accounts/${A}/pages/projects`, T);
  if (pp?.result) pp.result.forEach(p => console.log(`  ${local.includes(p.name)?'📋':'  '} ${p.name} (https://${p.subdomain})`));
  else console.log('  (API error)');

  console.log('\n=== KV Namespaces ===');
  const kv = get(`https://api.cloudflare.com/client/v4/accounts/${A}/storage/kv/namespaces`, T);
  if (kv?.result) kv.result.forEach(n => console.log(`  ${localKv.includes(n.id)?'📋':'  '} ${n.title} (${n.id})`));
  else console.log('  (API error)');
  console.log('\n  📋 = in local config\n');
}

if (require.main === module) main().catch(console.error);
