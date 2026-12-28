// Public media only. Source-specific metadata is never evaluated as code.
const stop=code=>{throw new Error(code);};
export const MAX_VIDEO=50_000_000;
export const CHUNK=10_000_000;

// Instagram can give a static image element with contextJSON=null. The
// square OpenGraph crop and the author's avatar are not the post image.
export function staticPhoto(body,src,{readLink,allowedMedia,decode}) {
  if(!src.url.includes('/p/') || /"is(?:RichEmbed|Sidecar|ProfileEmbed)"\s*:\s*true|<video\b/i.test(body))
    stop('missing');
  if(/"(?:is_private|is_age_restricted|is_sensitive)"\s*:\s*true|"can_download"\s*:\s*false/.test(body))
    stop('restricted');
  const attr=(tag,name)=>new RegExp('\\s'+name+'\\s*=\\s*(["\\x27])([\\s\\S]*?)\\1','i').exec(tag)?.[2] || '';
  for(const a of body.matchAll(/<a\b[^>]{0,4096}>/gi)){
    if(!attr(a[0],'class').split(/\s+/).includes('EmbeddedMedia')) continue;
    let link;
    try{link=readLink(decode(attr(a[0],'href')));}catch{stop('missing');}
    if(link.site!=='ig'||link.id!==src.id||!link.url.includes('/p/')) stop('missing');
    const start=a.index+a[0].length,end=body.indexOf('</a>',start);
    if(end<start||end-start>80000) stop('missing');
    const img=body.slice(start,end).match(/<img\b[^>]*>/i)?.[0];
    if(!img||!attr(img,'class').split(/\s+/).includes('EmbeddedMediaImage')) stop('missing');
    const good=u=>allowedMedia('ig',u) && !/profile_pic|rsrc\.php|\/t51\.2885-19\//i.test(u);
    const choices=[];
    for(const pair of decode(attr(img,'srcset')).matchAll(/(?:^|,)\s*(https:\/\/[^\s]+?)\s+(\d{2,5})w(?=\s*(?:,|$))/gi)) {
      if(good(pair[1])) choices.push({url:pair[1],w:Number(pair[2])});
    }
    choices.sort((a,b)=>b.w-a.w);
    const url=choices[0]?.url || decode(attr(img,'src'));
    if(!good(url)) stop('missing');
    const display=choices.find(x=>x.w<=1600)?.url;
    return {type:'photo',url,...(display && display!==url?{display}:{})};
  }
  stop('missing');
}

// Only show an explicit, single publisher download link from the description.
// It is a separate, attributed choice. The user must select it before any fetch.
export function publisherLink(description,readLink) {
  const links=new Map();
  for (const line of String(description||'').slice(0,6000).split(/\r?\n/)) {
    const m=/^\s*(?:download(?: (?:the )?(?:video|mp4|original|file))?|скачать(?: (?:видео|mp4|оригинал))?|yuklab olish)\s*[:—-]?\s*(https:\/\/[^\s]+\.mp4)\s*$/i.exec(line);
    if(!m) continue;
    if(links.size || !readLink) return;
    try {
      const f=readLink(m[1]);
      if (f.site!=='file'||f.url!==m[1]) return;
      const host=f.url.split('/')[2];
      links.set(f.url,{url:f.url,host});
    } catch {return;}
  }
  return links.values().next().value;
}

// Only accept a progressive, clear MP4 with both tracks from the correct video.
// An optimistic player entry is not proof that a CDN will deliver it.
export function player(html,src,{embedded,allowedMedia,clean,vid,size,best,list,readLink}) {
  const d=embedded(html,/(?:ytInitialPlayerResponse\s*=\s*|["']ytInitialPlayerResponse["']\s*:\s*)/);
  if(d?.playabilityStatus?.status && d.playabilityStatus.status!=='OK') stop('restricted');
  if(!d||d.videoDetails?.videoId!==src.id) stop('missing');
  const v=d.videoDetails;
  if(d.playabilityStatus?.status!=='OK'||v.isPrivate||v.isLive||v.isUpcoming||v.isAgeRestricted||
     d.microformat?.playerMicroformatRenderer?.isFamilySafe===false) stop('restricted');
  const cover=best(v.thumbnail?.thumbnails)?.url;
  const result={items:[],variants:[],more:false,cover:allowedMedia('yt',cover)?cover:''};
  const published=publisherLink(v.shortDescription,readLink);
  if(published)result.published=published;
  const formats=list(d.streamingData?.formats).filter(f=>f?.url && !f.signatureCipher && !f.cipher &&
    !f.drmFamilies && !f.drmTrackType && !f.isDrc && !f.isLive && /^video\/mp4(?:;|$)/i.test(f.mimeType) &&
    (f.audioQuality || f.audioSampleRate || /mp4a/i.test(f.mimeType)) &&
    /^https:\/\/(?:[a-z0-9-]+\.)*googlevideo\.com\//i.test(f.url) && allowedMedia('yt',f.url));
  const usable=formats.filter(f=>f.contentLength==null ||
    (Number.isSafeInteger(+f.contentLength) && +f.contentLength>0 && +f.contentLength<=MAX_VIDEO));
  if(usable.length) {
    const media=clean('yt',[],usable.map(f=>vid(f.url,size(f.width,f.height),f.contentLength)));
    result.variants=media.variants;
  } else if(formats.length) result.reason='ytBig';
  if(+v.lengthSeconds>0) result.seconds=+v.lengthSeconds;
  return result;
}
export async function publicVideo(src,get,getJSON,helpers) {
  const {readLink,allowedMedia,split,ends}=helpers;
  const shortPage='https://www.youtube.com/shorts/'+src.id;
  async function fromPage(url) {
    const r=await get(url,'text/html','youtube.com');
    if(r.url && r.url!==url) {
      let dest;
      try{dest=readLink(r.url);}catch{stop('restricted');}
      if(dest.id!==src.id||dest.site!=='yt')stop('missing');
    }
    const h=await r.text();
    if(h.length>7000000)stop('missing');
    return player(h,src,helpers);
  }
  const read=async url=>{
    try{return await fromPage(url);}
    catch(e){if(e.message!=='missing')throw e;return {items:[],variants:[],more:false};}
  };
  // Preserve the native Shorts player. Normal watch pages can omit its MP4.
  let info=await read(src.shorts?shortPage:src.url);
  if(!info.variants.length && !info.reason && (src.shorts || info.seconds<=180)) {
    const second=await read(src.shorts?src.url:shortPage);
    const published=info.published || second.published;
    if(second.variants.length || second.reason || !info.cover)info=second;
    if(published)info.published=published;
  }
  if(info.variants.length || info.cover || info.reason || info.published) return info;
  try {
    const o=await getJSON('https://www.youtube.com/oembed?url='+encodeURIComponent(src.url)+'&format=json','youtube.com');
    const cover=o?.thumbnail_url;
    if(o?.provider_name==='YouTube' && allowedMedia('yt',cover) &&
       ends(split(cover).host,'ytimg.com') && split(cover).path.split('/')[2]===src.id) info.cover=cover;
  }catch(e){if(['restricted','slow'].includes(e.message))throw e;}
  return info;
}

// Validate the actual MP4 container. Never send an error page, a partial clip,
// or a video-only stream as a complete YouTube download.
export function checkMovie(bytes,requireAudio=true) {
  if(bytes.length<32)stop('upload');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const kind=at=>String.fromCharCode(...bytes.subarray(at,at+4));
  let count=0,mdat=false,audio=false,video=false;
  const walk=(lo,hi,path)=>{
    for(let i=lo;i<hi;){
      if(++count>10000 || i+8>hi)stop('upload');
      let size=view.getUint32(i),p=i+8;
      const tag=kind(i+4);
      if(size===1){
        if(i+16>hi || view.getUint32(i+8)!==0)stop('upload');
        size=view.getUint32(i+12);p+=8;
      }else if(!size)size=hi-i;
      const end=i+size;
      if(end<p||end>hi)stop('upload');
      if(!path && tag==='mdat' && end>p)mdat=true;
      if(tag==='pssh')stop('restricted');
      if(tag===['moov','trak','mdia'][path])walk(p,end,path+1);
      else if(path===3 && tag==='hdlr' && p+12<=end) {
        if(kind(p+8)==='soun')audio=true;
        if(kind(p+8)==='vide')video=true;
      }
      i=end;
    }
  };
  if(kind(4)!=='ftyp')stop('upload');
  walk(0,bytes.length,0);
  if(!video||requireAudio&&!audio||!mdat)stop('upload');
}

// Telegram Serverless limits a single fetch response to 30 MB. Read larger
// files with ordinary HTTP ranges on servers that explicitly support them.
// Check the length and position of every response before joining it.
export async function fetchMovie(fetch,url,bytes,readBytes,acceptURL,requireAudio=true,progress) {
  if(!acceptURL(url))stop('upload');
  if(bytes>MAX_VIDEO)stop('big');
  let total=bytes||0,pos=0,out,etag;
  for(let part=0;part<6;part++) {
    const useRange=!!pos || !total || total>27_000_000;
    const end=Math.min(total||MAX_VIDEO,pos+CHUNK)-1;
    const headers=useRange?{Range:'bytes='+pos+'-'+end}:{};
    if(etag)headers['If-Range']=etag;
    let r;
    try {r=await fetch(url,{headers});}catch{stop('ytTransport');}
    if(r.url && !acceptURL(r.url))stop('upload');
    if(r.status===429)stop('slow');
    if([401,403,451].includes(r.status))stop('restricted');
    if(!r.ok)stop('ytTransport');
    if(/text\/|json|mpegurl|dash\+xml/i.test(r.headers.get('content-type')||''))stop('upload');
    const tag=r.headers.get('etag');
    if(etag && tag && tag!==etag)stop('upload');
    if(tag && /^"[^"\r\n]{1,180}"$/.test(tag))etag=tag;
    if(r.status===200) {
      if(pos)stop('upload');
      const data=await readBytes(r,Math.min(30_000_000,total||MAX_VIDEO));
      if(total && total!==data.length)stop('upload');
      out=data;break;
    }
    if(r.status!==206)stop('upload');
    const m=/^bytes (\d+)-(\d+)\/(\d+)$/i.exec(r.headers.get('content-range')||'');
    if(!m || Number(m[1])!==pos || Number(m[2])<pos || Number(m[2])>end ||
       Number(m[3])<=Number(m[2]) || total && total!==Number(m[3]))stop('upload');
    total=Number(m[3]);
    if(total>MAX_VIDEO)stop('big');
    const n=Number(m[2])-pos+1;
    if(!out)out=new Uint8Array(total);
    const target=out.subarray(pos,pos+n);
    // Fill the final buffer in place. Avoid buffering a second copy of a range.
    if(typeof r.arrayBuffer!=='function' && r.body?.[Symbol.asyncIterator]){
      let offset=0;
      for await(const chunk of r.body){
        if(!(chunk instanceof Uint8Array) || offset+chunk.length>n)stop('upload');
        target.set(chunk,offset);
        offset+=chunk.length;
      }
      if(offset!==n)stop('upload');
    } else {
      const data=await readBytes(r,n);
      if(data.length!==n)stop('upload');
      target.set(data);
    }
    pos+=n;
    if(progress && pos<total)await progress(pos,total);
    if(pos===total)break;
  }
  if(!out || pos && pos!==total)stop('upload');
  checkMovie(out,requireAudio);
  if(progress)await progress(out.length,out.length);
  return out;
}

// Source usage and media messages.
export const guidance={
  welcome:[
    'Пришли ссылку на одну открытую публикацию. Я покажу, что можно сохранить.\n\nИспользуй свои материалы или те, которые разрешено скачивать.',
    'Send one public post link to see the available files.\n\nOnly save your own media or content you have permission to download.',
    'Bitta ochiq post havolasini yubor. Qaysi fayllarni saqlash mumkinligini ko‘rsataman.\n\nFaqat o‘zingga tegishli yoki yuklab olishga ruxsat berilgan materiallarni saqla.'
  ],
  help:[
    'Принимаю открытые посты Instagram, YouTube (включая фото и Shorts), TikTok, X, Pixiv, Pinterest, Reddit и Facebook.\n\n/test — пример\n/lang — язык\n/id — ID\n/forget — сброс\n\nID поста X получает FxEmbed, остальные ссылки идут на свой сайт. Кнопки работают 10 минут. Не присылай пароли и токены.',
    'Send a public post from Instagram, YouTube (photos or Shorts too), TikTok, X, Pixiv, Pinterest, Reddit or Facebook.\n\n/test — demo\n/lang — language\n/id — ID\n/forget — reset\n\nX post IDs go to FxEmbed. Other links go to their site. Buttons expire in 10 minutes. Never send passwords or tokens.',
    'Instagram, YouTube (rasmlar va Shorts ham), TikTok, X, Pixiv, Pinterest, Reddit yoki Facebook ochiq postini yubor.\n\n/test — misol\n/lang — til\n/id — ID\n/forget — tiklash\n\nX post ID raqami FxEmbed, qolgan havolalar asl saytga yuboriladi. Tugmalar 10 daqiqa ishlaydi. Parol va token yuborma.'
  ],
  yt:['Нет готового MP4 со звуком. Свой ролик можно сохранить через YouTube Studio.','No combined MP4 available. Use YouTube Studio for your own upload.','Ovozli MP4 topilmadi. O‘z videongni YouTube Studio orqali saqlashing mumkin.'],
  ytFirst:['Проверяю, есть ли MP4 со звуком.','Checking for an MP4 with sound.','Ovozli MP4 borligini tekshiryapman.'],
  big:['Файл слишком большой для этого режима. Выбери меньшее качество.','Too large for this mode. Try a lower quality.','Fayl juda katta. Pastroq sifatni tanla.'],
  upload:['Telegram не получил файл. Пришли пост заново или выбери другой формат.','Telegram could not get the file. Resend the post or try another quality.','Telegram faylni ololmadi. Postni qayta yubor yoki boshqa sifatni tanla.'],
  separate:['Не удалось отправить альбом. Нажми на номер файла в меню выше.','Could not send the album. Tap individual numbers above.','Albom yuborilmadi. Yuqoridagi fayl raqamini tanla.'],
  direct:['Открыть файл','Open file','Faylni ochish'],
  reset:['Настройки сброшены. Старые кнопки отключены.','Preferences reset. Old buttons are disabled.','Sozlamalar tiklandi. Eski tugmalar o‘chirildi.'],
  helper:['Дополнительный модуль владельца получит ссылку. Выбери верхнюю границу качества.','The owner’s extra service will get the link. Pick a quality limit.','Havola egasining qo‘shimcha xizmatiga yuboriladi. Sifat chegarasini tanla.'],
  cap:['До','Up to','Ko‘pi bilan'],
  wait:['Видео готовится. Проверь через несколько секунд.','Preparing video. Check again in a few seconds.','Video tayyorlanmoqda. Bir necha soniyadan keyin tekshir.'],
  check:['Проверить готовность','Check video','Tekshirish'],
  service:['Дополнительный модуль недоступен. При первом запуске подожди минуту и повтори.','Extra service unavailable. Wait a minute on cold start and retry.','Xizmatga ulanib bo‘lmadi. Bir daqiqadan keyin qayta urin.'],
  working:['Загружаю MP4. Если загрузка прервётся, открой «Публикация».','Loading MP4. If interrupted, open the source.','MP4 yuklanmoqda. To‘xtasa, manbani och.'],
  published:['MP4 из описания','MP4 in description','Tavsifdagi MP4'],
  ytDenied:['YouTube ограничил доступ к файлу. Если плеер появился, открой его в Telegram.','YouTube denied the file request. Open the player if available.','YouTube faylga ruxsat bermadi. Pleyer bo‘lsa, uni och.'],
  ytTransport:['Не удалось загрузить видео с сервера YouTube. Если плеер доступен, открой его в Telegram.','Could not load the YouTube file. Open the player if available.','YouTube videosi yuklanmadi. Pleyer bo‘lsa, uni och.'],
  ytFormat:['Не получил целый MP4 со звуком. Можно открыть плеер в Telegram.','No complete MP4 with sound. Use the Telegram player.','To‘liq ovozli MP4 topilmadi. Pleyerni och.'],
  ytSent:['Видео отправлено в чат.','Video sent to chat.','Video yuborildi.'],
  ytUnavailable:['YouTube не отдал этот MP4. Можно открыть ролик в плеере или прислать другую ссылку.','YouTube did not provide the MP4. Use the player or try another link.','YouTube MP4 faylni bermadi. Pleyerni och yoki boshqa havolani yubor.'],
  ytBig:['Видео больше 50 МБ. Попробуй другой ролик или меньшее качество.','Video exceeds 50 MB. Try a smaller video or lower quality.','Video 50 MB dan katta. Kichikroq video yoki pastroq sifatni tanla.'],
  noLink:['Для скачивания пришли ссылку на пост. По скриншоту я не могу найти оригинал.','Send the post link. A screenshot does not identify the original.','Post havolasini yubor. Skrinshotdan asl rasmni topa olmayman.']
};

// Only the existing card for a direct publisher file is edited. Keep the
// original source and all its buttons available even if processing times out.
export function transferStatus(api,id,message,t) {
  if(!message?.message_id || !message.reply_markup?.inline_keyboard)return;
  const mb=x=>(x/1e6).toFixed(1);
  let last=0;
  return async (n,total)=>{
    if(n>0 && n!==total && Date.now()-last<1800 && last)return;
    if(n>0)last=Date.now();
    const text=n===-1?'✓ '+t('ytSent'):n===-2?t('upload'):n>0?
      (n===total?'↑ ':'↓ ')+mb(n)+' / '+mb(total)+' MB':t('working');
    try {
      await api.editMessageText({chat_id:id,message_id:message.message_id,text,
        reply_markup:message.reply_markup,link_preview_options:{is_disabled:true}});
    }catch{} // Status updates are best effort and never retry a file upload.
  };
}
