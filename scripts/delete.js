const { execSync } = require('child_process');
const { read: readCfg, get: getProject, remove: removeProject } = require('./config.js');
const rl = require('readline');
const ask = q => new Promise(r => (rl.createInterface({input:process.stdin,output:process.stdout})).question(q, a => { r(a.trim()); }));

async function main() {
  const cfg = readCfg();
  if (!cfg) { console.log('Config not found. Run config.js init'); return; }
  const name = process.argv[2];
  if (!name) { console.log('Usage: delete.js <name>'); return; }
  const p = getProject(name);
  if (!p) { console.log('Not found:', name); return; }

  console.log(`Delete ${name} (${p.baseUrl})?`);
  if ((await ask('Type yes: ')) !== 'yes' || (await ask(`Type "${name}" to confirm: `)) !== name) { console.log('Cancelled'); return; }

  const TOKEN = cfg.token, AID = cfg.accountId;
  const del = (url, label) => { try { const r = JSON.parse(execSync(`curl -k -s -X DELETE "${url}" -H "Authorization: Bearer ${TOKEN}"`,{timeout:15000}).toString()); console.log(`  ${label}: ${r.success?'OK':'FAIL'}`); } catch(e) { console.log(`  ${label}: ${e.message}`); } };

  if (p.kvNamespaceId) del(`https://api.cloudflare.com/client/v4/accounts/${AID}/storage/kv/namespaces/${p.kvNamespaceId}`, 'KV');
  del(`https://api.cloudflare.com/client/v4/accounts/${AID}/pages/projects/${name}`, 'Pages');
  removeProject(name);
  console.log(`\n✅ ${name} deleted`);
}

if (require.main === module) main().catch(console.error);
