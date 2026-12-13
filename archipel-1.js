/* ===== Archipel – moteur de rendu des îles (partagé) ===== */
const ISL = (() => {
  const BIOMES = {
    tropical:{n:'Tropical',sand:'#f5e2a8',cliff:'#d6b46f',grass:'#7ed06c',grassD:'#5fb85a',shallow:'#7fe3e0',leaf:'#3fa85a',leaf2:'#2e8b4e',trunk:'#9a6b3f'},
    autumn:{n:'Automne',sand:'#ecd0a0',cliff:'#c0975f',grass:'#e3ad4b',grassD:'#cf9238',shallow:'#8fdcd2',leaf:'#e8802f',leaf2:'#c84b2b',trunk:'#7a4e2d'},
    winter:{n:'Hiver',sand:'#eef4fa',cliff:'#b3c6d8',grass:'#fbfdff',grassD:'#dbe8f3',shallow:'#a9e6f2',leaf:'#4f9079',leaf2:'#2f6d5c',trunk:'#6e5a4a'},
    desert:{n:'Désert',sand:'#f3d38f',cliff:'#cfa257',grass:'#e9c07a',grassD:'#d7a95e',shallow:'#76e0d0',leaf:'#7aa85a',leaf2:'#5d8f46',trunk:'#8a5f36'},
    sakura:{n:'Sakura',sand:'#f8e6cf',cliff:'#d9b99a',grass:'#aee594',grassD:'#8fd279',shallow:'#9ae6e6',leaf:'#f59ac0',leaf2:'#e873a6',trunk:'#7b5442'},
    volcano:{n:'Volcan',sand:'#6a5961',cliff:'#3b2f36',grass:'#7b6770',grassD:'#5f4d56',shallow:'#6fc9d6',leaf:'#6f8f55',leaf2:'#4f7040',trunk:'#4a3a33'}
  };
  const SW = {tropical:'#7ed06c',autumn:'#e8802f',winter:'#dbe8f3',desert:'#e9c07a',sakura:'#f59ac0',volcano:'#7b6770'};
  const TIMES = {day:'☀️ Jour',sunset:'🌅 Crépuscule',night:'🌙 Nuit'};
  const SHAPES = {round:'Ronde',oval:'Allongée',bay:'Baie',atoll:'Atoll',star:'Étoile'};
  const ITEMS = {palm:'Palmier',pine:'Sapin',oak:'Chêne',cherry:'Cerisier',cactus:'Cactus',house:'Maison',lighthouse:'Phare',windmill:'Moulin',tent:'Tente',fire:'Feu',rocks:'Rochers',flowers:'Fleurs',pond:'Mare',dock:'Ponton',flag:'Drapeau',boat:'Barque',barracks:'Caserne',warship:'Navire de guerre',market:'Marché',watchtower:'Tour de guet',monument:'Monument'};
  const FLAT = {pond:1,dock:1};
  const BLD = {house:1,dock:1,windmill:1,barracks:1,warship:1,lighthouse:1,market:1,watchtower:1,monument:1};
  const MAX_ITEMS = 60;

  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  const f=n=>Math.round(n*10)/10;

  function sanitize(c){
    c=c&&typeof c==='object'?c:{};
    const out={n:String(c.n||'').replace(/[<>&"']/g,'').slice(0,18).trim()||'Île sans nom',
      seed:(Number(c.seed)|0)||1,sh:SHAPES[c.sh]?c.sh:'round',sz:clamp(+c.sz||100,70,130),rg:clamp(+c.rg||0,0,100),
      bi:BIOMES[c.bi]?c.bi:'tropical',tm:TIMES[c.tm]?c.tm:'day',it:[]};
    if(Array.isArray(c.it)) for(const i of c.it.slice(0,MAX_ITEMS)){
      if(!i||!ITEMS[i.t]) continue;
      const o={t:i.t,x:clamp(+i.x||0,-200,200),y:clamp(+i.y||0,-200,200),f:i.f?1:0,s:clamp(+i.s||1,.6,1.8)};
      if(BLD[i.t]&&(+i.l|0)>1)o.l=clamp(+i.l|0,1,3);
      out.it.push(o);
    }
    return out;
  }

  function radiusAt(c,th){
    const r=rng(c.seed),ph=[];for(let k=0;k<7;k++)ph.push(r()*6.283);
    let n=0;for(let k=2;k<=6;k++)n+=Math.sin(k*th+ph[k])/k;
    let m=1+n*.2*(c.rg/100+.15);
    switch(c.sh){
      case'oval':m*=1+.28*Math.cos(2*th);break;
      case'bay':m*=1-.5*Math.pow(Math.max(0,Math.sin(th)),4);break;
      case'atoll':m*=1.08;break;
      case'star':m*=1+.2*Math.cos(5*th+ph[0]);break;
    }
    return c.sz*.95*m;
  }
  function pathFor(c,k=1,dx=0,dy=0,N=36){
    const p=[];for(let i=0;i<N;i++){const th=i/N*6.2832,r=radiusAt(c,th)*k;p.push([Math.cos(th)*r+dx,Math.sin(th)*r+dy])}
    let d=`M${f(p[0][0])} ${f(p[0][1])}`;
    for(let i=0;i<N;i++){const a=p[(i-1+N)%N],b=p[i],e=p[(i+1)%N],g=p[(i+2)%N];
      d+=`C${f(b[0]+(e[0]-a[0])/6)} ${f(b[1]+(e[1]-a[1])/6)} ${f(e[0]-(g[0]-b[0])/6)} ${f(e[1]-(g[1]-b[1])/6)} ${f(e[0])} ${f(e[1])}`}
    return d+'Z';
  }
  function inside(c,x,y){
    const th=Math.atan2(y,x),d=Math.hypot(x,y),r=radiusAt(c,th);
    return d<r*.8&&(c.sh!=='atoll'||d>r*.55);
  }
  function clampIn(c,x,y){
    const th=Math.atan2(y,x),d=Math.hypot(x,y),r=radiusAt(c,th);
    let nd=Math.min(d,r*.8);if(c.sh==='atoll'&&nd<r*.58)nd=r*.6;
    return[Math.cos(th)*nd,Math.sin(th)*nd];
  }
  function randomPoint(c){
    for(let i=0;i<80;i++){const x=(Math.random()*2-1)*c.sz*1.1,y=(Math.random()*2-1)*c.sz*1.1;if(inside(c,x,y))return[x,y]}
    return[0,0];
  }

  function glowC(x,y,r,col){return`<circle cx="${x}" cy="${y}" r="${r}" fill="url(#gl${col||''})" class="flick"/>`}
  function drawItem(t,p,night){
    let b='',g='',sh=14;
    switch(t){
      case'palm':{sh=12;
        b=`<path d="M0 0Q5-15-2-30" stroke="${p.trunk}" stroke-width="4.5" fill="none" stroke-linecap="round"/><g class="sway">`;
        [-25,35,95,155,215].forEach((a,i)=>b+=`<ellipse cx="10" cy="0" rx="12" ry="4.2" transform="translate(-2 -31) rotate(${a})" fill="${i%2?p.leaf2:p.leaf}"/>`);
        b+=`<circle cx="-3" cy="-28" r="2.4" fill="#6b4423"/><circle cx="1" cy="-27" r="2.4" fill="#7a4e2d"/></g>`;break}
      case'pine':sh=13;
        b=`<rect x="-2.5" y="-6" width="5" height="7" fill="${p.trunk}"/><g class="sway"><polygon points="0,-40 -13,-18 13,-18" fill="${p.leaf2}"/><polygon points="0,-30 -16,-8 16,-8" fill="${p.leaf}"/>`+
        (p.snow?`<polygon points="0,-40 -5,-32 5,-32" fill="#fff"/><polygon points="0,-30 -7,-22 7,-22" fill="#fff" opacity=".9"/>`:'')+`</g>`;break;
      case'oak':sh=15;
        b=`<rect x="-3" y="-14" width="6" height="15" rx="2" fill="${p.trunk}"/><g class="sway"><circle cx="0" cy="-26" r="14" fill="${p.leaf2}"/><circle cx="-8" cy="-20" r="10" fill="${p.leaf}"/><circle cx="8" cy="-21" r="10" fill="${p.leaf}"/><circle cx="-3" cy="-30" r="6" fill="#fff" opacity=".13"/></g>`;break;
      case'cherry':sh=15;
        b=`<rect x="-3" y="-14" width="6" height="15" rx="2" fill="#6b4a3c"/><g class="sway"><circle cx="0" cy="-26" r="14" fill="#f48fb8"/><circle cx="-9" cy="-20" r="10" fill="#f7a8c8"/><circle cx="9" cy="-21" r="10" fill="#f7a8c8"/><circle cx="-4" cy="-30" r="3" fill="#fff" opacity=".5"/><circle cx="6" cy="-26" r="2.4" fill="#fff" opacity=".5"/></g>`;break;
      case'cactus':sh=9;
        b=`<rect x="-5" y="-30" width="10" height="31" rx="5" fill="#5da06a"/><rect x="-14" y="-22" width="6" height="14" rx="3" fill="#5da06a"/><rect x="-14" y="-12" width="12" height="5" rx="2.5" fill="#5da06a"/><rect x="8" y="-26" width="6" height="12" rx="3" fill="#5da06a"/><rect x="2" y="-17" width="10" height="5" rx="2.5" fill="#5da06a"/><circle cx="0" cy="-31" r="2.5" fill="#ff8fab"/>`;break;
      case'house':sh=20;
        b=`<rect x="-15" y="-20" width="30" height="21" rx="2" fill="#fff1d6"/><polygon points="-19,-19 0,-36 19,-19" fill="#e8604c"/><rect x="-4" y="-12" width="8" height="13" rx="2" fill="#8b5a3c"/><rect x="7" y="-15" width="6" height="6" rx="1" fill="${night?'#ffe27a':'#a9dff0'}"/><rect x="9" y="-35" width="5" height="9" fill="#c85a47"/>`;
        if(night)g=glowC(10,-12,16);break;
      case'lighthouse':sh=12;
        b=`<polygon points="-8,0 8,0 5,-44 -5,-44" fill="#fff"/><polygon points="-7,-12 7,-12 6.3,-22 -6.3,-22" fill="#e8504a"/><polygon points="-5.6,-30 5.6,-30 5.2,-38 -5.2,-38" fill="#e8504a"/><rect x="-8" y="-48" width="16" height="5" rx="2" fill="#3b4a58"/><rect x="-5" y="-57" width="10" height="9" rx="2" fill="${night?'#fff3a3':'#bfe9f5'}"/><polygon points="-7,-57 0,-65 7,-57" fill="#3b4a58"/>`;
        if(night)g=glowC(0,-52,46);break;
      case'windmill':sh=16;
        b=`<polygon points="-11,0 11,0 7,-34 -7,-34" fill="#f3e3c3"/><polygon points="-9,-33 0,-44 9,-33" fill="#b9573f"/><rect x="-3" y="-10" width="6" height="10" rx="2" fill="#8b5a3c"/><g class="spin"><g transform="translate(0 -33)"><rect x="-2" y="-24" width="4" height="48" fill="#fff" stroke="#c9b48e" stroke-width=".8"/><rect x="-24" y="-2" width="48" height="4" fill="#fff" stroke="#c9b48e" stroke-width=".8"/></g></g><circle cx="0" cy="-33" r="3" fill="#8b5a3c"/>`;break;
      case'tent':sh=18;
        b=`<polygon points="-18,0 0,-28 18,0" fill="#ff9f5a"/><polygon points="-3,0 0,-14 3,0" fill="${night?'#ffe27a':'#7a3b22'}"/><polygon points="0,-28 18,0 6,0" fill="#e5803c"/><line x1="0" y1="-28" x2="0" y2="-34" stroke="#7a4e2d" stroke-width="2"/>`;
        if(night)g=glowC(0,-6,20);break;
      case'fire':sh=9;
        b=`<rect x="-9" y="-3" width="18" height="4" rx="2" fill="#6b4423" transform="rotate(10)"/><rect x="-9" y="-3" width="18" height="4" rx="2" fill="#7a4e2d" transform="rotate(-10)"/><path class="flick" d="M0-4C-8-10-4-18 0-24C4-18 8-10 0-4Z" fill="#ff8a3d"/><path d="M0-4C-4-8-2-13 0-16C2-13 4-8 0-4Z" fill="#ffd84d"/>`;
        g=glowC(0,-8,night?34:16,'f');break;
      case'rocks':sh=14;
        b=`<ellipse cx="-6" cy="-4" rx="9" ry="6" fill="#aab4bd"/><ellipse cx="7" cy="-3" rx="7" ry="5" fill="#8f9aa5"/><ellipse cx="-8" cy="-7" rx="4" ry="2" fill="#fff" opacity=".3"/>`;break;
      case'flowers':sh=12;
        [[-8,-2,'#ff7aa8'],[0,-6,'#ffd84d'],[8,-2,'#fff'],[-3,2,'#b48cff'],[5,3,'#ff9f5a']].forEach(([x,y,c])=>b+=`<line x1="${x}" y1="${y}" x2="${x}" y2="${y+7}" stroke="#4aa35a" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="3.2" fill="${c}"/><circle cx="${x}" cy="${y}" r="1.2" fill="#f5a623"/>`);break;
      case'pond':sh=0;
        b=`<ellipse cx="0" cy="0" rx="26" ry="15" fill="#6bc7e6" stroke="#fff" stroke-width="3"/><ellipse cx="-6" cy="-3" rx="10" ry="3" fill="#fff" opacity=".35"/><circle cx="9" cy="2" r="4" fill="#5fb85a"/>`;break;
      case'dock':sh=0;
        b=`<rect x="-6" y="-8" width="14" height="40" rx="2" fill="#a97a4c"/>`;
        for(let i=0;i<7;i++)b+=`<line x1="-6" y1="${-4+i*5.6}" x2="8" y2="${-4+i*5.6}" stroke="#7d5632" stroke-width="1.2"/>`;
        b+=`<circle cx="-7" cy="30" r="2.6" fill="#6b4423"/><circle cx="9" cy="30" r="2.6" fill="#6b4423"/>`;break;
      case'flag':sh=6;
        b=`<line x1="0" y1="0" x2="0" y2="-36" stroke="#7a4e2d" stroke-width="2.4" stroke-linecap="round"/><path class="sway" d="M1-36L22-30L1-22Z" fill="#ff5a5f"/>`;break;
      case'barracks':sh=24;
        b=`<rect x="-19" y="-18" width="38" height="19" rx="2" fill="#9aa5b1"/><rect x="-19" y="-22" width="38" height="5" fill="#7d8996"/>`;
        [-19,-10,-1,8,15].forEach(x=>b+=`<rect x="${x}" y="-26" width="5" height="5" fill="#7d8996"/>`);
        b+=`<rect x="-4" y="-12" width="8" height="13" rx="4" fill="#4b3a2f"/><line x1="13" y1="-26" x2="13" y2="-42" stroke="#7a4e2d" stroke-width="2"/><path class="sway" d="M13-42L28-37L13-32Z" fill="#d94a4a"/>`;break;
      case'warship':sh=22;
        b=`<path d="M-22-5H22L14 8H-14Z" fill="#5b4636"/><rect x="-14" y="-3" width="28" height="3" fill="#3f2f24"/><rect x="-1.2" y="-34" width="2.4" height="30" fill="#4a3526"/><path class="sway" d="M2-33V-9H17Z" fill="#cfd6dc"/><path d="M-2-30V-10H-15Z" fill="#e4e9ed"/><path class="sway" d="M-1.5-34L-11-31L-1.5-28Z" fill="#d94a4a"/><circle cx="-16" cy="-1" r="2.2" fill="#222"/><circle cx="16" cy="-1" r="2.2" fill="#222"/>`;break;
      case'market':sh=24;
        b=`<rect x="-16" y="-14" width="32" height="15" rx="2" fill="#e9c9a0"/>`;
        [0,1,2,3].forEach(i=>b+=`<polygon points="${-19+i*9.5},-14 ${-14+i*7},-27 ${-7+i*7},-27 ${-9.5+i*9.5},-14" fill="${i%2?'#fff':'#e85d5d'}"/>`);
        b+=`<circle cx="-7" cy="-5" r="3" fill="#ff9f5a"/><circle cx="0" cy="-5" r="3" fill="#7ed06c"/><circle cx="7" cy="-5" r="3" fill="#ffd84d"/>`;break;
      case'watchtower':sh=14;
        b=`<rect x="-7" y="-36" width="14" height="37" fill="#9c7a52"/><rect x="-11" y="-44" width="22" height="9" rx="2" fill="#b08a5e"/><polygon points="-13,-44 0,-57 13,-44" fill="#7d4f33"/><rect x="-3" y="-28" width="6" height="9" rx="3" fill="#4b3a2f"/><line x1="0" y1="-57" x2="0" y2="-66" stroke="#7a4e2d" stroke-width="2"/><path class="sway" d="M0-66L12-62L0-58Z" fill="#3a8fd1"/>`;break;
      case'monument':sh=18;
        b=`<rect x="-15" y="-6" width="30" height="7" rx="2" fill="#aab4bd"/><rect x="-11" y="-12" width="22" height="7" rx="2" fill="#c3ccd4"/><polygon points="-5,-12 5,-12 3,-54 -3,-54" fill="#e3e9ee"/><polygon points="-3,-54 3,-54 0,-62" fill="#ffd04d"/><circle cx="0" cy="-30" r="3.4" fill="#ffd04d"/>`;
        g=glowC(0,-36,night?40:18);break;
      case'boat':sh=15;
        b=`<path d="M-14-4H14L9 5H-9Z" fill="#a0522d"/><rect x="-1" y="-26" width="2" height="23" fill="#6b4423"/><path class="sway" d="M2-26V-7H16Z" fill="#fff"/>`;break;
    }
    return[sh?`<ellipse cx="0" cy="1" rx="${sh}" ry="${sh*.34}" fill="#000" opacity=".16"/>`+b:b,g];
  }

  const DEFS=`<defs>
<radialGradient id="gl"><stop offset="0" stop-color="#ffe9a0" stop-opacity=".85"/><stop offset="1" stop-color="#ffd060" stop-opacity="0"/></radialGradient>
<radialGradient id="glf"><stop offset="0" stop-color="#ffb347" stop-opacity=".8"/><stop offset="1" stop-color="#ff7a30" stop-opacity="0"/></radialGradient>
</defs>`;

  function render(c,opt={}){
    const p=Object.assign({snow:c.bi==='winter'},BIOMES[c.bi]);
    const night=c.tm==='night',list=c.it.map((it,i)=>({it,i})).sort((a,b)=>((FLAT[a.it.t]?-1e3:0)+a.it.y)-((FLAT[b.it.t]?-1e3:0)+b.it.y));
    let body='',glow='';
    for(const{it,i}of list){
      const[b,g]=drawItem(it.t,p,night),L=it.l>1?it.l:1,s=it.s*(1+.08*(L-1)),tr=`translate(${f(it.x)} ${f(it.y)})`;
      body+=`<g class="itm" data-i="${i}" transform="${tr} scale(${it.f?-s:s} ${s})"><circle cx="0" cy="-10" r="20" fill="#000" opacity="0" data-hit="1"/>${b}${L>1?`<g transform="translate(0 12) scale(${it.f?-1:1} 1)" pointer-events="none"><rect x="-11" y="-6" width="22" height="12" rx="6" fill="#ffb347" stroke="#fff" stroke-width="1.5"/><text y="3" text-anchor="middle" font-size="8.5" font-weight="900" fill="#fff">Nv${L}</text></g>`:''}</g>`;
      if(g)glow+=`<g transform="${tr} scale(${s})">${g}</g>`;
    }
    const sd=opt.noRipple?'':`<path class="rip" d="${pathFor(c,1.18)}" fill="none" stroke="#fff" stroke-width="2.5"/>`;
    let land=`<path d="${pathFor(c,1.3)}" fill="${p.shallow}" opacity=".45"/>${sd}<path d="${pathFor(c,1.1)}" fill="#fff" opacity=".55"/>`+
      `<path d="${pathFor(c,1,0,10)}" fill="${p.cliff}"/><path d="${pathFor(c)}" fill="${p.sand}"/>`+
      `<path d="${pathFor(c,.82,0,-1)}" fill="${p.grassD}"/><path d="${pathFor(c,.8,0,-3)}" fill="${p.grass}"/><path d="${pathFor(c,.5,-6,-9)}" fill="#fff" opacity=".14"/>`;
    if(c.sh==='atoll')land+=`<path d="${pathFor(c,.5,0,2)}" fill="#fff" opacity=".6"/><path d="${pathFor(c,.46,0,3)}" fill="${p.shallow}"/>`;
    if(c.bi==='volcano')land+=`<path d="M-26 -4L-10-34Q0-40 10-34L26-4Z" fill="#3b2f36"/><path d="M-10-34Q0-28 10-34Q0-42-10-34Z" fill="#ff6a3d"/>`;
    const tint=c.tm==='night'?`<path d="${pathFor(c,1.35)}" fill="#0b1e3b" opacity=".28" pointer-events="none"/>`:c.tm==='sunset'?`<path d="${pathFor(c,1.35)}" fill="#ff8c42" opacity=".14" pointer-events="none"/>`:'';
    return`<g>${land}${body}${tint}</g>${glow?`<g opacity=".85" pointer-events="none">${glow}</g>`:''}`;
  }

  function defaults(){return sanitize({n:'',seed:Math.floor(Math.random()*1e6)+1,sh:'round',sz:100,rg:45,bi:'tropical',tm:'day',it:[]})}
  function random(name){
    const c=sanitize({n:name||'',seed:Math.floor(Math.random()*1e6)+1,sh:Object.keys(SHAPES)[Math.random()*5|0],sz:85+Math.random()*35,rg:20+Math.random()*70,bi:Object.keys(BIOMES)[Math.random()*6|0],tm:'day',it:[]});
    const pool={tropical:['palm','palm','flowers','rocks'],autumn:['oak','oak','pine','flowers'],winter:['pine','pine','rocks'],desert:['rocks','rocks','flowers'],sakura:['oak','flowers','oak'],volcano:['rocks','rocks','pine']}[c.bi];
    const n=3+Math.random()*3|0;
    for(let i=0;i<n;i++){const[x,y]=randomPoint(c);c.it.push({t:pool[Math.random()*pool.length|0],x,y,f:Math.random()<.5?1:0,s:.9+Math.random()*.4})}
    const[hx,hy]=randomPoint(c);c.it.push({t:'flag',x:hx,y:hy,f:0,s:1});
    return c;
  }
  function icon(t,bi){return`<svg viewBox="-24 -50 48 62">${drawItem(t,Object.assign({snow:bi==='winter'},BIOMES[bi||'tropical']),false)[0]}</svg>`}
  const itemSvg=(t,bi,night)=>drawItem(t,Object.assign({snow:bi==='winter'},BIOMES[bi||'tropical']),!!night)[0];
  return{itemSvg,BIOMES,SW,TIMES,SHAPES,ITEMS,MAX_ITEMS,DEFS,sanitize,radiusAt,pathFor,inside,clampIn,randomPoint,render,defaults,random,icon,clamp};
})();

/* ===== Archipel – utilitaires + éditeur d'île ===== */
const $=s=>document.querySelector(s);
const NS='http://www.w3.org/2000/svg';
function show(id){for(const s of document.querySelectorAll('.screen'))s.classList.toggle('on',s.id===id)}
let toastT;
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('on'),Math.min(5000,1800+t.length*40))}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function wavesSVG(n,range,seed){
  let r=seed||7,o='';const rnd=()=>(r=(r*16807)%2147483647)/2147483647;
  for(let i=0;i<n;i++){const x=(rnd()*2-1)*range,y=(rnd()*2-1)*range,s=.6+rnd()*.9;
    o+=`<path d="M0 0q5-5 10 0t10 0" transform="translate(${x|0} ${y|0}) scale(${s})" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="${(.16+rnd()*.22).toFixed(2)}"/>`}
  return o;
}

const Editor=(()=>{
  let cfg,tool=null,selI=-1,drag=null,cb={},placing=null;
  const svg=$('#esvg'),sel=$('#sel');
  svg.innerHTML=ISL.DEFS+`<g id="ewave"></g><g id="eg"></g><g id="eov"></g>`;
  $('#ewave').innerHTML=wavesSVG(32,260,11);
  $('#ed').style.background='radial-gradient(120% 90% at 50% 20%,#35c3dd 0%,#1693b9 55%,#0c6a8f 100%)';

  const trf=it=>`translate(${it.x.toFixed(1)} ${it.y.toFixed(1)}) scale(${it.f?-it.s:it.s} ${it.s})`;
  function pt(e){const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const q=p.matrixTransform(svg.getScreenCTM().inverse());return[q.x,q.y]}

  function draw(){
    $('#eg').innerHTML=ISL.render(cfg);
    const it=cfg.it[selI];
    if(!placing)$('#eov').innerHTML=it?`<circle cx="${it.x}" cy="${it.y-10*it.s}" r="${24*it.s}" fill="rgba(255,255,255,.18)" stroke="#fff" stroke-width="2.4" stroke-dasharray="5 5" class="spin" pointer-events="none"/>`:'';
    sel.classList.toggle('on',!!it&&!placing);
    if(placing)ghost();
    $('#edTitle').textContent=cfg.n&&cfg.n!=='Île sans nom'?cfg.n:'Mon île';
    hint();
  }
  function hint(){
    const h=$('#hint');
    h.textContent=tool?`Touche l'île pour poser : ${ISL.ITEMS[tool]}`:(cfg.it.length?'Glisse un décor pour le déplacer':'Choisis un décor puis touche l\'île');
  }
  function syncUI(){
    $('#islName').value=cfg.n==='Île sans nom'?'':cfg.n;
    $('#size').value=cfg.sz;$('#rough').value=cfg.rg;
    for(const b of $('#shapes').children)b.classList.toggle('on',b.dataset.k===cfg.sh);
    for(const b of $('#biomes').children)b.classList.toggle('on',b.dataset.k===cfg.bi);
    for(const b of $('#times').children)b.classList.toggle('on',b.dataset.k===cfg.tm);
    buildItems();
  }
  function buildItems(){
    $('#items').innerHTML=Object.keys(Game.DECOR).map(k=>{const lk=!Game.unlocked(k);
      return`<button class="it${tool===k?' on':''}${lk?' lock':''}" data-k="${k}">${ISL.icon(k,cfg.bi)}<span>${lk?'🔒 Niv '+Game.DECOR[k]:ISL.ITEMS[k]}</span></button>`}).join('');
  }
  const mk=(box,obj,fn)=>{$(box).innerHTML=Object.keys(obj).map(k=>`<button class="chip" data-k="${k}">${fn(k)}</button>`).join('')};
  mk('#shapes',ISL.SHAPES,k=>ISL.SHAPES[k]);
  mk('#biomes',ISL.BIOMES,k=>`<span class="sw" style="background:${ISL.SW[k]}"></span>${ISL.BIOMES[k].n}`);
  mk('#times',ISL.TIMES,k=>ISL.TIMES[k]);

  const pick=(box,key)=>$(box).addEventListener('click',e=>{const b=e.target.closest('.chip');if(!b)return;cfg[key]=b.dataset.k;syncUI();draw()});
  pick('#shapes','sh');pick('#biomes','bi');pick('#times','tm');
  $('#size').addEventListener('input',e=>{cfg.sz=+e.target.value;fit();draw()});
  $('#rough').addEventListener('input',e=>{cfg.rg=+e.target.value;fit();draw()});
  $('#islName').addEventListener('input',e=>{cfg.n=e.target.value.slice(0,18);$('#edTitle').textContent=cfg.n.trim()||'Mon île'});
  function fit(){for(const i of cfg.it){const[x,y]=ISL.clampIn(cfg,i.x,i.y);i.x=x;i.y=y}}

  $('#tabs').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
    for(const t of $('#tabs').children)t.classList.toggle('on',t===b);
    for(const p of document.querySelectorAll('.pane'))p.classList.toggle('on',p.id===b.dataset.p)});
  $('#items').addEventListener('click',e=>{const b=e.target.closest('.it');if(!b)return;
    if(!Game.unlocked(b.dataset.k)){toast(`Se débloque au niveau ${Game.DECOR[b.dataset.k]}`);return}
    tool=tool===b.dataset.k?null:b.dataset.k;selI=-1;buildItems();draw()});

  function ghost(){
    $('#eov').innerHTML=`<g transform="translate(${placing.x.toFixed(1)} ${placing.y.toFixed(1)})" pointer-events="none"><circle cy="-10" r="30" fill="rgba(255,255,255,.22)" stroke="#fff" stroke-width="2.6" stroke-dasharray="6 5" class="spin"/><g opacity=".9">${ISL.itemSvg(placing.t,cfg.bi,cfg.tm==='night')}</g></g>`;
  }
  const movePlace=e=>{const[x,y]=pt(e),[a,b]=ISL.clampIn(cfg,x,y);placing.x=a;placing.y=b;ghost()};
  const endPlace=()=>{placing=null;$('#ed').classList.remove('placing')};
  svg.addEventListener('pointerdown',e=>{
    if(placing){placing.drag=true;svg.setPointerCapture(e.pointerId);movePlace(e);return}
    const el=e.target.closest('.itm'),[x,y]=pt(e);
    if(el){selI=+el.dataset.i;const it=cfg.it[selI];drag={el,dx:x-it.x,dy:y-it.y,moved:false,id:e.pointerId};
      svg.setPointerCapture(e.pointerId);draw();drag.el=$('#eg').querySelector(`.itm[data-i="${selI}"]`);return}
    if(tool){
      if(cfg.it.length>=ISL.MAX_ITEMS){toast('Maximum de décors atteint');return}
      if(!ISL.inside(cfg,x,y)){const[a,b]=ISL.clampIn(cfg,x,y);cfg.it.push({t:tool,x:a,y:b,f:Math.random()<.5?1:0,s:1})}
      else cfg.it.push({t:tool,x,y,f:Math.random()<.5?1:0,s:1});
      selI=cfg.it.length-1;draw();
      const n=$('#eg').querySelector(`.itm[data-i="${selI}"]`);
      if(n){const it=cfg.it[selI],c=(dy,k)=>`translate(${it.x}px,${it.y+dy}px) scale(${it.f?-it.s*k:it.s*k},${it.s*k})`;
        n.animate([{opacity:0,transform:c(-16,.5)},{opacity:1,transform:c(0,1)}],{duration:280,easing:'cubic-bezier(.2,.9,.3,1.4)'})}
      return}
    selI=-1;draw();
  });
  svg.addEventListener('pointermove',e=>{
    if(placing){if(placing.drag)movePlace(e);return}
    if(!drag)return;const[x,y]=pt(e),it=cfg.it[selI];
    const[a,b]=ISL.clampIn(cfg,x-drag.dx,y-drag.dy);it.x=a;it.y=b;drag.moved=true;
    drag.el.setAttribute('transform',trf(it));
    $('#eov').firstChild&&($('#eov').firstChild.setAttribute('cx',a),$('#eov').firstChild.setAttribute('cy',b-10*it.s));
  });
  const end=()=>{if(placing){placing.drag=false;return}if(drag){const m=drag.moved;drag=null;if(m)draw()}};
  svg.addEventListener('pointerup',end);svg.addEventListener('pointercancel',end);

  const mod=fn=>()=>{const it=cfg.it[selI];if(!it)return;fn(it);draw()};
  $('#sBig').onclick=mod(i=>i.s=ISL.clamp(i.s*1.15,.6,1.8));
  $('#sSmall').onclick=mod(i=>i.s=ISL.clamp(i.s/1.15,.6,1.8));
  $('#sFlip').onclick=mod(i=>i.f=i.f?0:1);
  $('#sDel').onclick=()=>{if(selI<0)return;cfg.it.splice(selI,1);selI=-1;draw()};
  $('#clearBtn').onclick=()=>{cfg.it=[];selI=-1;draw()};
  $('#dice').onclick=()=>{const n=cfg.n,t=cfg.tm;cfg=ISL.random();cfg.n=n;cfg.tm=t;selI=-1;tool=null;syncUI();draw();
    $('#eg').animate([{transform:'scale(.8)',opacity:.2},{transform:'scale(1)',opacity:1}],{duration:420,easing:'cubic-bezier(.2,.9,.3,1.3)'})};
  $('#edBack').onclick=()=>{if(placing){endPlace();cb.onCancel&&cb.onCancel();return}cb.onBack&&cb.onBack()};
  $('#plNo').onclick=()=>{endPlace();cb.onCancel&&cb.onCancel()};
  $('#plOk').onclick=()=>{const p=placing;if(!p)return;endPlace();cb.onPlace&&cb.onPlace(p.x,p.y)};
  $('#pubBtn').onclick=()=>{cfg.n=(cfg.n||'').trim()||'Île sans nom';cb.onPublish&&cb.onPublish(ISL.sanitize(cfg))};

  return{openPlace(c,t,callbacks){
    cfg=ISL.sanitize(c);cb=callbacks||{};tool=null;selI=-1;const[x,y]=ISL.randomPoint(cfg);
    placing={t,x,y,drag:false};$('#ed').classList.add('placing');$('#plName').textContent='Placer : '+(ISL.ITEMS[t]||t);
    $('#edBack').style.visibility='visible';draw();show('ed')},
  open(c,callbacks){endPlace();cfg=ISL.sanitize(c);cb=callbacks||{};tool=null;selI=-1;
    $('#edBack').style.visibility=cb.onBack?'visible':'hidden';
    syncUI();draw();show('ed')}};
})();

/* ===== Archipel – carte de l'océan (caméra, îles, bateaux, effets) ===== */
const World=(()=>{
  const svg=$('#wsvg'),D=470;
  svg.innerHTML=ISL.DEFS+`<defs><pattern id="wv" width="220" height="220" patternUnits="userSpaceOnUse"><g>${wavesSVG(6,95,5).replace(/translate\(([-\d]+) ([-\d]+)\)/g,(m,a,b)=>`translate(${+a+110} ${+b+110})`)}</g></pattern></defs>
<g id="cam"><rect x="-9000" y="-9000" width="18000" height="18000" fill="url(#wv)"/><g id="isl"></g><g id="boats"></g><g id="fx"></g></g>`;
  const cam={x:0,y:0,z:.8},tgt={x:0,y:0,z:.8},isl=new Map(),boats=new Map(),cb={};
  let W=innerWidth,H=innerHeight,drag=false,sel=null,lastCam='',cullT=0;
  const wEl=$('#world'),camEl=$('#cam'),islLayer=$('#isl'),boatsLayer=$('#boats'),fxLayer=$('#fx');

  function slotPos(i){
    if(i<=0)return[0,0];
    let k=1,acc=1;while(i>=acc+6*k){acc+=6*k;k++}
    const j=i-acc,s=Math.floor(j/k),t=j%k,A=a=>[Math.cos(a*Math.PI/3),Math.sin(a*Math.PI/3)],c1=A(s),c2=A(s+1);
    const jx=Math.sin(i*12.9898)*28,jy=Math.cos(i*78.233)*28;
    return[(c1[0]*(k-t)+c2[0]*t)*D+jx,(c1[1]*(k-t)+c2[1]*t)*D*.86+jy];
  }

  const VC={w:['#a0693d','#7a4e2d'],s:['#8a96a3','#f2c14e'],f:['#3a8fd1','#2a6fa8'],sol:['#d94a4a','#9aa5b1'],i:['#f2a65a',null]};
  const vilSvg=k=>{const c=VC[k]||VC.i;return`<g class="vi"><ellipse rx="4.6" ry="1.6" fill="#000" opacity=".2"/><text class="vt" y="-21" text-anchor="middle" font-size="9" display="none"></text><g class="vb"><rect x="-3" y="-10" width="6" height="8" rx="2.6" fill="${c[0]}"/><circle cy="-12.6" r="3.2" fill="#f6d2a8"/>${c[1]?`<path d="M-3.5-13.2a3.5 3.5 0 0 1 7 0z" fill="${c[1]}"/>`:''}</g></g>`};
  function mountVil(o){
    const old=o.g.querySelector('.vl');if(old)old.remove();
    const g=document.createElementNS(NS,'g');g.setAttribute('class','vl');g.setAttribute('pointer-events','none');
    g.innerHTML=o.vil.map(v=>vilSvg(v.k)).join('');
    o.bub=0;o.vil.forEach((v,i)=>{v.i=i;v.el=g.children[i];v.vb=v.el.querySelector('.vb');v.vt=v.el.querySelector('.vt');v.lastTr='';v.lastBob='';v.bub=null;v.wd=0;if(v.hid)v.el.setAttribute('opacity',0)});
    o.g.insertBefore(g,o.lab);
  }
  function syncVil(o,d){
    const k=[],pop=Math.min(12,d.pop||0);
    for(let i=0;i<(d.sol||0);i++)k.push('sol');
    if(d.job)for(const r of'wsf')for(let i=0;i<(d.job[r]||0);i++)k.push(r);
    while(k.length<pop)k.push('i');k.length=pop;
    const sig=k.join('');if(o.vsig===sig)return;o.vsig=sig;
    o.vil=o.vil||[];
    while(o.vil.length>k.length)o.vil.pop();
    while(o.vil.length<k.length){const[x,y]=ISL.randomPoint(o.cfg);o.vil.push({x,y,tx:null,ty:0,w:Math.random()*2.5})}
    k.forEach((kk,i)=>o.vil[i].k=kk);
    mountVil(o);
  }

  const SATA=[30,90,150,210,270,330];
  function satBuild(d,o){
    o.sats=[];let h='';
    for(const s of d.sat||[]){
      const a=SATA[s.i]*Math.PI/180,dx=Math.cos(a)*250,dy=Math.sin(a)*225;
      if(d.me)o.sats.push({i:s.i,x:o.x+dx,y:o.y+dy});
      h+=`<g class="sat" opacity="${s.st==='lock'?.5:1}" pointer-events="none"><g transform="translate(${dx.toFixed(1)} ${dy.toFixed(1)}) scale(.6)">${ISL.render(s.cfg,{noRipple:true})}</g><text x="${dx.toFixed(1)}" y="${(dy+64).toFixed(1)}" text-anchor="middle" font-weight="800" font-size="13" fill="#fff" stroke="rgba(8,50,80,.55)" stroke-width="3.5" paint-order="stroke" stroke-linejoin="round">${esc(s.lb)}</text></g>`;
    }
    return h;
  }
  function hitSat(x,y){for(const o of isl.values())if(o.me&&o.sats)for(const s of o.sats)if(Math.hypot(x-s.x,y-s.y)<48)return s.i;return null}
  /* ---- habitants : noms, traits, métiers visibles, phrases ---- */
  const VN=['Marion','Louis','Jade','Hugo','Léna','Noé','Zélie','Théo','Maëlle','Gaspard','Iris','Basile','Anouk','Milo','Lola','Ezra','Capucine','Joseph','Mia','Oscar','Rose','Simon','Alba','Félix'];
  const VT=[['joyeux','La vie est belle !'],['travailleur','Au travail !'],['rêveur','Je rêve d\'un grand voyage…'],['courageux','Prêt à défendre l\'île !'],['gourmand','J\'ai un petit creux…'],['timide','Euh… bonjour…']];
  const VJ={w:'Bûcheron',s:'Mineur',f:'Pêcheur',sol:'Soldat',i:'Habitant'},TOOL={w:'🪓',s:'⛏️',f:'🎣'},TREES={palm:1,pine:1,oak:1,cherry:1};
  const vh=(o,v)=>{let h=0;for(const c of String(o.g.dataset.uid)+':'+v.i)h=(h*31+c.charCodeAt(0))>>>0;return h};
  const vName=(o,v)=>VN[vh(o,v)%VN.length],vTrait=(o,v)=>VT[(vh(o,v)>>>5)%VT.length];
  const pk=a=>a[Math.random()*a.length|0];
  function phrase(o,v){
    const P=['Quelle belle île !','Salut capitaine !','On construit quoi aujourd\'hui ?','Le temps passe vite ici.','Vivement la récolte !'],bi=o.cfg.bi,tr=vTrait(o,v);
    const J={w:['Encore un tronc !','Ça sent bon le bois.','Tchac !'],s:['Clang !','Du bon minerai !','Cette pierre est solide.'],f:['Ça mord !','Belle prise !','Le poisson abonde.'],sol:['Tout est calme.','Je garde l\'île !','Rien à signaler.']}[v.k]||[];
    const B={winter:['Brr, il fait froid !'],desert:['Quelle chaleur !'],sakura:['Les cerisiers sont magnifiques.'],volcano:['Ce volcan me fait peur…'],tropical:['Ah, le soleil des tropiques !'],autumn:['Les feuilles sont jolies.']}[bi]||[];
    let pool=[...P,...J,...J,...B,tr[1]];
    if(o.cfg.tm==='night')pool=['Il se fait tard…','Je vais bientôt dormir.','Quelle belle nuit.'];
    try{if(o.me&&window.Game){const g=Game.g,n=Date.now();
      if(g.buff&&g.buff.until>n)pool=pool.concat(g.buff.m>1?['Quel beau temps !','On produit à toute vitesse !']:['Brr, quelle tempête !','Ça souffle fort…']);
      if(['w','s','f'].some(r=>g.res[r]>=Game.cap()-1))pool=pool.concat(['Le stock est plein !','Il faudrait dépenser des ressources.'])}}catch(e){}
    return pk(pool);
  }
  function sayVil(o,v,txt){
    const t=String(txt||phrase(o,v)||'').slice(0,40);if(!t||!v.el)return;
    if(v.bub)v.bub.remove();else o.bub=(o.bub||0)+1;
    const wd=Math.max(40,t.length*5.5+14),g=document.createElementNS(NS,'g');g.setAttribute('pointer-events','none');v.bd=0;
    g.innerHTML=`<rect x="${-wd/2}" y="-46" width="${wd}" height="17" rx="8.5" fill="#fff" stroke="rgba(8,50,80,.25)"/><path d="M-3-29L0-25L3-29Z" fill="#fff"/><text y="-37.5" text-anchor="middle" dominant-baseline="middle" font-size="9.5" font-weight="800" fill="#0d2b3e"></text>`;
    g.querySelector('text').textContent=t;v.el.appendChild(g);v.bub=g;v.bl=4.5;
  }
  function pickSpot(o,v){
    const it=o.cfg.it,pickI=f=>{const a=it.filter(f);return a.length?pk(a):null};let s=null,wk=0;
    if(v.k==='w'){s=pickI(i=>TREES[i.t]);wk=s?1:0}
    else if(v.k==='s'){s=pickI(i=>i.t==='rocks');wk=s?1:0}
    else if(v.k==='f'){const th=Math.random()*6.283,r=ISL.radiusAt(o.cfg,th)*.72,[x,y]=ISL.clampIn(o.cfg,Math.cos(th)*r,Math.sin(th)*r);return[x,y,1]}
    else if(v.k==='sol')s=pickI(i=>i.t==='barracks'||i.t==='watchtower');
    if(s){const[x,y]=ISL.clampIn(o.cfg,s.x+(Math.random()*24-12),s.y+6+Math.random()*8);return[x,y,wk]}
    const p=ISL.randomPoint(o.cfg);return[p[0],p[1],0];
  }
  function hitVil(x,y){
    const R=Math.max(12,16/Math.max(.5,cam.z));let best=null,bd=1e9;
    for(const o of isl.values()){if(!o.vil||o.vis===false)continue;
      for(const v of o.vil){if(!v.el||v.hid)continue;const d=Math.hypot(x-(o.x+v.x),y-(o.y+v.y-8));if(d<R&&d<bd){bd=d;best={o,v}}}}
    return best;
  }
  function setIslands(list){
    const seen=new Set();
    for(const d of list){
      seen.add(d.uid);
      const visKey=JSON.stringify(d.cfg)+'|'+d.slot+'|'+d.owner+'|'+(d.ti||'')+'|'+(d.sat||[]).map(s=>s.i+s.st).join();
      let o=isl.get(d.uid);
      if(!o){
        o={g:document.createElementNS(NS,'g'),visKey:'',online:null};
        o.g.classList.add('wi');o.g.dataset.uid=d.uid;islLayer.appendChild(o.g);isl.set(d.uid,o);o.fresh=true;
      }
      if(o.visKey!==visKey){
        o.visKey=visKey;o.cfg=d.cfg;o.slot=d.slot;[o.x,o.y]=slotPos(d.slot);o.owner=d.owner;o.me=d.me;o.rad=d.cfg.sz*1.3;o.vsig=null;o.vn=null;
        if(o.vil)for(const v of o.vil){[v.x,v.y]=ISL.clampIn(d.cfg,v.x,v.y);v.tx=null}
        o.g.setAttribute('transform',`translate(${o.x.toFixed(1)} ${o.y.toFixed(1)})`);
        o.g.innerHTML=`<g class="body">${ISL.render(d.cfg,{noRipple:false})}</g>${satBuild(d,o)}<g class="lab" transform="translate(0 ${o.rad+30})" pointer-events="none"><text class="nm" text-anchor="middle" font-weight="900" font-size="22" fill="#fff" stroke="rgba(8,50,80,.55)" stroke-width="5" paint-order="stroke" stroke-linejoin="round"></text><text class="vs" y="42" text-anchor="middle" font-weight="800" font-size="14" fill="#fff" stroke="rgba(8,50,80,.5)" stroke-width="4" paint-order="stroke"></text><text class="ow" y="20" text-anchor="middle" font-weight="800" font-size="14" fill="#fff" opacity=".85" stroke="rgba(8,50,80,.5)" stroke-width="4" paint-order="stroke"></text><circle class="on" cx="0" cy="-34" r="6" fill="#2fbf8a" stroke="#fff" stroke-width="2.5" display="none"/></g>`;
        o.lab=o.g.querySelector('.lab');
        o.vsEl=o.lab.querySelector('.vs');
        o.onEl=o.lab.querySelector('.on');
        o.lab.querySelector('.nm').textContent=d.cfg.n;
        o.lab.querySelector('.ow').textContent=(d.me?'toi · ':'par ')+(d.owner||'?').slice(0,14)+(d.ti?' · '+d.ti:'');
        if(o.online!=null)o.onEl.setAttribute('display',o.online?'':'none');
        if(o.fresh){o.fresh=false;const bd=o.g.querySelector('.body');bd.style.cssText='transform-box:fill-box;transform-origin:center';bd.animate([{opacity:0,transform:'scale(.6)'},{opacity:1,transform:'scale(1)'}],{duration:500,easing:'cubic-bezier(.2,.9,.3,1.3)'})}
      }
    }
    for(const d of list){const o=isl.get(d.uid);if(o)syncVil(o,d)}
    for(const[u,o]of isl)if(!seen.has(u)){o.g.remove();isl.delete(u)}
  }
  function setOnline(uids){
    for(const[u,o]of isl){
      const isOn=uids.has(u);
      if(o.online===isOn)continue;
      o.online=isOn;
      if(o.onEl)o.onEl.setAttribute('display',isOn?'':'none');
    }
  }
  function hitIsland(x,y){
    let best=null,bd=1e9;
    for(const[u,o]of isl){const dx=x-o.x,dy=y-o.y,d=Math.hypot(dx,dy);
      if(d<o.rad*1.1){const r=ISL.radiusAt(o.cfg,Math.atan2(dy,dx))*1.12;if(d<r&&d<bd){bd=d;best=u}}}
    return best;
  }
  function avoid(b){
    for(const o of isl.values()){const dx=b.x-o.x,dy=b.y-o.y,d=Math.hypot(dx,dy);
      if(d<o.rad*1.3){const r=ISL.radiusAt(o.cfg,Math.atan2(dy,dx))*1.2;if(d<r){b.x=o.x+dx/d*r;b.y=o.y+dy/d*r}}}
  }

  function setBoat(id,d){
    let b=boats.get(id);
    if(!b){b={id,x:d.tx,y:d.ty,g:document.createElementNS(NS,'g'),dir:1,sp:0};
      b.g.innerHTML=`<ellipse class="wk" rx="22" ry="6" fill="#fff" opacity=".4"/><g class="hl"><path d="M-14-4H14L9 6H-9Z"/><rect x="-1.2" y="-30" width="2.4" height="27" fill="#6b4423"/><path d="M2.5-30V-8H18Z" fill="#fff"/><path d="M-1-30L-9-27L-1-24Z" fill="#ff5a5f"/></g><text class="bn" y="-38" text-anchor="middle" font-weight="900" font-size="15" fill="#fff" stroke="rgba(8,50,80,.6)" stroke-width="4" paint-order="stroke" stroke-linejoin="round"></text>`;
      boatsLayer.appendChild(b.g);boats.set(id,b)}
    b.tx=d.tx;b.ty=d.ty;b.me=!!d.me;b.uid=d.uid||id;b.nm=d.name;
    b.hl=b.hl||b.g.querySelector('.hl');b.wk=b.wk||b.g.querySelector('.wk');
    b.g.querySelector('.hl path').setAttribute('fill',`hsl(${d.h|0} 78% 55%)`);
    b.g.querySelector('.bn').textContent=(d.me?'★ ':'')+d.name;
  }
  function sayBoat(id,text){
    const b=boats.get(id);if(!b)return;const t=String(text||'').replace(/[<>]/g,'').slice(0,40);if(!t)return;
    const old=b.g.querySelector('.bb');if(old)old.remove();
    const bb=document.createElementNS(NS,'g'),w=Math.max(44,t.length*8.2+22);bb.setAttribute('class','bb');
    bb.innerHTML=`<rect x="${-w/2}" y="-88" width="${w}" height="26" rx="13" fill="#fff" stroke="rgba(8,50,80,.25)"/><path d="M-5-62L0-55L5-62Z" fill="#fff"/><text y="-75" text-anchor="middle" dominant-baseline="middle" font-size="14" font-weight="800" fill="#0d2b3e"></text>`;
    bb.querySelector('text').textContent=t;b.g.appendChild(bb);
    clearTimeout(b.sayT);b.sayT=setTimeout(()=>bb.remove(),5500);
    try{bb.animate([{opacity:0},{opacity:1}],{duration:220})}catch(e){}
  }
  function removeBoat(id){const b=boats.get(id);if(b){b.g.remove();boats.delete(id)}}
  const boatOf=id=>boats.get(id);

  function fx(e,x,y){
    const t=document.createElementNS(NS,'text');t.setAttribute('x',x+(Math.random()*30-15));t.setAttribute('y',y);t.setAttribute('text-anchor','middle');
    t.classList.add('emo');t.textContent=e;fxLayer.appendChild(t);setTimeout(()=>t.remove(),2300);
  }

  const clampZ=z=>Math.min(2.2,Math.max(.3,z));
  function focus(x,y,z){tgt.x=x;tgt.y=y;if(z)tgt.z=clampZ(z)}
  function focusIsland(u,z){const o=isl.get(u);if(o)focus(o.x,o.y+20,z||1.05);return o}
  function snap(){cam.x=tgt.x;cam.y=tgt.y;cam.z=tgt.z}
  const toWorld=(cx,cy)=>[(cx-W/2)/cam.z+cam.x,(cy-H/2)/cam.z+cam.y];
  addEventListener('resize',()=>{W=innerWidth;H=innerHeight});

  const ptrs=new Map();let down=null,pinch=0;
  svg.addEventListener('pointerdown',e=>{
    svg.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,[e.clientX,e.clientY]);
    if(ptrs.size===1)down={x:e.clientX,y:e.clientY,t:performance.now(),moved:0};
    else{down=null;const[a,b]=[...ptrs.values()];pinch=Math.hypot(a[0]-b[0],a[1]-b[1])}
    drag=true;svg.style.cursor='grabbing';
  });
  svg.addEventListener('pointermove',e=>{
    const p=ptrs.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];p[0]=e.clientX;p[1]=e.clientY;
    if(ptrs.size===1){if(down)down.moved+=Math.abs(dx)+Math.abs(dy);tgt.x-=dx/cam.z;tgt.y-=dy/cam.z;cam.x=tgt.x;cam.y=tgt.y}
    else if(ptrs.size===2){const[a,b]=[...ptrs.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch){tgt.z=clampZ(tgt.z*d/pinch);cam.z=tgt.z}pinch=d}
  });
  const up=e=>{
    ptrs.delete(e.pointerId);if(ptrs.size<2)pinch=0;
    if(!ptrs.size){drag=false;svg.style.cursor='grab';
      if(down&&down.moved<9&&performance.now()-down.t<400){
        const[x,y]=toWorld(e.clientX,e.clientY),hv=hitVil(x,y),u=hv?null:hitIsland(x,y),si=hv||u?null:hitSat(x,y);
        if(hv){const{o,v}=hv,tr=vTrait(o,v),nm=vName(o,v);sayVil(o,v,'Salut ! Moi, c\'est '+nm);v.bt=20;toast(`🧑 ${nm} · ${VJ[v.k]||'Habitant'} · ${tr[0]}${o.me?'':' · île de '+(o.owner||'?')}`)}
        else if(si!=null){cb.islet&&cb.islet(si)}else if(u){sel=u;cb.island&&cb.island(u)}else{sel=null;cb.sea&&cb.sea(x,y)}}
      down=null}
  };
  svg.addEventListener('pointerup',up);svg.addEventListener('pointercancel',up);
  svg.addEventListener('wheel',e=>{e.preventDefault();tgt.z=clampZ(tgt.z*Math.exp(-e.deltaY*.0012))},{passive:false});

  let last=performance.now(),visT=0;
  function loop(now){
    const dt=Math.min(.05,(now-last)/1000);last=now;
    if(!wEl.classList.contains('on')){requestAnimationFrame(loop);return}
    const k=1-Math.exp(-dt*7);
    if(!drag){cam.x+=(tgt.x-cam.x)*k;cam.y+=(tgt.y-cam.y)*k}cam.z+=(tgt.z-cam.z)*k;
    const ct=`translate(${W/2} ${H/2}) scale(${cam.z.toFixed(4)}) translate(${(-cam.x).toFixed(1)} ${(-cam.y).toFixed(1)})`;
    if(ct!==lastCam){lastCam=ct;camEl.setAttribute('transform',ct)}
    cullT-=dt;
    if(cullT<=0){cullT=.35;let vis=0;
      for(const o of isl.values()){const r=o.rad*1.7*cam.z,sx=(o.x-cam.x)*cam.z+W/2,sy=(o.y-cam.y)*cam.z+H/2;
        o.vis=sx+r>0&&sx-r<W&&sy+r>0&&sy-r<H;o.g.classList.toggle('off',!o.vis);if(o.vis)vis++}
      svg.classList.toggle('calm',cam.z<.48||vis>5)}
    for(const o of isl.values()){
      if(!o.vil||o.vis===false)continue;
      for(const v of o.vil){
        if(!v.el)continue;
        const night=o.cfg.tm==='night';
        if(v.hid){if(night)continue;v.hid=false;v.el.setAttribute('opacity',1);v.w=Math.random()*2;v.tx=null}
        if(v.w>0){v.w-=dt;v.mv=false;if(v.w<=0)v.work=0}
        else{const has=v.tx!=null,dx=has?v.tx-v.x:0,dy=has?v.ty-v.y:0,d=Math.hypot(dx,dy);
          if(!has||d<2){
            if(has&&v.tw==='home'){v.hid=true;v.el.setAttribute('opacity',0);v.tx=null;if(v.bub){v.bub.remove();v.bub=null;o.bub--}continue}
            if(has){v.w=v.tw==='work'?3+Math.random()*4:1.2+Math.random()*3.5;v.work=v.tw==='work'?1:0;v.tx=null;v.mv=false}
            else if(night){const hs=o.cfg.it.filter(i=>i.t==='house');
              if(hs.length){const h=pk(hs),[hx,hy]=ISL.clampIn(o.cfg,h.x,h.y+3);v.tx=hx;v.ty=hy;v.tw='home'}else v.w=2+Math.random()*4;
              v.mv=false}
            else{const[sx,sy,wk]=pickSpot(o,v);v.tx=sx;v.ty=sy;v.tw=wk?'work':'walk';v.mv=false}}
          else{const st=Math.min(d,17*dt);v.x+=dx/d*st;v.y+=dy/d*st;v.mv=true;v.dir=dx>0?1:-1}}
        const wd=v.work&&TOOL[v.k]?TOOL[v.k]:'';
        if(v.wd!==wd){v.wd=wd;if(v.vt){v.vt.textContent=wd;v.vt.setAttribute('display',wd?'':'none')}}
        if(cam.z>.55){
          if(v.bub){v.bl-=dt;const bd=(v.dir||1)>0?1:-1;if(v.bd!==bd){v.bd=bd;v.bub.setAttribute('transform',`scale(${(bd/1.15).toFixed(3)} ${(1/1.15).toFixed(3)})`)}if(v.bl<=0){v.bub.remove();v.bub=null;o.bub--}}
          else{v.bt=(v.bt==null?3+Math.random()*25:v.bt)-dt;if(v.bt<=0){v.bt=16+Math.random()*26;if(!o.bub)sayVil(o,v)}}
        }
        const tr=`translate(${v.x.toFixed(1)} ${v.y.toFixed(1)}) scale(${(v.dir||1)*1.15} 1.15)`;
        if(v.lastTr!==tr){v.lastTr=tr;v.el.setAttribute('transform',tr)}
        const bob=v.mv?(-Math.abs(Math.sin(now/95+v.x))*1.8).toFixed(1):v.work&&cam.z>.5?'w'+Math.round(Math.sin(now/130)*6):'0';
        if(v.lastBob!==bob){v.lastBob=bob;v.vb.setAttribute('transform',bob==='0'?'':bob[0]==='w'?`rotate(${bob.slice(1)})`:`translate(0 ${bob})`)}
      }
    }
    visT-=dt;
    if(visT<=0){visT=.6;
      for(const[u,o]of isl){let n=0;
        for(const b of boats.values()){if(b.uid===u)continue;const near=Math.hypot(b.x-o.x,b.y-o.y)<o.rad*1.6;if(near)n++;
          if(o.me){if(near&&!b.atMe){b.atMe=true;cb.visit&&cb.visit(b)}else if(!near)b.atMe=false}}
        if(o.vn!==n){o.vn=n;if(o.vsEl)o.vsEl.textContent=n?`👥 ${n} visiteur${n>1?'s':''}`:''}}
    }
    for(const b of boats.values()){
      const dx=b.tx-b.x,dy=b.ty-b.y,d=Math.hypot(dx,dy);
      const want=d>6?Math.min(150,30+d*1.4):0;b.sp+=(want-b.sp)*Math.min(1,dt*5);
      if(d>2&&b.sp>1){b.x+=dx/d*b.sp*dt;b.y+=dy/d*b.sp*dt;if(Math.abs(dx)>4)b.dir+=((dx>0?1:-1)-b.dir)*Math.min(1,dt*9);avoid(b)}
      const bob=Math.sin(now/420+b.x*.05)*1.8;
      b.g.setAttribute('transform',`translate(${b.x.toFixed(1)} ${(b.y+bob).toFixed(1)})`);
      b.hl.setAttribute('transform',`scale(${b.dir.toFixed(2)} 1) rotate(${(Math.sin(now/500)*2.5).toFixed(1)})`);
      b.wk.setAttribute('opacity',(.25+Math.min(.45,b.sp/260)).toFixed(2));b.wk.setAttribute('rx',22+b.sp*.09);
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  return{sayBoat,setIslands,setOnline,setBoat,removeBoat,boatOf,fx,focus,focusIsland,snap,slotPos,cam,tgt,isl,cb,get sel(){return sel},set sel(v){sel=v}};
})();

window.__A1=1;
