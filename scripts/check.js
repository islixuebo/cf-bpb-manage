const { read: readCfg, get: getProject, list: listProjects } = require('./config.js');

async function check(url, expect=200) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
    const body = await r.text();
    return { ok: r.status === expect && body.length > 50, code: r.status, size: body.length };
  } catch(e) { return { ok: false, code: 0, size: 0, err: e.message }; }
}

async function run(project) {
  const b = project.baseUrl, u = project.uuid;
  let ok = 0, fail = 0;
  const label = (r, name) => { console.log(`  ${r.ok?'✅':'❌'} ${name} -> HTTP ${r.code} (${r.ok?(r.size/1024).toFixed(1)+'KB':r.err||'0'})`); r.ok?ok++:fail++; };

  console.log(`\n  ${project.name} (${project.region}) - ${b}\n`);
  for (const [n, p] of [['Fallback', '/'], ['Admin','/admin'], ['Login','/auth'], ['Keys','/keys'], ['Relay','/relay']]) label(await check(b+p), n);
  console.log();
  for (const [n, p] of [['Clash',`/api/normal/${u}?app=clash`],['Sing-box',`/api/normal/${u}?app=sing-box`],['Xray',`/api/normal/${u}?app=xray`],['Raw',`/api/raw/${u}?app=sing-box`]]) label(await check(b+p), n);
  console.log(`\n  Result: ${ok}/${ok+fail} ${fail===0?'✅':'❌ '+fail+' failed'}\n`);
  return { ok, fail, name: project.name };
}

async function main() {
  const name = process.argv[2];
  if (!name) { console.log('Usage: check.js <name|--all>'); return; }
  if (name === '--all') {
    const projects = listProjects();
    if (!projects.length) { console.log('No projects'); return; }
    for (const p of projects) await run(p);
  } else {
    const p = getProject(name);
    if (!p) { console.log('Not found:', name); return; }
    await run(p);
  }
}

if (require.main === module) main().catch(console.error);
module.exports = { run };
