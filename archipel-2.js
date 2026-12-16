/* ===== Archipel – moteur de jeu : habitants, ressources, XP, crafts, armée, diplomatie ===== */
const Game=(()=>{
  const R={w:'🪵',s:'🪨',f:'🍖'},RN={w:'Bois',s:'Pierre',f:'Nourriture'},JOBS={w:'Bûcheron',s:'Mineur',f:'Pêcheur'},BASE={w:7,s:5,f:7};
  /* ===== Réglages d'équilibrage : modifie ici ===== */
  const T={xp:.2,curveK:50,curveP:1.5,biome:.25,start:{w:60,s:25,f:50}};
  const BIO={tropical:'f',autumn:'w',winter:'f',desert:'s',sakura:'w',volcano:'s'};
  const PT=[0,600,1500,3000,5000,8000];
  const BUILD={
    house:{n:'Maison',lv:1,c:{w:30,s:10},max:8,d:'+2 habitants'},
    dock:{n:'Ponton',lv:2,c:{w:40,s:10},max:2,d:'+25 % bois et pierre'},
    windmill:{n:'Moulin',lv:2,c:{w:50,s:20},max:2,d:'+30 % nourriture'},
    barracks:{n:'Caserne',lv:3,c:{w:60,s:40},max:3,d:'+4 places de soldats'},
    warship:{n:'Navire de guerre',lv:3,c:{w:80,s:30,f:20},max:6,d:'+10 attaque (2 par caserne)',need:'barracks'},
    lighthouse:{n:'Phare',lv:4,c:{w:60,s:80},max:2,d:'+8 défense'},
    market:{n:'Marché',lv:5,c:{w:120,s:80,f:40},max:1,d:'+10 % de production, marchands plus fréquents'},
    watchtower:{n:'Tour de guet',lv:5,c:{w:100,s:120},max:2,d:'+12 défense'},
    monument:{n:'Monument',lv:8,c:{w:300,s:300,f:150},max:1,d:'+20 % d\'XP et +5 ⭐'}
  };
  const DECOR={palm:1,oak:1,pine:1,rocks:1,flowers:1,flag:1,cherry:2,cactus:2,fire:2,boat:2,tent:3,pond:3};
  /* Îlots neutres à conquérir autour de ton île : +2 habitants max et +15 % d'une ressource chacun */
  const ISLETS=[
    {n:'Îlot du Pêcheur',bi:'tropical',r:'f',lv:4,guard:30},
    {n:'Îlot de la Forêt',bi:'autumn',r:'w',lv:6,guard:60},
    {n:'Îlot Rocheux',bi:'desert',r:'s',lv:8,guard:100},
    {n:'Îlot des Cerisiers',bi:'sakura',r:'w',lv:11,guard:150},
    {n:'Îlot Gelé',bi:'winter',r:'f',lv:14,guard:210},
    {n:'Îlot du Volcan',bi:'volcano',r:'s',lv:17,guard:280}
  ];
  const ISP={tropical:['palm','palm'],autumn:['oak','pine'],winter:['pine','pine'],desert:['cactus','rocks'],sakura:['cherry','cherry'],volcano:['rocks','rocks']};
  const isletCfg=(i,done)=>{const d=ISLETS[i],p=ISP[d.bi],it=[{t:p[0],x:-26,y:-12,f:0,s:1},{t:p[1],x:24,y:-16,f:1,s:1},{t:'flowers',x:-4,y:22,f:0,s:.9}];
    if(done)it.push({t:'house',x:2,y:-4,f:0,s:.9},{t:'flag',x:34,y:12,f:0,s:.9});else it.push({t:'tent',x:2,y:-4,f:0,s:.9},{t:'fire',x:32,y:12,f:0,s:.9});
    return ISL.sanitize({n:d.n,seed:700+i*37,sh:'round',sz:70,rg:35,bi:d.bi,tm:'day',it})};
  const satList=(co,own)=>{co=Array.isArray(co)?co:[];const out=[];
    ISLETS.forEach((d,i)=>{const c=co.includes(i);
      if(c)out.push({i,st:'own',cfg:isletCfg(i,true),lb:'🏴 '+d.n});
      else if(own){const open=g.lvl>=d.lv&&(i===0||co.includes(i-1));out.push({i,st:open?'free':'lock',cfg:isletCfg(i,false),lb:open?`⚔️ ${d.n} · garde ${d.guard}`:`🔒 Niv ${d.lv}`})}});
    return out};
  const WAR_LVL=6,H=3600e3;
  const hooks={refreshCfg:()=>{},theirCont:()=>0,cfg:()=>({it:[],bi:'tropical'}),addItem:()=>false,event:()=>{},toast:()=>{},changed:()=>{}};
  const need=l=>Math.round(T.curveK*Math.pow(l,T.curveP));
  const num=(v,d,a=0,b=1e9)=>{v=+v;return isFinite(v)?Math.min(b,Math.max(a,v)):d};
  let g=fresh();
  function fresh(){return{v:1,lvl:1,xp:0,res:{w:T.start.w,s:T.start.s,f:T.start.f},job:{w:1,s:1,f:1},pop:3,sol:0,pres:0,t:Date.now(),prod:0,shield:0,rt:0,ally:[],reqs:{},duel:null,seen:[],log:[],q:0,gifts:0,dl:0,st:0,evT:0,buff:null,offer:null,dw:0,ww:0,pt:0,pj:{},cont:{},ac:{},ti:'',upg:0,msg:0,co:[],ct:0,tr:null,trd:0}}
  const TQ=[20,50,100],TH=12*H,TX=72*H;
  const trOk=v=>v&&'wsf'.includes(v.gr)&&'wsf'.includes(v.wr)&&v.gr!==v.wr&&TQ.includes(+v.gn)&&TQ.includes(+v.wn);
  const reqClean=v=>{const b={t:v&&v.t==='duel'?'duel':v&&v.t==='trade'?'trade':'ally',n:String(v&&v.n||'?').replace(/[<>]/g,'').slice(0,14),ts:num(v&&v.ts,0,0,Date.now()+864e5)};
    if(b.t==='trade'){if(!trOk(v))return{t:'ally',n:b.n,ts:0};Object.assign(b,{id:String(v.id||'').slice(0,12),gr:v.gr,gn:+v.gn,wr:v.wr,wn:+v.wn})}return b};
  function clean(o){
    if(!o||typeof o!=='object')return fresh();const d=fresh();
    d.lvl=num(o.lvl,1,1,99)|0;d.xp=num(o.xp,0,0,1e8);d.pop=num(o.pop,3,1,60)|0;d.sol=Math.min(Math.max(0,d.pop-1),num(o.sol,0,0,60)|0);d.pres=num(o.pres,0,0,1e7)|0;
    d.t=num(o.t,Date.now(),1,Date.now()+1e4);d.prod=num(o.prod,0,0,1e9);d.shield=num(o.shield,0,0,Date.now()+864e5*7);d.rt=num(o.rt,0,0,Date.now()+864e5*7);
    for(const r of'wsf'){d.res[r]=num(o.res&&o.res[r],d.res[r],0,1e7);d.job[r]=num(o.job&&o.job[r],1,0,60)|0}
    d.ally=Array.isArray(o.ally)?o.ally.filter(x=>typeof x==='string'&&x.length<=64).slice(0,3):[];
    d.reqs=o.reqs&&typeof o.reqs==='object'?Object.fromEntries(Object.entries(o.reqs).slice(0,10).map(([k,v])=>[String(k).slice(0,64),reqClean(v)])):{};
    d.duel=o.duel&&typeof o.duel==='object'&&o.duel.w?{w:String(o.duel.w).slice(0,64),wn:String(o.duel.wn||'?').replace(/[<>]/g,'').slice(0,14),start:num(o.duel.start,0,0,1e9),until:num(o.duel.until,0,0,Date.now()+864e5*7),mine:o.duel.mine==null?null:num(o.duel.mine,0,0,1e7),theirs:o.duel.theirs==null?null:num(o.duel.theirs,0,0,1e7)}:null;
    d.dl=num(o.dl,0,0,1e7)|0;d.st=num(o.st,0,0,7)|0;d.evT=num(o.evT,0,0,Date.now()+864e5*7);d.dw=num(o.dw,0,0,1e6)|0;d.ww=num(o.ww,0,0,1e6)|0;d.pt=num(o.pt,0,0,1e6)|0;
    const mp=m=>m&&typeof m==='object'?Object.fromEntries(Object.entries(m).slice(0,8).map(([k,v])=>[String(k).slice(0,64),num(v,0,0,1e7)])):{};
    d.pj=mp(o.pj);d.cont=mp(o.cont);
    d.ac=o.ac&&typeof o.ac==='object'?Object.fromEntries(Object.entries(o.ac).slice(0,60).map(([k,v])=>[String(k).slice(0,20),num(v,1,0,Date.now()+864e5*3650)])):{};
    d.ti=String(o.ti||'').replace(/[<>]/g,'').slice(0,20);d.upg=num(o.upg,0,0,1e5)|0;d.msg=num(o.msg,0,0,1e7)|0;d.co=Array.isArray(o.co)?[...new Set(o.co.map(x=>x|0).filter(x=>x>=0&&x<6))]:[];d.ct=num(o.ct,0,0,Date.now()+864e5);
    d.buff=o.buff&&+o.buff.until>Date.now()?{m:num(o.buff.m,1,.3,3),until:num(o.buff.until,0,0,Date.now()+864e5),n:String(o.buff.n||'').replace(/[<>]/g,'').slice(0,30)}:null;
    const off=o.offer;d.offer=off&&off.gv&&off.gt&&+off.until>Date.now()&&'wsf'.includes(off.gv.r)&&'wsf'.includes(off.gt.r)?{gv:{r:off.gv.r,n:num(off.gv.n,0,0,999)|0},gt:{r:off.gt.r,n:num(off.gt.n,0,0,999)|0},until:num(off.until,0,0,Date.now()+864e5)}:null;
    d.trd=num(o.trd,0,0,1e6)|0;d.tr=o.tr&&typeof o.tr==='object'&&o.tr.to&&trOk(o.tr)?{id:String(o.tr.id||'').slice(0,12),to:String(o.tr.to).slice(0,64),tn:String(o.tr.tn||'?').replace(/[<>]/g,'').slice(0,14),gr:o.tr.gr,gn:+o.tr.gn,wr:o.tr.wr,wn:+o.tr.wn,ts:num(o.tr.ts,Date.now(),1,Date.now()+1e4)}:null;
    d.q=num(o.q,0,0,99)|0;d.gifts=num(o.gifts,0,0,1e6)|0;
    d.seen=Array.isArray(o.seen)?o.seen.map(x=>String(x).slice(0,64)).slice(0,40):[];
    d.log=Array.isArray(o.log)?o.log.slice(0,12).map(l=>({t:num(l&&l.t,0,0,Date.now()+864e5),m:String(l&&l.m||'').replace(/[<>]/g,'').slice(0,120)})):[];
    return d;
  }
  const pub=o=>{const c=clean(o);return{lvl:c.lvl,pres:c.pres,sol:c.sol,res:c.res,shield:c.shield,ally:c.ally,pop:c.pop,prod:c.prod,ti:c.ti,co:c.co}};
  const cnt=t=>(hooks.cfg().it||[]).filter(i=>i.t===t).length;
  const eff=t=>(hooks.cfg().it||[]).reduce((a,i)=>i.t===t?a+(1+(i.l||1))/2:a,0);
  const maxPop=()=>3+Math.floor(2*eff('house'))+2*g.co.length,capSol=()=>Math.floor(4*eff('barracks')),ships=()=>cnt('warship'),cap=()=>150+40*g.lvl,workers=()=>g.pop-g.sol;
  const idle=()=>workers()-g.job.w-g.job.s-g.job.f;
  const mult=r=>{
    let m=1+(r==='f'?.3*eff('windmill'):.25*eff('dock'))+.05*g.ally.length+.1*eff('market')+(BIO[hooks.cfg().bi]===r?T.biome:0)+.15*g.co.filter(i=>ISLETS[i].r===r).length;
    if(g.buff&&Date.now()<g.buff.until)m*=g.buff.m;return m;
  };
  const rate=r=>g.job[r]*BASE[r]*mult(r)/60;
  const defOf=(sol,cfg)=>{const c=t=>(cfg.it||[]).reduce((a,i)=>i.t===t?a+(1+(i.l||1))/2:a,0);return 10+sol*3+c('lighthouse')*8+c('watchtower')*12};
  const atk=()=>g.sol*3+eff('warship')*10,def=()=>defOf(g.sol,hooks.cfg());
  const unlocked=t=>DECOR[t]!=null&&DECOR[t]<=g.lvl;
  const log=m=>{g.log.unshift({t:Date.now(),m:String(m||'').slice(0,120)});g.log.length=Math.min(g.log.length,12)};
  const afford=c=>Object.entries(c).every(([r,n])=>g.res[r]>=n);
  const pay=c=>{for(const r in c)g.res[r]-=c[r]};
  const fix=()=>{let ex=-idle();for(const r of'wsf'){while(ex>0&&g.job[r]>0){g.job[r]--;ex--}}};
  const ok=m=>({ok:true,msg:m}),no=m=>({ok:false,msg:m});
  const QUESTS=[
    {t:'Construis ta première maison',tab:'craft',c:BUILD.house.c,ok:()=>cnt('house')>=1,xp:25},
    {t:'Accueille un nouvel habitant',tab:'pop',c:{f:20},ok:()=>g.pop>=4,xp:25},
    {t:'Atteins le niveau 2 (produis et construis)',tab:'pop',ok:()=>g.lvl>=2,xp:0},
    {t:'Construis un moulin ou un ponton',tab:'craft',ok:()=>cnt('windmill')+cnt('dock')>=1,xp:40},
    {t:'Atteins le niveau 3 pour débloquer l\'armée',tab:'pop',ok:()=>g.lvl>=3,xp:0},
    {t:'Construis une caserne',tab:'craft',c:BUILD.barracks.c,ok:()=>cnt('barracks')>=1,xp:60},
    {t:'Entraîne 2 soldats',tab:'army',ok:()=>g.sol>=2,xp:60},
    {t:'Offre un cadeau ou conclus une alliance',tab:'dip',ok:()=>g.gifts>0||g.ally.length>0,xp:60},
    {t:'Gagne ton premier ⭐ (défi ou guerre)',tab:'dip',ok:()=>g.pres>0,xp:100},
    {t:'Atteins le niveau 6 : les guerres s\'ouvrent',tab:'army',ok:()=>g.lvl>=6,xp:0},
    {t:'Atteins 8 habitants',tab:'pop',ok:()=>g.pop>=8,xp:80},
    {t:'Construis un phare',tab:'craft',c:BUILD.lighthouse.c,ok:()=>cnt('lighthouse')>=1,xp:80},
    {t:'Gagne 3 défis',tab:'dip',ok:()=>g.dw>=3,xp:150},
    {t:'Remporte 3 guerres',tab:'dip',ok:()=>g.ww>=3,xp:200},
    {t:'Termine un palier du projet commun avec un allié',tab:'dip',ok:()=>g.pt>=1,xp:200},
    {t:'Construis le Monument',tab:'craft',c:BUILD.monument.c,ok:()=>cnt('monument')>=1,xp:300},
    {t:'Atteins le niveau 10',tab:'pop',ok:()=>g.lvl>=10,xp:0},
    {t:'Améliore un bâtiment au niveau 2',tab:'craft',ok:()=>maxBl()>=2,xp:100},
    {t:'Améliore un bâtiment au niveau 3',tab:'craft',ok:()=>maxBl()>=3,xp:200},
    {t:'Conquiers ton premier îlot (menu Armée)',tab:'army',ok:()=>g.co.length>=1,xp:150},
    {t:'Conquiers 3 îlots',tab:'army',ok:()=>g.co.length>=3,xp:300}
  ];
  function checkQuest(){
    let n=0;
    while(QUESTS[g.q]&&n++<5&&QUESTS[g.q].ok()){const q=QUESTS[g.q];g.q++;if(q.xp)gainXp(q.xp);const m=`🎯 Objectif accompli : ${q.t}${q.xp?` (+${q.xp} XP)`:''}`;log(m);hooks.toast(m)}
  }
  const maxBl=()=>(hooks.cfg().it||[]).reduce((a,i)=>Math.max(a,i.l||1),1);
  const BL=[0,1,4,7];
  const upCost=(t,l)=>{const k=Math.pow(1.8,l),o={};for(const r in BUILD[t].c)o[r]=Math.round(BUILD[t].c[r]*k/5)*5;return o};
  function upInfo(t){
    const its=hooks.cfg().it||[];let b=-1;
    its.forEach((i,ix)=>{if(i.t===t&&(i.l||1)<3&&(b<0||(i.l||1)<(its[b].l||1)))b=ix});
    if(b<0)return null;const from=its[b].l||1;
    return{i:b,from,to:from+1,cost:upCost(t,from),need:BL[from+1]};
  }
  function upgrade(t){
    const u=upInfo(t);if(!BUILD[t])return no('Inconnu');if(!u)return no('Niveau maximum atteint');
    if(g.lvl<u.need)return no(`Niveau ${u.need} requis pour passer au niveau ${u.to}`);
    if(!afford(u.cost))return no('Ressources insuffisantes');
    pay(u.cost);hooks.cfg().it[u.i].l=u.to;g.upg++;hooks.refreshCfg();
    gainXp(Object.values(u.cost).reduce((a,v)=>a+v,0)/3);const m=`${BUILD[t].n} amélioré(e) au niveau ${u.to} !`;log(m);done();return ok(m);
  }

  const bTot=()=>Object.keys(BUILD).reduce((a,k)=>a+cnt(k),0);
  const ACH=[
    {id:'roof',e:'🏠',n:'Premier toit',d:'Construis une maison',ti:'Villageois',ok:()=>cnt('house')>=1,xp:20},
    {id:'build5',e:'🔨',n:'Bâtisseur',d:'Construis 5 bâtiments',ti:'Bâtisseur',ok:()=>bTot()>=5,xp:50},
    {id:'town',e:'🏘️',n:'Urbaniste',d:'Construis 8 maisons',ti:'Urbaniste',ok:()=>cnt('house')>=8,xp:100},
    {id:'pop10',e:'👥',n:'Chef de village',d:'Atteins 10 habitants',ti:'Chef de village',ok:()=>g.pop>=10,xp:80},
    {id:'lv5',e:'⛵',n:'Marin',d:'Atteins le niveau 5',ti:'Marin',ok:()=>g.lvl>=5,xp:50},
    {id:'lv10',e:'🧭',n:'Capitaine',d:'Atteins le niveau 10',ti:'Capitaine',ok:()=>g.lvl>=10,xp:150},
    {id:'lv20',e:'⚓',n:'Amiral',d:'Atteins le niveau 20',ti:'Amiral',ok:()=>g.lvl>=20,xp:400},
    {id:'up3',e:'🏗️',n:'Architecte',d:'Améliore un bâtiment au niveau 3',ti:'Architecte',ok:()=>maxBl()>=3,xp:150},
    {id:'upg10',e:'⬆️',n:'Rénovateur',d:'Fais 10 améliorations',ti:'Rénovateur',ok:()=>g.upg>=10,xp:150},
    {id:'gift10',e:'🎁',n:'Généreux',d:'Offre 10 cadeaux',ti:'Généreux',ok:()=>g.gifts>=10,xp:80},
    {id:'ally3',e:'🤝',n:'Diplomate',d:'Aie 3 alliés en même temps',ti:'Diplomate',ok:()=>g.ally.length>=3,xp:120},
    {id:'duel3',e:'🏁',n:'Champion',d:'Gagne 3 défis',ti:'Champion',ok:()=>g.dw>=3,xp:150},
    {id:'war3',e:'⚔️',n:'Conquérant',d:'Remporte 3 guerres',ti:'Conquérant',ok:()=>g.ww>=3,xp:150},
    {id:'proj3',e:'🏛️',n:'Allié fidèle',d:'Termine 3 paliers de projet commun',ti:'Allié fidèle',ok:()=>g.pt>=3,xp:150},
    {id:'prod5k',e:'📦',n:'Magnat',d:'Produis 5 000 ressources',ti:'Magnat',ok:()=>g.prod>=5000,xp:150},
    {id:'streak7',e:'📅',n:'Fidèle',d:'Série de 7 jours de bonus',ti:'Fidèle',ok:()=>g.st>=7,xp:100},
    {id:'chat25',e:'💬',n:'Bavard',d:'Écris 25 messages dans le chat',ti:'Bavard',ok:()=>g.msg>=25,xp:60},
    {id:'pres100',e:'⭐',n:'Légende',d:'Atteins 100 ⭐',ti:'Légende',ok:()=>g.pres>=100,xp:300},
    {id:'trade5',e:'⚖️',n:'Marchand',d:'Conclus 5 échanges avec des joueurs',ti:'Marchand',ok:()=>g.trd>=5,xp:100},
    {id:'isl1',e:'🏴',n:'Colon',d:'Conquiers un îlot',ti:'Colon',ok:()=>g.co.length>=1,xp:80},
    {id:'isl6',e:'🗺️',n:'Cartographe',d:'Conquiers les 6 îlots',ti:'Cartographe',ok:()=>g.co.length>=6,xp:300}
  ];
  const titleOf=id=>{const a=ACH.find(x=>x.id===id);return a?a.ti:''};
  function checkAch(){
    let n=0;
    for(const a of ACH){
      if(g.ac[a.id]||n>=4)continue;let k=false;try{k=a.ok()}catch(e){}
      if(!k)continue;n++;g.ac[a.id]=Date.now();if(!g.ti)g.ti=a.id;gainXp(a.xp);
      const m=`🏅 Succès : ${a.n} · titre « ${a.ti} »`;log(m);hooks.toast(m);
    }
  }
  function setTitle(id){if(id&&!g.ac[id])return no('Succès pas encore débloqué');g.ti=id||'';done();return ok(id?`Titre « ${titleOf(id)} » équipé`:'Titre retiré')}
  const done=()=>{checkQuest();checkAch();hooks.changed()};

  function unlockText(l){
    const a=[];for(const k in BUILD)if(BUILD[k].lv===l)a.push(BUILD[k].n);
    for(const k in DECOR)if(DECOR[k]===l)a.push(ISL.ITEMS[k]);
    return a.length?' Débloqué : '+a.join(', ')+'.':'';
  }
  function gainXp(n){
    g.xp+=Math.max(0,n)*(1+.2*eff('monument'));
    while(g.xp>=need(g.lvl)){
      g.xp-=need(g.lvl);g.lvl++;
      let extra='';if(g.pop<maxPop()){g.pop++;extra=' Un nouvel habitant arrive !'}
      const m=`Niveau ${g.lvl} !${unlockText(g.lvl)}${extra}`;log(m);hooks.toast('🎉 '+m);
      if(g.lvl===WAR_LVL)hooks.toast('⚔️ Les guerres sont ouvertes !');
    }
  }
  function tick(now=Date.now()){
    let dt=(now-g.t)/1e3;g.t=now;if(!(dt>0))return 0;dt=Math.min(dt,12*3600);
    let prod=0;
    for(const r of'wsf'){const a=Math.min(rate(r)*dt,Math.max(0,cap()-g.res[r]));g.res[r]+=a;prod+=a}
    g.prod+=prod;gainXp(prod*T.xp);duelCheck(now);tradeCheck(now);projCheck();checkQuest();checkAch();return prod;
  }

  function recruit(){
    if(g.pop>=maxPop())return no('Construis une maison pour accueillir plus d\'habitants');
    if(g.res.f<20)return no('Il faut 20 🍖');
    g.res.f-=20;g.pop++;const r=Object.keys(g.job).sort((a,b)=>g.job[a]-g.job[b])[0];g.job[r]++;gainXp(10);done();return ok('Un nouvel habitant a rejoint ton île');
  }
  function setJob(r,d){
    if(d>0&&idle()<=0)return no('Aucun habitant libre');
    if(d<0&&g.job[r]<=0)return no('');
    g.job[r]+=d;done();return ok('');
  }
  function buildCheck(t){
    const b=BUILD[t];if(!b)return no('Inconnu');
    if(g.lvl<b.lv)return no(`Niveau ${b.lv} requis`);
    if(cnt(t)>=b.max)return no('Maximum atteint');
    if(b.need&&t==='warship'&&cnt('warship')>=2*cnt('barracks'))return no('Construis une caserne de plus');
    if(b.need&&!cnt(b.need))return no(`Il faut d'abord : ${BUILD[b.need].n}`);
    if(!afford(b.c))return no('Ressources insuffisantes');
    return ok('');
  }
  function build(t,pos){
    const c=buildCheck(t);if(!c.ok)return c;const b=BUILD[t];
    if(!hooks.addItem(t,pos))return no('Plus de place sur l\'île');
    pay(b.c);if(t==='monument')g.pres+=5;gainXp(Object.values(b.c).reduce((a,v)=>a+v,0)/3);log(`${b.n} construit(e)`);done();return ok(`${b.n} construit(e) !`);
  }
  function train(){
    if(!capSol())return no('Construis une caserne');
    if(g.sol>=capSol())return no('Casernes pleines');
    if(workers()<=1)return no('Garde au moins un travailleur');
    if(g.res.f<15||g.res.w<5)return no('Il faut 15 🍖 et 5 🪵');
    g.res.f-=15;g.res.w-=5;g.sol++;fix();gainXp(8);done();return ok('Un soldat est entraîné');
  }

  const day=()=>Math.floor((Date.now()-new Date().getTimezoneOffset()*60000)/864e5);
  const dailyReady=()=>g.dl!==day();
  function claimDaily(){
    if(!dailyReady())return no('Déjà récupéré aujourd\'hui, reviens demain !');
    const d=day();g.st=g.dl===d-1?Math.min(7,g.st+1):1;g.dl=d;
    const k=1+.15*(g.st-1),b=20+g.lvl*8,gain={w:Math.round(b*k),s:Math.round(b*k*.7),f:Math.round(b*k)};
    for(const r of'wsf')g.res[r]+=gain[r];gainXp(15+g.st*5);
    const m=`🎁 Bonus du jour (série ${g.st}) : +${gain.w}🪵 +${gain.s}🪨 +${gain.f}🍖`;log(m);done();return ok(m);
  }
  function roll(now=Date.now()){
    if(g.offer&&now>g.offer.until)g.offer=null;
    if(g.buff&&now>g.buff.until)g.buff=null;
    if(!g.evT){g.evT=now+3*60e3;return}
    if(now<g.evT)return;
    g.evT=now+(cnt('market')?3:6)*60e3+Math.random()*4*60e3;
    const lv=g.lvl,n=30+lv*8,p=Math.random();let m;
    if(p<.2){g.res.f+=n;m=`🐟 Un banc de poissons passe près de l'île : +${n} ${R.f}`}
    else if(p<.4){const r='wsf'[Math.random()*3|0];g.res[r]+=n;m=`🧰 Un coffre s'est échoué sur la plage : +${n} ${R[r]}`}
    else if(p<.6){g.buff={m:1.5,until:now+10*60e3,n:'☀️ Beau temps'};m='☀️ Beau temps ! Production ×1,5 pendant 10 min'}
    else if(p<.72){g.buff={m:.6,until:now+6*60e3,n:'🌪️ Tempête'};m='🌪️ Une tempête ralentit tes habitants (×0,6 pendant 6 min)'}
    else{const a='wsf'[Math.random()*3|0];let b='wsf'[Math.random()*3|0];if(b===a)b='wsf'.replace(a,'')[Math.random()*2|0];
      const give=Math.round((40+lv*6)/5)*5;g.offer={gv:{r:a,n:give},gt:{r:b,n:Math.round(give*1.25)},until:now+10*60e3};
      m=`🛒 Un marchand est arrivé : ${give} ${R[a]} contre ${g.offer.gt.n} ${R[b]} (menu Habitants)`}
    log(m);hooks.toast(m);done();
  }
  function acceptOffer(){
    const o=g.offer;if(!o||Date.now()>o.until){g.offer=null;return no('Le marchand est reparti')}
    if(g.res[o.gv.r]<o.gv.n)return no('Pas assez de ressources');
    g.res[o.gv.r]-=o.gv.n;g.res[o.gt.r]+=o.gt.n;g.offer=null;gainXp(10);done();return ok('Marché conclu !');
  }
  const refuseOffer=()=>{g.offer=null;done()};

  function projInfo(uid){
    const mine=g.cont[uid]||0,th=hooks.theirCont(uid)||0,total=mine+th;let tier=0;
    while(PT[tier+1]!=null&&total>=PT[tier+1])tier++;
    return{mine,th,total,tier,from:PT[tier],goal:PT[tier+1]!=null?PT[tier+1]:null};
  }
  function contribute(uid,r,n=25){
    if(!g.ally.includes(uid))return no('Il faut être alliés');if(!'wsf'.includes(r))return no('Ressource invalide');if(g.res[r]<n)return no('Pas assez de ressources');
    g.res[r]-=n;g.cont[uid]=(g.cont[uid]||0)+n;gainXp(n/10);done();return ok(`Tu as apporté ${n} ${R[r]} au projet commun`);
  }
  function projCheck(){
    for(const u of g.ally){const i=projInfo(u),have=g.pj[u]||0;
      if(i.tier>have){for(let t=have+1;t<=i.tier;t++){gainXp(150*t);g.pres+=4*t;g.pt++;const m=`🏛️ Projet commun : palier ${t} atteint ! +${4*t} ⭐`;log(m);hooks.toast(m)}g.pj[u]=i.tier;done()}}
  }

  function gift(to,r,n=20){
    if(!to||!'wsf'.includes(r))return no('Envoi invalide');
    if(g.res[r]<n)return no('Pas assez de ressources');
    g.res[r]-=n;g.gifts++;hooks.event(to,'gift',{r,n});gainXp(2);log(`Cadeau envoyé : ${n} ${R[r]}`);done();return ok(`Cadeau envoyé : ${n} ${R[r]}`);
  }
  function allyReq(to){
    if(!to)return no('Cible invalide');
    if(g.ally.includes(to))return no('Déjà alliés');if(g.ally.length>=3)return no('3 alliances maximum');
    hooks.event(to,'ally_req',{});return ok('Proposition d\'alliance envoyée');
  }
  function allyAccept(from){
    const q=g.reqs[from];if(!q)return no('');delete g.reqs[from];
    if(g.ally.length>=3)return no('3 alliances maximum');
    if(!g.ally.includes(from))g.ally.push(from);hooks.event(from,'ally_ok',{});gainXp(20);log(`Alliance avec ${q.n}`);done();return ok(`Alliance avec ${q.n} ! +5 % de production`);
  }
  function refuse(from){delete g.reqs[from];done()}
  function allyBreak(to){g.ally=g.ally.filter(x=>x!==to);hooks.event(to,'ally_end',{});done()}
  function duelReq(to){
    if(!to)return no('Cible invalide');
    if(g.duel)return no('Tu as déjà un défi en cours');
    hooks.event(to,'duel_req',{});return ok('Défi envoyé (24 h, production par habitant)');
  }
  function duelAccept(from){
    const q=g.reqs[from];if(!q)return no('');delete g.reqs[from];
    if(g.duel)return no('Tu as déjà un défi en cours');
    const until=Date.now()+24*H;g.duel={w:from,wn:q.n,start:g.prod,until,mine:null,theirs:null};
    hooks.event(from,'duel_ok',{until});log(`Défi accepté contre ${q.n}`);done();return ok('Défi lancé ! Résultat dans 24 h');
  }
  function tradeReq(to,tn,gr,gn,wr,wn){
    if(!to)return no('Cible invalide');if(g.tr)return no('Tu as déjà une offre en attente');
    if(g.lvl<3)return no('Échanges dès le niveau 3');
    if(!trOk({gr,gn,wr,wn}))return no('Offre invalide');
    if(g.res[gr]<gn)return no('Pas assez de ressources');
    const id=Math.random().toString(36).slice(2,10),ts=Date.now();
    g.res[gr]-=gn;g.tr={id,to,tn:String(tn||'?').replace(/[<>]/g,'').slice(0,14),gr,gn,wr,wn,ts};
    hooks.event(to,'trade_req',{id,gr,gn,wr,wn,ts});log(`Offre envoyée à ${g.tr.tn} : ${gn} ${R[gr]} contre ${wn} ${R[wr]}`);done();
    return ok(`Offre envoyée : ${gn} ${R[gr]} contre ${wn} ${R[wr]} (tes ${R[gr]} sont mises de côté)`);
  }
  function tradeAccept(key){
    const q=g.reqs[key],from=String(key).slice(2);if(!q||q.t!=='trade')return no('');
    if(Date.now()>q.ts+TH){delete g.reqs[key];hooks.event(from,'trade_no',{id:q.id});done();return no('Offre expirée')}
    if(g.res[q.wr]<q.wn)return no('Pas assez de ressources');
    delete g.reqs[key];g.res[q.wr]-=q.wn;g.res[q.gr]+=q.gn;g.trd++;gainXp(10);
    hooks.event(from,'trade_ok',{id:q.id});const m=`Échange conclu avec ${q.n} : +${q.gn} ${R[q.gr]} · −${q.wn} ${R[q.wr]}`;log(m);done();return ok(m);
  }
  function tradeRefuse(key){const q=g.reqs[key];delete g.reqs[key];if(q&&q.t==='trade')hooks.event(String(key).slice(2),'trade_no',{id:q.id});done()}
  function tradeCheck(now){
    for(const[k,q]of Object.entries(g.reqs))if(q.t==='trade'&&now>q.ts+TH){delete g.reqs[k];hooks.event(k.slice(2),'trade_no',{id:q.id})}
    if(g.tr&&now>g.tr.ts+TX){g.res[g.tr.gr]+=g.tr.gn;log(`Offre à ${g.tr.tn} expirée : ressources rendues`);g.tr=null;done()}
  }
  function duelCheck(now){
    const d=g.duel;if(!d)return;
    if(now>=d.until&&d.mine==null){d.mine=Math.round((g.prod-d.start)/Math.max(1,g.pop));hooks.event(d.w,'duel_res',{s:d.mine});log(`Défi terminé : ton score ${d.mine}`);done()}
    if(d.mine!=null&&d.theirs!=null)resolveDuel();
    else if(d.mine!=null&&now>d.until+48*H){g.duel=null;log('Défi annulé (adversaire absent)');gainXp(20);done()}
  }
  function resolveDuel(){
    const d=g.duel;if(!d)return;g.duel=null;
    if(d.mine>d.theirs){g.dw++;gainXp(120);g.pres+=15;const m=`🏆 Défi gagné contre ${d.wn} (${d.mine} vs ${d.theirs}) +15 ⭐`;log(m);hooks.toast(m)}
    else if(d.mine<d.theirs){gainXp(40);const m=`Défi perdu contre ${d.wn} (${d.mine} vs ${d.theirs}). +40 XP`;log(m);hooks.toast(m)}
    else{gainXp(60);const m=`Égalité avec ${d.wn} !`;log(m);hooks.toast(m)}
    done();
  }

  function warCheck(uid,t){
    const now=Date.now();
    if(g.lvl<WAR_LVL)return no(`Guerres ouvertes au niveau ${WAR_LVL}`);
    if(!t||t.lvl<WAR_LVL)return no('Cette île est encore sous protection');
    if(Math.abs(t.lvl-g.lvl)>3)return no('Écart de niveau trop grand (±3)');
    if(now<t.shield)return no('Cette île se remet d\'une attaque');
    if(now<g.rt)return no(`Tes troupes se reposent (${Math.ceil((g.rt-now)/6e4)} min)`);
    if(g.ally.includes(uid))return no('Tu ne peux pas attaquer un allié');
    if(atk()<=0)return no('Entraîne des soldats ou construis des navires');
    return ok('');
  }
  function war(uid,t,tdef){
    const c=warCheck(uid,t);if(!c.ok)return c;
    const A=atk()*(.8+Math.random()*.4),D=tdef*(.8+Math.random()*.4),win=A>D,now=Date.now();
    g.rt=now+2*H;
    if(win){
      const loot={};for(const r of'wsf'){loot[r]=Math.floor(t.res[r]*.12);g.res[r]+=loot[r]}
      const lost=Math.round(g.sol*.1),defLoss=Math.round(t.sol*.3);g.sol=Math.max(0,g.sol-lost);
      g.ww++;g.pres+=10+5*Math.max(0,t.lvl-g.lvl);gainXp(60);
      hooks.event(uid,'raid',{win:true,loot,defLoss});
      const m=`⚔️ Victoire ! Butin : ${loot.w}🪵 ${loot.s}🪨 ${loot.f}🍖`;log(m);done();return ok(m);
    }
    const lost=Math.round(g.sol*.3),defLoss=Math.round(t.sol*.1);g.sol=Math.max(0,g.sol-lost);g.pres=Math.max(0,g.pres-3);gainXp(15);
    hooks.event(uid,'raid',{win:false,defLoss});const m='⚔️ Défaite… tes troupes se replient';log(m);done();return ok(m);
  }

  const conquerChance=i=>{const d=ISLETS[i],a=atk();return a>0&&d?Math.max(0,Math.min(1,(1.15*a-d.guard)/(.3*a))):0};
  function conquerCheck(i){
    const d=ISLETS[i],now=Date.now();if(!d)return no('Îlot inconnu');
    if(g.co.includes(i))return no('Déjà conquis');
    if(g.lvl<d.lv)return no(`Niveau ${d.lv} requis`);
    if(i>0&&!g.co.includes(i-1))return no('Conquiers d\'abord l\'îlot précédent');
    if(now<g.ct)return no(`Tes troupes se reposent (${Math.ceil((g.ct-now)/6e4)} min)`);
    if(atk()<=0)return no('Entraîne des soldats ou construis des navires');
    return ok('');
  }
  function conquer(i){
    const c=conquerCheck(i);if(!c.ok)return c;const d=ISLETS[i],A=atk()*(.85+Math.random()*.3);
    g.ct=Date.now()+20*60e3;
    if(A>=d.guard){
      g.co.push(i);g.pres+=3+2*i;gainXp(d.guard*1.5);const m=`🏴 ${d.n} conquis ! +2 habitants max · +15 % ${R[d.r]}`;log(m);hooks.toast(m);hooks.refreshCfg();done();return ok(m);
    }
    const lost=Math.round(g.sol*.15);g.sol=Math.max(0,g.sol-lost);fix();gainXp(10);
    const m=`⚔️ Échec devant ${d.n}… (${Math.round(A)} contre ${d.guard}). ${lost} soldat(s) perdu(s).`;log(m);done();return no(m);
  }

  function handleEvent(e){
    if(!e||!e.id||g.seen.includes(e.id))return;g.seen.unshift(e.id);g.seen.length=Math.min(g.seen.length,40);
    const d=e.d||{},who=String(e.fn||'Un joueur').replace(/[<>]/g,'').slice(0,14),from=String(e.from||'').slice(0,64);
    switch(e.type){
      case'gift':{const r='wsf'.includes(d.r)?d.r:'w',n=num(d.n,0,0,50);g.res[r]+=n;gainXp(2);const m=`🎁 ${who} t'offre ${n} ${R[r]}`;log(m);hooks.toast(m);break}
      case'ally_req':if(from&&!g.ally.includes(from)){g.reqs[from]={t:'ally',n:who,ts:Date.now()};hooks.toast(`🤝 ${who} te propose une alliance`)}break;
      case'ally_ok':if(from&&g.ally.length<3&&!g.ally.includes(from))g.ally.push(from);gainXp(20);{const m=`🤝 ${who} accepte ton alliance !`;log(m);hooks.toast(m)}break;
      case'ally_end':g.ally=g.ally.filter(x=>x!==from);log(`${who} met fin à votre alliance`);break;
      case'trade_req':if(from&&trOk(d)){g.reqs['t_'+from]={t:'trade',n:who,ts:num(d.ts,Date.now(),Date.now()-TH,Date.now()),id:String(d.id||'').slice(0,12),gr:d.gr,gn:+d.gn,wr:d.wr,wn:+d.wn};hooks.toast(`⚖️ ${who} te propose un échange`)}break;
      case'trade_ok':if(g.tr&&g.tr.id===d.id&&g.tr.to===from){g.res[g.tr.wr]+=g.tr.wn;const m=`⚖️ ${who} accepte ton offre : +${g.tr.wn} ${R[g.tr.wr]}`;g.tr=null;g.trd++;gainXp(10);log(m);hooks.toast(m)}break;
      case'trade_no':if(g.tr&&g.tr.id===d.id&&g.tr.to===from){g.res[g.tr.gr]+=g.tr.gn;const m=`⚖️ ${who} refuse l'offre : tes ${g.tr.gn} ${R[g.tr.gr]} te sont rendues`;g.tr=null;log(m);hooks.toast(m)}break;
      case'duel_req':if(from){g.reqs[from]={t:'duel',n:who,ts:Date.now()};hooks.toast(`🏁 ${who} te lance un défi de 24 h`)}break;
      case'duel_ok':if(!g.duel&&from){g.duel={w:from,wn:who,start:g.prod,until:num(d.until,Date.now()+24*H,Date.now(),Date.now()+25*H),mine:null,theirs:null};const m=`🏁 ${who} accepte ton défi !`;log(m);hooks.toast(m)}break;
      case'duel_res':if(g.duel&&g.duel.w===from){g.duel.theirs=num(d.s,0,0,1e7);duelCheck(Date.now())}break;
      case'raid':{
        const dl=Math.min(g.sol,num(d.defLoss,0,0,60)|0);g.sol=g.sol-dl;fix();
        if(d.win){let t='';for(const r of'wsf'){const l=Math.min(g.res[r],num(d.loot&&d.loot[r],0,0,1e5));g.res[r]-=l;t+=` ${Math.round(l)}${R[r]}`}
          g.shield=Date.now()+3*H;g.pres=Math.max(0,g.pres-3);gainXp(15);const m=`🏴‍☠️ ${who} t'a attaqué et pillé :${t}. Bouclier 3 h.`;log(m);hooks.toast(m)}
        else{g.pres+=8;gainXp(50);const m=`🛡️ Tu as repoussé l'attaque de ${who} ! +8 ⭐`;log(m);hooks.toast(m)}
        break}
    }
    done();
  }

  return{T,BIO,PT,defOf,day,dailyReady,claimDaily,roll,acceptOffer,refuseOffer,projInfo,contribute,hooks,need,clean,pub,fresh,tick,rate,mult,cap,maxPop,capSol,ships,atk,def,workers,idle,cnt,BUILD,DECOR,R,RN,JOBS,BASE,WAR_LVL,unlocked,
    recruit,setJob,build,buildCheck,train,gift,tradeReq,tradeAccept,tradeRefuse,TQ,allyReq,allyAccept,refuse,allyBreak,duelReq,duelAccept,war,warCheck,handleEvent,
    ISLETS,satList,isletCfg,conquer,conquerCheck,conquerChance,
    quest:()=>QUESTS[g.q]||null,checkQuest,ACH,titleOf,setTitle,upInfo,upgrade,upCost,BL,eff,
    get g(){return g},load(o){g=clean(o);fix();return g},export(){const o=JSON.parse(JSON.stringify(g));for(const r of'wsf')o.res[r]=Math.round(o.res[r]*10)/10;o.xp=Math.round(o.xp*10)/10;o.prod=Math.round(o.prod);return o}};
})();

/* ===== Archipel – connexion, base de données, présence, flux de jeu ===== */
(()=>{
  const LS=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}};
  const EMO=['👋','❤️','🔥','⭐','😂'];
  const me={sid:Math.random().toString(36).slice(2,10),name:LS('arch.name')||'',uid:null,cfg:null,slot:null,entered:false,tx:0,ty:0};
  me.h=[...me.sid].reduce((a,c)=>(a*31+c.charCodeAt(0))%360,7);
  let db=null,room=null,user=null,adopted=false,firstPeers=true,lastReact=0;
  const dbIsl=new Map(),peers=new Map();

  if(!window.ARCHIPEL_LOGIN)try{const c=JSON.parse(LS('arch.cfg')||'null');if(c){me.cfg=ISL.sanitize(c);me.slot=Math.max(0,parseInt(LS('arch.slot'))||0)}}catch(e){}
  if(!window.ARCHIPEL_LOGIN)try{Game.load(JSON.parse(LS('arch.g')||'null'))}catch(e){Game.load(null)}
  let signedIn=false,firstSnapRes;const firstSnap=new Promise(r=>firstSnapRes=r);
  $('#nameIn').value=me.name;
  const myKey=()=>me.uid||me.sid;
  const setStatus=(on,t)=>{$('#netDot').classList.toggle('on',on);$('#netTxt').textContent=t};
  const updJoin=()=>{$('#joinBtn').textContent=window.ARCHIPEL_LOGIN?'Jouer':(me.cfg?'Reprendre mon île':'Rejoindre le serveur')};
  updJoin();

  (()=>{const s=$('#introSea');s.setAttribute('viewBox','-300 -300 600 600');s.setAttribute('preserveAspectRatio','xMidYMid slice');
    let h=ISL.DEFS+wavesSVG(48,420,3);
    [[-190,-170,.62],[190,-60,.5],[-120,200,.55],[170,230,.42]].forEach(([x,y,k],i)=>{const c=ISL.random('');c.tm='day';
      h+=`<g transform="translate(${x} ${y}) scale(${k})"><g class="float" style="animation-delay:${-i*1.3}s">${ISL.render(c,{noRipple:true})}</g></g>`});
    s.innerHTML=h})();

  function freeSlot(){
    const used=new Set();
    for(const[u,v]of dbIsl)if(u!==myKey())used.add(v.slot);
    for(const p of peers.values())if(p.cfg&&(p.uid||p.sid)!==myKey())used.add(p.slot);
    let i=0;while(used.has(i))i++;return i;
  }
  function refresh(){
    const list=[],used=new Set(),mk=myKey();
    for(const[u,v]of dbIsl){used.add(u);const mine=u===mk&&me.cfg;list.push({uid:u,cfg:mine?me.cfg:v.cfg,slot:mine?me.slot:v.slot,owner:mine?me.name:v.owner,me:u===mk,lvl:u===mk?Game.g.lvl:v.g&&v.g.lvl,ti:Game.titleOf(u===mk?Game.g.ti:v.g&&v.g.ti),pop:u===mk?Game.g.pop:v.g&&v.g.pop,sol:u===mk?Game.g.sol:v.g&&v.g.sol,job:u===mk?Game.g.job:null,sat:Game.satList(u===mk?Game.g.co:v.g&&v.g.co,u===mk)})}
    if(me.cfg&&me.entered&&!used.has(mk)){used.add(mk);list.push({uid:mk,cfg:me.cfg,slot:me.slot,owner:me.name,me:true,lvl:Game.g.lvl,ti:Game.titleOf(Game.g.ti),pop:Game.g.pop,sol:Game.g.sol,job:Game.g.job,sat:Game.satList(Game.g.co,true)})}
    const on=new Set();
    for(const p of peers.values()){const k=p.uid||p.sid;on.add(k);if(p.cfg&&!used.has(k)){used.add(k);list.push({uid:k,cfg:p.cfg,slot:p.slot,owner:p.name,me:false})}}
    if(me.entered){on.add(mk);World.setIslands(list);World.setOnline(on)}
    $('#online').textContent=(peers.size+1)+' en ligne';
  }

  async function startDb(){
    try{db=await claude.use('db')}catch(e){db=null}
    if(!db||!me.uid){setStatus(!!room,room?'Multijoueur en direct':'Mode solo (non connecté)');firstSnapRes();return}
    const t=setTimeout(()=>setStatus(!!room,'Mode solo (base indisponible)'),10000);
    const onSnap=snap=>{
      clearTimeout(t);dbIsl.clear();setTimeout(firstSnapRes,0);
      for(const d of snap.docs){const v=d.data();if(!v||!v.cfg)continue;
        dbIsl.set(d.id,{cfg:ISL.sanitize(v.cfg),slot:Math.max(0,Math.min(300,parseInt(v.slot)||0)),owner:String(v.name||'?').replace(/[<>]/g,'').slice(0,14),raw:v.g||null,g:v.g?Game.pub(v.g):null})}
      const mine=dbIsl.get(me.uid);
      if(!adopted&&mine){adopted=true;me.cfg=mine.cfg;me.slot=mine.slot;if(mine.raw)Game.load(mine.raw);updJoin();subEvents()}
      setStatus(true,`Serveur en ligne · ${dbIsl.size} île${dbIsl.size>1?'s':''}`);
      refresh();
    };
    try{db.collection('islands').onSnapshot(onSnap,()=>setStatus(!!room,'Mode solo (lecture refusée)'))}catch(e){setStatus(!!room,'Mode solo')}
  }

  let lastSave=0,saving=false;
  async function save(force){
    const now=Date.now();if(!me.entered||!me.cfg||(!force&&now-lastSave<8000))return;lastSave=now;
    const g=Game.export();LS('arch.g',JSON.stringify(g));LS('arch.cfg',JSON.stringify(me.cfg));LS('arch.slot',String(me.slot));
    if(db&&me.uid&&!saving){saving=true;try{await db.doc('islands/'+me.uid).set({cfg:me.cfg,slot:me.slot,name:me.name,ts:now,g})}catch(e){}saving=false}
  }
  let evSub=false;
  function subEvents(){
    if(evSub||!db||!me.uid)return;evSub=true;
    const onEv=snap=>{
      for(const d of snap.docs){const v=d.data();if(!v||v.to!==me.uid)continue;
        Game.handleEvent({id:d.id,from:String(v.from||''),fn:v.fn,type:v.type,d:v.d});
        try{db.doc('events/'+d.id).delete()}catch(e){}}
      save(true);
    };
    try{let q=db.collection('events');try{q=q.where('to','==',me.uid)}catch(e){}q.onSnapshot(onEv,()=>{})}catch(e){}
  }
  Game.hooks.refreshCfg=()=>{me.cfg=ISL.sanitize(me.cfg);if(me.entered){refresh();pubPresence()}};
  Game.hooks.name=()=>me.name;
  Game.hooks.cfg=()=>me.cfg||{it:[]};
  Game.hooks.toast=t=>toast(t);
  Game.hooks.changed=()=>{save();if(me.entered)refresh()};
  Game.hooks.addItem=(t,pos)=>{
    if(!me.cfg||me.cfg.it.length>=ISL.MAX_ITEMS)return false;
    const[x,y]=pos?ISL.clampIn(me.cfg,+pos.x||0,+pos.y||0):ISL.randomPoint(me.cfg);me.cfg.it.push({t,x,y,f:0,s:1});me.cfg=ISL.sanitize(me.cfg);
    refresh();pubPresence();return true;
  };
  Game.hooks.event=(to,type,d)=>{
    if(!db||!me.uid||!to)return;
    try{db.doc('events/'+Math.random().toString(36).slice(2,12)).set({to,from:me.uid,fn:me.name,type,d:d||{},ts:Date.now()})}catch(e){}
  };
  addEventListener('visibilitychange',()=>{if(document.hidden){Game.tick();save(true)}});
  addEventListener('pagehide',()=>{Game.tick();save(true)});
  setInterval(()=>{if(me.entered){Game.tick();save()}},20000);

  const pubPresence=()=>{
    if(!room||!me.entered)return;
    try{room.presence({sid:me.sid,uid:me.uid||'',name:me.name,h:me.h,tx:me.tx,ty:me.ty,cfg:me.cfg,slot:me.slot})}catch(e){}
  };
  const num=(v,m)=>Math.max(-m,Math.min(m,+v||0));
  function readPeers(raw){
    const arr=Array.isArray(raw)?raw:raw instanceof Map?[...raw.values()]:raw&&typeof raw==='object'?Object.values(raw):[];
    const next=new Map();
    for(let p of arr){
      if(!p||typeof p!=='object')continue;p=p.state||p.presence||p.data||p;
      if(typeof p.sid!=='string'||p.sid===me.sid||p.kind==='agent')continue;
      next.set(p.sid,{sid:p.sid.slice(0,16),uid:typeof p.uid==='string'?p.uid.slice(0,64):'',name:String(p.name||'Joueur').replace(/[<>]/g,'').slice(0,14),
        h:num(p.h,360)+360,tx:num(p.tx,6000),ty:num(p.ty,6000),cfg:p.cfg?ISL.sanitize(p.cfg):null,slot:Math.max(0,Math.min(300,parseInt(p.slot)||0))});
    }
    if(!firstPeers&&me.entered)for(const[s,p]of next)if(!peers.has(s))toast(`${p.name} a rejoint l'archipel 👋`);
    for(const s of peers.keys())if(!next.has(s))World.removeBoat(s);
    peers.clear();for(const[s,p]of next)peers.set(s,p);firstPeers=false;
    if(me.entered)for(const p of peers.values())World.setBoat(p.sid,{name:p.name,h:p.h%360,tx:p.tx,ty:p.ty,uid:p.uid||p.sid});
    refresh();
  }
  async function startRoom(){
    try{room=await claude.use('room')}catch(e){room=null}
    if(!room){if(!db)setStatus(false,'Mode solo (hors ligne)');return}
    setStatus(true,'Multijoueur en direct');
    try{room.onPeers(readPeers)}catch(e){}
    try{room.on('react',d=>{if(!d||!EMO.includes(d.e))return;World.fx(d.e,num(d.x,6000),num(d.y,6000))})}catch(e){}
    pubPresence();
  }
  (async()=>{
    if(!window.ARCHIPEL_LOGIN)setTimeout(()=>{if(!room&&!db)setStatus(false,'Mode solo (hors ligne)')},6000);
    if(!window.claude||!claude.use){setStatus(false,'Mode solo (hors ligne)');return}
    const u=await claude.use('user').catch(()=>null);user=u;
    try{if(u&&u.id)me.uid=String(await u.id())}catch(e){}
    startDb();
    startRoom();
  })();

  function sail(x,y){me.tx=num(x,6000);me.ty=num(y,6000);World.setBoat('me',{name:me.name,h:me.h,tx:me.tx,ty:me.ty,me:true,uid:myKey()});pubPresence()}
  const shore=u=>{const o=World.isl.get(u);return o?[o.x+(Math.random()*40-20),o.y+o.rad+95]:null};
  function enterWorld(first){
    me.entered=true;show('world');
    const since=Game.g.t,r0={...Game.g.res};
    Game.tick();
    setTimeout(()=>{try{window.UIaway&&UIaway(since,r0)}catch(e){}},1800);
    refresh();subEvents();
    const o=World.isl.get(myKey());
    if(o){const[x,y]=shore(myKey());
      if(first!==false){World.setBoat('me',{name:me.name,h:me.h,tx:x-520,ty:y+260,me:true,uid:myKey()});World.boatOf('me').x=x-520;World.boatOf('me').y=y+260}
      sail(x,y);World.focus(o.x,o.y+10,.8);if(first!==false)World.snap()}
    for(const p of peers.values())World.setBoat(p.sid,{name:p.name,h:p.h%360,tx:p.tx,ty:p.ty,uid:p.uid||p.sid});
  }
  async function publish(cfg){
    me.cfg=ISL.sanitize(cfg);if(me.slot==null)me.slot=freeSlot();
    const first=!me.entered;me.entered=true;
    try{await save(true)}catch(e){toast('Sauvegarde refusée : île visible en direct seulement')}
    me.entered=!first;
    if(first)enterWorld(true);else{show('world');refresh();pubPresence();World.focusIsland(myKey(),.9)}
    toast('Île publiée ✨');
  }
  const authMsg=e=>({'auth/weak-password':'Mot de passe trop court (6 caractères minimum)','auth/operation-not-allowed':'Active « E-mail/Mot de passe » dans Firebase > Authentication','auth/network-request-failed':'Pas de connexion internet','auth/unauthorized-domain':'Domaine non autorisé dans Firebase (Authentication > Paramètres)','auth/too-many-requests':'Trop d\'essais, réessaie dans quelques minutes','bad-pass':'Mot de passe incorrect pour ce pseudo'}[e&&e.code]||('Connexion impossible : '+((e&&e.code)||(e&&e.message)||'erreur')));
  function go(n){
    me.name=String(n||'').replace(/[<>]/g,'').trim().slice(0,14)||'Marin';LS('arch.name',me.name);
    if(me.cfg){if(me.slot==null)me.slot=freeSlot();enterWorld(true)}
    else{const c=ISL.random('Île de '+me.name);Editor.open(c,{onBack:()=>show('intro'),onPublish:publish})}
  }
  $('#joinBtn').onclick=async()=>{
    let n=$('#nameIn').value.replace(/[<>]/g,'').trim().slice(0,14);
    if(window.ARCHIPEL_LOGIN){
      const btn=$('#joinBtn');
      if(!signedIn){
        const pw=$('#pwIn').value;
        if(ArchipelAuth.slug(n).length<2){setStatus(false,'Choisis un pseudo (2 lettres minimum)');return}
        if(pw.length<6){setStatus(false,'Mot de passe : 6 caractères minimum');return}
        btn.disabled=true;setStatus(false,'Connexion…');
        try{n=await ArchipelAuth.login(n,pw);signedIn=true}catch(e){btn.disabled=false;setStatus(false,authMsg(e));return}
      }else n=ArchipelAuth.pseudo()||n;
      setStatus(true,'Chargement de ton île…');
      await Promise.race([firstSnap,new Promise(r=>setTimeout(r,9000))]);
      await new Promise(r=>setTimeout(r,150));
      btn.disabled=false;go(n);return;
    }
    go(n||('Marin'+(Math.random()*900+100|0)));
  };
  if(window.ARCHIPEL_LOGIN){
    if($('#logoutBtn')){$('#logoutBtn').style.display='';$('#logoutBtn').onclick=async()=>{try{await ArchipelAuth.logout()}catch(e){}location.reload()}}
    $('#pwIn').style.display='block';
    setStatus(false,'Connecte-toi (ou crée ton compte) pour jouer');
    ArchipelAuth.restore().then(p=>{if(p){signedIn=true;$('#nameIn').value=p;$('#nameIn').readOnly=true;$('#pwIn').style.display='none';setStatus(true,'Connecté : '+p)}}).catch(()=>{});
  }
  for(const id of['#nameIn','#pwIn'])$(id).addEventListener('keydown',e=>{if(e.key==='Enter')$('#joinBtn').click()});
  $('#editBtn').onclick=()=>Editor.open(me.cfg,{onBack:()=>show('world'),onPublish:publish});
  $('#homeBtn').onclick=()=>{closeCard();const o=World.isl.get(myKey());if(o){World.focus(o.x,o.y+10,.85);const s=shore(myKey());if(s)sail(s[0],s[1])}};

  function closeCard(){$('#card').classList.remove('on');World.sel=null}
  $('#cX').onclick=closeCard;
  World.cb.sea=(x,y)=>{closeCard();sail(x,y);World.focus(World.cam.x,World.cam.y)};
  World.cb.island=u=>{
    const o=World.isl.get(u);if(!o)return;
    $('#cName').textContent=o.cfg.n;
    $('#cSub').textContent=(o.me?'Ta belle île':'Île de '+(o.owner||'?'))+` · ${ISL.BIOMES[o.cfg.bi].n} · ${o.cfg.it.length} décor${o.cfg.it.length>1?'s':''}`;
    $('#card').classList.add('on');World.focusIsland(u,1.05);
    const s=shore(u);if(s)sail(s[0],s[1]);
  };

  World.cb.visit=b=>toast(`${b.nm||'Un joueur'} visite ton île 👋`);
  Game.hooks.theirCont=u=>{const v=dbIsl.get(u),c=v&&v.raw&&v.raw.cont;return c&&typeof c==='object'?Math.max(0,+c[myKey()]||0):0};
  window.Net={db:()=>db,me,key:myKey,hasDb:()=>!!(db&&me.uid),save,refresh,
    others:()=>[...dbIsl].filter(([u])=>u!==myKey()).map(([u,v])=>({uid:u,name:v.owner,cfg:v.cfg,g:v.g})),
    defOf:u=>{const v=dbIsl.get(u);return v&&v.g?Game.defOf(v.g.sol,v.cfg):10}};
  $('#react').innerHTML=EMO.map(e=>`<button data-e="${e}">${e}</button>`).join('');
  $('#react').addEventListener('click',ev=>{
    const b=ev.target.closest('button');if(!b)return;
    const now=performance.now();if(now-lastReact<160)return;lastReact=now;
    let x,y;const o=World.sel&&World.isl.get(World.sel),bt=World.boatOf('me');
    if(o){x=o.x;y=o.y-o.rad*.4}else if(bt){x=bt.x;y=bt.y-40}else{x=World.cam.x;y=World.cam.y}
    World.fx(b.dataset.e,x,y);
    if(room)try{room.emit('react',{e:b.dataset.e,x:Math.round(x),y:Math.round(y)})}catch(e){}
  });
})();

/* ===== Archipel – chat général + staff (rôles, sanctions avec motif, recherche de pseudo, journal) ===== */
const Chat=(()=>{
  const RANK={owner:6,admin:5,mod:4,modt:3,guide:2,guidet:1},LBL={owner:'Fondateur',admin:'Administrateur',mod:'Modérateur',modt:'Modérateur test',guide:'Guide',guidet:'Guide test'},ICO={owner:'👑',admin:'🛠️',mod:'📘',modt:'⚒️',guide:'📗',guidet:'📗'},ORDER=['admin','mod','modt','guide','guidet'];
  const RS=['Spam','Insultes','Pub / liens','Harcèlement','Contenu inapproprié','Triche / abus'];
  const MD=[['10 min',6e5],['1 h',36e5],['6 h',216e5],['24 h',864e5]],BD=[['1 jour',864e5],['7 jours',6048e5],['30 jours',2592e6],['Définitif',0]];
  const LOGT={mute:'🔇 Mute',unmute:'🔊 Fin de mute',ban:'⛔ Ban',unban:'✅ Déban',del_msg:'🗑️ Message supprimé',role:'🛡️ Rôle',role_rm:'🛡️ Rôle retiré',clear_chat:'🧹 Chat vidé'};
  const staff=new Map(),mutes=new Map(),bans=new Map(),reports=new Map(),logs=[];
  let db=null,msgs=[],open=false,unread=0,lastSeen=0,firstChat=true,exp=null,lastSend=0,repSub=false,logSub=false,stTab='rep',shownTab='',stQ='',tick=0,confirmClear=false,clearT=null,sheet=null,rep=null,sancKind='',hadMute=false,hadBan=false;
  let view='gen',dmPeer=null,dmName='',dmUnread=0,firstInbox=true;const inbox=new Map(),dmMsgs=new Map(),dmSubs=new Set();
  const conv=p=>[uid(),p].sort().join('_');
  const uid=()=>Net.me.uid,now=()=>Date.now();
  const rank=u=>{const s=staff.get(u);return s&&RANK[s.r]||0};
  const myRank=()=>rank(uid());
  const active=m=>m&&(!m.until||m.until>now());
  const muteOf=u=>{const m=mutes.get(u);return m&&m.until>now()?m:null};
  const banOf=u=>{const m=bans.get(u);return active(m)?m:null};
  const badge=u=>{const s=staff.get(u);return s&&RANK[s.r]?`<span class="rb ${s.r}">${ICO[s.r]} ${LBL[s.r]}</span>`:''};
  const canDel=()=>myRank()>=2,canMute=t=>myRank()>=3&&rank(t)<myRank()&&t!==uid(),maxMute=()=>myRank()>=4?864e5:36e5;
  const canBan=t=>myRank()>=5&&rank(t)<myRank()&&t!==uid();
  const dur=ms=>{const m=Math.max(1,Math.ceil(ms/6e4));return m>=1440?Math.round(m/1440)+' j':m>=60?Math.round(m/60)+' h':m+' min'};
  const hm=ts=>{const d=new Date(ts);return d.getHours()+':'+String(d.getMinutes()).padStart(2,'0')};
  const ago=ts=>{const s=Math.max(0,(now()-ts)/1000|0);return s<60?"à l'instant":s<3600?'il y a '+Math.floor(s/60)+' min':s<86400?'il y a '+Math.floor(s/3600)+' h':'il y a '+Math.floor(s/86400)+' j'};
  const clean=t=>String(t||'').replace(/[<>]/g,'').replace(/\s+/g,' ').trim().slice(0,120);
  const cleanReason=(r,fb='Aucun motif précisé')=>String(r||'').replace(/[<>]/g,'').replace(/\s+/g,' ').trim().slice(0,80)||fb;
  const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
  const name=u=>{const m=msgs.find(x=>x.u===u);if(m)return m.n;const o=Net.others().find(x=>x.uid===u);return o?o.name:(staff.get(u)||{}).n||'?'};
  const players=()=>{const m=new Map();for(const o of Net.others())m.set(o.uid,{uid:o.uid,name:o.name||'?',lvl:o.g?o.g.lvl:1});for(const x of msgs)if(x.u&&x.u!==uid()&&!m.has(x.u))m.set(x.u,{uid:x.u,name:x.n,lvl:0});return m};
  const stOn=()=>$('#staff').classList.contains('on');
  const closeBurger=()=>{const m=$('#burgerMenu');if(m)m.classList.remove('on')};

  /* ---------- chat ---------- */
  function renderChat(){
    const L=$('#chatList');if(!L)return;
    const nb=L.scrollHeight-L.scrollTop-L.clientHeight<60;
    chatTabs();
    L.innerHTML=view!=='gen'?(view==='dm'?dmHtml():inboxHtml()):msgs.length?msgs.map(m=>{
      const mine=m.u===uid(),ex=exp===m.id;
      let a='';
      if(ex){
        if(!mine)a+=`<button class="btn sec" data-c="rep" data-i="${m.id}">🚩 Signaler</button><button class="btn sec" data-c="dm" data-u="${esc(m.u)}" data-n="${esc(m.n)}">✉️ Écrire</button>`;
        if(canDel()){
          a+=`<button class="btn sec" data-c="del" data-i="${m.id}">🗑️ Supprimer</button>`;
          if(!mine&&(canMute(m.u)||canBan(m.u)))a+=`<button class="btn sec" data-c="sanc" data-u="${esc(m.u)}">🔨 Sanctionner</button>`;
        }
      }
      return`<div class="cm${mine?' me':''}" data-i="${m.id}">${badge(m.u)}<b>${esc(m.n)}</b><span class="tm">${hm(m.ts)}</span><div>${esc(m.t)}</div>${a?`<div class="acts">${a}</div>`:''}</div>`}).join(''):'<div class="muted" style="text-align:center;margin-top:20px">Aucun message. Dis bonjour 👋</div>';
    if(nb||open&&L.dataset.init!=='1'){L.scrollTop=L.scrollHeight;if(open)L.dataset.init='1'}
    inputState();
  }
  function dmHtml(){
    const L=dmMsgs.get(conv(dmPeer))||[];
    return L.length?L.map(m=>{const mine=m.u===uid(),ex=exp===m.id;
      const a=ex?(mine?`<button class="btn sec" data-c="deldm" data-i="${m.id}">🗑️ Supprimer</button>`:`<button class="btn sec" data-c="rep" data-i="${m.id}">🚩 Signaler</button>`):'';
      return`<div class="cm${mine?' me':''}" data-i="${m.id}"><b>${esc(m.n)}</b><span class="tm">${hm(m.ts)}</span><div>${esc(m.t)}</div>${a?`<div class="acts">${a}</div>`:''}</div>`}).join(''):'<div class="muted" style="text-align:center;margin-top:20px">Aucun message. Écris le premier ✉️</div>';
  }
  function inboxHtml(){
    const r=[...inbox].sort((a,b)=>b[1].ts-a[1].ts);
    return r.length?r.map(([u,e])=>`<button class="prow" data-c="open" data-u="${esc(u)}" data-n="${esc(e.n)}"><span class="pn"><b>${esc(e.n)}</b> <span class="muted">${esc(e.t)}</span></span>${e.u?'<span class="tag r">●</span>':''}<span class="muted">${ago(e.ts)}</span></button>`).join(''):'<div class="muted" style="text-align:center;margin-top:20px">Aucun message privé.<br>Touche un message du chat général, puis « ✉️ Écrire ».</div>';
  }
  function chatTabs(){
    const T=$('#chatTabs');if(!T)return;
    if(view==='dm'){T.className='dmh';T.innerHTML=`<button class="ico" data-v="inbox" style="width:36px;height:36px;font-size:16px">‹</button><b style="margin-left:8px">✉️ ${esc(dmName)}</b>`}
    else{T.className='tabs';T.innerHTML=`<button data-v="gen" class="${view==='gen'?'on':''}">💬 Général</button><button data-v="inbox" class="${view==='inbox'?'on':''}">✉️ Privés${dmUnread?` <i class="cnt">${dmUnread}</i>`:''}</button>`}
    const sr=document.querySelector('#chat .sayrow');if(sr)sr.style.display=view==='inbox'?'none':'';
  }
  $('#chatTabs').addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(!b)return;view=b.dataset.v;exp=null;$('#chatList').dataset.init='';renderChat()});
  function markRead(p){const e=inbox.get(p);if(e&&e.u){e.u=0;dmUnread=[...inbox.values()].filter(x=>x.u).length;db.doc('inbox/'+uid()+'/'+p).set({n:e.n,t:e.t,ts:e.ts,u:0}).catch(()=>{});badgeUpd()}}
  function openDm(p,n){
    if(!p||p===uid()||!db)return;
    dmPeer=p;dmName=String(n||(inbox.get(p)||{}).n||name(p)||'?').slice(0,14);view='dm';exp=null;
    const c=conv(p);
    if(!dmSubs.has(c)){dmSubs.add(c);try{db.collection('dm/'+c).last(60).onSnapshot(s=>{
      dmMsgs.set(c,s.docs.map(d=>{const v=d.data()||{};return{id:d.id,u:String(v.u||''),n:String(v.n||'?').slice(0,14),t:String(v.t||'').replace(/[<>]/g,'').slice(0,200),ts:+v.ts||0}}).filter(m=>m.t).sort((a,b)=>a.ts-b.ts).slice(-60));
      if(open&&view==='dm'&&conv(dmPeer)===c){renderChat();markRead(dmPeer)}},()=>{})}catch(e){}}
    if(!open)openChat();else{$('#chatList').dataset.init='';renderChat()}
    markRead(p);
  }
  function sendDm(){
    const i=$('#chatIn'),t=clean(i.value);if(!t||!db||!dmPeer)return;
    if(banOf(uid()))return toast('Tu es banni');
    const m=muteOf(uid());if(m)return toast('Tu es muet encore '+dur(m.until-now()));
    if(now()-lastSend<2000)return toast('Doucement 🙂 (1 message / 2 s)');
    lastSend=now();i.value='';const p=dmPeer,pn=dmName,ts=now(),id=ts.toString(36)+Math.random().toString(36).slice(2,6);
    db.doc('dm/'+conv(p)+'/'+id).set({u:uid(),n:Net.me.name,t,ts}).then(()=>{
      db.doc('inbox/'+p+'/'+uid()).set({n:Net.me.name,t:t.slice(0,60),ts,u:1}).catch(()=>{});
      db.doc('inbox/'+uid()+'/'+p).set({n:pn,t:'Toi : '+t.slice(0,55),ts,u:0}).catch(()=>{});
    }).catch(()=>toast('Message refusé'));
  }
  function inputState(){
    const i=$('#chatIn'),g=$('#chatGo'),n=$('#chatNote'),m=muteOf(uid());
    if(!i)return;
    i.disabled=g.disabled=!!m;
    i.placeholder=m?'🔇 Tu es muet':view==='dm'?`Message privé à ${dmName}…`:'Écrire un message…';
    if(n){n.style.display=m?'block':'none';if(m)n.textContent=`🔇 Muet encore ${dur(m.until-now())} · Motif : ${m.reason||'Aucun motif précisé'}${m.bn?' · par '+m.bn:''}`}
  }
  function badgeUpd(){const b=$('#chatBadge'),n=unread+dmUnread;b.textContent=n>9?'9+':n;b.classList.toggle('on',n>0&&!open)}
  function staffBadgeUpd(){
    const btn=$('#staffBtn');if(!btn)return;
    const n=reports.size;
    btn.textContent=n?`🛡️ Staff (${n})`:'🛡️ Staff';
  }
  function openChat(){closeBurger();if($('#dr').classList.contains('on'))$('#drX').click();open=true;$('#chat').classList.add('on');$('#chatList').dataset.init='';unread=0;lastSeen=msgs.length?msgs[msgs.length-1].ts:now();badgeUpd();renderChat()}
  function closeChat(){open=false;$('#chat').classList.remove('on');exp=null;$('#chatIn').blur()}
  function send(){
    if(view==='dm')return sendDm();if(view==='inbox')return;
    const i=$('#chatIn'),t=clean(i.value);if(!t||!db)return;
    if(banOf(uid()))return toast('Tu es banni');
    const m=muteOf(uid());if(m)return toast('Tu es muet encore '+dur(m.until-now()));
    if(now()-lastSend<2000)return toast('Doucement 🙂 (1 message / 2 s)');
    lastSend=now();i.value='';Game.g.msg=(Game.g.msg||0)+1;
    const id=now().toString(36)+Math.random().toString(36).slice(2,6);
    db.doc('chat/main/'+id).set({u:uid(),n:Net.me.name,t,ts:now()}).catch(()=>toast('Message refusé'));
  }
  $('#chatGo').onclick=send;$('#chatIn').addEventListener('keydown',e=>{if(e.key==='Enter')send()});
  $('#sayBtn').onclick=()=>open?closeChat():openChat();$('#chatX').onclick=closeChat;
  $('#chatList').addEventListener('click',e=>{
    const b=e.target.closest('[data-c]');
    if(b){const c=b.dataset.c,d=b.dataset;
      if(c==='rep'){const m=(view==='dm'?(dmMsgs.get(conv(dmPeer))||[]):msgs).find(x=>x.id===d.i);if(m)reportDlg(m,view==='dm');exp=null}
      else if(c==='dm'){openDm(d.u,d.n);return}
      else if(c==='open'){openDm(d.u,d.n);return}
      else if(c==='deldm'){db.doc('dm/'+conv(dmPeer)+'/'+d.i).delete().catch(()=>{});exp=null}
      else if(c==='del'){delMsg(d.i);exp=null}
      else if(c==='sanc'){exp=null;openStaffSheet(d.u)}
      renderChat();return}
    const m=e.target.closest('.cm');if(m){exp=exp===m.dataset.i?null:m.dataset.i;renderChat()}
  });

  /* ---------- actions ---------- */
  const ok=p=>p.then(()=>1).catch(()=>{toast('Action refusée par le serveur');return 0});
  function writeLog(type,targetUid,targetName,detail,reason){
    if(!db||myRank()<2)return;
    const id=now().toString(36)+Math.random().toString(36).slice(2,6);
    db.doc('staff_logs/'+id).set({by:uid(),bn:Net.me.name||'Staff',type,tu:targetUid||'',tn:targetName||'',detail:detail||'',reason:reason||'',ts:now()}).catch(()=>{});
  }
  function sendReport(m,reason,isDm){
    ok(db.doc('reports/'+now().toString(36)+Math.random().toString(36).slice(2,5)).set({from:uid(),fn:Net.me.name,tu:m.u,tn:m.n,mid:m.id,t:m.t.slice(0,120),reason:cleanReason(reason,'Message signalé'),dm:isDm?1:0,ts:now()})).then(r=>r&&toast('Signalement envoyé au staff 🚩'))}
  const delMsg=id=>{
    const m=msgs.find(x=>x.id===id);
    ok(db.doc('chat/main/'+id).delete()).then(r=>{
      if(r)writeLog('del_msg',m?m.u:'',m?m.n:'Message',m?`« ${m.t} »`:id,'Modération du chat');
    });
  };
  const mute=(u,ms,rsn)=>{
    if(!canMute(u)||ms>maxMute())return Promise.resolve(0);
    const tn=name(u),dTxt=dur(ms);
    return ok(db.doc('mutes/'+u).set({until:now()+ms,by:uid(),bn:Net.me.name,n:tn,reason:rsn,ts:now()})).then(r=>{
      if(r){writeLog('mute',u,tn,dTxt,rsn);toast(`🔇 ${tn} est muet (${dTxt})`)}return r});
  };
  const unmute=u=>{
    const tn=name(u);
    ok(db.doc('mutes/'+u).delete()).then(r=>{if(r){writeLog('unmute',u,tn,'Parole rendue','Sanction levée');toast(`🔊 Parole rendue à ${tn}`)}});
  };
  const ban=(u,ms,rsn)=>{
    if(!canBan(u))return Promise.resolve(0);
    const tn=name(u),dTxt=ms?dur(ms):'définitif';
    return ok(db.doc('bans/'+u).set({until:ms?now()+ms:0,by:uid(),bn:Net.me.name,n:tn,reason:rsn,ts:now()})).then(r=>{
      if(r){writeLog('ban',u,tn,dTxt,rsn);toast(`⛔ ${tn} est banni (${dTxt})`)}return r});
  };
  const unban=u=>{
    const tn=name(u);
    ok(db.doc('bans/'+u).delete()).then(r=>{if(r){writeLog('unban',u,tn,'Ban levé','Sanction levée');toast(`✅ ${tn} débanni`)}});
  };
  function setRole(u,r){
    const my=myRank();if(u===uid())return;
    const tn=name(u);
    if(r){
      if(!(my>=5&&rank(u)<my&&RANK[r]<my&&r!=='owner'))return toast('Pas autorisé');
      ok(db.doc('staff/'+u).set({r,n:tn})).then(x=>{if(x){writeLog('role',u,tn,`Rôle → ${LBL[r]}`,'Attribution de rôle');toast(`${tn} → ${LBL[r]}`)}});
    }else{
      if(!(my>=5&&rank(u)<my))return toast('Pas autorisé');
      ok(db.doc('staff/'+u).delete()).then(x=>{if(x){writeLog('role_rm',u,tn,'Rôle retiré','Retrait de rôle');toast(`Rôle retiré à ${tn}`)}});
    }
  }
  const clearChat=()=>{
    if(myRank()<5)return;
    const targets=msgs.map(m=>m.id);
    Promise.all(targets.map(id=>ok(db.doc('chat/main/'+id).delete()))).then(res=>{
      const deleted=res.filter(Boolean).length;
      if(deleted>0){writeLog('clear_chat','','Chat général',`${deleted} message(s) supprimé(s)`,'Nettoyage du chat');toast(`Chat vidé (${deleted} message(s))`)}
    });
  };

  /* ---------- fenêtre joueur (sanction avec motif) ---------- */
  const opts=m=>m==='mute'?MD.filter(x=>x[1]<=maxMute()):BD;
  function openStaffSheet(u,reason){
    if(!myRank())return;
    $('#staff').classList.add('on');renderStaff();
    sheet={u,mode:null,du:0,reason:reason||'',ctx:reason||''};
    sheetRender();$('#stSheet').classList.add('on');
  }
  function closeSheet(){sheet=null;$('#stSheet').classList.remove('on')}
  function sheetOk(){return!!sheet&&cleanReason(sheet.reason,'').length>=3}
  function sheetRender(){
    const s=sheet;if(!s)return;
    const u=s.u,p=players().get(u)||{name:name(u),lvl:0},my=myRank(),rk=rank(u),mu=muteOf(u),bn=banOf(u);
    let h=`<div class="shh"><button class="ico" data-s="back" style="width:38px;height:38px;font-size:18px">‹</button><div class="sht">${badge(u)}<b>${esc(p.name)}</b>${p.lvl?`<span class="tag">Niv ${p.lvl}</span>`:''}</div></div>`;
    if(s.mode==='mute'||s.mode==='ban'){
      const o=opts(s.mode),isB=s.mode==='ban';
      h+=`<div class="box2"><h4>${isB?'⛔ Bannir':'🔇 Rendre muet'}</h4><div class="lab">Durée</div><div class="chips">${o.map((x,i)=>`<button class="chip${i===s.du?' on':''}" data-s="du" data-i="${i}">${x[0]}</button>`).join('')}</div><div class="lab">Motif <span style="font-weight:700">· le joueur le verra</span></div><div class="chips">${RS.map(r=>`<button class="chip${s.reason===r?' on':''}" data-s="rs" data-r="${esc(r)}">${r}</button>`).join('')}</div><input id="stReason" maxlength="80" placeholder="Ou écris ton motif…" autocomplete="off" value="${esc(s.reason)}"><div class="muted" id="stPrev"></div><div class="acts"><button class="btn sec" data-s="cancel">Annuler</button><button class="btn pri" id="stGo" data-s="go"${sheetOk()?'':' disabled'}>Confirmer</button></div></div>`;
    }else if(s.mode==='role'){
      const mine=my>=6?ORDER:my>=5?ORDER.slice(1):[],cur=(staff.get(u)||{}).r;
      h+=`<div class="box2"><h4>🛡️ Rôle</h4><div class="acts">${mine.filter(r=>RANK[r]<my&&r!==cur).map(r=>`<button class="btn sec" data-s="role" data-r="${r}">→ ${ICO[r]} ${LBL[r]}</button>`).join('')}${rk>0?'<button class="btn sec" data-s="role" data-r="">Retirer le rôle</button>':''}</div></div><div class="acts"><button class="btn sec" data-s="cancel">Retour</button></div>`;
    }else{
      if(mu)h+=`<div class="box2"><h4>🔇 Muet <span class="tag y" data-until="${mu.until}">${dur(mu.until-now())}</span></h4><div class="muted">Motif : <b>${esc(mu.reason||'Aucun motif précisé')}</b> · par ${esc(mu.bn||'?')}</div>${canMute(u)?`<div class="acts"><button class="btn sec" data-s="unmute" data-u="${esc(u)}">🔊 Rendre la parole</button></div>`:''}</div>`;
      if(bn)h+=`<div class="box2"><h4>⛔ Banni <span class="tag r" data-until="${bn.until||0}">${bn.until?dur(bn.until-now()):'définitif'}</span></h4><div class="muted">Motif : <b>${esc(bn.reason||'Aucun motif précisé')}</b> · par ${esc(bn.bn||'?')}</div>${canBan(u)?`<div class="acts"><button class="btn sec" data-s="unban" data-u="${esc(u)}">✅ Débannir</button></div>`:''}</div>`;
      const a=[];
      if(canMute(u)&&!mu)a.push('<button class="btn sec" data-s="mode" data-m="mute">🔇 Rendre muet</button>');
      if(canBan(u)&&!bn)a.push('<button class="btn sec" data-s="mode" data-m="ban">⛔ Bannir</button>');
      if(my>=5&&rk<my)a.push('<button class="btn sec" data-s="mode" data-m="role">🛡️ Rôle</button>');
      h+=a.length?`<div class="acts big">${a.join('')}</div>`:'<div class="muted">Aucune action possible sur ce joueur avec ton rôle.</div>';
      const hl=logs.filter(l=>l.tu===u).sort((x,y)=>y.ts-x.ts).slice(0,5);
      h+=`<div class="box2" style="margin-top:12px"><h4>Historique</h4>${hl.length?hl.map(l=>`<div class="logl">${LOGT[l.type]||esc(l.type)} · ${esc(l.detail||'')}<div class="muted">${esc(l.reason||'')} · par ${esc(l.bn||'?')} · ${ago(l.ts)}</div></div>`).join(''):'<div class="muted">Rien à signaler.</div>'}</div>`;
    }
    $('#stSheet').innerHTML=h;prevUpd();
  }
  function prevUpd(){
    const s=sheet,p=$('#stPrev'),g=$('#stGo');if(!s||!p)return;
    const o=opts(s.mode)[s.du];
    p.textContent=sheetOk()?`Le joueur verra : « ${s.mode==='ban'?'Banni':'Muet'} ${o&&o[1]?'· '+o[0]:s.mode==='ban'?'· définitif':''} — ${cleanReason(s.reason)} »`:'Choisis ou écris un motif (3 lettres minimum).';
    if(g)g.disabled=!sheetOk();
  }
  $('#stSheet').addEventListener('input',e=>{if(e.target.id==='stReason'&&sheet){sheet.reason=e.target.value;prevUpd()}});
  $('#stSheet').addEventListener('click',e=>{
    const b=e.target.closest('[data-s]');if(!b||!sheet)return;const a=b.dataset.s,d=b.dataset,s=sheet;
    if(a==='back'){if(s.mode){s.mode=null;sheetRender()}else{closeSheet();renderStaff()}}
    else if(a==='cancel'){s.mode=null;sheetRender()}
    else if(a==='mode'){s.mode=d.m;s.du=d.m==='mute'?Math.min(1,opts('mute').length-1):0;if(!s.reason)s.reason=s.ctx||'';sheetRender()}
    else if(a==='du'){s.du=+d.i;sheetRender()}
    else if(a==='rs'){s.reason=d.r;sheetRender()}
    else if(a==='go'){
      if(!sheetOk())return;const o=opts(s.mode)[s.du];if(!o)return;const rsn=cleanReason(s.reason);
      (s.mode==='ban'?ban:mute)(s.u,o[1],rsn).then(r=>{if(r){closeSheet();renderStaff()}});
    }
    else if(a==='unmute')unmute(d.u);
    else if(a==='unban')unban(d.u);
    else if(a==='role')setRole(s.u,d.r);
  });

  /* ---------- panneau staff ---------- */
  const TABS={rep:'🚩 Signal.',pl:'👥 Joueurs',sa:'🔇 Sanctions',lg:'📜 Journal',st:'🛡️ Équipe'};
  const sanCard=(ico,u,m,isBan)=>{const un=m.until||0,can=isBan?canBan(u):canMute(u);return`<div class="box2"><h4><span class="lnk" data-s="open" data-u="${esc(u)}">${ico} ${esc(m.n||'?')}</span><span class="tag ${isBan?'r':'y'}" data-until="${un}">${un?dur(un-now()):'définitif'}</span></h4><div class="muted">Motif : <b>${esc(m.reason||'Aucun motif précisé')}</b></div><div class="muted">par ${esc(m.bn||'?')}${m.ts?' · '+ago(m.ts):''}</div>${can?`<div class="acts"><button class="btn sec" data-s="${isBan?'unban':'unmute'}" data-u="${esc(u)}">Lever la sanction</button></div>`:''}</div>`};
  function listHtml(){
    const my=myRank();
    if(stTab==='rep'){
      const rs=[...reports].sort((a,b)=>b[1].ts-a[1].ts);
      return rs.length?rs.map(([id,r])=>`<div class="box2"><h4><span class="lnk" data-s="open" data-u="${esc(r.tu)}">${esc(r.tn||'?')}</span> <span class="tag r">signalé par ${esc(r.fn||'?')}</span>${r.dm?'<span class="tag y">✉️ MP</span>':''}</h4><div style="font-weight:700;font-size:14px">« ${esc(r.t||'')} »</div><div class="muted">Motif : <b>${esc(r.reason||'Message signalé')}</b> · ${ago(r.ts)}</div><div class="acts">${canDel()&&!r.dm?`<button class="btn sec" data-s="rdel" data-i="${id}" data-m="${esc(r.mid||'')}">🗑️ Supprimer le message</button>`:''}${canMute(r.tu)||canBan(r.tu)?`<button class="btn sec" data-s="rsanc" data-u="${esc(r.tu)}" data-r="${esc(r.reason&&r.reason!=='Message signalé'?r.reason:'')}">🔨 Sanctionner</button>`:''}<button class="btn sec" data-s="rok" data-i="${id}">✔️ Classer</button></div></div>`).join(''):'<div class="muted" style="text-align:center;margin-top:18px">Aucun signalement 🎉</div>';
    }
    if(stTab==='pl'){
      const nq=norm(stQ.trim()),pl=[...players().values()].filter(p=>!nq||norm(p.name).includes(nq)||p.uid.toLowerCase().startsWith(nq))
        .sort((a,b)=>(norm(a.name).startsWith(nq)?0:1)-(norm(b.name).startsWith(nq)?0:1)||rank(b.uid)-rank(a.uid)||norm(a.name).localeCompare(norm(b.name)));
      const c=$('#stCnt');if(c)c.textContent=pl.length?`${pl.length} joueur${pl.length>1?'s':''}${pl.length>25?' · affine ta recherche':''}`:'';
      return pl.length?pl.slice(0,25).map(p=>`<button class="prow" data-s="open" data-u="${esc(p.uid)}"><span class="pn">${badge(p.uid)}<b>${esc(p.name)}</b></span>${p.lvl?`<span class="tag">Niv ${p.lvl}</span>`:''}${muteOf(p.uid)?'<span class="tag y">🔇</span>':''}${banOf(p.uid)?'<span class="tag r">⛔</span>':''}<i>›</i></button>`).join(''):`<div class="muted" style="text-align:center;margin-top:14px">Aucun joueur trouvé${nq?` pour « ${esc(stQ.trim())} »`:''}.</div>`;
    }
    if(stTab==='sa'){
      const ms=[...mutes].filter(([,m])=>m.until>now()),bs=[...bans].filter(([,m])=>active(m));
      return(ms.length+bs.length)?[...bs.map(([u,m])=>sanCard('⛔',u,m,true)),...ms.map(([u,m])=>sanCard('🔇',u,m,false))].join(''):'<div class="muted" style="text-align:center;margin-top:18px">Aucune sanction en cours ✨</div>';
    }
    if(stTab==='lg'){
      const sorted=[...logs].sort((a,b)=>b.ts-a.ts).slice(0,40);
      return sorted.length?sorted.map(l=>`<div class="box2"><h4><span>${LOGT[l.type]||esc(l.type||'action')}</span><span class="muted">${ago(l.ts)}</span></h4><div style="font-size:13px;font-weight:700">${esc(l.tn||'-')}${l.detail?' · '+esc(l.detail):''}</div><div class="muted">Motif : ${esc(l.reason||'Aucun motif précisé')} · par ${esc(l.bn||'?')}</div></div>`).join(''):'<div class="muted" style="text-align:center;margin-top:18px">Aucune action enregistrée.</div>';
    }
    let h=`<div class="box2"><h4>Équipe</h4>${[...staff].filter(([,s])=>RANK[s.r]).sort((a,b)=>RANK[b[1].r]-RANK[a[1].r]).map(([u,s])=>`<${u===uid()?'div':`button data-s="open" data-u="${esc(u)}"`} class="${u===uid()?'logl':'prow'}"><span class="pn">${badge(u)} ${esc(s.n||'?')}</span>${u===uid()?'<span class="tag">toi</span>':'<i>›</i>'}</${u===uid()?'div':'button'}>`).join('')||'<div class="muted">Vide</div>'}</div>`;
    if(my>=5)h+=`<div class="box2"><h4>Outils</h4><div class="acts"><button class="btn sec" data-s="clear">${confirmClear?'⚠️ Confirmer vider le chat ?':'🧹 Vider le chat'}</button></div></div>`;
    return h;
  }
  function renderStaff(){
    const my=myRank();if(!my)return;
    $('#stTabs').innerHTML=Object.entries(TABS).map(([k,v])=>`<button data-t="${k}" class="${k===stTab?'on':''}">${v}${k==='rep'&&reports.size?` <i class="cnt">${reports.size}</i>`:''}</button>`).join('');
    const body=$('#stBody');
    if(shownTab!==stTab){shownTab=stTab;body.innerHTML=stTab==='pl'?`<input id="stQ" type="search" placeholder="🔍 Chercher un pseudo…" autocomplete="off" spellcheck="false" value="${esc(stQ)}"><div class="muted" id="stCnt" style="margin:0 2px 8px"></div><div id="stList"></div>`:'<div id="stList"></div>';body.scrollTop=0;body.classList.remove('fade');void body.offsetWidth;body.classList.add('fade')}
    const st=body.scrollTop;$('#stList').innerHTML=listHtml();body.scrollTop=st;
    if(sheet&&sheet.mode!=='mute'&&sheet.mode!=='ban')sheetRender();
  }
  $('#stTabs').addEventListener('click',e=>{const b=e.target.closest('button');if(b){stTab=b.dataset.t;confirmClear=false;renderStaff()}});
  $('#stBody').addEventListener('input',e=>{if(e.target.id==='stQ'){stQ=e.target.value;renderStaff()}});
  $('#staffBtn').onclick=()=>{closeBurger();confirmClear=false;$('#staff').classList.add('on');renderStaff()};
  $('#stX').onclick=()=>{confirmClear=false;closeSheet();$('#staff').classList.remove('on')};
  $('#stBody').addEventListener('click',e=>{
    const b=e.target.closest('[data-s]');if(!b)return;const a=b.dataset.s,d=b.dataset;
    if(a==='open')openStaffSheet(d.u);
    else if(a==='rsanc')openStaffSheet(d.u,d.r);
    else if(a==='unmute')unmute(d.u);
    else if(a==='unban')unban(d.u);
    else if(a==='rdel'){if(d.m)delMsg(d.m);db.doc('reports/'+d.i).delete().catch(()=>{})}
    else if(a==='rok')db.doc('reports/'+d.i).delete().catch(()=>{});
    else if(a==='clear'){
      if(!confirmClear){confirmClear=true;clearTimeout(clearT);clearT=setTimeout(()=>{confirmClear=false;if(stOn())renderStaff()},4000);renderStaff()}
      else{confirmClear=false;clearTimeout(clearT);clearChat();renderStaff()}
    }
  });

  /* ---------- ce que le joueur voit : signalement, mute, ban ---------- */
  const sancShow=()=>{$('#sanc').classList.add('on')};
  function reportDlg(m,isDm){
    rep={m,reason:'',dm:!!isDm};sancKind='report';repRender();$('#sancX').style.display='none';sancShow();
  }
  function repRender(){
    $('#sancT').textContent='🚩 Signaler un message';
    $('#sancBody').innerHTML=`<div class="box2"><div class="muted">${esc(rep.m.n)} a écrit :</div><div class="why">« ${esc(rep.m.t)} »</div></div><div class="lab">Pourquoi ?</div><div class="chips">${RS.map(r=>`<button class="chip${rep.reason===r?' on':''}" data-p="rs" data-r="${esc(r)}">${r}</button>`).join('')}</div><input id="repReason" maxlength="80" placeholder="Ou explique en quelques mots…" autocomplete="off" value="${esc(rep.reason)}"><div class="acts"><button class="btn sec" data-p="no">Annuler</button><button class="btn pri" data-p="go">Envoyer</button></div>`;
  }
  $('#sancBody').addEventListener('input',e=>{if(e.target.id==='repReason'&&rep)rep.reason=e.target.value});
  $('#sancBody').addEventListener('click',e=>{
    const b=e.target.closest('[data-p]');if(!b||!rep)return;const a=b.dataset.p;
    if(a==='rs'){rep.reason=b.dataset.r;repRender()}
    else if(a==='no'){rep=null;$('#sanc').classList.remove('on')}
    else if(a==='go'){sendReport(rep.m,rep.reason,rep.dm);rep=null;$('#sanc').classList.remove('on')}
  });
  function showSanc(kind,r){
    sancKind=kind;rep=null;const isB=kind==='ban',un=r.until||0;
    $('#sancT').textContent=isB?'⛔ Tu as été banni':'🔇 Tu as été rendu muet';
    $('#sancBody').innerHTML=`<div class="box2"><h4>Durée <span class="tag ${isB?'r':'y'}" data-until="${un}">${un?dur(un-now()):'définitif'}</span></h4><div class="muted">Motif</div><div class="why">${esc(r.reason||'Aucun motif précisé')}</div><div class="muted">Décidé par ${esc(r.bn||'le staff')}</div></div><p class="muted">${isB?"Tu ne peux plus jouer pour le moment. Une erreur ? Contacte le staff sur Discord.":'Tu pourras écrire de nouveau à la fin de la sanction. Le reste du jeu reste accessible.'}</p>`;
    $('#sancX').textContent=isB?'Se déconnecter':'Compris';$('#sancX').style.display='';sancShow();
  }
  $('#sancX').onclick=async()=>{
    if(sancKind==='ban'){try{await ArchipelAuth.logout()}catch(e){}location.reload();return}
    $('#sanc').classList.remove('on');
  };
  function muteState(){
    const m=muteOf(uid());
    if(m){let seen='';try{seen=localStorage.getItem('arch.nm')||''}catch(e){}
      if(seen!==String(m.until)){try{localStorage.setItem('arch.nm',String(m.until))}catch(e){}if(sancKind!=='ban')showSanc('mute',m)}}
    else if(hadMute)toast('🔊 Tu peux de nouveau écrire !');
    hadMute=!!m;
  }
  function checkBan(){
    const b=banOf(uid());
    if(b){if(!hadBan||!$('#sanc').classList.contains('on'))showSanc('ban',b);hadBan=true}
    else if(hadBan){hadBan=false;if(sancKind==='ban')$('#sanc').classList.remove('on');toast('✅ Ton bannissement est levé')}
  }

  const toMap=(M,snap)=>{M.clear();for(const d of snap.docs){const v=d.data();if(v&&typeof v==='object')M.set(d.id,v)}};
  function roleChanged(){
    const r=myRank()>=2;$('#staffBtn').style.display=r?'':'none';
    staffBadgeUpd();
    if(r&&!repSub){repSub=true;try{db.collection('reports').onSnapshot(s=>{toMap(reports,s);staffBadgeUpd();if(stOn())renderStaff()},()=>{})}catch(e){}}
    if(r&&!logSub){logSub=true;try{db.collection('staff_logs').last(80).onSnapshot(s=>{logs.length=0;for(const d of s.docs){const v=d.data();if(v&&typeof v==='object')logs.push(v)}if(stOn())renderStaff()},()=>{})}catch(e){}}
  }
  function updUntil(){for(const e of document.querySelectorAll('#staff [data-until],#sanc [data-until]')){const t=+e.dataset.until;e.textContent=t?(t>now()?dur(t-now()):'terminé'):'définitif'}}
  function init(){
    db=Net.db();
    $('#myId').textContent=uid()||'';
    const sub=(p,fn,q)=>{try{(q||db.collection(p)).onSnapshot(fn,()=>{})}catch(e){}};
    sub('staff',s=>{toMap(staff,s);roleChanged();renderChat();if(stOn())renderStaff()});
    sub('inbox/'+uid(),s=>{
      const prev=new Map(inbox);inbox.clear();
      for(const d of s.docs){const v=d.data();if(!v||typeof v!=='object')continue;
        const e={n:String(v.n||'?').slice(0,14),t:String(v.t||'').replace(/[<>]/g,'').slice(0,80),ts:+v.ts||0,u:v.u?1:0};inbox.set(d.id,e);
        const viewing=open&&view==='dm'&&dmPeer===d.id;
        if(e.u&&viewing){e.u=0;db.doc('inbox/'+uid()+'/'+d.id).set({n:e.n,t:e.t,ts:e.ts,u:0}).catch(()=>{})}
        else if(!firstInbox&&e.u&&e.ts>((prev.get(d.id)||{}).ts||0))toast(`✉️ ${e.n} : ${e.t}`)}
      firstInbox=false;dmUnread=[...inbox.values()].filter(x=>x.u).length;badgeUpd();if(open)renderChat();
    });
    sub('mutes',s=>{toMap(mutes,s);inputState();muteState();if(stOn())renderStaff()});
    sub('bans',s=>{toMap(bans,s);checkBan();if(stOn())renderStaff()});
    sub('',s=>{
      msgs=s.docs.map(d=>{const v=d.data()||{};return{id:d.id,u:String(v.u||''),n:String(v.n||'?').slice(0,14),t:clean(v.t),ts:+v.ts||0}}).filter(m=>m.t).sort((a,b)=>a.ts-b.ts).slice(-60);
      const last=msgs.length?msgs[msgs.length-1].ts:0;
      if(firstChat){firstChat=false;lastSeen=last}
      else if(!open){unread=msgs.filter(m=>m.ts>lastSeen&&m.u!==uid()).length;badgeUpd()}
      else lastSeen=last;
      renderChat();
    },db.collection('chat/main').last(60));
    setInterval(()=>{
      if(open)inputState();updUntil();
      if(hadMute&&!muteOf(uid()))muteState();
      if(hadBan&&!banOf(uid()))checkBan();
      if(stOn()&&!(sheet&&(sheet.mode==='mute'||sheet.mode==='ban'))&&++tick%15===0)renderStaff();
    },1000);
  }
  const t0=setInterval(()=>{if(window.Net&&Net.db&&Net.db()&&Net.me.uid){clearInterval(t0);init()}},400);
  return{close:()=>open&&closeChat(),closeBurger,openDm,badge,role:u=>{const s=staff.get(u);return s&&RANK[s.r]?s.r:null},myRole:()=>{const s=staff.get(uid());return s&&RANK[s.r]?s.r:null}};
})();

/* ===== Archipel – interface de jeu : HUD + tiroir Peuple / Craft / Armée / Diplo ===== */
(()=>{
  const G=()=>Game.g,R=Game.R,fl=n=>Math.floor(n+1e-6);
  let trUi=null,rt=0,tab='pop',open=false,busy=false,busyT,armed=null,armT,n=0;
  const cost=c=>'<span class="cost">'+Object.entries(c).map(([r,v])=>`<span class="${G().res[r]>=v?'':'no'}">${R[r]} ${v}</span>`).join('')+'</span>';
  const ago=ms=>{const m=Math.max(1,Math.ceil(ms/6e4));return m>=60?Math.floor(m/60)+' h '+(m%60)+' min':m+' min'};
  const closeBurger=()=>{const m=$('#burgerMenu');if(m)m.classList.remove('on')};
  const toggleBurger=()=>{
    const m=$('#burgerMenu');if(!m)return;
    const willOpen=!m.classList.contains('on');
    if(willOpen){window.Chat&&Chat.close();closeDr()}
    m.classList.toggle('on',willOpen);
  };
  document.addEventListener('click',e=>{const m=$('#burgerMenu'),b=$('#menuBtn');if(m&&m.classList.contains('on')&&!m.contains(e.target)&&(!b||!b.contains(e.target)))m.classList.remove('on')});

  function hud(){
    const g=G(),cap=Game.cap();
    $('#lvN').textContent='Niv '+g.lvl;$('#xpB').style.width=Math.min(100,g.xp/Game.need(g.lvl)*100)+'%';
    const q=Game.quest(),qe=$('#quest');
    if(q){qe.dataset.tab=q.tab;qe.innerHTML=`🎯 <b>${q.t}</b>`+(q.c?' '+cost(q.c):'')}else{qe.dataset.tab='';qe.innerHTML='🏆 Tous les objectifs accomplis !'}
    const dr=Game.dailyReady();$('#dailyBtn').style.display=dr?'':'none';$('#dailyBtn').classList.toggle('pulse',dr);
    $('#resP').innerHTML=['w','s','f'].map(r=>`<span class="${g.res[r]>=cap-1?'full':''}">${R[r]} ${fl(g.res[r])}</span>`).join(' ')+` <span>⭐ ${g.pres}</span>`;
  }

  function pop(){
    const g=G();
    const now=Date.now(),bi=(Net.me.cfg||{}).bi||'tropical',bs=Game.BIO[bi];
    let ex='';
    if(g.buff&&g.buff.until>now)ex+=`<div class="box2"><h4>${esc(g.buff.n)} <span class="tag ${g.buff.m<1?'r':''}">×${g.buff.m}</span></h4><div class="muted">Encore ${ago(g.buff.until-now)}</div></div>`;
    if(g.offer&&g.offer.until>now){const o=g.offer;ex+=`<div class="box2"><h4>🛒 Marchand de passage</h4><div class="muted">Échange ${o.gv.n} ${R[o.gv.r]} contre ${o.gt.n} ${R[o.gt.r]} · reste ${ago(o.until-now)}</div><div class="acts"><button class="btn pri sm" data-a="offerOk">Accepter</button><button class="btn sec sm" data-a="offerNo">Refuser</button></div></div>`}
    let h=ex+`<div class="tip">Tes habitants récoltent tout seuls, même quand tu es absent. Choisis ce que fait chacun.</div><div class="box2"><h4>Habitants <span class="tag">${g.pop}/${Game.maxPop()}</span></h4>
<div class="muted">${Game.idle()} libre(s) · ${g.sol} soldat(s) · stockage max ${Game.cap()} par ressource</div>
<div class="acts"><button class="btn pri sm" data-a="recruit">Accueillir un habitant</button>${cost({f:20})}</div>
<div class="muted" style="margin-top:6px">Construis des maisons pour augmenter la place disponible.</div></div>
<div class="box2"><h4>Métiers</h4>`;
    for(const r of'wsf')h+=`<div class="jr"><span>${R[r]} ${Game.JOBS[r]}</span><span class="rt">+${(Game.rate(r)*60).toFixed(1)}/min</span><button class="sq" data-a="job" data-r="${r}" data-d="-1">−</button><span class="n">${g.job[r]}</span><button class="sq" data-a="job" data-r="${r}" data-d="1">+</button></div>`;
    h+=`<div class="muted" style="margin-top:6px">Spécialité du biome ${ISL.BIOMES[bi].n} : +${Math.round(Game.T.biome*100)} % ${R[bs]}</div>`;
    return h+`</div><div class="box2"><h4>Progression <span class="tag y">Niveau ${g.lvl}</span></h4><div class="xp" style="width:100%;height:9px"><i style="width:${Math.min(100,g.xp/Game.need(g.lvl)*100)}%"></i></div>
<div class="muted" style="margin-top:6px">${fl(g.xp)} / ${Game.need(g.lvl)} XP · tu en gagnes en produisant, construisant et en relevant des défis.<br>🎁 Bonus du jour : série ${g.st}/7</div></div>`;
  }
  function craft(){
    const g=G();let h='<div class="tip">Construire coûte des ressources. Le bâtiment apparaît sur ton île.</div><div class="box2"><h4>Bâtiments</h4>';
    const upRow=k=>{
      if(!Game.cnt(k))return'';const u=Game.upInfo(k);
      if(!u)return'<div class="muted" style="margin-top:4px">⭐ Tous au niveau maximum</div>';
      const lock=g.lvl<u.need;
      return`<div class="acts" style="margin-top:6px"><button class="btn sec" data-a="up" data-k="${k}"${lock?' style="opacity:.55"':''}>⬆️ Niv ${u.from}→${u.to}</button>${lock?`<span class="tag y">🔒 joueur niv ${u.need}</span>`:cost(u.cost)}</div>`};
    for(const k in Game.BUILD){const b=Game.BUILD[k],lk=g.lvl<b.lv;
      h+=`<div class="bd ${lk?'lk':''}">${ISL.icon(k,'tropical')}<div class="t"><b>${b.n} <span class="tag">${Game.cnt(k)}/${b.max}</span></b><span class="muted">${b.d}</span><br>${lk?`<span class="tag y">🔒 Niveau ${b.lv}</span>`:cost(b.c)}${lk?'':upRow(k)}</div>${lk?'':`<button class="btn pri sm" data-a="build" data-k="${k}">Construire</button>`}</div>`}
    h+='</div><div class="box2"><h4>Décors à débloquer</h4>';
    const by={};for(const k in Game.DECOR)(by[Game.DECOR[k]]=by[Game.DECOR[k]]||[]).push(ISL.ITEMS[k]);
    for(const l in by)h+=`<div class="muted"><b>Niv ${l}</b> ${by[l].join(', ')} ${+l<=g.lvl?'✓':'🔒'}</div>`;
    return h+'<div class="muted" style="margin-top:6px">Pose-les depuis ✏️ (éditeur d\'île).</div></div>';
  }
  function army(){
    const g=G(),now=Date.now();
    let h=`<div class="tip">Les soldats et navires servent à attaquer et à défendre. Ils sont utiles dès le niveau 6.</div><div class="box2"><h4>Armée <span class="tag">${g.sol}/${Game.capSol()} soldats</span></h4>
<div class="muted">⚔️ Attaque ${Game.atk()} · 🛡️ Défense ${Game.def()} · ⛵ ${Game.ships()} navire(s) de guerre</div>
<div class="acts"><button class="btn pri sm" data-a="train">Entraîner un soldat</button>${cost({f:15,w:5})}</div></div>
<div class="box2"><h4>Statut</h4>`;
    if(g.lvl<Game.WAR_LVL)h+=`<div class="muted">🛡️ Île protégée (niveaux 1 à 5) : personne ne peut t'attaquer. Les guerres s'ouvrent au niveau ${Game.WAR_LVL}. Tu peux déjà bâtir ta caserne (niv. 3) et t'entraîner.</div>`;
    else h+=`<div class="muted">⚔️ Guerres ouvertes : tu peux attaquer des îles de niveau ${g.lvl-3} à ${g.lvl+3} (≥ ${Game.WAR_LVL}).</div>`;
    if(g.shield>now)h+=`<div class="muted">🛡️ Bouclier de repos : encore ${ago(g.shield-now)}</div>`;
    if(g.rt>now)h+=`<div class="muted">💤 Troupes au repos : ${ago(g.rt-now)}</div>`;
    h+=`</div><div class="box2"><h4>🏝️ Îlots à conquérir <span class="tag">${g.co.length}/${Game.ISLETS.length}</span></h4><div class="muted">Chaque îlot conquis donne +2 habitants max et +15 % d'une ressource : plus de place pour ton peuple ! Ton attaque : <b>${Game.atk()}</b>.</div>`;
    Game.ISLETS.forEach((d,i)=>{const c=g.co.includes(i),lv=g.lvl<d.lv,pv=i>0&&!g.co.includes(i-1),lock=!c&&(lv||pv),ch=Game.conquerChance(i);
      h+=`<div class="bd ${lock?'lk':''}"><span class="ae">${c?'🏴':lock?'🔒':'🏝️'}</span><div class="t"><b>${d.n}</b><span class="muted">+2 👥 · +15 % ${R[d.r]} · garde ${d.guard}${c?' · conquis':lv?` · niveau ${d.lv} requis`:pv?' · conquiers le précédent':` · ${Math.round(ch*100)} % de réussite`}</span></div>${c?'<span class="tag">✓</span>':lock?'':`<button class="btn ${ch>0?'pri':'sec'} sm" data-a="conq" data-i="${i}">${armed==='i'+i?'Confirmer ⚔️ ?':'⚔️ Conquérir'}</button>`}</div>`});
    return h+'</div>';
  }
  function dip(){
    const g=G(),now=Date.now();
    if(!Net.hasDb())return'<div class="box2"><h4>Diplomatie</h4><div class="muted">La diplomatie demande d\'être connecté au serveur : ouvre le jeu depuis le lien partagé, connecté à ton compte.</div></div>';
    let h='<div class="tip">Rencontre les autres joueurs : cadeaux, alliances, défis de 24 h et guerres.</div>';
    const rq=Object.entries(g.reqs);
    if(rq.length){h+='<div class="box2"><h4>Demandes</h4>';
      for(const[u,q]of rq)h+=`<div class="bd"><div class="t"><b>${esc(q.n)}</b><span class="muted">${q.t==='ally'?'propose une alliance':q.t==='trade'?`⚖️ échange : tu reçois ${q.gn} ${R[q.gr]}, tu donnes ${q.wn} ${R[q.wr]}`:'te lance un défi de 24 h'}</span></div><button class="btn pri sm" data-a="acc" data-u="${esc(u)}">Accepter</button><button class="btn sec sm" data-a="ref" data-u="${esc(u)}">Refuser</button></div>`;
      h+='</div>'}
    if(g.tr)h+=`<div class="box2"><h4>⚖️ Offre en attente</h4><div class="muted">${esc(g.tr.tn)} : tu donnes ${g.tr.gn} ${R[g.tr.gr]} contre ${g.tr.wn} ${R[g.tr.wr]} · ressources mises de côté, rendues si refus ou après 3 jours.</div></div>`;
    if(trUi){const t=trUi,chip=(a,k,v,on,lab)=>`<button class="btn ${on?'pri':'sec'} sm" data-a="${a}" data-v="${v}">${lab}</button>`;
      h+=`<div class="box2"><h4>⚖️ Échange avec ${esc(t.n)}</h4><div class="muted">Tu donnes</div><div class="acts">${'wsf'.split('').map(r=>chip('trg','',r,t.gr===r,R[r])).join('')}</div><div class="acts">${Game.TQ.map(n=>chip('trgn','',n,t.gn===n,n)).join('')}</div>
<div class="muted" style="margin-top:8px">Tu demandes</div><div class="acts">${'wsf'.split('').map(r=>chip('trw','',r,t.wr===r,R[r])).join('')}</div><div class="acts">${Game.TQ.map(n=>chip('trwn','',n,t.wn===n,n)).join('')}</div>
<div class="muted" style="margin-top:8px"><b>${t.gn} ${R[t.gr]}</b> contre <b>${t.wn} ${R[t.wr]}</b> · le joueur a 12 h pour répondre</div><div class="acts"><button class="btn pri" data-a="trgo">Envoyer l'offre</button><button class="btn sec" data-a="trx">Annuler</button></div></div>`}
    if(g.duel){const d=g.duel;h+=`<div class="box2"><h4>🏁 Défi contre ${esc(d.wn)}</h4><div class="muted">${d.mine==null?`Fin dans ${ago(d.until-now)} · score = production par habitant`:`Ton score : ${d.mine} · en attente de ${esc(d.wn)}…`}</div></div>`}
    for(const u of g.ally){
      const o=Net.others().find(x=>x.uid===u),i=Game.projInfo(u);
      h+=`<div class="box2"><h4>🏛️ Projet commun · ${o?esc(o.cfg.n):'allié'} <span class="tag y">Palier ${i.tier}</span></h4>`+
        (i.goal?`<div class="xp" style="width:100%;height:9px"><i style="width:${Math.min(100,(i.total-i.from)/(i.goal-i.from)*100)}%"></i></div><div class="muted" style="margin-top:6px">${fl(i.total)} / ${i.goal} ressources · toi ${fl(i.mine)} · eux ${fl(i.th)}</div><div class="acts">${['w','s','f'].map(r=>`<button class="btn sec" data-a="contrib" data-u="${esc(u)}" data-r="${r}">+25 ${R[r]}</button>`).join('')}</div>`:'<div class="muted">Projet terminé, bravo ! 🎉</div>')+'</div>';
    }
    const rows=Net.others().map(o=>({...o,lvl:o.g?o.g.lvl:1,pres:o.g?o.g.pres:0}));
    rows.push({me:true,name:'toi',cfg:{n:'Ton île'},lvl:g.lvl,pres:g.pres,g});
    rows.sort((a,b)=>b.pres-a.pres||b.lvl-a.lvl);
    h+='<div class="box2"><h4>Classement &amp; îles</h4>';
    rows.forEach((o,i)=>{
      h+=`<div class="bd"><div class="t"><b>#${i+1} ${esc(o.cfg.n)} ${o.me?Chat.badge(Net.me.uid):Chat.badge(o.uid)}<span class="tag">Niv ${o.lvl}</span>${(()=>{const t=Game.titleOf(o.me?g.ti:o.g&&o.g.ti);return t?`<span class="tag y">${esc(t)}</span>`:''})()}${!o.me&&g.ally.includes(o.uid)?'<span class="tag">Allié</span>':''}${o.lvl<Game.WAR_LVL?'<span class="tag y">🛡️</span>':''}</b><span class="muted">${o.me?'C\'est toi':'par '+esc(o.name)} · ⭐ ${o.pres}</span>`;
      if(!o.me){const w=Game.warCheck(o.uid,o.g),al=g.ally.includes(o.uid);
        h+=`<div class="acts">${['w','s','f'].map(r=>`<button class="btn sec" data-a="gift" data-u="${esc(o.uid)}" data-r="${r}">🎁 ${R[r]}</button>`).join('')}
<button class="btn sec" data-a="${al?'abreak':'areq'}" data-u="${esc(o.uid)}">${al?'💔 Rompre':'🤝 Alliance'}</button>
<button class="btn sec" data-a="duel" data-u="${esc(o.uid)}">🏁 Défi 24 h</button>
<button class="btn sec" data-a="tr" data-u="${esc(o.uid)}" data-n="${esc(o.cfg.n||'')}">⚖️ Échange</button>
<button class="btn sec" data-a="dm" data-u="${esc(o.uid)}" data-n="${esc(o.name||'')}">✉️ MP</button>
<button class="btn ${w.ok?'pri':'sec'}" data-a="war" data-u="${esc(o.uid)}" style="${w.ok?'':'opacity:.55'}">${armed===o.uid?'Confirmer ⚔️ ?':'⚔️ Guerre'}</button></div>`}
      h+='</div></div>'});
    if(rows.length===1)h+='<div class="muted">Aucune autre île pour l\'instant. Invite des amis !</div>';
    h+='</div><div class="box2"><h4>Journal</h4>';
    h+=g.log.length?g.log.map(l=>`<div class="logl">${esc(l.m)}</div>`).join(''):'<div class="muted">Rien pour l\'instant.</div>';
    return h+'</div>';
  }
  function render(){
    if(!open)return;const st=$('#dbody').scrollTop;
    $('#dbody').innerHTML={pop,craft,army,dip}[tab]();$('#dbody').scrollTop=st;
  }
  function openDr(t){closeBurger();window.Chat&&Chat.close();tab=t;open=true;$('#dr').classList.add('on');$('#world').classList.add('dropen');
    for(const b of $('#dtabs').children)b.classList.toggle('on',b.dataset.t===t);render();$('#dbody').scrollTop=0}
  function closeDr(){open=false;$('#dr').classList.remove('on');$('#world').classList.remove('dropen')}

  $('#menuBtn')&&($('#menuBtn').onclick=toggleBurger);
  $('#patchBtn')&&($('#patchBtn').onclick=()=>{closeBurger();$('#patch')&&$('#patch').classList.add('on')});
  $('#patchX')&&($('#patchX').onclick=()=>$('#patch')&&$('#patch').classList.remove('on'));

  $('#cityBtn').onclick=()=>open&&tab==='pop'?closeDr():openDr('pop');
  $('#dipBtn').onclick=()=>open&&tab==='dip'?closeDr():openDr('dip');
  $('#drX').onclick=closeDr;
  $('#dtabs').addEventListener('click',e=>{const b=e.target.closest('button');if(b)openDr(b.dataset.t)});
  const hold=()=>{busy=true;clearTimeout(busyT);busyT=setTimeout(()=>busy=false,500)};
  $('#dr').addEventListener('pointerdown',hold);

  $('#dbody').addEventListener('click',e=>{
    const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,d=b.dataset;let res;
    switch(a){
      case'recruit':res=Game.recruit();break;
      case'job':res=Game.setJob(d.r,+d.d);break;
      case'build':{
        const k=d.k,chk=Game.buildCheck(k);if(!chk.ok){res=chk;break}
        closeDr();
        Editor.openPlace(Net.me.cfg,k,{
          onCancel:()=>show('world'),
          onPlace:(x,y)=>{show('world');const r=Game.build(k,{x,y});if(r.msg)toast(r.msg);
            if(r.ok){const o=World.isl.get(Net.key());if(o){World.focus(o.x,o.y+10,1.1);setTimeout(()=>World.fx('✨',o.x+x,o.y+y-30),350)}}hud();Net.save(true)}});
        return}
      case'train':res=Game.train();break;
      case'conq':{const i=+d.i,chk=Game.conquerCheck(i);if(!chk.ok){res=chk;break}
        if(armed!=='i'+i){armed='i'+i;clearTimeout(armT);armT=setTimeout(()=>{armed=null;render()},4000);render();return}
        armed=null;res=Game.conquer(i);break}
      case'up':res=Game.upgrade(d.k);break;
      case'offerOk':res=Game.acceptOffer();break;
      case'offerNo':res=Game.refuseOffer();break;
      case'contrib':res=Game.contribute(d.u,d.r);break;
      case'gift':res=Game.gift(d.u,d.r);break;
      case'areq':res=Game.allyReq(d.u);break;
      case'abreak':res=Game.allyBreak(d.u);res={msg:'Alliance rompue'};break;
      case'acc':{const q=G().reqs[d.u];res=q&&q.t==='trade'?Game.tradeAccept(d.u):q&&q.t==='duel'?Game.duelAccept(d.u):Game.allyAccept(d.u);break}
      case'ref':{const q=G().reqs[d.u];if(q&&q.t==='trade')Game.tradeRefuse(d.u);else Game.refuse(d.u);break}
      case'tr':trUi={u:d.u,n:d.n||'?',gr:'w',gn:50,wr:'s',wn:50};render();$('#dbody').scrollTop=0;return;
      case'trx':trUi=null;render();return;
      case'trg':trUi.gr=d.v;if(trUi.wr===d.v)trUi.wr='wsf'.replace(d.v,'')[0];render();return;
      case'trw':trUi.wr=d.v;if(trUi.gr===d.v)trUi.gr='wsf'.replace(d.v,'')[0];render();return;
      case'trgn':trUi.gn=+d.v;render();return;
      case'trwn':trUi.wn=+d.v;render();return;
      case'trgo':{res=Game.tradeReq(trUi.u,trUi.n,trUi.gr,trUi.gn,trUi.wr,trUi.wn);if(res.ok)trUi=null;break}
      case'dm':closeDr();window.Chat&&Chat.openDm(d.u,d.n);return;
      case'duel':res=Game.duelReq(d.u);break;
      case'war':{
        const o=Net.others().find(x=>x.uid===d.u),chk=Game.warCheck(d.u,o&&o.g);
        if(!chk.ok){res=chk;break}
        if(armed!==d.u){armed=d.u;clearTimeout(armT);armT=setTimeout(()=>{armed=null;render()},4000);render();return}
        armed=null;res=Game.war(d.u,o.g,Net.defOf(d.u));break}
    }
    if(res&&res.msg)toast(res.msg);
    hud();render();Net.save(true);
  });

  World.cb.islet=i=>{const d=Game.ISLETS[i];if(d)toast(g0().co.includes(i)?`🏴 ${d.n} : conquis`:`🏝️ ${d.n} · garde ${d.guard}`);openDr('army')};
  const g0=()=>G();
  const s0=World.cb.sea,i0=World.cb.island;
  World.cb.sea=(x,y)=>{closeBurger();closeDr();s0(x,y)};
  World.cb.island=u=>{closeBurger();closeDr();i0(u);const o=Net.others().find(x=>x.uid===u);if(o&&o.g)$('#cSub').textContent+=` · Niv ${o.g.lvl} · ⭐ ${o.g.pres}`};

  setInterval(()=>{
    if(!$('#world').classList.contains('on'))return;
    try{Game.tick();hud();if(++rt%5===0)Game.roll();
    if(open&&!busy&&++n%5===0)render()}catch(e){console.error(e);window.dispatchEvent(new ErrorEvent('error',{message:'HUD : '+e.message,filename:'ui.js',lineno:0}))}
  },1000);

  $('#dailyBtn').onclick=()=>{closeBurger();const r=Game.claimDaily();toast(r.msg);hud();Net.save(true)};
  $('#quest').onclick=e=>{const t=e.currentTarget.dataset.tab;if(t)openDr(t)};
  $('#resP').onclick=()=>openDr('pop');

  function achRender(){
    const g=G(),n=Game.ACH.filter(a=>g.ac[a.id]).length,cur=Game.titleOf(g.ti);
    let h=`<div class="box2"><h4>Niveau ${g.lvl} <span class="tag y">${fl(g.xp)}/${Game.need(g.lvl)} XP</span></h4><div class="muted">Titre équipé : <b>${cur?esc(cur):'aucun'}</b> · ${n}/${Game.ACH.length} succès</div>${g.ti?'<div class="acts"><button class="btn sec" data-ti="">Retirer le titre</button></div>':''}</div><div class="box2">`;
    for(const a of Game.ACH){const ok=!!g.ac[a.id];
      h+=`<div class="bd ${ok?'':'lk'}"><span class="ae">${a.e}</span><div class="t"><b>${esc(a.n)} ${ok?'<span class="tag">✓</span>':''}</b><span class="muted">${esc(a.d)} · titre « ${esc(a.ti)} »</span></div>${ok?(g.ti===a.id?'<span class="tag y">Équipé</span>':`<button class="btn pri sm" data-ti="${a.id}">Équiper</button>`):'<span class="muted">🔒</span>'}</div>`}
    $('#achBody').innerHTML=h+'</div>';
  }
  $('#lvl').onclick=()=>{closeBurger();achRender();$('#ach').classList.add('on')};
  $('#achX').onclick=()=>$('#ach').classList.remove('on');
  $('#achBody').addEventListener('click',e=>{const b=e.target.closest('[data-ti]');if(!b)return;const r=Game.setTitle(b.dataset.ti);if(r.msg)toast(r.msg);achRender();hud();Net.save(true)});

  window.UIaway=(since,r0)=>{
    const g=G(),now=Date.now(),away=now-since,ev=g.log.filter(l=>l.t>since).slice(0,8);
    const gain=['w','s','f'].map(r=>[r,Math.round(g.res[r]-r0[r])]);
    const dly=Game.dailyReady();
    if(away<3*60e3&&!ev.length)return;
    if(!$('#world').classList.contains('on')||$('#ed').classList.contains('on'))return;
    const m=Math.round(away/6e4),dur=m>=60*24?Math.floor(m/1440)+' j '+Math.floor(m%1440/60)+' h':m>=60?Math.floor(m/60)+' h '+(m%60)+' min':m+' min';
    let h=`<p class="muted">Tu étais parti depuis <b>${dur}</b>.</p>`;
    if(away>=3*60e3)h+=`<div class="box2"><h4>Tes habitants ont travaillé</h4><div class="jr">${gain.map(([r,v])=>`<span>${R[r]} ${v>=0?'+':''}${v}</span>`).join(' &nbsp; ')}</div><div class="muted">Stockage max ${Game.cap()} par ressource${gain.some(x=>g.res[x[0]]>=Game.cap()-1)?' · ⚠️ plein, dépense tes ressources !':''}</div></div>`;
    if(ev.length)h+=`<div class="box2"><h4>Ce qui s'est passé</h4>${ev.map(l=>`<div class="logl">${esc(l.m)}</div>`).join('')}</div>`;
    if(dly)h+=`<div class="box2"><h4>🎁 Ton bonus du jour t'attend !</h4></div>`;
    $('#awayBody').innerHTML=h;$('#away').classList.add('on');
  };
  $('#awayX').onclick=()=>$('#away').classList.remove('on');
  const how=()=>{closeBurger();$('#myId').textContent=Net.me.uid||'(hors ligne)';$('#how').classList.add('on')};
  $('#helpBtn').onclick=how;
  $('#howOk').onclick=()=>$('#how').classList.remove('on');
  let shown=false;
  setInterval(()=>{if(!shown&&$('#world').classList.contains('on')){shown=true;try{if(!localStorage.getItem('arch.how')){localStorage.setItem('arch.how','1');setTimeout(how,900)}}catch(e){}}},700);
  hud();
})();

window.__A2=1;
