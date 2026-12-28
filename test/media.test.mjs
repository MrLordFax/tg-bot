import test from 'node:test';
import assert from 'node:assert/strict';
import {readLink,resolve} from '../tgcloud/lib/sources.js';
import {checkMovie,fetchMovie,MAX_VIDEO} from '../tgcloud/lib/media.js';
import {readBytes} from '../tgcloud/lib/bot.js';

const post='https://www.instagram.com/p/test0001/';
const picture='https://scontent.cdninstagram.com/profile.jpg';
const img=n=>'https://scontent.cdninstagram.com/art.png?w='+n+'&id=1';
const staticPost='<a class="Profile"><img src="'+picture+'"></a><a class="EmbeddedMedia" href="'+post+'?shared=1"><img class="EmbeddedMediaImage" src="'+img(720)+'" srcset="'+[720,4096,1080].map(n=>img(n).replace('&','&amp;')+' '+n+'w').join(',')+'"></a>{"contextJSON":null,"isSidecar":false}';
const ig=body=>resolve(readLink(post),async u=>new Response(u===post?'<meta property="og:url" content="'+post+'">':body));
test('Captioned static Instagram embed selects complete frames, not the avatar or square crop',async()=>{
  const page=await ig(staticPost);
  assert.equal(page.items[0].url,img(4096));assert.equal(page.items[0].display,img(1080));assert.ok(!page.preview);
});
test('No unrelated static images on changed ID, album, video, non-CDN or private page',async()=>{
  for(const body of [staticPost.replace('test0001','other0'),staticPost.replace('false','true'),
    staticPost+'<video>',staticPost.replaceAll('scontent.cdninstagram.com','outside.invalid')])
    await assert.rejects(ig(body),/missing/);
  await assert.rejects(ig(staticPost+'{"is_private":true}'),/restricted/);
});
const url='https://r1.googlevideo.com/clip';
const short='https://www.youtube.com/shorts/abcdefghijk';
const fmt={mimeType:'video/mp4; codecs="avc1, mp4a"',height:640,width:360,url,contentLength:'4312345'};
const yt=(formats,seconds=40)=>new Response('var ytInitialPlayerResponse = '+JSON.stringify({
  videoDetails:{videoId:'abcdefghijk',lengthSeconds:String(seconds)},playabilityStatus:{status:'OK'},streamingData:{formats}
}));
test('Native Short and 3 minute watch URL reveal a combined MP4 at the short-edge resolution',async()=>{
  for(const link of [short,'https://youtu.be/abcdefghijk']){
    const lookups=[];
    const r=await resolve(readLink(link),async u=>{lookups.push(u);return yt(u===short?[fmt]:[],180);});
    assert.equal(r.variants[0].bytes,4312345);assert.equal(r.variants[0].q,360);assert.equal(lookups.at(-1),short);
  }
});
test('Only direct MP4s with sound at or below the size limit qualify',async()=>{
  const page=async f=>resolve(readLink(short),async()=>yt(f));
  const big={...fmt,contentLength:50000001};
  assert.equal((await page([big])).reason,'ytBig');
  assert.equal((await page([big,{...fmt,contentLength:50000000}])).variants[0].bytes,50000000);
  for(const extra of [{url:'https://i.ytimg.com/clip.mp4'},{drmFamilies:['drm']},{cipher:'test'},{mimeType:'video/mp4'}])
    assert.equal((await page([{...fmt,...extra}])).variants.length,0);
});
const box=(name,...values)=>{
  const len=8+values.reduce((n,x)=>n+x.length,0);
  const buf=Buffer.alloc(len);buf.writeUInt32BE(len);buf.write(name,4);
  let p=8;for(const data of values){buf.set(data,p);p+=data.length;}return buf;
};
const track=name=>box('trak',box('mdia',box('hdlr',Buffer.alloc(8),Buffer.from(name))));
const mp4=(withAudio=true)=>Buffer.concat([box('ftyp',Buffer.from('isom')),box('moov',track('vide'),...(withAudio?[track('soun')]:[])),box('mdat',Buffer.from('data'))]);
test('Container check rejects missing audio, truncation, empty payload and HTML',()=>{
  checkMovie(mp4());
  for(const bad of [mp4(false),mp4().subarray(0,-1),mp4().subarray(0,-12),Buffer.from('<html>bad</html>')])
    assert.throws(()=>checkMovie(bad),/upload/);
});
const fetchIt=(get,n=0)=>fetchMovie(get,url,n,readBytes,u=>u===url);
test('Range assembly validates start/end, total and ETag, including the last chunk',async()=>{
  const file=mp4();
  for(const bad of ['','start','total','etag','short']){
    let calls=0;
    const task=fetchIt(async (u,opts)=>{
      const start=+(opts.headers.Range.match(/=(\d+)-/)[1]);
      const end=Math.min(start+59,file.length-1);
      if(calls)assert.equal(opts.headers['If-Range'],'"A"');
      calls++;
      return new Response(file.subarray(start,end+(bad==='short'?0:1)),{status:206,headers:{
        'content-range':'bytes '+(bad==='start'?start+1:start)+'-'+end+'/'+(bad==='total' && calls===2?file.length+1:file.length),
        etag:bad==='etag' && calls===2?'"B"':'"A"'}});
    });
    if(bad)await assert.rejects(task,/upload/);
    else {assert.deepEqual(Buffer.from(await task),file);assert.ok(calls>=2);}
  }
});
test('Access denials stop, oversize files are refused before allocation, and redirects stay on the intended site',async()=>{
  for(const code of [403,429]){
    let n=0;
    await assert.rejects(fetchIt(async()=>{n++;return new Response('',{status:code});}),code===403?/restricted/:/slow/);
    assert.equal(n,1);
  }
  await assert.rejects(fetchIt(async()=>assert.fail(),MAX_VIDEO+1),/big/);
  await assert.rejects(fetchIt(async()=>new Response(Uint8Array.of(0),{status:206,headers:{'content-range':'bytes 0-0/50000001'}})),/big/);
  await assert.rejects(fetchIt(async()=>({url:'https://untrusted.invalid/test'})),/upload/);
  assert.deepEqual(Buffer.from(await fetchIt(async()=>new Response(mp4()),mp4().length)),mp4());
});
test('Only one explicitly labeled public download may be offered from the description',async()=>{
  const {publisherLink}=await import('../tgcloud/lib/media.js');
  const url='https://download.blender.org/peach/trailer/clip.mp4';
  assert.equal(publisherLink('Скачать видео: '+url,readLink)?.url,url);
  for(const input of [url,'Download: '+url+'\nDownload: '+url,'Download: https://untrusted.invalid/clip.mp4',
    'Download: '+url.replace('peach','peach/..'),'Download: '+url+'?id=secret',
    'Download: '+url.replace('org','org.example.invalid'),'Download: '+url.replace('peach','peach/%2e%2e')])
    assert.equal(publisherLink(input,readLink),undefined);
});
test('Serverless binary streams populate the exact final buffer and report completed bytes',async()=>{
  const data=mp4(),progress=[];
  const get=async(u,options)=>{
    const lo=Number(options.headers.Range.match(/=(\d+)/)[1]),hi=Math.min(lo+42,data.length);
    const headers=new Headers({'content-range':'bytes '+lo+'-'+(hi-1)+'/'+data.length});
    return {status:206,ok:true,headers,body:(async function*(){yield data.subarray(lo,lo+2);yield data.subarray(lo+2,hi);})()};
  };
  const out=await fetchMovie(get,url,0,readBytes,()=>true,true,(n,size)=>progress.push([n,size]));
  assert.deepEqual(Buffer.from(out),data);
  assert.deepEqual(progress.at(-1),[data.length,data.length]);
  assert.equal(progress[0][0],42);
});
test('An optional progress edit must never change the original request or its buttons', async()=>{
  const {transferStatus}=await import('../tgcloud/lib/media.js');
  const edits=[],buttons={inline_keyboard:[[{text:'source',url:post}]]};
  const status=transferStatus({editMessageText:async p=>{edits.push(p);throw Error('unavailable');}},22,{message_id:8,reply_markup:buttons},x=>x);
  await status(0);await status(1e7,3e7);await status(3e7,3e7);await status(-1);
  assert.ok(edits.every(e=>e.chat_id===22&&e.message_id===8&&e.reply_markup===buttons));
  assert.match(edits.at(-1).text,/ytSent/);
});
