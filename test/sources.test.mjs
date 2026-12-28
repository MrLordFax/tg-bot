import test from 'node:test';
import assert from 'node:assert/strict';
import {readLink, allowedMedia, resolve, demo} from '../tgcloud/lib/sources.js';

const x='https://x.com/NASAWebb/status/1546621080298835970';
const ig='https://www.instagram.com/p/abcd123/';
const tt='https://www.tiktok.com/@somebody/video/123456789';
const yt='https://www.youtube.com/shorts/abcdefghijk';
const pin='https://www.pinterest.com/pin/123456/';
const px='https://www.pixiv.net/en/artworks/123456';
const data=x=>new Response(typeof x==='string'?x:JSON.stringify(x));
const parse=(url,body)=>resolve(readLink(url),async ()=>data(body));
const y=(formats,extra={})=>'var ytInitialPlayerResponse = '+JSON.stringify({
  playabilityStatus:{status:'OK'},videoDetails:{videoId:'abcdefghijk'},streamingData:{formats},...extra
})+';</script>';
const t=item=>'<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">'+JSON.stringify({
  __DEFAULT_SCOPE__:{'webapp.video-detail':{itemInfo:{itemStruct:{id:'123456789',...item}}}}
})+'</script>';

test('supported post links, short links and tracking removal',()=>{
  for (const [url,site] of [[x,'x'],[yt,'yt'],[tt,'tt'],[ig,'ig'],[pin,'pin'],[px,'px'],
    ['https://vm.tiktok.com/Z123456/','tt'],['https://vt.tiktok.com/Z123456/','tt'],
    ['https://www.facebook.com/reel/123456/','fb'],['https://www.reddit.com/r/a/comments/abcd1/story','rd'],
    ['https://www.instagram.com/foo/reel/D6-00j1/','ig'],['https://pin.it/foobar','pin'],
    ['https://www.tiktok.com/@foo/photo/123456789','tt'],['https://www.youtube.com/watch?v=abcdefghijk&list=xxx','yt'],
    ['https://twitter.com/foobar/status/12345678/photo/1','x'],[demo,'file']])
    assert.equal(readLink(url).site,site,url);
  assert.equal(readLink('ролик (http://youtu.be/abcdefghijk?t=2).').url,'https://www.youtube.com/watch?v=abcdefghijk');
  assert.equal(readLink(ig+'?igsh=someTracker').url,ig);
});
test('reject invalid, user info, profiles, arbitrary hosts and multi-link messages',()=>{
  for(const s of ['ftp://x.com/abc/status/123','https://x.com.me/abc/status/123','https://www.pixiv.net/users/1',
    'https://x.com@evil.local/example/status/333','https://x.com:8443/abc/status/33',
    'https://x.com\\@evil.local/abc/status/12','https://x.com/user','https://www.youtube.com/watch?v=1',
    'https://127.0.0.1/test.mp4',x+' '+px,'','https://www.instagram.com/stories/a/123'])
    assert.throws(()=>readLink(s));
  assert.equal(allowedMedia('x','https://pbs.twimg.com.example.com/z.jpg'),false);
  assert.equal(allowedMedia('x','https://pbs.twimg.com/a.m3u8?key=a'),false);
});
test('X v2 photo and GIF are kept in their original order',async()=>{
  const r=await parse(x,{status:{media:{all:[{type:'photo',url:'https://pbs.twimg.com/a.jpg'},
    {type:'gif',url:'https://video.twimg.com/b.mp4'}]}}});
  assert.deepEqual(r.items.map(o=>o.type),['photo','video']);
});
test('X quality buttons only for progressive variants',async()=>{
  const r=await parse(x,{status:{media:{videos:[{type:'video',url:'https://video.twimg.com/hd.mp4',width:720,height:1280,
    formats:[{container:'m3u8',url:'https://video.twimg.com/x.m3u8'},
      {container:'mp4',width:640,height:360,url:'https://video.twimg.com/360.mp4'}]}]}}});
  assert.deepEqual(r.variants.map(o=>o.q),[720,360]);
});
test('X sensitive, private or non-CDN items are not served',async()=>{
  await assert.rejects(parse(x,{status:{possibly_sensitive:true}}),/restricted/);
  await assert.rejects(parse(x,{status:{author:{protected:true}}}),/restricted/);
  await assert.rejects(parse(x,{status:{media:{photos:[{type:'photo',url:'https://evil.example/a.jpg'}]}}}),/missing/);
});
test('YouTube only accepts playable precombined MP4 with audio',async()=>{
  const f={mimeType:'video/mp4',height:360,audioQuality:'medium',url:'https://r1.googlevideo.com/file'};
  const r=await parse(yt,y([{...f,height:1080,signatureCipher:'test'},f,{...f,height:720,audioQuality:null}]));
  assert.deepEqual(r.variants.map(o=>o.q),[360]);
  assert.equal((await parse(yt,y([]))).variants.length,0);
  await assert.rejects(parse(yt,y([f],{playabilityStatus:{status:'LOGIN_REQUIRED'}})),/restricted/);
});
test('TikTok portrait variants, photos and permission flags',async()=>{
  const r=await parse(tt,t({video:{bitrateInfo:[{Format:'mp4',PlayAddr:{Width:720,Height:1280,
    UrlList:['https://v16-webapp-prime.tiktok.com/video/demo.mp4']}}]}}));
  assert.equal(r.variants[0].q,720);
  const p=await parse(tt,t({imagePost:{images:[{imageURL:{urlList:['https://p16.tiktokcdn.com/x.jpeg']}}]}}));
  assert.equal(p.items[0].type,'photo');
  await assert.rejects(parse(tt,t({privateItem:true})),/restricted/);
  await assert.rejects(parse(tt,t({item_control:{can_download:false}})),/restricted/);
});
test('short link must resolve to the same service and a real post',async()=>{
  const short=readLink('https://vm.tiktok.com/Zm1234/');
  await assert.rejects(resolve(short,async()=>({ok:true,url:x})),/missing/);
  const ok=await resolve(short,async()=>({ok:true,url:tt,text:async()=>t({video:{playAddr:'https://v16.tiktok.com/a.mp4'}})}));
  assert.equal(ok.src.id,'123456789');
});
test('Instagram carousel and Reel without misleading poster',async()=>{
  const r=await parse(ig,JSON.stringify({shortcode_media:{shortcode:'abcd123',edge_sidecar_to_children:{edges:[
    {node:{display_url:'https://s.cdninstagram.com/1.jpg'}},{node:{is_video:true,video_url:'https://v.cdninstagram.com/v.mp4'}}]}}}));
  assert.deepEqual(r.items.map(x=>x.type),['photo','video']);
  await assert.rejects(parse(ig.replace('/p/','/reel/'),'<meta property="og:image" content="https://s.cdninstagram.com/1.jpg">'),/missing/);
});
test('Pinterest preview explicitly identified, bad post ID rejected',async()=>{
  const s='<meta content="https://i.pinimg.com/736x/1.jpg?b=1&amp;c=2" name="og:image"/>';
  const r=await parse(pin,s);
  assert.equal(r.items[0].url,'https://i.pinimg.com/736x/1.jpg?b=1&c=2');
  assert.equal(r.preview,true);
  await assert.rejects(parse(pin,s+'<meta name="og:url" content="https://www.pinterest.com/pin/555555/">'),/missing/);
});
test('Pixiv reads pages only for public, unrestricted illustrations',async()=>{
  const fake=(xRestrict)=>async url=>data(url.endsWith('/pages')?
    {body:[{urls:{original:'https://i.pximg.net/a.jpg'}}]}:{body:{id:'123456',xRestrict}});
  assert.equal((await resolve(readLink(px),fake(0))).items.length,1);
  await assert.rejects(resolve(readLink(px),fake(1)),/restricted/);
  await assert.rejects(resolve(readLink(px),fake(undefined)),/restricted/);
});
test('Reddit gallery order and flagged posts',async()=>{
  const r=d=>parse('https://redd.it/abcde',[{data:{children:[{data:{id:'abcde',...d}}]}}]);
  const s=await r({is_gallery:true,gallery_data:{items:[{media_id:'b'},{media_id:'a'}]},media_metadata:{
    a:{s:{u:'https://i.redd.it/a.jpg'}},b:{s:{u:'https://i.redd.it/b.jpg'}}}});
  assert.equal(s.items[0].url,'https://i.redd.it/b.jpg');
  await assert.rejects(r({over_18:true}),/restricted/);
});
test('Facebook MP4 in public metadata',async()=>{
  const r=await parse('https://facebook.com/reel/123456/','<meta property="og:video" content="https://s.fbcdn.net/x.mp4">');
  assert.equal(r.variants[0].url,'https://s.fbcdn.net/x.mp4');
});
test('rate limit and access responses',async()=>{
  for (const [code,err] of [[429,/slow/],[403,/restricted/],[404,/missing/]])
    await assert.rejects(resolve(readLink(x),async()=>new Response('',{status:code})),err);
});

const reel=ig.replace('/p/','/reel/');
const embedPost=media=>JSON.stringify({contextJSON:JSON.stringify({gql_data:{shortcode_media:media}})});
const igNode={shortcode:'abcd123',is_video:true,video_url:'https://v.cdninstagram.com/A.mp4?a=1&b=2',
  dimensions:{width:1920,height:1440},display_url:'https://v.cdninstagram.com/cover.jpg'};
test('official Instagram embed after a Reel page with only metadata',async()=>{
  const seen=[];
  const result=await resolve(readLink(reel+'?igsh=tracker'),async u=>{
    seen.push(u);
    return data(u===reel?'<meta property="og:url" content="'+reel+'">':embedPost(igNode));
  });
  assert.deepEqual(seen,[reel,reel+'embed/captioned/']);
  assert.equal(result.cover,igNode.display_url);
  assert.equal(result.variants[0].url,igNode.video_url);
  assert.equal(result.variants[0].q,0);
});
test('Instagram embed IDs, hosts and public access are verified',async()=>{
  for(const [over,reason] of [[{shortcode:'not_it'},/missing/],[{video_url:'https://example.org/a.mp4'},/missing/],
    [{owner:{is_private:true}},/restricted/],[{is_age_restricted:true},/restricted/],[{can_download:false},/restricted/]]) {
    await assert.rejects(resolve(readLink(reel),async u=>data(u===reel?'':embedPost({...igNode,...over}))),reason);
  }
  let calls=0;
  await assert.rejects(resolve(readLink(reel),async()=>{calls++;return new Response('',{status:403});}),/restricted/);
  assert.equal(calls,1);
  await assert.rejects(resolve(readLink(reel),async()=>data('{"is_private":true}')),/restricted/);
});
test('Instagram preview is a cover only when it matches the requested Reel',async()=>{
  const og='<meta property="og:url" content="'+reel+'"><meta property="og:image" content="'+igNode.display_url+'">';
  const d=await parse(reel,og);
  assert.equal(d.cover,igNode.display_url);assert.equal(d.variants.length+d.items.length,0);
  await assert.rejects(parse(reel,og.replace('abcd123','other')),/missing/);
});
test('Instagram album in the embed uses only public posts in order',async()=>{
  const child={display_url:igNode.display_url};
  const carousel=embedPost({shortcode:'abcd123',edge_sidecar_to_children:{edges:[{node:child},{node:igNode}]}});
  const d=await resolve(readLink(ig),async u=>data(u===ig?'':carousel));
  assert.deepEqual(d.items.map(f=>f.type),['photo','video']);
});
test('TikTok media hosts validated individually and no untrusted mirror',async()=>{
  const urls=['https://example.org/private','https://v16.tiktok.com/1.mp4','https://v19.tiktok.com/2.mp4'];
  const d=await parse(tt,t({video:{bitrateInfo:[{PlayAddr:{Width:1280,Height:720,UrlList:urls}}]}}));
  assert.equal(d.variants[0].url,urls[1]);assert.deepEqual(d.variants[0].mirrors,[urls[2]]);
});
test('YouTube public thumbnail fallback verifies the post and refuses mismatched data',async()=>{
  const image='https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg';
  const get=async cover=>resolve(readLink(yt),async u=>{
    if (u.includes('/oembed?')) return data({provider_name:'YouTube',thumbnail_url:cover});
    return data(y([]));
  });
  const d=await get(image);
  assert.ok(d.src.shorts);assert.equal(d.cover,image);assert.equal(d.variants.length,0);
  assert.ok(!(await get(image.replace('abcdefghijk','zzzzzzzzzzz'))).cover);
  assert.ok(!(await get(image.replace('ytimg.com','example.net'))).cover);
});
test('age-restricted and login-only YouTube players stop without requesting any fallback',async()=>{
  let n=0;
  await assert.rejects(resolve(readLink(yt),async ()=>{
    n++;return data('var ytInitialPlayerResponse = {"playabilityStatus":{"status":"LOGIN_REQUIRED"}};');
  }),/restricted/);
  assert.equal(n,1);
});

const postId='Ugkx0123456789abcdefghijklmnopqrstuV';
const postURL='https://www.youtube.com/post/'+postId;
const photoURL='https://yt3.ggpht.com/media=s';
const pic=(k,crop='')=>({backstageImageRenderer:{image:{thumbnails:[512,4096,2048].map(width=>
  ({url:photoURL+width+crop+'-nd-v1?i='+k,width,height:width}))}}});
const page=(attachment,opts={})=>'var ytInitialData = '+JSON.stringify({contents:[
  {backstagePostRenderer:{postId:'another',backstageAttachment:pic(9)}},
  {backstagePostRenderer:{postId,backstageAttachment:attachment,authorThumbnail:pic(7),...opts}}]})+';</script>';
test('YouTube community post, mobile link and channel permalink are not videos',async()=>{
  for(const url of [postURL+'?si=tracking',postURL.replace('www.','m.'),'https://youtube.com/@examples/community?lb='+postId,
    'https://www.youtube.com/channel/UCrange/posts?x=1&lb='+postId]){
    const a=readLink('Фото '+url);assert.equal(a.site,'yp');assert.equal(a.url,postURL);
    const result=await parse(url,page(pic(1)));
    assert.equal(result.items.length,1);
    assert.equal(result.items[0].url,photoURL+'4096-nd-v1?i=1');
    assert.equal(result.items[0].display,photoURL+'2048-nd-v1?i=1');
  }
  assert.throws(()=>readLink('https://youtube.com/post/bad'));
});
test('YouTube post album uses uncropped frames in attachment order',async()=>{
  const r=await parse(postURL,page({postMultiImageRenderer:{images:[2,1,4,3].map(i=>pic(i,'-c-fcrop64=1,00000363ffff9fd0'))}}));
  assert.deepEqual(r.items.map(p=>p.url),[2,1,4,3].map(i=>photoURL+'4096-nd-v1?i='+i));
});
test('no YouTube profile pictures, wrong posts, other hosts or restricted media',async()=>{
  for (const opts of [{ageRestricted:true},{isMembersOnly:true},{isFamilySafe:false},{isPrivate:true}])
    await assert.rejects(parse(postURL,page(pic(1),opts)),/restricted/);
  for (const html of [page(pic(1),{postId:'other'}),page(null),page(pic(1)).replaceAll('yt3.ggpht.com','host.invalid')])
    await assert.rejects(parse(postURL,html),/missing/);
});
test('Reddit short permalinks can yield a public photo or fallback to JSON',async()=>{
  const url='https://www.reddit.com/r/cats/s/ABCDEFG123?from=share';
  const markup='<link rel="canonical" href="https://www.reddit.com/r/cats/comments/abcde/cat/">';
  const img='https://i.redd.it/abcdef12345.png';
  const tag='<shreddit-post id="t3_abcde" post-type="image" content-href="'+img+'">';
  const r=await parse(url,markup+tag);
  assert.equal(r.src.id,'abcde');assert.equal(r.items[0].url,img);
  let requests=[];
  const q=await resolve(readLink(url),async u=>{requests.push(u);return data(requests.length===1?markup:
    [{data:{children:[{data:{id:'abcde',url:img,over_18:false}}]}}]);});
  assert.equal(q.items[0].url,img);
  assert.deepEqual(requests,['https://www.reddit.com/r/cats/s/ABCDEFG123','https://www.reddit.com/comments/abcde/.json?raw_json=1']);
  await assert.rejects(parse(url,markup+tag.replace(' id=', ' nsfw id=')),/restricted/);
  await assert.rejects(parse(url,markup.replace('www.reddit.com','attacker.local')),/missing/);
});
test('Reddit HTTP denial returns only the Telegram preview option, restricted posts never do',async()=>{
  for(const u of ['https://reddit.com/r/cats/s/abcde123','https://redd.it/abcde']) {
    const info=await resolve(readLink(u),async()=>new Response('',{status:403}));
    assert.equal(info.reason,'rdCard');assert.deepEqual(info.items,[]);
  }
  const img='https://i.redd.it/abcdef12345.png';
  assert.equal((await resolve(readLink(img+'?x=1'),async()=>assert.fail())).items[0].url,img);
  assert.throws(()=>readLink(img.replace('i.redd.it','i.redd.it.test')));
  await assert.rejects(parse('https://redd.it/abcde',[{data:{children:[{data:{id:'abcde',over_18:true,url:img}}]}}]),/restricted/);
});
test('Reddit public HTML gallery stays within the post even without a JSON endpoint',async()=>{
  const url='https://www.reddit.com/r/cats/comments/abcde/cats/';
  const tag='<shreddit-post id="t3_abcde" post-type="gallery">';
  const img=i=>'<img src="https://preview.redd.it/cat'+i+'.jpg?width=800&amp;s=123">';
  const html=tag+img(9)+'<gallery-carousel>'+img(1)+img(2)+'</gallery-carousel></shreddit-post>'+img(8);
  const r=await parse(url,html);assert.equal(r.preview,true);
  assert.deepEqual(r.items.map(i=>i.url),[1,2].map(i=>'https://preview.redd.it/cat'+i+'.jpg?width=800&s=123'));
});
test('Reddit can use its attributed preview after an unavailable JSON endpoint',async()=>{
  const u='https://www.reddit.com/r/cats/comments/abcde/cats/';
  const meta='<meta property="og:url" content="'+u+'"><meta property="og:image" content="https://preview.redd.it/cat.jpg?a=123">';
  const go=h=>resolve(readLink(u),async v=>v===u?data(h):new Response('',{status:403}));
  assert.equal((await go(meta)).preview,true);
  for(const s of ['https://bad.example/cat.jpg','https://preview.redd.it/cat.jpg?blur=3','https://i.redd.it/avatar.svg'])
    assert.equal((await go(meta.replace('https://preview.redd.it/cat.jpg?a=123',s))).reason,'rdCard');
  await assert.rejects(go(meta.replace('abcde','abcdf')),/missing/);
  assert.equal((await go('<input name="js_challenge">')).reason,'rdCard');
});
