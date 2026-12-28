import {publicVideo,staticPhoto} from './media.js';
// Only canonical public post URLs go to a source. There is no generic URL fetcher.
export const demo = 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4';
export const labels = {
  yt:'YouTube', yp:'YouTube', ig:'Instagram', tt:'TikTok', x:'X', px:'Pixiv',
  pin:'Pinterest', rd:'Reddit', fb:'Facebook', file:'Media'
};
export const fail = code => { throw new Error(code); };
const list = x => Array.isArray(x) ? x : [];
const ends = (host, root) => host === root || host.endsWith('.' + root);
const roots = {
  x:['twimg.com'], ig:['cdninstagram.com','fbcdn.net'], fb:['fbcdn.net'],
  yt:['googlevideo.com','ytimg.com'], px:['pximg.net'], pin:['pinimg.com'],
  yp:['yt3.ggpht.com','yt3.googleusercontent.com','yt4.ggpht.com'],
  rd:['redd.it','redditmedia.com'], file:['assets.science.nasa.gov','download.blender.org','upload.wikimedia.org','interactive-examples.mdn.mozilla.net','developer.mozilla.org'],
  tt:['tiktokcdn.com','tiktokcdn-us.com','tiktokcdn-eu.com','tiktokv.com','tiktok.com','tiktokcdn-in.com','byteoversea.com','ibytedtos.com','muscdn.com','tiktokv.us','tiktokcdn-us.net','tiktokcdn-eu.net']
};

// No dependency on browser globals such as URL or document in the V8 runtime.
function split(s) {
  if (typeof s !== 'string' || s.length > 6144 || /[\x00-\x20\x7f\\<>"`]/.test(s)) return null;
  const m = /^https:\/\/([a-z0-9.-]+)(\/[^?#]*)?(?:\?([^#]*))?(?:#[^#]*)?$/i.exec(s);
  if (!m || m[1].includes('..') || m[1].endsWith('.') || m[1].startsWith('.')) return null;
  return { host:m[1].toLowerCase(), path:m[2] || '/', q:m[3] || '' };
}
export function allowedMedia(site, url) {
  const a = split(url);
  return !!(a && roots[site]?.some(r => ends(a.host, r))
    && !/\.(?:html?|m3u8|mpd|js|svg)$/i.test(a.path));
}
export function readLink(input) {
  const links = String(input || '').match(/https?:\/\/[^\s<>"«»]+/gi) || [];
  if (links.length !== 1) fail(links.length ? 'one' : 'bad');
  const url = links[0].replace(/[,.!?;:…\])}]+$/gu,'').replace(/^http:/i,'https:');
  const a = split(url);
  if (!a || url.length > 2048) fail('bad');
  const h = a.host.replace(/^(?:www|mobile|m)\./,''), p = a.path.replace(/\/+$/,'');
  const post = (site,id,link,short=false) => ({ site,id,url:link,short });
  let m;
  if (h==='youtube.com') {
    const id=/^\/post\/([\w-]+)$/.exec(p)?.[1] ||
      (/\/(?:community|posts)$/.test(p) && /(?:^|&)lb=([\w-]+)(?:&|$)/.exec(a.q)?.[1]);
    if (id && /^Ug[\w-]{16,62}$/.test(id)) return post('yp',id,'https://www.youtube.com/post/'+id);
  }
  if (h === 'youtu.be' || ['youtube.com','music.youtube.com','youtube-nocookie.com'].includes(h)) {
    const id = h === 'youtu.be' ? p.slice(1) : p === '/watch' ? a.q.match(/(?:^|&)v=([^&]+)/)?.[1]
      : p.match(/^\/(?:shorts|embed|live)\/([\w-]+)$/)?.[1];
    if (id && /^[\w-]{11}$/.test(id)) {
      const src=post('yt',id,'https://www.youtube.com/watch?v='+id);
      if (p.startsWith('/shorts/')) src.shorts=true;
      return src;
    }
  }
  if (['x.com','twitter.com'].includes(h) &&
      (m = /^\/(?:\w{1,20}|i\/web)\/status\/(\d{2,20})(?:\/(?:photo|video)\/\d+)?$/.exec(p)))
    return post('x',m[1],'https://x.com/i/web/status/'+m[1]);
  if (['instagram.com','instagr.am'].includes(h)) {
    m = /^\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]{4,32})$/.exec(p);
    if (m) return post('ig',m[2],'https://www.instagram.com/'+(m[1]==='reels'?'reel':m[1])+'/'+m[2]+'/');
    if (/^\/share\/(?:reel\/|p\/)?[\w-]{4,64}$/.test(p)) return post('ig','share','https://www.instagram.com'+p+'/',true);
  }
  if (h === 'tiktok.com' && (m = /^\/@[\w.]{1,64}\/(?:video|photo)\/(\d{8,24})$/.exec(p)))
    return post('tt',m[1],'https://www.tiktok.com'+p);
  if ((['vm.tiktok.com','vt.tiktok.com'].includes(h) && /^\/[\w-]{4,64}$/.test(p))
      || (h==='tiktok.com' && /^\/t\/[\w-]{4,64}$/.test(p)))
    return post('tt','short','https://'+a.host+p+'/',true);
  if (h==='pixiv.net') {
    const id = /^\/(?:[a-z]{2}\/)?artworks\/(\d{1,13})$/.exec(p)?.[1]
      || (p==='/member_illust.php' && /(?:^|&)illust_id=(\d{1,13})(?:&|$)/.exec(a.q)?.[1]);
    if (id) return post('px',id,'https://www.pixiv.net/artworks/'+id);
  }
  if (/^(?:[a-z]{2}\.)?pinterest\.(?:com|ru|de|co\.uk|ca|fr|it|es|jp|com\.au|ch|nz|at|pt|co\.kr)$/.test(h)
      && (m = /^\/pin\/(?:[\w-]+--)?(\d{5,24})$/.exec(p)))
    return post('pin',m[1],'https://www.pinterest.com/pin/'+m[1]+'/');
  if (h==='pin.it' && /^\/[\w-]{3,32}$/.test(p)) return post('pin','short','https://pin.it'+p,true);
  if (a.host==='i.redd.it' && (m=/^\/([a-z0-9]{8,24})\.(?:png|jpe?g|webp)$/i.exec(p)))
    return post('rd',m[1],'https://i.redd.it'+p);
  if (['old.reddit.com','reddit.com','redd.it'].includes(h)) {
    m = h==='redd.it' ? /^\/([a-z0-9]{4,12})$/i.exec(p)
      : /^\/(?:r\/\w+\/)?(?:comments|gallery)\/([a-z0-9]{4,12})(?:\/.*)?$/i.exec(p);
    if (m) {
      const item=post('rd',m[1].toLowerCase(),'https://www.reddit.com/comments/'+m[1].toLowerCase());
      if (/^\/r\/\w{1,32}\/comments\/\w{4,12}(?:\/[\w%-]{1,180})?$/i.test(p))
        item.page='https://www.reddit.com'+p+'/';
      return item;
    }
    if (/^\/(?:r\/\w{1,32}\/)?s\/[\w-]{4,32}$/.test(p)) return post('rd','short','https://www.reddit.com'+p,true);
  }
  if (h==='facebook.com') {
    const id = /^\/(?:reel|[\w.]+\/videos)\/(\d{4,25})$/.exec(p)?.[1]
      || (p==='/watch' && /(?:^|&)v=(\d{4,25})(?:&|$)/.exec(a.q)?.[1]);
    if (id) return post('fb',id,'https://www.facebook.com'+(p==='/watch'?'/watch/?v='+id:p+'/'));
    if (/^\/share\/[rv]\/[\w-]{3,50}$/.test(p)) return post('fb','share','https://www.facebook.com'+p+'/',true);
  }
  if (h==='fb.watch' && /^\/[\w-]{3,32}$/.test(p)) return post('fb','short','https://fb.watch'+p+'/',true);
  // Public publisher files. Do not accept redirects supplied as query strings.
  if (url==='https://'+a.host+p && !p.includes('..') && !p.includes('//') &&
      ((a.host==='assets.science.nasa.gov' && /^\/content\/dam\/science\/cds\/svs\/[a-zA-Z0-9_./-]+\.mp4$/.test(p)) ||
       (a.host==='download.blender.org' && /^\/(?:peach|durian|movies|demo)\/[a-zA-Z0-9_./-]+\.mp4$/.test(p))))
    return post('file','direct',url);
  if (url===demo || url==='https://developer.mozilla.org/shared-assets/videos/flower.mp4'
      || (a.host==='upload.wikimedia.org' && /^\/wikipedia\/commons\/[0-9a-f]\/[0-9a-f]{2}\/[^/]+\.(?:jpe?g|png|webp|mp4)$/i.test(p) && !a.q && !p.includes('..') && !/%(?:2e|2f|5c)/i.test(p) && !url.includes('#')))
    return post('file','direct',url);
  fail('bad');
}
const decode = s => String(s || '').replace(/&amp;|&#38;|&#x26;/gi,'&')
  .replace(/&#47;|&#x2f;/gi,'/').replace(/&quot;/g,'"').replace(/&#39;/g,"'");
function meta(html) {
  const out = Object.create(null);
  for (const m of html.matchAll(/<meta\b[^>]{1,8192}>/gi)) {
    const pairs = Object.create(null);
    for (const a of m[0].matchAll(/\b(property|name|content)\s*=\s*(["'])([\s\S]*?)\2/gi))
      pairs[a[1].toLowerCase()] = decode(a[3]);
    const key=(pairs.property || pairs.name || '').toLowerCase();
    if (key.startsWith('og:') && !out[key]) out[key]=pairs.content;
  }
  return out;
}
function json(s) { try { return JSON.parse(s); } catch { return null; } }
function embedded(html, marker) {
  const m = marker.exec(html);
  if (!m) return null;
  const start=m.index+m[0].length;
  if (html[start]!=='{') return null;
  let quoted=false, depth=0;
  for (let i=start;i<html.length;i++) {
    const c=html[i];
    if (quoted && c==='\\') { i++; continue; }
    if (c==='"') quoted=!quoted;
    else if (!quoted && c==='{') depth++;
    else if (!quoted && c==='}' && --depth===0) return json(html.slice(start,i+1));
  }
  return null;
}
const size = (w,h) => (w>0 && h>0 ? Math.min(w,h) : Number(h) || 0);
// Keep the source file and the chat-sized image separate, including for albums.
const photo = (url,display) => ({type:'photo',url,...(display && display!==url?{display}:{})});
const vid = (url,q=0,bytes=0) => ({type:'video',url,q:Number(q)||0,bytes:Number(bytes)||0});
const best = arr => [...list(arr)].sort((a,b)=>(b?.width||0)-(a?.width||0))[0];
const urls = a => typeof a==='string' ? [a] : list(a?.urlList || a?.UrlList || a?.url_list);
const firstUrl = a => urls(a)[0];
function blocked(obj) {
  if (obj?.is_private || obj?.isPrivate || obj?.is_age_restricted || obj?.ageRestricted ||
      obj?.is_sensitive || obj?.possibly_sensitive || obj?.is_nsfw || obj?.over_18 || obj?.is_unavailable
      || obj?.isProhibited || obj?.takeDown || obj?.privateItem || obj?.secret || obj?.forFriend ||
      obj?.is_downloadable===false || obj?.can_download===false || obj?.clips_metadata?.is_downloadable===false)
    fail('restricted');
}

// An item is one file. Alternatives are quality choices for the same video.
export function clean(site, items, variants=[]) {
  const unique = arr => {
    const seen=new Set();
    return arr.filter(x => {
      if (!x || !allowedMedia(site,x.url) || seen.has(x.url)) return false;
      seen.add(x.url); return true;
    });
  };
  const files=unique(items), choices=unique(variants).sort((a,b)=>b.q-a.q);
  const opts = choices.filter((f,i)=>choices.findIndex(x=>x.q===f.q)===i && (f.q || !i));
  if (!files.length && !opts.length) fail('missing');
  return { items:files.slice(0,20), variants:opts.slice(0,6), more:files.length>20 };
}
function twitter(d,src) {
  const t=d?.status || d?.tweet;
  if (!t || (t.id && String(t.id)!==src.id) || t.type==='tombstone') fail('missing');
  blocked(t);
  if (t.author?.protected) fail('restricted');
  const media=t.media || {};
  const all=media.all || [...list(media.photos),...list(media.videos)];
  const items=[], formats=[];
  for (const a of all) {
    if (a.type==='photo') { items.push(photo(a.url)); continue; }
    if (!['video','gif'].includes(a.type)) continue;
    const vs=list(a.formats).filter(v=>v.container==='mp4' && (!v.codec || v.codec==='h264'))
      .map(v=>vid(v.url,size(v.width,v.height),v.size));
    vs.push(vid(a.url,size(a.width,a.height),a.filesize));
    vs.sort((a,b)=>b.q-a.q);
    if (all.length===1) formats.push(...vs);
    else items.push(vs.find(v=>allowedMedia('x',v.url)));
  }
  return clean('x',items,formats);
}
function tiktok(html,src) {
  const s=embedded(html,/<script\b[^>]*\bid=["']__UNIVERSAL_DATA_FOR_REHYDRATION__["'][^>]*>\s*/i);
  const detail=s?.__DEFAULT_SCOPE__?.['webapp.video-detail'];
  const t=detail?.itemInfo?.itemStruct;
  if (!t || String(t.id)!==src.id) fail('missing');
  blocked(t);
  if (t.author?.privateAccount || t.isContentClassified || t.item_control?.can_repost===false && t.shareEnabled===false ||
      t.videoControl?.allowDownload===false || t.item_control?.can_download===false) fail('restricted');
  const photos=list(t.imagePost?.images).map(i=>photo(firstUrl(i.imageURL || i.displayImage || i.imageUrl)));
  if (photos.length) return clean('tt',photos);
  const v=t.video || {};
  const make=(addr,q,bytes)=>{
    const available=[...new Set(urls(addr).filter(url=>allowedMedia('tt',url)))];
    return {...vid(available[0],q,bytes),mirrors:available.slice(1,3)};
  };
  const vs=list(v.bitrateInfo).filter(b=>!b.Format || b.Format.toLowerCase()==='mp4')
    .sort((a,b)=>(a.CodecType==='h264'?0:1)-(b.CodecType==='h264'?0:1) || b.Bitrate-a.Bitrate)
    .map(b=>make(b.PlayAddr,size(b.PlayAddr?.Width,b.PlayAddr?.Height),b.PlayAddr?.DataSize));
  if (v.downloadAddr) vs.unshift({...make(v.downloadAddr,size(v.width,v.height)),publishedDownload:true});
  if (v.playAddr) vs.push(make(v.playAddr,size(v.width,v.height)));
  return clean('tt',[],vs);
}
function community(html,src) {
  // Only take attachments belonging to this exact post. Channel avatars and
  // Open Graph cards can use the same CDN but are not the requested pictures.
  const d=embedded(html,/(?:ytInitialData\s*=\s*|["']ytInitialData["']\s*(?::|\]\s*=)\s*)/);
  const stack=[d];
  for(let n=0;n<25000 && stack.length;n++) {
    const node=stack.pop();
    if (!node || typeof node!=='object') continue;
    const post=node.backstagePostRenderer || node.postRenderer;
    if(post && post.postId===src.id) {
      blocked(post);
      if (post.isMembersOnly || post.isPaid || post.sponsorOnlyBadge || post.isFamilySafe===false) fail('restricted');
      const a=post.backstageAttachment || post.attachment;
      const pics=list(a?.postMultiImageRenderer?.images);
      return clean('yp',(pics.length?pics:[a]).map(x=>{
        const sizes=list(x?.backstageImageRenderer?.image?.thumbnails)
          .filter(s=>allowedMedia('yp',s?.url));
        // The square tiles in an album are crops. Use the full frame.
        const frame=s=>s?.url.replace(/-c-fcrop64=1,[a-f0-9]{16}(?=-|$)/i,'');
        return photo(frame(best(sizes)),frame(best(sizes.filter(s=>Math.max(s.width,s.height)<=2048))));
      }));
    }
    for (const value of Object.values(node)) if(value && typeof value==='object') stack.push(value);
  }
  fail('missing');
}
function instaItem(node) {
  blocked(node); blocked(node.owner); blocked(node.user);
  const vv=list(node.video_versions || node.video_resources).map(v=>vid(v.url||v.src,size(v.width,v.height)));
  // The dimensions of the original post can differ from those of the public MP4.
  if (node.video_url) vv.push(vid(node.video_url));
  if (vv.length || node.is_video || node.media_type===2) return {vs:vv, item:vv.sort((a,b)=>b.q-a.q)[0]};
  return {item:photo(best(node.image_versions2?.candidates)?.url || node.display_url || node.thumbnail_src)};
}
function igContext(html) {
  // The official public embed stores a JSON string inside a second JSON object.
  // Read only that field, never evaluate scripts from the page.
  const m=/"contextJSON"\s*:\s*"/.exec(html);
  if (!m) return null;
  const at=m.index+m[0].length-1;
  for(let i=at+1;i<html.length && i-at<1500000;i++) {
    if(html[i]==='\\') { i++; continue; }
    if(html[i]!=='"') continue;
    const payload=json(json(html.slice(at,i+1)));
    const data=payload?.gql_data;
    return data?.shortcode_media || data?.xdt_shortcode_media || null;
  }
  return null;
}
function instagram(html,src) {
  const parsed=igContext(html) || embedded(html,/"(?:xdt_shortcode_media|shortcode_media)"\s*:\s*/)
      || embedded(html,/"items"\s*:\s*\[\s*/);
  if (parsed && (parsed.shortcode || parsed.code)===src.id) {
    blocked(parsed); blocked(parsed.owner); blocked(parsed.user);
    const nodes=parsed.carousel_media || parsed.edge_sidecar_to_children?.edges?.map(e=>e.node);
    if (Array.isArray(nodes) && nodes.length) return clean('ig',nodes.map(n=>instaItem(n).item));
    const a=instaItem(parsed);
    if (a.vs) {
      const out=clean('ig',[],a.vs);
      if (allowedMedia('ig',parsed.display_url)) out.cover=parsed.display_url;
      return out;
    }
    if (src.url.includes('/p/')) return clean('ig',[a.item]);
  }
  return openGraph(html,src);
}
async function igPost(html,src,get) {
  let original;
  try {
    original=instagram(html,src);
    if (!original.preview) return original;
  } catch(e) { if (e.message!=='missing') throw e; }
  const og=meta(html);
  if (og['og:url']) {
    const match=readLink(og['og:url']);
    if(match.site!=='ig' || match.id!==src.id) fail('missing');
  }
  if (/"(?:is_private|is_age_restricted|is_sensitive)"\s*:\s*true|"can_download"\s*:\s*false/.test(html)) fail('restricted');
  const target=src.url+'embed/captioned/';
  try {
    const page=await get(target,'text/html','instagram.com');
    if (page.url && page.url.split('?')[0]!==target) fail('restricted');
    const body=await page.text();
    if(body.length>7000000) fail('missing');
    const data=igContext(body);
    if (!data) return clean('ig',[staticPhoto(body,src,{readLink,allowedMedia,decode})]);
    if (data.shortcode!==src.id) fail('missing');
    return instagram(body,src);
  } catch(e) {
    if (e.message==='restricted' || e.message==='slow') throw e;
    if (original) return original;
    const cover=og['og:image:secure_url'] || og['og:image'];
    if(og['og:url'] && !src.url.includes('/p/') && allowedMedia('ig',cover) &&
      !/profile_pic|rsrc\.php|\/t51\.2885-19\//i.test(cover))
      return {items:[],variants:[],more:false,cover};
    fail('missing');
  }
}
function openGraph(html,src) {
  const m=meta(html), v=m['og:video:secure_url'] || m['og:video:url'] || m['og:video'];
  if (m['og:url']) {
    try {
      const check=readLink(m['og:url']);
      if (check.site!==src.site || check.id!==src.id) fail('missing');
    } catch { fail('missing'); }
  }
  if (v && allowedMedia(src.site,v) && (/\.mp4(?:$|\?)/i.test(v) || m['og:video:type']==='video/mp4'))
    return clean(src.site,[],[vid(v,size(m['og:video:width'],m['og:video:height']))]);
  if (v || /video/i.test(m['og:type']) || src.site==='fb' ||
      (src.site==='ig' && !src.url.includes('/p/'))) fail('missing');
  const u=m['og:image:secure_url'] || m['og:image'];
  if (!u || /profile_pic|\/profile_images\/|rsrc\.php|\/t51\.2885-19\//i.test(u)) fail('missing');
  const out=clean(src.site,[photo(u)]);
  out.preview=true;
  return out;
}
function pinterest(html,src) {
  const m=meta(html);
  if (m['og:url'] && !m['og:url'].includes('/pin/'+src.id+'/')) fail('missing');
  const data=embedded(html,/<script\b[^>]*id=["']__PWS_INITIAL_PROPS__["'][^>]*>\s*/i);
  const stack=[data];
  // Match the requested Pin, never a recommendation on the page.
  for (let n=0;n<25000 && stack.length;n++) {
    const o=stack.pop();
    if (!o || typeof o!=='object') continue;
    if (String(o.id)===src.id) {
      blocked(o);
      const vs=Object.values(o.videos?.video_list || o.videos?.videoList || {})
        .filter(v=>v && /\.mp4(?:$|\?)/i.test(v.url)).map(v=>vid(v.url,size(v.width,v.height)));
      if (vs.length) return clean('pin',[],vs);
      const orig=o.images?.orig?.url || o.images_orig?.url;
      if (orig && !o.videos && !o.is_video && !o.isVideo && !m['og:video'] && !m['og:video:url'] &&
          !/video/i.test(m['og:type'])) return clean('pin',[photo(orig)]);
    }
    for (const val of Object.values(o)) if (val && typeof val==='object') stack.push(val);
  }
  return openGraph(html,src);
}
function reddit(data,src) {
  const t=data?.[0]?.data?.children?.[0]?.data;
  if (!t || t.id!==src.id || t.removed_by_category) fail('missing');
  blocked(t);
  if (t.subreddit_type==='private' || t.quarantine) fail('restricted');
  if (t.is_gallery) return clean('rd',list(t.gallery_data?.items).map(i=>{
    const s=t.media_metadata?.[i.media_id]?.s;
    return s?.mp4?vid(decode(s.mp4)):photo(decode(s?.u));
  }));
  const v=t.secure_media?.reddit_video || t.media?.reddit_video;
  if (v?.fallback_url) return {...clean('rd',[],[vid(decode(v.fallback_url),size(v.width,v.height))]), silent:true};
  if (t.post_hint==='image' || /\.(?:png|jpe?g|webp)(?:\?|$)/i.test(t.url))
    return clean('rd',[photo(decode(t.url_overridden_by_dest || t.url),
      decode(best(t.preview?.images?.[0]?.resolutions)?.url))]);
  fail('missing');
}
async function redditPost(src,fetch) {
  if (src.url.startsWith('https://i.redd.it/')) return {src,...clean('rd',[photo(src.url)])};
  let fallback;
  const card=()=>fallback || {src,items:[],variants:[],reason:'rdCard'};
  if (src.short || src.page) {
    const r=await fetch(src.page || src.url,{headers:{Accept:'text/html'}});
    if (r.url && !ends(split(r.url)?.host || '','reddit.com')) fail('missing');
    // A network denial is different from a post marked private or adult.
    // Do not send the link to third-party resolvers. Let Telegram show its own card.
    if (r.status===403) return card();
    responseOk(r);
    const html=await r.text(), m=meta(html);
    if (/\b(?:over_18|is_nsfw)"?\s*:\s*true|<shreddit-post\b[^>]*\s(?:nsfw|quarantined|removed|is-nsfw)\b|content="adult"/i.test(html)) fail('restricted');
    const target=m['og:url'] || /<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"/i.exec(html)?.[1] || r.url || src.page;
    if (!target || src.short && target===src.url) return card();
    let dest;
    try {dest=readLink(target);} catch {fail('missing');}
    if (dest.short || dest.site!=='rd' || !dest.url.includes('/comments/')) fail('missing');
    if (!src.short && dest.id!==src.id) fail('missing');
    if (r.url && r.url!==src.url && readLink(r.url).id!==dest.id) fail('missing');
    src=dest;
    if (/name="js_challenge"|<title>Just a moment/i.test(html)) return card();
    const match=/<shreddit-post\b[^>]+>/i.exec(html),tag=match?.[0] || '';
    const valid=u=>allowedMedia('rd',u) && ['i.redd.it','preview.redd.it'].includes(split(u).host)
      && /\.(?:jpe?g|png|webp)(?:\?|$)/i.test(u) && !/blur=|obfor=|nsfw|spoiler/i.test(u);
    if (tag.includes('id="t3_'+dest.id+'"')) {
      if(tag.includes('post-type="image"')) {
        const image=decode(/\scontent-href="([^"]+)"/i.exec(tag)?.[1]);
        if (valid(image)) return {src,...clean('rd',[photo(image)])};
      }
      if(tag.includes('post-type="gallery"')) {
        const body=html.slice(match.index).split('</shreddit-post>')[0];
        const strip=/<gallery-carousel\b[\s\S]*?<\/gallery-carousel>/i.exec(body)?.[0] || '';
        const images=Array.from(strip.matchAll(/<img\b[^>]*?\ssrc="([^"]+)"/gi),m=>decode(m[1])).filter(valid);
        if (images.length>1) return {src,...clean('rd',images.map(u=>photo(u))),preview:true};
      }
    }
    // Use an explicitly attributed preview only if the public post has no full image.
    const og=m['og:image:secure_url'] || m['og:image'];
    if (m['og:url'] && valid(og) && !m['og:video'] && !/video/.test(m['og:type']))
      fallback={src,...clean('rd',[photo(og)]),preview:true};
  }
  const r=await fetch(src.url+'/.json?raw_json=1',{headers:{Accept:'application/json'}});
  if(r.url && !ends(split(r.url)?.host || '','reddit.com')) fail('missing');
  if(r.status===403) return card();
  responseOk(r);
  let data;
  try {data=await r.json();} catch {return card();}
  return {src,...reddit(data,src)};
}
function facebook(html,src) {
  const vs=[];
  for (const m of html.matchAll(/"(browser_native_hd_url|browser_native_sd_url|playable_url_quality_hd|playable_url)"\s*:\s*("(?:[^"\\]|\\.){1,6144}")/g)) {
    const u=json(m[2]);
    if (u && html.includes('"'+src.id+'"')) vs.push(vid(u));
  }
  if (vs.length===1 && allowedMedia('fb',vs[0].url)) return clean('fb',[],vs);
  return openGraph(html,src);
}
function responseOk(r) {
  if (r.status===429) fail('slow');
  if ([401,403,451].includes(r.status)) fail('restricted');
  if (!r.ok) fail('missing');
}
export async function resolve(src, fetch) {
  const get = async (url, accept, host) => {
    const r=await fetch(url,{headers:{Accept:accept}});
    responseOk(r);
    if (host && r.url && !ends(split(r.url)?.host || '',host)) fail('missing');
    return r;
  };
  const getJSON=async (url,host)=>(await get(url,'application/json',host)).json();
  let data;
  if (src.site==='file') data=clean('file',[src.url.endsWith('.mp4')?vid(src.url):photo(src.url)]);
  else if (src.site==='x') data=twitter(await getJSON('https://api.fxtwitter.com/2/status/'+src.id,'api.fxtwitter.com'),src);
  else if (src.site==='yt') data=await publicVideo(src,get,getJSON,{readLink,allowedMedia,split,ends,embedded,clean,vid,size,best,list});
  else if (src.site==='px') {
    const base='https://www.pixiv.net/ajax/illust/'+src.id;
    const info=await getJSON(base,'pixiv.net');
    if (info.error || !info.body || String(info.body.illustId || info.body.id)!==src.id) fail('missing');
    if (info.body.xRestrict!==0 || info.body.restrict>0 || info.body.isMasked) fail('restricted');
    if (info.body.illustType===2) fail('missing');
    const pages=await getJSON(base+'/pages','pixiv.net');
    if (pages.error) fail('missing');
    data=clean('px',list(pages.body).map(p=>{
      const u=p.urls || {};
      return photo(u.original || u.regular,allowedMedia('px',u.regular)?u.regular:undefined);
    }));
  } else if (src.site==='rd') return redditPost(src,fetch);
  else {
    let r=await get(src.url,'text/html');
    if (src.short) {
      const dest=readLink(r.url);
      if (dest.short || dest.site!==src.site) fail('missing');
      src=dest;
    } else if (r.url && r.url!==src.url) {
      let dest;
      try { dest=readLink(r.url); } catch { fail('restricted'); }
      if (dest.id!==src.id || dest.site!==src.site) fail('missing');
    }
    const html=await r.text();
    if (html.length>7000000) fail('missing');
    const parsers={tt:tiktok,pin:pinterest,fb:facebook,yp:community};
    if (src.site==='ig') data=await igPost(html,src,get);
    else data=parsers[src.site](html,src);
  }
  return {src,...data};
}
