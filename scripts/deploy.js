const { execSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { read: readCfg, add: addProject } = require('./config.js');
const rl = require('readline');
const ask = q => new Promise(r => (rl.createInterface({input:process.stdin,output:process.stdout})).question(q, a => { r(a.trim()); }));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-')), SRC = path.join(TMP, 'src');
const run = (c, o) => execSync(c, { stdio: 'pipe', timeout: 120000, ...o }).toString().trim();
const g = p => path.join(SRC, p);

exports.deploy = async () => {
  const cfg = readCfg();
  if (!cfg || !cfg.token) { console.log('Run config.js init first'); return; }
  const TOKEN = cfg.token, AID = cfg.accountId;

  const name = await ask('Project name (e.g. svc-lax): ');
  if (!name || !/^[a-z0-9-]+$/.test(name)) { console.log('Invalid name'); return; }
  const region = (await ask('Region (e.g. lax, sg): ')) || 'us';
  const ip = (await ask('Proxy IP: ')) || '104.17.129.81';
  const uuid = crypto.randomUUID(), tr = crypto.randomBytes(8).toString('hex');
  const url = `https://${name}.pages.dev`;

  console.log(`\nDeploying ${name} (${region})...\n`);

  // Clone & transform
  execSync(`git clone https://github.com/bia-pain-bache/BPB-Worker-Panel.git "${SRC}"`, { stdio: 'pipe' });
  process.chdir(SRC);
  fs.rmSync(g('.git'),{recursive:true,force:true});
  ['README.md','README_fa.md','RELEASE.md'].forEach(f => { try { fs.unlinkSync(g(f)); } catch {} });
  try { fs.rmSync(g('docs'),{recursive:true,force:true}); } catch {}
  try { fs.rmSync(g('.github'),{recursive:true,force:true}); } catch {}

  let pkg = JSON.parse(fs.readFileSync(g('package.json'),'utf8'));
  pkg.name = name; delete pkg.homepage; delete pkg.dependencies['javascript-obfuscator'];
  fs.writeFileSync(g('package.json'), JSON.stringify(pkg));
  let bjs = fs.readFileSync(g('scripts/build.js'),'utf8');
  bjs = bjs.replace(/import obfs[^;]*;?\n?/,'').replace(/from ['"]javascript-obfuscator['"];?\n?/,'');
  bjs = bjs.replace(/const env = .*?;/, "const env = 'mangle';");
  bjs = bjs.replace(/const obfuscationResult[\s\S]*?getObfuscatedCode\(\);/,'');
  fs.writeFileSync(g('scripts/build.js'), bjs);

  // Apply replacements
  const reps = [
    ["case 'panel':","case 'admin':"],["case 'sub':","case 'api':"],["case 'login':","case 'auth':"],
    ["case 'logout':","case 'exit':"],["case 'secrets':","case 'keys':"],["case 'proxy-ip':","case 'relay':"],
    ["case 'dns-query':","case 'resolve':"],["'/panel/'","'/admin/'"],["'/panel'","'/admin'"],
    ["'/login/'","'/auth/'"],["'/login'","'/auth'"],["'/proxy-ip/'","'/relay/'"],["'/proxy-ip'","'/relay'"],
    ["'/secrets'","'/keys'"],["`/sub/","`/api/"],["`/dns-query/","`/resolve/"],
    ["__PANEL_HTML_CONTENT__","__ADMIN_HTML_CONTENT__"],["__LOGIN_HTML_CONTENT__","__AUTH_HTML_CONTENT__"],
    ["__SECRETS_HTML_CONTENT__","__KEYS_HTML_CONTENT__"],["__PROXY_IP_HTML_CONTENT__","__RELAY_HTML_CONTENT__"],
    ["atob('QlBC')","atob('U3RhdHVzaHVi')"],
    ["atob('aHR0cHM6Ly9iaWEtcGFpbi1iYWNoZS5naXRodWIuaW8vQlBCLVdvcmtlci1QYW5lbC8=')","atob('aHR0cHM6Ly9naXRodWIuY29t')"],
    ["atob('YnBiLnlvdXNlZi5pc2VnYXJvLmNvbQ==')",`atob('${Buffer.from(ip).toString('base64')}')`],
  ];
  function repDir(d) { fs.readdirSync(d,{withFileTypes:true}).forEach(e => { const p = path.join(d,e.name); if (e.isDirectory()) repDir(p); else if (/\.(ts|js|html|css)$/.test(e.name)) { let c = fs.readFileSync(p,'utf8'), changed = false; reps.forEach(([f,t]) => { if (c.includes(f)) { c = c.split(f).join(t); changed = true; } }); if (changed) fs.writeFileSync(p,c); } }); }
  repDir(g('src'));

  // Rename assets
  const assets = g('src/assets');
  const dm = {panel:'admin',login:'auth',secrets:'keys','proxy-ip':'relay'};
  Object.entries(dm).forEach(([o,n]) => { const op = path.join(assets,o), np = path.join(assets,n); if (fs.existsSync(op)) { if (!fs.existsSync(np)) fs.mkdirSync(np,{recursive:true}); fs.readdirSync(op).forEach(f => fs.renameSync(path.join(op,f),path.join(np,f))); fs.rmSync(op,{recursive:true,force:true}); } });

  // Fix init.ts
  let init = fs.readFileSync(g('src/common/init.ts'),'utf8');
  init = init.replace(/'\/secrets'/g,"'/keys'").replace(/\/secrets"/g,'/keys"');
  fs.writeFileSync(g('src/common/init.ts'), init);

  // Fix build.js key names
  bjs = fs.readFileSync(g('scripts/build.js'),'utf8');
  bjs = bjs.replace("htmls['panel']","htmls['admin']").replace("htmls['login']","htmls['auth']").replace("htmls['secrets']","htmls['keys']").replace("htmls['proxy-ip']","htmls['relay']");
  fs.writeFileSync(g('scripts/build.js'), bjs);

  // Replace BPB in HTML
  const eh = g('src/assets/error/index.html');
  if (fs.existsSync(eh)) fs.writeFileSync(eh, fs.readFileSync(eh,'utf8').replace(/BPB Panel/g,'StatusHub').replace(/BPB Logo/g,'SH'));
  ['admin','auth','keys','relay'].forEach(d => { const hp = g(`src/assets/${d}/index.html`); if (fs.existsSync(hp)) fs.writeFileSync(hp, fs.readFileSync(hp,'utf8').replace(/BPB Panel/g,'Status Dashboard').replace(/BPB/g,'Status')); });

  // Build
  execSync('npm install', {cwd:SRC, stdio:'pipe'});
  execSync('node scripts/build.js', {cwd:SRC, stdio:'pipe'});
  fs.cpSync(g('dist/worker.js'), g('dist/_worker.js'));

  // Create KV
  const kvOut = execSync(`npx wrangler kv namespace create ${name}-kv`, {cwd:SRC, env:{...process.env,CLOUDFLARE_API_TOKEN:TOKEN}, stdio:'pipe'}).toString();
  let kvId = (kvOut.match(/"id":\s*"([^"]+)"/)||[])[1];
  if (!kvId) { const api = JSON.parse(execSync(`curl -k -s -X POST "https://api.cloudflare.com/client/v4/accounts/${AID}/storage/kv/namespaces" -H "Authorization: Bearer ${TOKEN}" -H "Content-Type: application/json" -d '{"title":"${name}-kv"}'`,{stdio:'pipe'}).toString()); kvId = api?.result?.id; }
  if (!kvId) { console.log('KV creation failed'); return; }

  // Deploy
  execSync(`npx wrangler pages project create ${name} --production-branch main`, {cwd:SRC, env:{...process.env,CLOUDFLARE_API_TOKEN:TOKEN}, stdio:'pipe'});
  execSync(`npx wrangler pages deploy "${g('dist')}" --project-name=${name}`, {cwd:SRC, env:{...process.env,CLOUDFLARE_API_TOKEN:TOKEN}, stdio:'pipe'});

  // Set env + KV binding
  execSync(`curl -k -s -X PATCH "https://api.cloudflare.com/client/v4/accounts/${AID}/pages/projects/${name}" -H "Authorization: Bearer ${TOKEN}" -H "Content-Type: application/json" -d '${JSON.stringify({deployment_configs:{production:{env_vars:{UUID:{type:'plain_text',value:uuid},TR_PASS:{type:'plain_text',value:tr},PROXYIP:{type:'plain_text',value:ip}}},kv_namespaces:{kv:{namespace_id:kvId}}}})}'`, {stdio:'pipe'});

  // Save
  addProject({name,baseUrl:url,uuid,trPass:tr,proxyIp:ip,region,kvNamespaceId:kvId});
  try { fs.rmSync(TMP,{recursive:true,force:true}); } catch {}

  console.log(`\n✅ ${name} deployed\n  Admin: ${url}/admin\n  Login: ${url}/auth\n  Keys: ${url}/keys\n  Clash: ${url}/api/normal/${uuid}?app=clash\n  Sing-box: ${url}/api/normal/${uuid}?app=sing-box\n  Xray: ${url}/api/normal/${uuid}?app=xray\n  Raw: ${url}/api/raw/${uuid}?app=sing-box\n  UUID: ${uuid}\n  TR: ${tr}\n  IP: ${ip}\n`);
};

if (require.main === module) exports.deploy().catch(e => { console.error(e.message); process.exit(1); });
