const pptr = require('C:/Users/laura/Documents/HojaYa/marketing/tools/node_modules/puppeteer-core');
const fs = require('fs');
(async () => {
  const b = await pptr.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--allow-file-access-from-files', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => { if (m.type() === 'error') console.log(m.type(), m.text().slice(0, 200)); });
  await p.goto('file:///C:/Users/laura/orbe-recursos/three-r128/conv.html');
  for (let i = 2; i < process.argv.length; i += 2) {
    const src = process.argv[i], out = process.argv[i + 1];
    try {
      const r = await p.evaluate(u => window.convertir(u), 'file:///' + src.replace(/\\/g, '/'));
      fs.writeFileSync(out, Buffer.from(r.b64, 'base64'));
      console.log(out, (fs.statSync(out).size / 1024).toFixed(0) + ' KB', JSON.stringify(r.info));
    } catch (e) { console.log('FALLO', src, String(e).slice(0, 300)); }
  }
  await b.close();
})();
