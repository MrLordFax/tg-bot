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
  welcome:[
    'Пришли ссылку на одну открытую публикацию. Я покажу, что можно сохранить.\n\nИспользуй свои материалы или те, которые разрешено скачивать.',
    'Send one public post link to see the available files.\n\nOnly save your own media or content you have permission to download.',
    'Bitta ochiq post havolasini yubor. Qaysi fayllarni saqlash mumkinligini ko‘rsataman.\n\nFaqat o‘zingga tegishli yoki yuklab olishga ruxsat berilgan materiallarni saqla.'
  ],
  help:[
    'Принимаю ссылки на Instagram, YouTube и Shorts, TikTok, X, Pixiv, Pinterest, Reddit и Facebook. Вставь ссылку на пост, а не профиль. Сайты могут не отдавать файлы без входа.\n\n/test — пример видео\n/lang — язык\n/id — твой ID\n/forget — сброс языка и кнопок\n\nДля X передаю номер поста в FxEmbed. Другие ссылки обрабатывает площадка. Кнопки действуют 10 минут. Не присылай пароли или токены.',
    'Send an Instagram, YouTube or Shorts, TikTok, X, Pixiv, Pinterest, Reddit or Facebook post. Some sites do not provide files without login.\n\n/test — demo video\n/lang — language\n/id — your ID\n/forget — reset language and buttons\n\nX post IDs go to FxEmbed. Other links go to the original site. Buttons last 10 minutes. Never send passwords or tokens.',
    'Instagram, YouTube yoki Shorts, TikTok, X, Pixiv, Pinterest, Reddit yoki Facebook postini yubor. Ba’zi saytlar akkauntsiz fayl bermaydi.\n\n/test — sinov videosi\n/lang — til\n/id — ID raqaming\n/forget — til va tugmalarni tiklash\n\nX posti ID raqami FxEmbed xizmatiga, boshqa havolalar asl saytga yuboriladi. Tugmalar 10 daqiqa ishlaydi. Parol va token yuborma.'
  ],
  try:['Проверить на примере','Try a demo','Sinab ko‘rish'],
  how:['Как пользоваться','How to use','Qo‘llanma'],
  lang:['Выбери язык','Choose a language','Tilni tanla'],
  access:['Бот в личном режиме.','Personal access only.','Bot shaxsiy rejimda.'],
  bad:['Нужна прямая ссылка на публикацию с https://. Скопируй её через «Поделиться».','Send an https:// link to a post. Use Share → Copy link.','Postga https:// havola yubor. Ulashish → Havolani nusxalash.'],
  one:['Пришли одну ссылку за раз.','Send one link at a time.','Bitta havola yubor.'],
  restricted:['Доступ ограничен. Проверь, открывается ли пост без входа.','Access restricted. Check if the post is public.','Kirish cheklangan. Post ochiq ekanini tekshir.'],
  missing:['Страница не отдала файл. Попробуй другую открытую публикацию.','No file was available. Try another public post.','Fayl topilmadi. Boshqa ochiq postni sinab ko‘r.'],
  yt:['Нет готового MP4 со звуком. Свой ролик можно сохранить через YouTube Studio.','No combined MP4 available. Use YouTube Studio for your own upload.','Ovozli MP4 topilmadi. O‘z videongni YouTube Studio orqali saqlashing mumkin.'],
  ytFirst:['Если YouTube отдаст MP4 со звуком, здесь появится кнопка загрузки. Свои ролики можно скачать в YouTube Studio.','If YouTube provides an MP4 with audio, a download button will appear here. Use YouTube Studio for your own uploads.','YouTube ovozli MP4 taqdim etsa, yuklash tugmasi shu yerda chiqadi. O‘z videolaringni YouTube Studio orqali yuklab ol.'],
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
  big:['Файл слишком большой для этого режима. Выбери меньшее качество.','Too large for this mode. Try a lower quality.','Fayl juda katta. Pastroq sifatni tanla.'],
  upload:['Telegram не получил файл. Ссылка могла истечь. Пришли пост ещё раз или выбери другое качество.','Telegram could not get the file. Resend the post or try another quality.','Telegram faylni ololmadi. Postni qayta yubor yoki boshqa sifatni tanla.'],
  separate:['Не удалось отправить альбом. Нажми на номер файла в меню выше.','Could not send the album. Tap individual numbers above.','Albom yuborilmadi. Yuqoridagi fayl raqamini tanla.'],
  direct:['Открыть файл','Open file','Faylni ochish'],
  reset:['Настройки сброшены. Старые кнопки отключены.','Preferences reset. Old buttons are disabled.','Sozlamalar tiklandi. Eski tugmalar o‘chirildi.'],
  helper:['Дополнительный модуль владельца получит ссылку. Выбери верхнюю границу качества.','The owner’s extra service will get the link. Pick a quality limit.','Havola egasining qo‘shimcha xizmatiga yuboriladi. Sifat chegarasini tanla.'],
  cap:['До','Up to','Ko‘pi bilan'],
  wait:['Видео готовится. Проверь через несколько секунд.','Preparing video. Check again in a few seconds.','Video tayyorlanmoqda. Bir necha soniyadan keyin tekshir.'],
  check:['Проверить готовность','Check video','Tekshirish'],
  service:['Дополнительный модуль недоступен. При первом запуске подожди минуту и повтори.','Extra service unavailable. Wait a minute on cold start and retry.','Xizmatga ulanib bo‘lmadi. Bir daqiqadan keyin qayta urin.'],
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
    const body=[s.src.shorts?'YouTube Shorts':labels[s.src.site]];
    if (s.preview) body.push(t('preview'));
    if (s.silent) body.push(t('silent'));
    if (s.more) body.push(t('more'));
    if (s.variants.length) {
      kb.push(...rows(s.variants.map((f,i)=>act('↓ '+nameFor(f,t)+renderSize(f.bytes),'q'+i))));
    } else if (s.items.length===1) {
      const f=s.items[0];
      const row=[act('↓ '+t(f.type),'i0')];
      if (f.type==='photo') row.push(act(t('file'),'d0'));
      kb.push(row);
    } else if (s.items.length) {
      const page=s.items.slice(offset,offset+5);
      body.push(t('album')+' · '+s.items.length);
      if (page.length>1) kb.push([act('↓ '+t('album')+' '+(offset+1)+'–'+(offset+page.length),'a'+offset)]);
      kb.push(page.map((f,i)=>act((f.type==='video'?'▶ ':'▧ ')+(offset+i+1),'i'+(offset+i))));
      if (offset+5<s.items.length) kb.push([act(t('next')+' →','n'+(offset+5))]);
    } else body.push(t(s.reason || (s.src.site==='yt'?'yt':s.src.site==='ig'&&s.cover?'poster':'missing')));
    if (s.cover) kb.push([act(t('cover'),'cover')]);
    if (!s.reason && allowedHelper(cfg,id,s.src) && !s.job && (!s.items.length || s.preview)) {
      body.push(t('helper'));
      kb.push(...rows([360,480,720,1080].map(q=>act(t('cap')+' '+q+'p','h'+q))));
    }
    if (s.src.site==='yt' && !s.variants.length) kb.push([link('YouTube Studio','https://studio.youtube.com/')]);
    kb.push([link(t('source'),s.src.url),act('× '+t('close'),'close')]);
    if(s.src.site==='yt') {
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
      if (first && ['restricted','slow'].includes(e.message)) {
        await count('errors');
        s={src,items:[],variants:[],reason:e.message};
      } else if (e.message==='missing' && (['yt','ig'].includes(src.site) || allowedHelper(cfg,id,src)))
        s={src,items:[],variants:[]};
      else throw e;
    }
    if (first?.message_id) {
      const k=first.reply_markup?.inline_keyboard?.at(-1)?.at(-1)?.callback_data?.split(':')[1];
      if (k && !await cache.get(sessionKey(id,k))) return;
      if(k) await cache.delete(sessionKey(id,k));
    }
    return menu(id,s,t,0,first?.message_id);
  }
  async function download(src,f,asDoc=false) {
    if (!allowedMedia(src.site,f.url)) fail('upload');
    const lim=f.type==='photo' && !asDoc ? 9500000 : 28000000;
    if (f.bytes>lim) fail('big');
    const ref={px:'https://www.pixiv.net/',tt:'https://www.tiktok.com/',ig:'https://www.instagram.com/'}[src.site];
    const headers=ref?{Referer:ref}:{};
    const urls=src.site==='tt'?[f.url,...(f.mirrors||[]).slice(0,2)]:[f.url];
    let r;
    for(const url of urls) {
      if (!allowedMedia(src.site,url)) fail('upload');
      r=await fetch(url,{headers});
      if (r.url && !allowedMedia(src.site,r.url)) fail('upload');
      if (r.status===429) fail('slow');
      if ([401,403,451].includes(r.status)) fail(src.site==='tt'?'ttFile':'restricted');
      if (r.ok || ![404,410,500,502,503,504].includes(r.status)) break;
    }
    const bytes=await readBytes(r,lim), [ext,type]=sniff(bytes,f.type);
    return new InputFile(bytes,src.site+'-'+src.id+'.'+ext,{type});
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
  async function deliver(id,s,f,index,t,doc=false) {
    checkFile(s,f);
    const type=doc?'document':f.type;
    const method={video:'sendVideo',photo:'sendPhoto',document:'sendDocument'}[type];
    const post=file=>api[method]({chat_id:id,[type]:file,...(type==='video'?{supports_streaming:true}:{})});
    const old=await remembered(id,s,f,index,type);
    let result;
    if (old) {
      try {result=await post(old);}
      catch(e) {if (e.code!==400) throw e;}
      if (result) {await count('cached');await count('files');return;}
    }
    if (!doc && s.src.site!=='tt' && !(f.bytes>19000000)) {
      try {result=await post(f.url);}
      catch(e) {if (e.code!==400) throw e;}
    }
    if (!result) {
      try {
        if (s.job) fail('upload');
        result=await post(await download(s.src,f,doc));
      } catch(e) {
        if (e.code===429 || ['slow','restricted','ttFile'].includes(e.message)) throw e;
        await count('errors');
        const kb=[];
        if (f.url.length<1800 && s.src.site!=='px') kb.push([link(t('direct'),f.url)]);
        kb.push([link(t('source'),s.src.url)]);
        return send(id,t(e.message==='big'?'big':'upload'),kb);
      }
    }
    await remember(id,s,f,index,type,result);
    await count('files');
  }
  async function album(id,s,offset,t) {
    const part=s.items.slice(offset,offset+5);
    if (part.length<2) fail('gone');
    const media=[];
    let hits=0,bytes=0;
    for (let i=0;i<part.length;i++) {
      const f=part[i];
      checkFile(s,f);
      let file=await remembered(id,s,f,'i'+(i+offset),f.type);
      if (file) hits++;
      else if (s.src.site==='px') {
        let blob;
        try { blob=await download(s.src,f); } catch { return send(id,t('separate')); }
        bytes+=blob.bytes?.length || 9500000;
        if (bytes>27000000) return send(id,t('separate'));
        file=blob;
      } else file=f.url;
      media.push(asMedia(f.type,file));
    }
    let result;
    try { result=await api.sendMediaGroup({chat_id:id,media}); }
    catch (e) {
      if (e.code!==400) throw e;
      // Telegram rejected the album. Offer the existing numbered buttons instead of
      // blindly resending any files after an ambiguous network failure.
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
  async function handleAction(id,data,t) {
    const m=/^m:([a-z0-9]{4,25}):(close|cover|check|[aqidnh]\d{1,4})$/.exec(data);
    if (!m) fail('gone');
    const [,k,act]=m, key=sessionKey(id,k), s=await cache.get(key);
    if (!s || s.version!==((await cache.get('v:'+id))||0)) fail('gone');
    if (act==='close') {await cache.delete(key);return send(id,t('closed'));}
    if (act==='check' || act[0]==='h') return helper(id,s,k,act,t);
    if (act==='cover' && s.cover) return deliver(id,s,{type:'photo',url:s.cover},'cover',t);
    const i=Number(act.slice(1)), op=act[0];
    if (op==='n' && i<s.items.length) return menu(id,s,t,i);
    if (op==='a') return album(id,s,i,t);
    const f=op==='q'?s.variants[i]:s.items[i];
    if (!f || !['q','i','d'].includes(op) || (op==='d' && f.type!=='photo')) fail('gone');
    return deliver(id,s,f,act,t,op==='d');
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
      return request(id,readLink(cmd==='/test'?demo:input),t);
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
      const lock='busy:'+id+':'+(/^m:([a-z0-9]{4,25}):/.exec(data)?.[1] || 'menu');
      if (!await cache.add(lock,q.id,{ttl:50})) fail('busy');
      try {return await handleAction(id,data,t);}
      finally {if (await cache.get(lock)===q.id) await cache.delete(lock);}
    });
  }
  return {message,callback};
}
