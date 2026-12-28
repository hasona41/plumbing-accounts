/**
 * بوابة حفظ حسابات السباكة (نسخة تجريبية)
 * Cloudflare Worker + KV — البيانات مشتركة بين الموبايل والكمبيوتر.
 *
 * المسارات:
 *   GET  /ping              فحص إن الخدمة شغالة
 *   GET  /state             {rev, data}
 *   POST /state             {baseRev, data} → {ok, rev} أو {conflict, rev, data}
 *   POST /img               {id, b64} → {ok, id}
 *   GET  /img?id=...        الصورة نفسها
 *
 * المتغيرات: DATA (KV namespace)
 * الاسم على Cloudflare: plumbing-save
 */
const ALLOW = new Set(['https://hasona41.github.io']);
function H(origin){
  const ok = ALLOW.has(origin);
  return {
    'Access-Control-Allow-Origin': ok ? origin : 'https://hasona41.github.io',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}
function J(o, st, h){
  return new Response(JSON.stringify(o), {status: st||200, headers: Object.assign({'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}, h)});
}
export default {
  async fetch(req, env){
    const url = new URL(req.url);
    const origin = req.headers.get('Origin') || '';
    const h = H(origin);
    if (req.method === 'OPTIONS') return new Response(null, {status:204, headers:h});
    if (url.pathname === '/ping') return J({ok:true, ts:Date.now()}, 200, h);

    if (url.pathname === '/state'){
      if (req.method === 'GET'){
        const raw = await env.DATA.get('state');
        if (!raw) return J({rev:'', data:null}, 200, h);
        const o = JSON.parse(raw);
        return J({rev:o.rev, data:o.data}, 200, h);
      }
      if (req.method === 'POST'){
        let body; try { body = await req.json(); } catch(e){ return J({error:'bad_json'}, 400, h); }
        const raw = await env.DATA.get('state');
        const cur = raw ? JSON.parse(raw) : null;
        const curRev = cur ? (cur.rev||'') : '';
        if ((body.baseRev||'') !== curRev){
          return J({conflict:true, rev:curRev, data: cur ? cur.data : null}, 200, h);
        }
        const rev = String(Date.now()) + '-' + Math.random().toString(36).slice(2,6);
        await env.DATA.put('state', JSON.stringify({rev:rev, data:body.data}));
        return J({ok:true, rev:rev}, 200, h);
      }
    }

    if (url.pathname === '/img'){
      if (req.method === 'POST'){
        let b; try { b = await req.json(); } catch(e){ return J({error:'bad_json'}, 400, h); }
        if (!b || !b.id || !b.b64) return J({error:'bad'}, 400, h);
        if (b.b64.length > 4000000) return J({error:'big'}, 413, h);
        await env.DATA.put('img:'+b.id, b.b64);
        return J({ok:true, id:b.id}, 200, h);
      }
      if (req.method === 'GET'){
        const id = url.searchParams.get('id') || '';
        if (!id) return new Response('bad', {status:400, headers:h});
        const b64 = await env.DATA.get('img:'+id);
        if (!b64) return new Response('not found', {status:404, headers:h});
        const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
        const hh = Object.assign({}, h, {'Content-Type':'image/jpeg','Cache-Control':'public, max-age=31536000'});
        return new Response(bin, {status:200, headers:hh});
      }
    }
    return J({error:'not_found'}, 404, h);
  }
};
