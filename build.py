"""Joins src/ and assets/ into one playable file: index.html"""
import base64, pathlib
R = pathlib.Path(__file__).parent
b = lambda f: base64.b64encode((R / 'assets' / f).read_bytes()).decode()
A = ''.join('<script type="text/plain" id="a-%s">%s</script>\n' % (i, b(f)) for i, f in (('asph', 'asph.webp'), ('grass', 'grass.webp'), ('dirt', 'dirt.webp'), ('trees', 'trees.glb.gz'), ('cars', 'cars.glb.gz'), ('map', 'map.json.gz')))
r = lambda f: (R / 'src' / f).read_text(encoding='utf-8')
out = r('00-head.html').replace('<!--ASSETS-->', A) + ''.join(r(f) for f in ('01-core.js', '02-world.js', '03-cars.js', '04-physics.js', '05-life.js', '05b-weather.js', '05c-post.js', '05d-street.js', '06-main.js'))
(R / 'index.html').write_text(out, encoding='utf-8', newline='\n')
print('index.html', len(out) // 1024, 'KB')
