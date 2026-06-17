const { execSync } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const cfg = require('./config.js');

const name = process.argv[2] || 'svc-hkg-app';
const region = process.argv[3] || 'hk';
const ip = process.argv[4] || '104.25.244.19';
const TOKEN = cfg.read().token;
const AID = cfg.read().accountId;
const uuid = crypto.randomUUID(), tr = crypto.randomBytes(8).toString('hex');
const url = 'https://' + name + '.pages.dev';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-'));
const SRC = path.join(TMP, 'src');

console.log('>>> Deploying ' + name + ' (' + region + ')');
console.log('    URL: ' + url);
console.log('    IP:  ' + ip);
console.log('');

// Clone
console.log('[1] Cloning...');
execSync("git clone https://github.com/bia-pain-bache/BPB-Worker-Panel.git " + SRC, { stdio: 'pipe' });
process.chdir(SRC);

// Clean
console.log('[2] Transforming...');
fs.rmSync('.git', { recursive: true, force: true });
['README.md','README_fa.md','RELEASE.md'].forEach(f => { try { fs.unlinkSync(f); } catch {} });
['docs','.github'].forEach(d => { try { fs.rmSync(d, { recursive: true, force: true }); } catch {} });

// pkg
const pkg = JSON.parse(fs.readFileSync('package.json','utf8'));
pkg.name = name; delete pkg.homepage; delete pkg.dependencies['javascript-obfuscator'];
fs.writeFileSync('package.json', JSON.stringify(pkg));

// build.js
let bjs = fs.readFileSync('scripts/build.js','utf8')
  .replace(/import obfs[^;]*;?\n?/,'')
  .replace(/from ['"]javascript-obfuscator['"];?\n?/,'')
  .replace(/const env = .*?;/, "const env = 'mangle';")
  .replace(/const obfuscationResult[\s\S]*?getObfuscatedCode\(\);/,'');
fs.writeFileSync('scripts/build.js', bjs);

// String replacements
const reps = [
  ["case 'panel':","case 'admin':"],["case 'sub':","case 'api':"],["case 'login':","case 'auth':"],
  ["case 'logout':","case 'exit':"],["case 'secrets':","case 'keys':"],["case 'proxy-ip':","case 'relay':"],
  ["case 'dns-query':","case 'resolve':"],["'/panel/'","'/admin/'"],["'/panel'","'/admin'"],
  ["'/login/'","'/auth/'"],["'/login'","'/auth'"],["'/proxy-ip/'","'/relay/'"],["'/proxy-ip'","'/relay'"],
  ["'/secrets'","'/keys'"],["`/sub/","`/api/"],["`/dns-query/","`/resolve/"],
  ["__PANEL_HTML_CONTENT__","__ADMIN_HTML_CONTENT__"],["__LOGIN_HTML_CONTENT__","__AUTH_HTML_CONTENT__"],
  ["__SECRETS_HTML_CONTENT__","__KEYS_HTML_CONTENT__"],["__PROXY_IP_HTML_CONTENT__","__RELAY_HTML_CONTENT__"],
];
function repDir(d) {
  fs.readdirSync(d,{withFileTypes:true}).forEach(e => {
    const p = path.join(d,e.name);
    if (e.isDirectory()) repDir(p);
    else if (/\.(ts|js|html|css)$/.test(e.name)) {
      let c = fs.readFileSync(p,'utf8'), changed = false;
      reps.forEach(([f,t]) => { if (c.includes(f)) { c = c.split(f).join(t); changed = true; } });
      if (changed) fs.writeFileSync(p,c);
    }
  });
}
repDir('src');

// init.ts fixes
let init = fs.readFileSync('src/common/init.ts','utf8')
  .replace("atob('QlBC')", "atob('U3RhdHVzaHVi')")
  .replace("atob('aHR0cHM6Ly9iaWEtcGFpbi1iYWNoZS5naXRodWIuaW8vQlBCLVdvcmtlci1QYW5lbC8=')", "atob('aHR0cHM6Ly9naXRodWIuY29t')")
  .replace("atob('YnBiLnlvdXNlZi5pc2VnYXJvLmNvbQ==')", "atob('" + Buffer.from(ip).toString('base64') + "')")
  .replace(/'\/secrets'/g, "'/keys'");
fs.writeFileSync('src/common/init.ts', init);

// Asset dirs
const dm = {panel:'admin',login:'auth',secrets:'keys','proxy-ip':'relay'};
Object.entries(dm).forEach(([o,n]) => {
  const op = 'src/assets/'+o, np = 'src/assets/'+n;
  if (fs.existsSync(op)) {
    if (!fs.existsSync(np)) fs.mkdirSync(np,{recursive:true});
    fs.readdirSync(op).forEach(f => fs.renameSync(op+'/'+f, np+'/'+f));
    fs.rmSync(op,{recursive:true,force:true});
  }
});

// Build.js key refs
bjs = fs.readFileSync('scripts/build.js','utf8')
  .replace("htmls['panel']","htmls['admin']")
  .replace("htmls['login']","htmls['auth']")
  .replace("htmls['secrets']","htmls['keys']")
  .replace("htmls['proxy-ip']","htmls['relay']");
fs.writeFileSync('scripts/build.js', bjs);

// HTML branding
if (fs.existsSync('src/assets/error/index.html'))
  fs.writeFileSync('src/assets/error/index.html', fs.readFileSync('src/assets/error/index.html','utf8').replace(/BPB Panel/g,'StatusHub').replace(/BPB Logo/g,'SH'));
['admin','auth','keys','relay'].forEach(d => {
  const hp = 'src/assets/'+d+'/index.html';
  if (fs.existsSync(hp)) fs.writeFileSync(hp, fs.readFileSync(hp,'utf8').replace(/BPB Panel/g,'Status Dashboard').replace(/BPB/g,'Status'));
});

// Build
console.log('[3] Building...');
execSync('npm install', {cwd:SRC, stdio:'pipe'});
execSync('node scripts/build.js', {cwd:SRC, stdio:'pipe'});
fs.cpSync('dist/worker.js', 'dist/_worker.js');

// KV
console.log('[4] Creating KV...');
const kvOut = execSync("npx wrangler kv namespace create " + name + "-kv", {cwd:SRC, env:{...process.env,CLOUDFLARE_API_TOKEN:TOKEN}, stdio:'pipe'}).toString();
let kvId = (kvOut.match(/"id":\s*"([^"]+)"/)||[])[1];
if (!kvId) {
  const api = JSON.parse(execSync("curl -k -s -X POST 'https://api.cloudflare.com/client/v4/accounts/" + AID + "/storage/kv/namespaces' -H 'Authorization: Bearer " + TOKEN + "' -H 'Content-Type: application/json' -d '{\"title\":\"" + name + "-kv\"}'", {stdio:'pipe'}).toString());
  kvId = api?.result?.id;
}
if (!kvId) { console.log('KV failed'); process.exit(1); }

// Pages
console.log('[5] Deploying...');
execSync("npx wrangler pages project create " + name + " --production-branch main", {cwd:SRC, env:{...process.env,CLOUDFLARE_API_TOKEN:TOKEN}, stdio:'pipe'});
execSync("npx wrangler pages deploy '" + SRC + "/dist' --project-name=" + name, {cwd:SRC, env:{...process.env,CLOUDFLARE_API_TOKEN:TOKEN}, stdio:'pipe'});

// Env
console.log('[6] Configuring...');
const body = '{"deployment_configs":{"production":{"env_vars":{"UUID":{"type":"plain_text","value":"' + uuid + '"},"TR_PASS":{"type":"plain_text","value":"' + tr + '"},"PROXYIP":{"type":"plain_text","value":"' + ip + '"}},"kv_namespaces":{"kv":{"namespace_id":"' + kvId + '"}}}}}';
execSync("curl -k -s -X PATCH 'https://api.cloudflare.com/client/v4/accounts/" + AID + "/pages/projects/" + name + "' -H 'Authorization: Bearer " + TOKEN + "' -H 'Content-Type: application/json' -d '" + body + "'", {stdio:'pipe'});

cfg.add({name,baseUrl:url,uuid,trPass:tr,proxyIp:ip,region,kvNamespaceId:kvId});
try { fs.rmSync(TMP,{recursive:true,force:true}); } catch {}

console.log('\n=== ✅ ' + name + ' DEPLOYED ===');
console.log('Admin:  ' + url + '/admin');
console.log('Login:  ' + url + '/auth');
console.log('Keys:   ' + url + '/keys');
console.log('Clash:  ' + url + '/api/normal/' + uuid + '?app=clash');
console.log('Sing:   ' + url + '/api/normal/' + uuid + '?app=sing-box');
console.log('Xray:   ' + url + '/api/normal/' + uuid + '?app=xray');
console.log('Raw:    ' + url + '/api/raw/' + uuid + '?app=sing-box');
console.log('UUID:   ' + uuid);
console.log('TR:     ' + tr);
console.log('IP:     ' + ip);
console.log('');
