const fs = require('fs'), path = require('path'), https = require('https');
const dest = 'C:/Users/laura/orbe-recursos/texturas';
const L = { // id: resolución
  brown_mud: '1k', red_dirt_mud_01: '1k', dry_ground_01: '1k', sparse_grass: '1k', leafy_grass: '1k', distressed_painted_planks: '1k', weathered_planks: '1k',
  clay_plaster: '1k', clay_roof_tiles: '1k', raked_dirt: '1k', park_sand: '1k', plastered_wall_02: '1k', yellow_plaster_02: '1k',
  lacquered_cherry_wood: '1k', rosewood_veneer1: '1k', wood_floor: '1k', wood_table_worn: '1k', blue_painted_planks: '1k', rusty_painted_metal: '1k',
  metal_plate: '1k', white_bricks: '1k', terracotta_floor_tiles: '1k', wood_table_001: '1k', dark_wooden_planks: '1k', fabric_leather_02: '1k',
  brown_leather: '1k', dirt: '1k', coast_sand_01: '1k', worn_tile_floor: '1k', green_rough_planks: '1k'
};
const get1 = u => new Promise((ok, no) => https.get(u, r => { if (r.statusCode >= 300 && r.headers.location) return get1(r.headers.location).then(ok, no); const b = []; r.on('data', d => b.push(d)); r.on('end', () => r.statusCode === 200 ? ok(Buffer.concat(b)) : no(new Error(u + ' ' + r.statusCode))); }).on('error', no));
const get = async (u) => { for (let i = 0; ; i++) { try { return await get1(u); } catch (e) { if (i >= 5) throw e; await new Promise(r => setTimeout(r, 8000)); } } };
(async () => {
  let total = 0;
  for (const [id, res] of Object.entries(L)) {
    try {
      const f = JSON.parse(await get('https://api.polyhaven.com/files/' + id));
      const mapas = { diff: f.Diffuse, nor: f.nor_gl, rough: f.Rough, ao: f.AO };
      fs.mkdirSync(path.join(dest, id), { recursive: true });
      for (const [k, m] of Object.entries(mapas)) {
        if (!m || !m[res] || !m[res].jpg) continue;
        const out = path.join(dest, id, `${id}_${k}_${res}.jpg`);
        if (fs.existsSync(out)) continue;
        const buf = await get(m[res].jpg.url); fs.writeFileSync(out, buf); total += buf.length;
      }
      console.log('ok', id, res, (total / 1e6).toFixed(1) + ' MB');
    } catch (e) { console.log('ERROR', id, e.message); }
  }
  fs.writeFileSync(path.join(dest, 'LICENCIA.txt'), 'Texturas de Poly Haven (https://polyhaven.com), licencia CC0: dominio público, uso libre incluso comercial, sin atribución obligatoria.\n');
})();
