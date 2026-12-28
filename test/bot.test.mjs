import test from 'node:test';
import assert from 'node:assert/strict';
import {makeBot,readBytes} from '../tgcloud/lib/bot.js';
import {demo} from '../tgcloud/lib/sources.js';

function store(){
  const m=new Map();
  return {
    m, get:async k=>structuredClone(m.get(k)??null),getMany:async ks=>ks.map(k=>m.get(k)??null),
    set:async (k,v)=>{assert.match(k,/^[a-zA-Z0-9_:./-]{1,128}$/);assert.ok(Buffer.byteLength(JSON.stringify(v))<=65536);m.set(k,structuredClone(v));},
    delete:async k=>m.delete(k),add:async (k,v)=>!m.has(k)&&!!m.set(k,v),
    incr:async (k,d)=>{m.set(k,(m.get(k)||0)+d);return m.get(k);}
  };
}
class InputFile {constructor(bytes,name,{type}){Object.assign(this,{bytes,name,type});}}
function setup(fetch=async()=>{throw Error('unexpected request');},config={},custom={}) {
  const calls=[],kv=store(),cache=store();
  const api=new Proxy({},{get:(o,k)=>async params=>{
    calls.push([k,params]);
    if (custom[k]) return custom[k](params);
    if(k==='sendMediaGroup') return params.media.map(()=>({photo:[{file_id:'abc'}]}));
    return {photo:[{file_id:'a'},{file_id:'b'}],video:{file_id:'v'},document:{file_id:'d'}};
  }});
  const bot=makeBot({api,fetch,InputFile,cache,kv},{owner:1,personal:false,helper:'',secret:'',...config});
  const say=(text,id=1)=>bot.message({chat:{id,type:'private'},from:{id},text});
  const click=(data,id=1)=>bot.callback({message:{chat:{id,type:'private'}},from:{id},id:'query',data});
  const last=(kind='sendMessage')=>calls.filter(x=>x[0]===kind).at(-1)?.[1];
  const actions=()=>last().reply_markup.inline_keyboard.flat().map(b=>b.callback_data).filter(Boolean);
  return {bot,kv,cache,calls,say,click,last,actions};
}
const box=(name,...values)=>{
  const len=8+values.reduce((n,x)=>n+x.length,0);
  const buf=Buffer.alloc(len);buf.writeUInt32BE(len);buf.write(name,4);
  let p=8;for(const data of values){buf.set(data,p);p+=data.length;}return buf;
};
const track=name=>box('trak',box('mdia',box('hdlr',Buffer.alloc(8),Buffer.from(name))));
const testClip=(withAudio=true)=>Buffer.concat([box('ftyp',Buffer.from('isom')),box('moov',track('vide'),...(withAudio?[track('soun')]:[])),box('mdat',Buffer.from('data'))]);
const x='https://x.com/test/status/123456';
const image=n=>'https://pbs.twimg.com/'+n+'.jpg';
const pics=n=>async()=>Response.json({status:{media:{all:Array.from({length:n},(_,i)=>({type:'photo',url:image(i)}))}}});
test('demo, successful send and file_id cache',async()=>{
  const a=setup();
  await a.say('/start');await a.click('demo');
  const b=a.actions()[0]; assert.ok(b.length<=64);
  await a.click(b); assert.equal(a.last('sendVideo').video,demo);
  await a.click(b); assert.equal(a.last('sendVideo').video,'v');
  assert.equal(await a.kv.get('count:cached'),1);
});
test('buttons bound to private user and invalidated by /forget',async()=>{
  const a=setup();await a.say('/test');const b=a.actions()[0];
  await a.click(b,2);assert.match(a.last().text,/устарела/);
  await a.say('/forget');await a.click(b);assert.match(a.last().text,/устарела/);
  assert.equal(a.last('sendVideo'),undefined);
});
test('only the owner can pause, view admin stats and resume',async()=>{
  const a=setup();
  await a.click('toggle',2);assert.equal(await a.kv.get('paused'),null);
  await a.say('/admin');assert.equal(a.actions()[0],'toggle');
  await a.click('toggle');await a.say('/test',2);assert.match(a.last().text,/приостановлен/);
  await a.click('toggle');await a.say('/test',2);assert.ok(a.actions()[0].endsWith(':i0'));
});
test('personal mode refuses everyone else and ignores group chats',async()=>{
  const a=setup(undefined,{personal:true});
  await a.bot.message({chat:{type:'group',id:1},from:{id:1},text:'/start'});assert.equal(a.calls.length,0);
  await a.say('/start',2);assert.match(a.last().text,/личном/);
  await a.say('/start',1);assert.match(a.last().text,/Пришли/);
});
test('language is per user',async()=>{
  const a=setup();
  await a.click('l:uz');assert.match(a.last().text,/Bitta/);
  await a.click('l:en');await a.say('/help');assert.match(a.last().text,/Send/);
  await a.say('/help',2);assert.match(a.last().text,/Принимаю/);
});
test('album is sent in order, with just one photo left on next page',async()=>{
  const a=setup(pics(6));await a.say(x);
  const bs=a.actions();
  await a.click(bs[0]);assert.equal(a.last('sendMediaGroup').media.length,5);
  await a.click(bs.find(b=>b.endsWith(':n5')));await a.click(a.actions()[0]);
  assert.equal(a.last('sendPhoto').photo,image(5));
});
test('raw photo as a document through binary stream',async()=>{
  const a=setup(async url=>url===image(0)?new Response(new Uint8Array([255,216,255,218])):pics(1)());
  await a.say(x);await a.click(a.actions()[1]);
  const d=a.last('sendDocument').document;
  assert.equal(d.type,'image/jpeg');assert.equal(d.bytes.length,4);
});
test('reject text streams, HTML served as media and oversized downloads',async()=>{
  await assert.rejects(readBytes({ok:true,headers:new Headers(),body:(async function*(){yield 'x';})()},8),/upload/);
  await assert.rejects(readBytes(new Response('response'),3),/big/);
  assert.deepEqual([...await readBytes({ok:true,headers:new Headers(),body:(async function*(){yield Uint8Array.of(1);yield Uint8Array.of(2);})()},4)],[1,2]);
  const a=setup(async url=>url===image(0)?new Response('<html>'):pics(1)());
  await a.say(x);await a.click(a.actions()[1]);
  assert.equal(a.last('sendDocument'),undefined);
  assert.match(a.last().text,/не получил файл/);
});
test('Telegram cannot fetch URL, retry with original bytes',async()=>{
  const a=setup(async()=>new Response(testClip()),{},
    {sendVideo:({video})=>{if(typeof video==='string')throw {code:400};return {video:{file_id:'v'}};}});
  await a.say('/test');await a.click(a.actions()[0]);
  assert.equal(a.last('sendVideo').video.type,'video/mp4');
});
test('no accidental retry after rate limit',async()=>{
  const a=setup(undefined,{}, {sendVideo:()=>{throw {code:429};}});
  await a.say('/test');await a.click(a.actions()[0]);
  assert.equal(a.calls.filter(c=>c[0]==='sendVideo').length,1);
});
test('select one of two offered qualities, prevent stale presses',async()=>{
  const a=setup(async()=>Response.json({status:{media:{all:[{type:'video',width:1280,height:720,
    url:'https://video.twimg.com/720.mp4',formats:[{url:'https://video.twimg.com/360.mp4',container:'mp4',width:640,height:360}]}]}}}));
  await a.say(x);const bs=a.actions();await a.click(bs[1]);
  assert.equal(a.last('sendVideo').video,'https://video.twimg.com/360.mp4');
  await a.click(bs.at(-1));await a.click(bs[0]);assert.match(a.last().text,/устарела/);
});
test('optional module is disabled by default, restricted to owner when set',async()=>{
  const yt='https://youtu.be/abcdefghijk';
  const a=setup(async()=>new Response(''));
  await a.say(yt);assert.equal(a.actions().some(d=>d.endsWith(':h360')),false);
  const job='a'.repeat(48), cfg={helper:'https://media.example.org',secret:'z'.repeat(41)+'+/='};
  const b=setup(async (url,options)=>{
    if(url.startsWith('https://www.youtube.com')) return new Response('');
    assert.equal(options.headers.Authorization,'Bearer '+cfg.secret);
    return Response.json({job,ready:url.endsWith('/status'),quality:360,bytes:10000});
  },cfg);
  await b.say(yt,2);assert.equal(b.actions().some(d=>d.endsWith(':h360')),false);
  await b.say(yt);await b.click(b.actions().find(d=>d.endsWith(':h360')));
  await b.click(b.actions()[0]);
  assert.equal(b.last('sendVideo').video,cfg.helper+'/m/'+job+'.mp4');
});

test('another post remains usable while one download is still busy',async()=>{
  const a=setup(pics(1));await a.say(x);const action=a.actions()[0];
  const lock='busy:1:'+action.split(':')[1];await a.cache.set(lock,'pending');
  await a.click(action);assert.equal(a.last('sendPhoto'),undefined);
  await a.say('/test');await a.click(a.actions()[0]);assert.equal(a.last('sendVideo').video,demo);
  assert.equal(await a.cache.get(lock),'pending');
});
test('command menu only for the owner and only if there is no custom menu',async()=>{
  const a=setup(undefined,{}, {getMyCommands:()=>[]});
  await a.say('/admin',2);assert.equal(a.last('getMyCommands'),undefined);
  await a.say('/admin');assert.deepEqual(a.last('setMyCommands').scope,{type:'chat',chat_id:1});
  assert.ok(a.last('setMyCommands').commands.find(e=>e.command==='admin'));
  const b=setup(undefined,{}, {getMyCommands:()=>[{command:'custom'}]});
  await b.say('/admin');assert.equal(b.last('setMyCommands'),undefined);
});
test('TikTok sends MP4 bytes, uses a published mirror on 5xx, and stops on denial',async()=>{
  const u='https://www.tiktok.com/@somebody/video/123456789';
  const urlList=['https://v16.tiktok.com/1.mp4','https://v19.tiktok.com/2.mp4'];
  for(const status of [503,403]) {
    const calls=[];
    const a=setup(async (url,opts)=>{
      calls.push(url);
      if(url===u)return new Response('<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">'+JSON.stringify({
        __DEFAULT_SCOPE__:{'webapp.video-detail':{itemInfo:{itemStruct:{id:'123456789',video:{playAddr:{urlList}}}}}}
      })+'</script>');
      assert.equal(opts.headers.Referer,'https://www.tiktok.com/');
      if(url===urlList[0])return new Response('',{status});
      return new Response(testClip());
    });
    await a.say(u);await a.click(a.actions()[0]);
    if(status===403){assert.equal(calls.length,2);assert.equal(a.last('sendVideo'),undefined);}
    else {assert.deepEqual(calls,[u,...urlList]);assert.equal(a.last('sendVideo').video.type,'video/mp4');}
  }
});
test('public Shorts without MP4 can display a link preview and a separate cover',async()=>{
  const img='https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg';
  const a=setup(async u=>u.includes('/oembed?')?Response.json({provider_name:'YouTube',thumbnail_url:img}):new Response(''));
  await a.say('https://youtube.com/shorts/abcdefghijk?si=tracking');
  assert.equal(a.last().link_preview_options.url,'https://youtube.com/shorts/abcdefghijk');
  assert.match(a.last().text,/Нет готового MP4/);
  await a.click(a.actions().find(x=>x.endsWith(':cover')));
  assert.equal(a.last('sendPhoto').photo,img);assert.equal(a.last('sendVideo'),undefined);
});
test('YouTube answers before the network request then edits the same card',async()=>{
 const events=[];
 const a=setup(async u=>{
   events.push('lookup');
   return new Response('var ytInitialPlayerResponse = '+JSON.stringify({playabilityStatus:{status:'OK'},
     videoDetails:{videoId:'abcdefghijk'},streamingData:{formats:[{mimeType:'video/mp4',height:360,audioQuality:'medium',url:'https://r1.googlevideo.com/file'}]}}));
 },{}, {sendMessage:payload=>{events.push('show');return {message_id:13,reply_markup:payload.reply_markup};}});
 await a.say('https://youtu.be/abcdefghijk');
 assert.deepEqual(events,['show','lookup']);
 const edit=a.last('editMessageText');assert.equal(edit.message_id,13);
 assert.match(edit.reply_markup.inline_keyboard[0][0].text,/360p/);
 assert.equal(a.calls.filter(([method])=>method==='sendMessage').length,1);
});
test('disallowed YouTube videos do not get extra buttons or services',async()=>{
 const a=setup(async()=>new Response('',{status:403}),{}, {sendMessage:payload=>({message_id:21,reply_markup:payload.reply_markup})});
 await a.say('https://youtube.com/shorts/abcdefghijk');const edit=a.last('editMessageText');
 assert.equal(edit.message_id,21);assert.match(edit.text,/ограничен/);
 assert.ok(edit.link_preview_options.is_disabled);assert.ok(!edit.reply_markup.inline_keyboard.flat().some(b=>b.text.includes('↓')));
});

const jpeg=()=>new Response(Uint8Array.of(255,216,255,217));
const orig='https://pbs.twimg.com/media/Test-A.jpg?name=orig';
const display=orig;
const xImage=()=>Response.json({status:{media:{all:[{type:'photo',url:orig}]}}});
test('X keeps the original address and separate photo and document caches',async()=>{
  const urls=[];
  const a=setup(async u=>{urls.push(u);return u===orig?jpeg():xImage();});
  await a.say(x);const [p,d]=a.actions();
  await a.cache.set('busy:1:'+p.split(':')[1]+':doc','pending');
  await a.click(p); assert.equal(a.last('sendPhoto').photo,display);
  await a.cache.delete('busy:1:'+p.split(':')[1]+':doc');
  await a.click(d);assert.equal(a.last('sendDocument').document.type,'image/jpeg');
  assert.equal(urls.at(-1),orig);
  await a.click(p);await a.click(d);
  assert.equal(a.last('sendPhoto').photo,'b');assert.equal(a.last('sendDocument').document,'d');
});
test('X sends photo bytes after an explicit URL rejection and refuses HTML',async()=>{
  for(const ok of [true,false]){
    const a=setup(async u=>u===display?(ok?jpeg():new Response('<html>')):xImage(),{},{
      sendPhoto:({photo})=>{if(typeof photo==='string')throw {code:400};return {photo:[{file_id:'pic'}]};}
    });
    await a.say(x);await a.click(a.actions()[0]);
    assert.equal(a.calls.filter(c=>c[0]==='sendPhoto').length,ok?2:1);
    assert.equal(a.last('sendDocument'),undefined);
    if(ok)assert.equal(a.last('sendPhoto').photo.type,'image/jpeg');
  }
});
test('Pixiv photo uses regular bytes with referer, document uses original bytes',async()=>{
  const base='https://i.pximg.net/', requests=[];
  const a=setup(async(u,opts)=>{
    if(u.startsWith(base)){requests.push([u,opts?.headers?.Referer]);return jpeg();}
    return Response.json({body:u.endsWith('/pages')?[{urls:{regular:base+'r.jpg',original:base+'o.jpg'}}]:{id:'123456',xRestrict:0}});
  });
  await a.say('https://pixiv.net/en/artworks/123456');const [p,d]=a.actions();
  await a.click(p);await a.click(d);
  assert.equal(a.last('sendPhoto').photo.type,'image/jpeg');
  assert.equal(a.last('sendDocument').document.type,'image/jpeg');
  assert.deepEqual(requests,['r','o'].map(k=>[base+k+'.jpg','https://www.pixiv.net/']));
});
test('Reddit network denial shows a native card without pretending to send an attachment',async()=>{
  const a=setup(async()=>new Response('',{status:403}));
  await a.say('https://www.reddit.com/r/cats/s/ABCDE1234');
  assert.equal(a.last().link_preview_options.prefer_large_media,true);
  assert.match(a.last().text,/i\.redd\.it/);assert.equal(a.actions().length,1);
  assert.equal(a.last('sendPhoto'),undefined);
});
test('Telegram album retries only an explicit 400 with actual uploads',async()=>{
  for(const code of [400,429,500]){
    let n=0;
    const a=setup(async u=>u.startsWith('https://pbs.twimg.com/')?jpeg():pics(2)(),{},{
      sendMediaGroup:({media})=>{if(++n===1)throw {code};return media.map(()=>({photo:[{file_id:'z'}]}));}
    });
    await a.say(x);await a.click(a.actions()[0]);
    assert.equal(n,code===400?2:1);
    if(code===400)assert.equal(a.last('sendMediaGroup').media[1].media.type,'image/jpeg');
  }
});
test('Telegram text links with a post and no plain URL work',async()=>{
  const a=setup(pics(1));
  await a.bot.message({chat:{type:'private',id:1},from:{id:1},text:'post',entities:[{type:'text_link',url:x}]});
  assert.equal(a.last().text,'X');
});
test('Direct Reddit images have a functioning photo action and original link without duplicate buttons',async()=>{
  const a=setup(),url='https://i.redd.it/abcdef12345.jpeg';
  await a.say(url);
  const buttons=a.last().reply_markup.inline_keyboard.flat();
  assert.equal(buttons.filter(b=>b.url===url).length,1);
  assert.equal(buttons.some(b=>b.text==='Файлом'),false);
  await a.click(a.actions()[0]);
  assert.equal(a.last('sendPhoto').photo,url);
});
test('Screenshots without a post link get a specific answer',async()=>{
  const a=setup();
  await a.bot.message({chat:{type:'private',id:1},from:{id:1},photo:[{}]});
  assert.match(a.last().text,/скриншот/);
});
test('Denied YouTube file is not sent as video and the direct URL is not exposed',async()=>{
  const a=setup(async u=>u.startsWith('https://r1.googlevideo.com/')?new Response('',{status:403}):
    new Response('var ytInitialPlayerResponse = '+JSON.stringify({playabilityStatus:{status:'OK'},
      videoDetails:{videoId:'abcdefghijk'},streamingData:{formats:[{mimeType:'video/mp4',audioQuality:'medium',url:'https://r1.googlevideo.com/test'}]}})));
  await a.say('https://youtube.com/shorts/abcdefghijk');
  await a.click(a.actions()[0]);
  assert.equal(a.last('sendVideo'),undefined);assert.match(a.last().text,/YouTube ограничил/);
  assert.doesNotMatch(JSON.stringify(a.calls),/googlevideo/);
});
test('A short with a single small MP4 goes straight to the chat and can be sent again from cache',async()=>{
  const mp4='https://r1.googlevideo.com/clip';
  const a=setup(async u=>new Response('var ytInitialPlayerResponse = '+JSON.stringify({
    playabilityStatus:{status:'OK'},videoDetails:{videoId:'abcdefghijk',lengthSeconds:'180'},
    streamingData:{formats:[{url:mp4,width:360,height:640,mimeType:'video/mp4',audioQuality:'medium',contentLength:'123456'}]}
  })),{},{sendMessage:p=>({message_id:111,reply_markup:p.reply_markup})});
  await a.say('https://youtube.com/shorts/abcdefghijk');
  assert.equal(a.last('sendVideo').video,mp4);
  const edit=a.last('editMessageText');
  assert.match(edit.text,/Видео отправлено/);
  await a.click(edit.reply_markup.inline_keyboard[0][0].callback_data);
  assert.equal(a.last('sendVideo').video,'v');
});
test('A denied short gets an honest final message and no failed quality button',async()=>{
  const a=setup(async u=>u.startsWith('https://r1.googlevideo.com/')?new Response('',{status:403}):
    new Response('var ytInitialPlayerResponse = '+JSON.stringify({playabilityStatus:{status:'OK'},
    videoDetails:{videoId:'abcdefghijk',lengthSeconds:'12'},streamingData:{formats:[{mimeType:'video/mp4',audioQuality:'medium',contentLength:'8000',url:'https://r1.googlevideo.com/clip'}]}})),
    {},{sendMessage:p=>({message_id:111,reply_markup:p.reply_markup}),sendVideo:()=>{throw {code:400}}});
  await a.say('https://youtube.com/shorts/abcdefghijk');
  const edit=a.last('editMessageText');assert.match(edit.text,/ограничил/);
  assert.ok(!edit.reply_markup.inline_keyboard.flat().some(b=>b.text.includes('↓')));
});
test('A publisher MP4 is a separate opt-in choice and no third party gets the YouTube URL',async()=>{
  const link='https://assets.science.nasa.gov/content/dam/science/cds/svs/sample/clip.mp4';
  const calls=[],file=testClip();
  const a=setup(async(url,opts)=>{
    calls.push(url);
    if(url===link) {
      assert.ok(opts.headers.Range);assert.equal(opts.headers.Referer,undefined);
      return new Response(file);
    }
    return new Response('var ytInitialPlayerResponse = '+JSON.stringify({playabilityStatus:{status:'OK'},
      videoDetails:{videoId:'abcdefghijk',lengthSeconds:'120',shortDescription:'Download video: '+link}}));
  },{}, {sendVideo:({video})=>{if(typeof video==='string')throw {code:400};return {video:{file_id:'saved'}};}});
  await a.say('https://youtu.be/abcdefghijk');
  assert.ok(!calls.includes(link));
  const choice=a.actions().find(k=>k.endsWith(':publisher'));
  assert.ok(choice);
  await a.click(choice);
  assert.equal(calls.at(-1),link);
  assert.deepEqual(Buffer.from(a.last('sendVideo').video.bytes),file);
});
test('Single X clip with unknown size uses ranges and allows a silent MP4',async()=>{
  const file=testClip(false),link='https://video.twimg.com/post.mp4';
  const a=setup(async(url,opts)=>{
    if(url!==link)return Response.json({status:{media:{all:[{type:'gif',url:link}]}}});
    const offset=Number(opts.headers.Range.match(/=(\d+)/)[1]);
    const end=Math.min(file.length-1,offset+49);
    return new Response(file.subarray(offset,end+1),{status:206,headers:{'content-range':'bytes '+offset+'-'+end+'/'+file.length}});
  },{}, {sendVideo:({video})=>{if(typeof video==='string')throw {code:400};return {video:{file_id:'saved'}};}});
  await a.say(x);await a.click(a.actions()[0]);
  assert.deepEqual(Buffer.from(a.last('sendVideo').video.bytes),file);
});

test('A public TikTok download address may be sent by Telegram with no additional fetch',async()=>{
  const url='https://www.tiktok.com/@test/video/123456789',file='https://v16.tiktok.com/file.mp4';
  const a=setup(async u=>{
    assert.equal(u,url);
    const itemStruct={id:'123456789',videoControl:{allowDownload:true},video:{downloadAddr:file,width:720,height:1280}};
    return new Response('<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">'+JSON.stringify({
      __DEFAULT_SCOPE__:{'webapp.video-detail':{itemInfo:{itemStruct}}}})+'</script>');
  });
  await a.say(url);await a.click(a.actions()[0]);assert.equal(a.last('sendVideo').video,file);
});
test('TikTok and YouTube refusals update the original keyboard and invalidate stale quality indexes',async()=>{
  for(const tiktok of [true,false]){
    const link=tiktok?'https://www.tiktok.com/@test/video/123456789':'https://youtube.com/shorts/abcdefghijk';
    const sizes=[720,360];let n=0;
    const a=setup(async u=>{
      if(tiktok && u===link){
        const video={bitrateInfo:sizes.map(q=>({PlayAddr:{UrlList:['https://v16.tiktok.com/v'+q+'.mp4'],Height:q,Width:q}}))};
        const itemStruct={id:'123456789',video};
        return new Response('<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">'+JSON.stringify({__DEFAULT_SCOPE__:{'webapp.video-detail':{itemInfo:{itemStruct}}}})+'</script>');
      }
      if(!tiktok && u.includes('youtube.com'))return new Response('var ytInitialPlayerResponse = '+JSON.stringify({
        playabilityStatus:{status:'OK'},videoDetails:{videoId:'abcdefghijk',lengthSeconds:'60'},
        streamingData:{formats:sizes.map(q=>({mimeType:'video/mp4',audioQuality:'medium',url:'https://r1.googlevideo.com/clip'+q,height:q}))}
      }));
      n++;return new Response('',{status:403});
    });
    await a.say(link);
    const pick=key=>a.bot.callback({message:{message_id:70,chat:{id:1,type:'private'}},from:{id:1},id:'cb',data:key});
    const before=a.calls.filter(([k])=>k==='sendMessage').length;
    const old=a.actions()[0];await pick(old);
    const first=a.last('editMessageText');
    assert.equal(first.message_id,70);assert.match(first.text,/720p/);
    assert.ok(first.link_preview_options.prefer_large_media);
    const remaining=first.reply_markup.inline_keyboard.flat().filter(x=>x.text.includes('↓'));
    assert.equal(remaining.length,1);assert.match(remaining[0].text,/360p/);
    await pick(remaining[0].callback_data);
    assert.ok(!a.last('editMessageText').reply_markup.inline_keyboard.flat().some(x=>x.text.includes('↓')));
    assert.equal(a.calls.filter(([k])=>k==='sendMessage').length,before);
    await pick(old);assert.equal(n,2);assert.match(a.last().text,/устарела/);
  }
});
