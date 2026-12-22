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
  const a=setup(async()=>new Response(new Uint8Array([0,0,0,24,102,116,121,112])),{},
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
      return new Response(new Uint8Array([0,0,0,24,102,116,121,112]));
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
