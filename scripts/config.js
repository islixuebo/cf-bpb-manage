const fs = require('fs'), path = require('path'), rl = require('readline');
const CFG = path.join(require('os').homedir(), '.workbuddy', 'cf-config.json');
const ask = q => new Promise(r => (rl.createInterface({input:process.stdin,output:process.stdout})).question(q, a => { r(a.trim()); }));

exports.read = () => { try { return JSON.parse(fs.readFileSync(CFG,'utf8')); } catch { return null; } };
exports.write = c => { const d = path.dirname(CFG); if (!fs.existsSync(d)) fs.mkdirSync(d,{recursive:true}); fs.writeFileSync(CFG, JSON.stringify(c,null,2)); };
exports.get = name => { const c = exports.read(); return c ? c.projects.find(p => p.name === name) : null; };
exports.add = p => { const c = exports.read(); if (!c) return; const i = c.projects.findIndex(x => x.name === p.name); if (i>=0) c.projects[i] = {...c.projects[i], ...p, updatedAt: new Date().toISOString()}; else { p.createdAt = new Date().toISOString(); c.projects.push(p); } exports.write(c); };
exports.remove = name => { const c = exports.read(); if (!c) return false; const len = c.projects.length; c.projects = c.projects.filter(p => p.name !== name); if (c.projects.length === len) return false; exports.write(c); return true; };
exports.list = () => { const c = exports.read(); return c && c.projects ? c.projects : []; };

exports.init = async () => {
  const existing = exports.read();
  if (existing) { console.log('Config exists ('+existing.accountId.slice(0,8)+'...). Overwrite? (y/N)'); if ((await ask('> ')).toLowerCase() !== 'y') return existing; }
  const token = await ask('CF API Token: '); if (!token) { console.log('Required'); process.exit(1); }
  const accountId = await ask('CF Account ID: '); if (!accountId) { console.log('Required'); process.exit(1); }
  const c = { token, accountId, projects: existing ? (existing.projects||[]) : [] };
  exports.write(c); console.log('Config saved ('+c.projects.length+' projects)'); return c;
};

if (require.main === module) {
  const cmd = process.argv[2];
  if (cmd === 'init') exports.init().catch(console.error);
  else if (cmd === 'get') console.log(JSON.stringify(exports.get(process.argv[3]), null, 2));
  else if (cmd === 'list') exports.list().forEach(p => console.log(p.name+' | '+p.baseUrl));
  else if (cmd === 'remove') { exports.remove(process.argv[3]); console.log('Removed'); }
  else console.log('Usage: node config.js <init|get|list|remove> [name]');
}
