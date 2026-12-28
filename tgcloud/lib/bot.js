import {fetchMovie,guidance,transferStatus} from './media.js';
import { readLink, resolve, demo, labels, allowedMedia, fail } from './sources.js';

// Настройки. При 0 нет администратора. Узнать свой числовой ID можно командой /id.
export const settings = {
  owner: 0,
  personal: false,
  helper: '',
  secret: ''
};

const locales=['ru','en','uz'];
const words={
  ...guidance,
  try:['Проверить на примере','Try a demo','Sinab ko‘rish'],
  how:['Как пользоваться','How to use','Qo‘llanma'],
  lang:['Выбери язык','Choose a language','Tilni tanla'],
  access:['Бот в личном режиме.','Personal access only.','Bot shaxsiy rejimda.'],
  bad:['Не узнал ссылку. В посте нажми «Поделиться» → «Копировать ссылку».','Unknown link. Open the post and use Share → Copy link.','Havola tanilmadi. Postni ochib, Ulashish → Havolani nusxalashni tanla.'],
  rdCard:['Если видишь превью, открой его и нажми ↓. Для отдельного фото пришли ссылку на картинку с i.redd.it.','Open the preview to save it. For a separate photo send an i.redd.it link.','Rasmni ochib saqla. Alohida rasm uchun i.redd.it havolasini yubor.'],
  one:['Пришли одну ссылку за раз.','Send one link at a time.','Bitta havola yubor.'],
  restricted:['Доступ ограничен. Проверь, открывается ли пост без входа.','Access restricted. Check if the post is public.','Kirish cheklangan. Post ochiq ekanini tekshir.'],
  missing:['Страница не отдала файл. Попробуй другую открытую публикацию.','No file was available. Try another public post.','Fayl topilmadi. Boshqa ochiq postni sinab ko‘r.'],
  more:['Показаны первые 20 файлов.','Showing the first 20 files.','Dastlabki 20 ta fayl ko‘rsatilgan.'],
  preview:['Сайт отдал только превью.','The site only shared a preview.','Faqat oldindan ko‘rish rasmi bor.'],
  poster:['Instagram отдал только обложку.','Instagram only provided the cover.','Instagram faqat muqovani berdi.'],
  ttFile:['TikTok не дал доступ к файлу выбранного качества.','TikTok denied access to this video file.','TikTok tanlangan videofaylga ruxsat bermadi.'],
  silent:['Видео Reddit может быть без звука.','Reddit video may be silent.','Reddit videosi ovozsiz bo‘lishi mumkin.'],
  photo:['Фото','Photo','Rasm'],
  video:['Видео','Video','Video'],
  cover:['Обложка','Thumbnail','Muqova'],
  album:['Альбом','Album','Albom'],
  file:['Файлом','As a file','Fayl sifatida'],
  source:['Публикация','Open post','Postni ochish'],
  save:['Сохранить','Save','Saqlash'],
  next:['Дальше','Next','Keyingi'],
  close:['Закрыть','Close','Yopish'],
  closed:['Закрыто. Можешь прислать другую ссылку.','Closed. Send another link.','Yopildi. Yangi havola yubor.'],
  busy:['Уже обрабатываю.','Already working on it.','Tayyorlayapman.'],
  slow:['Слишком много запросов. Подожди минуту.','Too many requests. Try in a minute.','So‘rovlar ko‘p. Bir daqiqa kut.'],
  gone:['Кнопка устарела. Пришли ссылку заново.','Expired. Send the link again.','Vaqti tugadi. Havolani qayta yubor.'],
  stats:['Запросы · Файлы · Из кэша · Ошибки','Requests · Files · Cache hits · Errors','So‘rovlar · Fayllar · Kesh · Xatolar'],
  pause:['Приостановить','Pause','To‘xtatish'],
  resume:['Возобновить','Resume','Davom etish'],
  paused:['Бот приостановлен владельцем.','Bot paused by its owner.','Bot egasi vaqtincha to‘xtatdi.']
};
const msg=(lang,key)=>words[key]?.[locales.indexOf(lang)] || words[key]?.[0] || words.missing[0];
const button=(text,callback_data)=>({text,callback_data});
const link=(text,url)=>({text,url});
const rows=(buttons,w=2)=>Array.from({length:Math.ceil(buttons.length/w)},(_,i)=>buttons.slice(i*w,i*w+w));
const tryCall=async f=>{ try {return await f();} catch {return null;} };
const life={ttl:600};
const MB=1000000;
const stats=['requests','files','cached','errors'];
const asMedia=(type,file)=>({type,media:file});
const refId=(result,type)=> type==='photo'?result?.photo?.slice(-1)?.[0]?.file_id:result?.[type]?.file_id;
const nameFor=(f,t)=> f.q ? f.q+'p' : t(f.type);
const renderSize=n=>n>0?' · '+(n/MB).toFixed(1)+' MB':'';
const sessionKey=(id,nonce)=>'s:'+id+':'+nonce;
const helperOK=cfg=>cfg.owner>0 && /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(cfg.helper) &&
  /^[a-zA-Z0-9_+\/-]{32,128}={0,2}$/.test(cfg.secret);
const allowedHelper=(cfg,id,src)=>id===cfg.owner && helperOK(cfg) && ['yt','ig','fb'].includes(src.site) && !src.short;
function helperFile(f,base) {
  return !!(base && f.type==='video' && f.url.startsWith(base+'/m/') &&
    /^[a-f0-9]{48}\.mp4$/.test(f.url.slice(base.length+3)));
}

// SDK file streams may be text-only. Never re-encode a string as binary.
export async function readBytes(r,limit) {
  if (!r.ok) fail('upload');
  const total=Number(r.headers.get('content-length'));
  if (total>limit) fail('big');
  if (typeof r.arrayBuffer==='function') {
    const bytes=new Uint8Array(await r.arrayBuffer());
    if (bytes.length>limit) fail('big');
    return bytes;
  }
  if (!r.body || !r.body[Symbol.asyncIterator]) fail('upload');
  let n=0;
  const chunks=[];
  for await (const chunk of r.body) {
    if (!(chunk instanceof Uint8Array)) fail('upload');
    n+=chunk.length;
    if (n>limit) fail('big');
    chunks.push(chunk);
  }
  const buf=new Uint8Array(n);
  let offset=0;
  for (const chunk of chunks) { buf.set(chunk,offset); offset+=chunk.length; }
  return buf;
}
function sniff(a,type) {
  if (type==='video' && String.fromCharCode(...a.slice(4,8))==='ftyp') return ['mp4','video/mp4'];
  if (type==='photo') {
    if (a[0]===255 && a[1]===216 && a[2]===255) return ['jpg','image/jpeg'];
    if (a[0]===137 && a[1]===80 && a[2]===78 && a[3]===71) return ['png','image/png'];
    if (String.fromCharCode(...a.slice(8,12))==='WEBP') return ['webp','image/webp'];
  }
  fail('upload');
}
export function makeBot({api,fetch,kv,cache,InputFile},cfg=settings) {
  const count=(key,n=1)=>tryCall(()=>kv.incr('count:'+key,n));
  const send=(id,text,kb=[])=>api.sendMessage({chat_id:id,text,link_preview_options:{is_disabled:true},
    ...(kb.length?{reply_markup:{inline_keyboard:kb}}:{})});
  const langOf=async id=>(await cache.get('lang:'+id)) || (await kv.get('lang:'+id)) || 'ru';
  const language=(id,t)=>send(id,t('lang'),[[button('Русский','l:ru'),button('English','l:en'),button('O‘zbek','l:uz')]]);
  const welcome=(id,t)=>send(id,'MediaBot\n\n'+t('welcome'),[
    [button('▶ '+t('try'),'demo')],[button(t('how'),'help'),button('🌐 RU · EN · UZ','lang')]
  ]);
  const allowed=async (id,t)=>{
    if (id===cfg.owner) return true;
    if (cfg.personal) {await send(id,t('access'));return false;}
    if (await kv.get('paused')) {await send(id,t('paused'));return false;}
    return true;
  };
  const admin=async (id,t,toggle=false)=>{
    if (id!==cfg.owner) return send(id,t('access'));
    let paused=!!(await kv.get('paused',{consistent:true}));
    if (toggle) {paused=!paused;await kv.set('paused',paused);}
    const nums=await kv.getMany(stats.map(k=>'count:'+k));
    return send(id,t('stats')+'\n'+nums.map(x=>x||0).join('  ·  '),[
      [button(t(paused?'resume':'pause'),'toggle'),button('↻','admin')]
    ]);
  };
  // Keep any existing menu. Only fill an empty list for the owner's private chat.
  async function ownerMenu(id) {
    if (id!==cfg.owner) return;
    const scope={type:'chat',chat_id:id};
    const existing=await api.getMyCommands({scope});
    if (!Array.isArray(existing) || existing.length) return;
    const commands=[['start','Главное меню'],['help','Какие ссылки можно прислать'],['lang','Русский · English · O‘zbek'],
      ['test','Проверить загрузку видео'],['admin','Статистика и управление'],['forget','Сбросить язык и кнопки']];
    return api.setMyCommands({scope,commands:commands.map(([command,description])=>({command,description}))});
  }

  const session=async (id,record)=>{
    const key=Date.now().toString(36)+Math.random().toString(36).slice(2,9);
    record.version=(await cache.get('v:'+id)) || 0;
    // Cache entries must fit the 64 KB SDK limit, including escaped JSON.
    if (encodeURIComponent(JSON.stringify(record)).replace(/%[A-F0-9]{2}/g,'x').length>62000) {
      while (record.items.length>1 && JSON.stringify(record).length>51000) {record.items.pop();record.more=true;}
      while (record.variants.length>1 && JSON.stringify(record).length>51000) record.variants.pop();
    }
    await cache.set(sessionKey(id,key),record,life);
    return key;
  };
  async function menu(id,s,t,offset=0,edit) {
    const k=await session(id,s), kb=[];
    const act=(text,what)=>button(text,'m:'+k+':'+what);
    const direct=s.src.site==='rd' && s.src.url.startsWith('https://i.redd.it/');
    const body=[s.src.shorts?'YouTube Shorts':labels[s.src.site]];
    if (s.preview) body.push(t('preview'));
    if (s.sent) body.push(t('ytSent'));
    if (s.silent) body.push(t('silent'));
    if (s.more) body.push(t('more'));
    if (s.variants.length) {
      if (s.failedQuality) body.push(s.failedQuality+' · '+t(s.reason));
      kb.push(...rows(s.variants.map((f,i)=>act('↓ '+nameFor(f,t)+renderSize(f.bytes),'q'+i))));
    } else if (s.items.length===1) {
      const f=s.items[0];
      const row=[act('↓ '+t(f.type),'i0')];
      if (f.type==='photo') row.push(direct?link(t('direct'),f.url):act(t('file'),'d0'));
      kb.push(row);
    } else if (s.items.length) {
      const page=s.items.slice(offset,offset+5);
      body.push(t('album')+' · '+s.items.length);
      if (page.length>1) kb.push([act('↓ '+t('album')+' '+(offset+1)+'–'+(offset+page.length),'a'+offset)]);
      kb.push(page.map((f,i)=>act((f.type==='video'?'▶ ':'▧ ')+(offset+i+1),'i'+(offset+i))));
      if (offset+5<s.items.length) kb.push([act(t('next')+' →','n'+(offset+5))]);
    } else body.push(t(s.reason || (s.src.site==='yt'?'yt':s.src.site==='ig'&&s.cover?'poster':'missing')));
    if (s.published && s.src.site==='yt') kb.push([act(t('published')+' · '+s.published.host,'publisher')]);
    if (s.cover) kb.push([act(t('cover'),'cover')]);
    if ((!s.reason || ['ytFormat','ytBig','ytTransport'].includes(s.reason)) && allowedHelper(cfg,id,s.src) && !s.job && (!s.items.length || s.preview)) {
      body.push(t('helper'));
      kb.push(...rows([360,480,720,1080].map(q=>act(t('cap')+' '+q+'p','h'+q))));
    }
    if (s.src.site==='yt' && !s.variants.length && !s.reason) kb.push([link('YouTube Studio','https://studio.youtube.com/')]);
    kb.push([...(direct?[]:[link(t('source'),s.src.url)]),act('× '+t('close'),'close')]);
    if(s.src.site==='yt' || s.src.site==='tt' && (s.reason==='ttFile'||s.variants.length) || s.reason==='rdCard') {
      const url=s.src.shorts?'https://youtube.com/shorts/'+s.src.id:s.src.url;
      const args={chat_id:id,text:body.join('\n\n'),reply_markup:{inline_keyboard:kb}};
      if (edit) args.message_id=edit;
      const publish=payload=>edit?api.editMessageText(payload):api.sendMessage(payload);
      if (s.reason==='restricted') return publish({...args,link_preview_options:{is_disabled:true}});
      try {return await publish({...args,entities:[{type:'text_link',offset:0,length:body[0].length,url}],
        link_preview_options:{url,prefer_large_media:true,show_above_text:true}});
      } catch(e) {if(e.code!==400) throw e;return publish(args);}
    }
    return send(id,body.join('\n\n'),kb);
  }
  async function request(id,src,t) {
    await count('requests');
    const first=src.site==='yt'?await menu(id,{src,items:[],variants:[],reason:'ytFirst'},t):null;
    if (!first) await tryCall(()=>api.sendChatAction({chat_id:id,action:'typing'}));
    let s;
    try {s=await resolve(src,fetch);}
    catch(e) {
      if (first && e.message!=='missing') {
        await count('errors');
        s={src,items:[],variants:[],reason:['restricted','slow'].includes(e.message)?e.message:'ytUnavailable'};
      } else if (e.message==='missing' && (['yt','ig'].includes(src.site) || allowedHelper(cfg,id,src)))
        s={src,items:[],variants:[]};
      else throw e;
    }
    if (first?.message_id) {
      const k=first.reply_markup?.inline_keyboard?.at(-1)?.at(-1)?.callback_data?.split(':')[1];
      if (k && !await cache.get(sessionKey(id,k))) return;
      if(k) await cache.delete(sessionKey(id,k));
    }
    // Resolve and fetch a short clip in one invocation, while its source
    // link is fresh. A refused file must not leave a broken quality button.
    if(first?.message_id && s.seconds<=180 && s.variants.length===1) {
      try {
        s.version=(await cache.get('v:'+id))||0;
        await deliver(id,s,s.variants[0],'q0',t);
        s.sent=true;
      } catch(e) {
        if(e.code===429 || e.code===403)throw e;
        await count('errors');
        s.variants=[];
        s.reason=['ytDenied','ytTransport','ytFormat','ytBig','slow'].includes(e.message)?e.message:'ytUnavailable';
      }
    }
    return menu(id,s,t,0,first?.message_id);
  }
  async function download(src,f,asDoc=false,single=false,progress) {
    if (!allowedMedia(src.site,f.url)) fail('upload');
    const movie=single && f.type==='video';
    const lim=movie?50000000:f.type==='photo' && !asDoc ? 9500000 : 28000000;
    if (f.bytes>lim) fail('big');
    const ref={px:'https://www.pixiv.net/',tt:'https://www.tiktok.com/',ig:'https://www.instagram.com/'}[src.site];
    const headers=ref?{Referer:ref}:{};
    const view=asDoc?f.url:display(src,f);
    const urls=src.site==='tt'?[f.url,...(f.mirrors||[]).slice(0,2)]:
      view===f.url?[f.url]:[view,f.url];
    // Keep the chosen CDN fixed for all subsequent parts of the same file.
    let selected;
    const get=async (_,opts)=>{
      let r;
      for(const url of selected?[selected]:urls) {
        if (!allowedMedia(src.site,url)) fail('upload');
        r=await fetch(url,{headers:{...headers,...opts?.headers}});
        if (r.url && !allowedMedia(src.site,r.url)) fail('upload');
        if (r.ok || ![404,410,500,502,503,504].includes(r.status)) {selected=url;break;}
      }
      return r;
    };
    let bytes;
    if(movie){
      try {bytes=await fetchMovie(get,f.url,f.bytes,readBytes,u=>allowedMedia(src.site,u),false,progress);}
      catch(e){if(e.message==='restricted' && src.site==='tt')fail('ttFile'); throw e;}
    } else {
      const r=await get();
      if (r.status===429) fail('slow');
      if ([401,403,451].includes(r.status)) fail(src.site==='tt'?'ttFile':'restricted');
      bytes=await readBytes(r,lim);
    }
    const [ext,type]=sniff(bytes,f.type);
    return new InputFile(bytes,src.site+'-'+src.id+'.'+ext,{type});
  }
  function display(src,f) {
    return f.type==='photo' && allowedMedia(src.site,f.display)?f.display:f.url;
  }
  function checkFile(s,f) {
    if (!f || !(allowedMedia(s.src.site,f.url) || (s.job && helperFile(f,cfg.helper)))) fail('gone');
  }
  function fileKey(id,s,index,type) {
    return ['f',id,s.version,s.src.site,s.src.id,index,type].join(':');
  }
  async function remembered(id,s,f,index,type) {
    const entry=await cache.get(fileKey(id,s,index,type));
    return entry?.url===f.url ? entry.file : null;
  }
  async function remember(id,s,f,index,type,res) {
    const file=refId(res,type);
    if (file) await tryCall(()=>cache.set(fileKey(id,s,index,type),{url:f.url,file},life));
  }
  async function deliver(id,s,f,index,t,doc=false,message) {
    checkFile(s,f);
    const type=doc?'document':f.type;
    const yt=s.src.site==='yt' && type==='video' && !s.job;
    const method={video:'sendVideo',photo:'sendPhoto',document:'sendDocument'}[type];
    const post=file=>api[method]({chat_id:id,[type]:file,...(type==='video'?{supports_streaming:true}:{})});
    const old=await remembered(id,s,f,index,type);
    let result;
    if (old) {
      try {result=await post(old);}
      catch(e) {if (e.code!==400) throw e;}
      if (result) {await count('cached');await count('files');return;}
    }
    const original=type==='video' && s.src.site==='file' && f.url!==demo;
    const progress=original && transferStatus(api,id,message,t);
    if (progress)await progress(0);
    // Pixiv needs a Referer even for photos. Upload the bytes directly.
    if (!original && !doc && (!yt || f.bytes>0) && s.src.site!=='px' && (s.src.site!=='tt'||f.publishedDownload) && !(f.bytes>19000000)) {
      try {result=await post(display(s.src,f));}
      catch(e) {if (e.code!==400) throw e;}
    }
    if (!result) {
      try {
        if (yt || s.job) {
          await tryCall(()=>api.sendChatAction({chat_id:id,action:'upload_video'}));
          const allowed=u=>s.job ? u===f.url && helperFile(f,cfg.helper) :
            allowedMedia('yt',u) && /^https:\/\/(?:[a-z0-9-]+\.)*googlevideo\.com\//i.test(u);
          const movie=await fetchMovie(fetch,f.url,f.bytes,readBytes,allowed);
          result=await post(new InputFile(movie,s.src.site+'-'+s.src.id+'.mp4',{type:'video/mp4'}));
        } else result=await post(await download(s.src,f,doc,true,progress||undefined));
      } catch(e) {
        if (e.code===429 || e.message==='slow') throw e;
        if (progress)await progress(-2);
        if (yt) fail(({big:'ytBig',restricted:'ytDenied',upload:'ytFormat',ytTransport:'ytTransport'})[e.message]||'ytUnavailable');
        if (['restricted','ttFile'].includes(e.message)) throw e;
        await count('errors');
        const kb=[];
        if (!s.job && f.url.length<1800 && s.src.site!=='px') kb.push([link(t('direct'),f.url)]);
        kb.push([link(t('source'),s.src.url)]);
        return send(id,t(e.message==='big'?'big':'upload'),kb);
      }
    }
    if (progress)await progress(-1);
    await remember(id,s,f,index,type,result);
    await count('files');
  }
  async function album(id,s,offset,t) {
    const part=s.items.slice(offset,offset+5);
    if (part.length<2) fail('gone');
    const media=[];
    let hits=0;
    for (let i=0;i<part.length;i++) {
      const f=part[i];
      checkFile(s,f);
      let file=await remembered(id,s,f,'i'+(i+offset),f.type);
      if (file) hits++;
      media.push(asMedia(f.type,file || display(s.src,f)));
    }
    async function upload() {
      let bytes=0;
      for(let i=0;i<part.length;i++) {
        if(!String(media[i].media).startsWith('https://')) continue;
        const blob=await download(s.src,part[i]);
        bytes+=blob.bytes?.length || 9500000;
        if(bytes>27000000) fail('separate');
        media[i]=asMedia(part[i].type,blob);
      }
      return api.sendMediaGroup({chat_id:id,media});
    }
    let result;
    try {
      if(s.src.site!=='px') {
        try {result=await api.sendMediaGroup({chat_id:id,media});}
        catch(e) {if(e.code!==400 || hits===part.length) throw e;}
      }
      if(!result) result=await upload();
    }
    catch (e) {
      if (e.code===429 || ['restricted','slow'].includes(e.message)) throw e;
      await count('errors');
      return send(id,t('separate'));
    }
    for (let i=0;i<part.length;i++) await remember(id,s,part[i],'i'+(offset+i),part[i].type,result[i]);
    await count('files',part.length);
    if (hits) await count('cached',hits);
  }

  async function helper(id,s,k,action,t) {
    if (!allowedHelper(cfg,id,s.src)) fail('access');
    const checking=action==='check';
    if (checking && !s.pending) fail('gone');
    const cap=checking?s.pending.cap:Number(action.slice(1));
    if (![360,480,720,1080].includes(cap)) fail('gone');
    const payload=checking?{job:s.pending.job}:{url:s.src.url,cap};
    const d=await tryCall(async ()=>{
      const r=await fetch(cfg.helper+(checking?'/status':'/jobs'),{
        method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+cfg.secret},
        body:JSON.stringify(payload)
      });
      if (r.status===429) return {error:'slow'};
      if (!r.ok || (r.url && !r.url.startsWith(cfg.helper+'/'))) return null;
      return r.json();
    });
    if (!d) fail('service');
    if (d.error) fail(['big','restricted','missing','slow','gone'].includes(d.error)?d.error:'service');
    if (!/^[a-f0-9]{48}$/.test(d.job)) fail('service');
    if (checking && s.pending.job!==d.job) fail('gone');
    if (d.ready) {
      const f={type:'video',q:Number(d.quality)||0,bytes:Number(d.bytes)||0,url:cfg.helper+'/m/'+d.job+'.mp4'};
      return deliver(id,{...s,job:true},f,'h'+cap,t);
    }
    const next=checking?k:await session(id,{src:s.src,items:[],variants:[],pending:{job:d.job,cap}});
    return send(id,t('wait'),[[button('↻ '+t('check'),'m:'+next+':check'),button('×','m:'+next+':close')]]);
  }
  async function handleAction(id,data,t,message) {
    const m=/^m:([a-z0-9]{4,25}):(close|cover|check|publisher|[aqidnh]\d{1,4})$/.exec(data);
    if (!m) fail('gone');
    const [,k,act]=m, key=sessionKey(id,k), s=await cache.get(key);
    if (!s || s.version!==((await cache.get('v:'+id))||0)) fail('gone');
    if (act==='close') {await cache.delete(key);return send(id,t('closed'));}
    if (act==='check' || act[0]==='h') return helper(id,s,k,act,t);
    if (act==='publisher' && s.src.site==='yt' && s.published) {
      const src=readLink(s.published.url);
      if(src.site!=='file'||!src.url.endsWith('.mp4')) fail('gone');
      return deliver(id,{src,version:s.version},{type:'video',url:src.url},'publisher',t);
    }
    if (act==='cover' && s.cover) return deliver(id,s,{type:'photo',url:s.cover},'cover',t);
    const i=Number(act.slice(1)), op=act[0];
    if (op==='n' && i<s.items.length) return menu(id,s,t,i);
    if (op==='a') return album(id,s,i,t);
    const f=op==='q'?s.variants[i]:s.items[i];
    if (!f || !['q','i','d'].includes(op) || (op==='d' && f.type!=='photo')) fail('gone');
    try {return await deliver(id,s,f,act,t,op==='d',message);}
    catch(e) {
      const denied=s.src.site==='tt' && e.message==='ttFile' ||
        s.src.site==='yt' && ['ytDenied','ytBig','ytFormat'].includes(e.message);
      if(!denied || op!=='q' || !message?.message_id)throw e;
      // Remove only the failed option. The new keyboard gets a fresh session,
      // so a delayed second tap can never pick a different quality by index.
      const variants=s.variants.filter(x=>x.url!==f.url);
      const next={...s,variants,failedQuality:nameFor(f,t),reason:e.message,sent:false};
      await count('errors');
      const edited=await menu(id,next,t,0,message.message_id);
      await cache.delete(key);
      return edited;
    }
  }
  async function guarded(id,work) {
    let lang='ru';
    const t=key=>msg(lang,key);
    try {
      lang=await langOf(id);
      if (!await allowed(id,t)) return;
      const n=await cache.incr('rate:'+id,1,{ttl:60});
      if (n>24) return n===25?send(id,t('slow')):undefined;
      return await work(t);
    } catch(e) {
      const code=e.code===429?'slow':(Object.hasOwn(words,e.message)?e.message:'missing');
      if (!['bad','one','gone','busy'].includes(code)) await count('errors');
      if (e.code===429 || e.code===403) return;
      await tryCall(()=>send(id,t(code)));
    }
  }
  function message(m) {
    const id=m?.from?.id;
    if (!id || m.from.is_bot || m.chat?.type!=='private' || m.chat.id!==id) return;
    return guarded(id,async t=>{
      const input=(m.text || m.caption || '').trim();
      const cmd=input.split(/\s/)[0].split('@')[0].toLowerCase();
      if (cmd==='/start') return welcome(id,t);
      if (cmd==='/help') return send(id,t('help'));
      if (cmd==='/lang') return language(id,t);
      if (cmd==='/id') return send(id,'ID · '+id);
      if (cmd==='/admin') {await tryCall(()=>ownerMenu(id));return admin(id,t);}
      if (cmd==='/forget') {
        await kv.delete('lang:'+id);await cache.delete('lang:'+id);
        await cache.set('v:'+id,Date.now(),{ttl:1300});
        return send(id,t('reset'));
      }
      const links=(m.entities || m.caption_entities || []).filter(e=>e.type==='text_link').map(e=>e.url);
      if (m.photo && !links.length && !/https?:\/\//i.test(input)) return send(id,t('noLink'));
      return request(id,readLink(cmd==='/test'?demo:[input,...links].join(' ')),t);
    });
  }
  async function callback(q) {
    const id=q?.from?.id, ch=q?.message?.chat;
    if (!q?.id) return;
    await tryCall(()=>api.answerCallbackQuery({callback_query_id:q.id}));
    if (!id || q.from.is_bot || ch?.type!=='private' || ch.id!==id) return;
    return guarded(id,async t=>{
      const data=q.data || '';
      if (data==='lang') return language(id,t);
      if (data==='demo') return request(id,readLink(demo),t);
      if (data==='help') return send(id,t('help'));
      if (data==='admin' || data==='toggle') return admin(id,t,data==='toggle');
      if (/^l:(ru|en|uz)$/.test(data)) {
        const lang=data.slice(2);
        await kv.set('lang:'+id,lang);await cache.set('lang:'+id,lang,life);
        return welcome(id,k=>msg(lang,k));
      }
      // Deduplicate a double tap without blocking an unrelated post in this chat.
      const lock='busy:'+id+':'+(/^m:([a-z0-9]{4,25}):/.exec(data)?.[1] || 'menu')+
        (/^m:\w+:d\d+$/.test(data)?':doc':'');
      if (!await cache.add(lock,q.id,{ttl:20})) fail('busy');
      try {return await handleAction(id,data,t,q.message);}
      finally {if (await cache.get(lock)===q.id) await cache.delete(lock);}
    });
  }
  return {message,callback};
}
