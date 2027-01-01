// try any commit on a real GPU without publishing it: open src/01-core.js on the Pages site, then eval this with window.SHA set
(async () => { const B = 'https://raw.githubusercontent.com/ShokeenAsus/dwarka-drive/' + window.SHA + '/', gt = async f => { const r = await fetch(B + f); if (!r.ok) throw f + r.status; return r; };
  const by = await (await gt('build.py')).text(), src = [...by.matchAll(/'(\d\d[a-z]?-[\w]+\.(?:js|html))'/g)].map(m => m[1]), as = [...by.matchAll(/\('(\w+)', '([\w.]+)'\)/g)].map(m => [m[1], m[2]]);
  const b64 = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(b); });
  const A = (await Promise.all(as.map(async ([i, f]) => '<script type="text/plain" id="a-' + i + '">' + await b64(await (await gt('assets/' + f)).blob()) + '</scr' + 'ipt>\n'))).join(''), T = await Promise.all(src.map(async f => (await gt('src/' + f)).text())), html = T[0].replace('<!--ASSETS-->', () => A) + T.slice(1).join('');
  setTimeout(() => { document.open(); document.write(html); document.close(); }, 50); })();
