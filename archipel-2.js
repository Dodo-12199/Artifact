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
  const WAR_LVL=6,H=3600e3;

  /* ---- citoyens : prénoms, préférences & humeur (%) ---- */
  const NAMES=['Barnabé','Choupette','Marius','Léa','Zac','Pépito','Nina','Gabin','Moka','Jules','Iris','Néo','Lulu','Téo','Romy'];
  const LIKES={
    flowers:{l:'Fleurs 🌸',t:'Aime les fleurs'},
    palm:{l:'Palmiers 🌴',t:'Aime les palmiers'},
    lighthouse:{l:'Phare 🏮',t:'Aime les phares'},
    food:{l:'Festins 🍖',t:'Aime les réserves pleines'},
    sea:{l:'Océan 🌊',t:'Aime la brise marine'}
  };
  const HATES={
    barracks:{l:'Casernes ⚔️',t:'N\'aime pas les casernes'},
    war:{l:'Guerre 🛡️',t:'Stresse après les raids'},
    no_food:{l:'Disette 🍽️',t:'Stresse sans nourriture'},
    mine:{l:'Carrière 🪨',t:'N\'aime pas creuser la pierre'}
  };

  const hooks={theirCont:()=>0,cfg:()=>({it:[],bi:'tropical'}),addItem:()=>false,event:()=>{},toast:()=>{},changed:()=>{}};
  const need=l=>Math.round(T.curveK*Math.pow(l,T.curveP));
  const num=(v,d,a=0,b=1e9)=>{v=+v;return isFinite(v)?Math.min(b,Math.max(a,v)):d};
  let g=fresh();
  function fresh(){return{v:1,lvl:1,xp:0,res:{w:T.start.w,s:T.start.s,f:T.start.f},job:{w:1,s:1,f:1},pop:3,sol:0,pres:0,t:Date.now(),prod:0,shield:0,rt:0,ally:[],reqs:{},duel:null,seen:[],log:[],q:0,gifts:0,dl:0,st:0,evT:0,buff:null,offer:null,dw:0,ww:0,pt:0,pj:{},cont:{},vils:[]}}

  function makeVil(seedIdx=0,existingList=[]){
    const lk=Object.keys(LIKES),hk=Object.keys(HATES);
    const base=Math.floor(Math.random()*9999)+seedIdx*37;
    let n=NAMES[base%NAMES.length];
    if(existingList.some(v=>v.n===n)&&existingList.length<NAMES.length){
      n=NAMES.find(x=>!existingList.some(v=>v.n===x))||n;
    }
    return{
      id:'v'+Math.random().toString(36).slice(2,7),
      n,
      mood:65,
      like:lk[Math.abs(base)%lk.length],
      hate:hk[Math.abs(base>>2)%hk.length],
      say:'Prêt(e) pour la journée !'
    };
  }
  function fitVils(list,targetPop,seedOffset=0){
    const arr=Array.isArray(list)?list.slice(0,60):[];
    while(arr.length<targetPop)arr.push(makeVil(seedOffset+arr.length,arr));
    if(arr.length>targetPop)arr.length=targetPop;
    return arr;
  }
  function syncVils(){
    g.vils=fitVils(g.vils,g.pop,0);
  }

  function clean(o){
    const d=fresh();
    if(!o||typeof o!=='object'){d.vils=fitVils([],d.pop);return d}
    d.lvl=num(o.lvl,1,1,99);d.xp=num(o.xp,0);d.pop=num(o.pop,3,1,60)|0;d.sol=Math.min(d.pop-1,num(o.sol,0,0,60)|0);d.pres=num(o.pres,0)|0;
    d.t=num(o.t,Date.now(),1,Date.now()+1e4);d.prod=num(o.prod,0);d.shield=num(o.shield,0);d.rt=num(o.rt,0);
    for(const r of'wsf'){d.res[r]=num(o.res&&o.res[r],d.res[r]);d.job[r]=num(o.job&&o.job[r],1,0,60)|0}
    d.ally=Array.isArray(o.ally)?o.ally.filter(x=>typeof x==='string').slice(0,3):[];
    d.reqs=o.reqs&&typeof o.reqs==='object'?Object.fromEntries(Object.entries(o.reqs).slice(0,10).map(([k,v])=>[k,{t:v.t==='duel'?'duel':'ally',n:String(v.n||'?').slice(0,14),ts:num(v.ts,0)}])):{};
    d.duel=o.duel&&typeof o.duel==='object'&&o.duel.w?{w:String(o.duel.w),wn:String(o.duel.wn||'?').slice(0,14),start:num(o.duel.start,0),until:num(o.duel.until,0),mine:o.duel.mine==null?null:num(o.duel.mine,0),theirs:o.duel.theirs==null?null:num(o.duel.theirs,0)}:null;
    d.dl=num(o.dl,0);d.st=num(o.st,0,0,7)|0;d.evT=num(o.evT,0);d.dw=num(o.dw,0)|0;d.ww=num(o.ww,0)|0;d.pt=num(o.pt,0)|0;
    const mp=m=>m&&typeof m==='object'?Object.fromEntries(Object.entries(m).slice(0,8).map(([k,v])=>[String(k).slice(0,64),num(v,0)])):{};
    d.pj=mp(o.pj);d.cont=mp(o.cont);
    d.buff=o.buff&&+o.buff.until>Date.now()?{m:num(o.buff.m,1,.3,3),until:num(o.buff.until,0),n:String(o.buff.n||'').slice(0,30)}:null;
    const off=o.offer;d.offer=off&&off.gv&&off.gt&&+off.until>Date.now()&&'wsf'.includes(off.gv.r)&&'wsf'.includes(off.gt.r)?{gv:{r:off.gv.r,n:num(off.gv.n,0,0,999)|0},gt:{r:off.gt.r,n:num(off.gt.n,0,0,999)|0},until:num(off.until,0)}:null;
    d.q=num(o.q,0,0,99)|0;d.gifts=num(o.gifts,0,0,1e6)|0;
    d.seen=Array.isArray(o.seen)?o.seen.map(String).slice(0,40):[];
    d.log=Array.isArray(o.log)?o.log.slice(0,12).map(l=>({t:num(l.t,0),m:String(l.m||'').slice(0,120)})):[];
    const lk=Object.keys(LIKES),hk=Object.keys(HATES);
    const rawVils=Array.isArray(o.vils)?o.vils.slice(0,60).map((v,i)=>({
      id:String(v&&v.id||('v'+i)),
      n:String(v&&v.n||NAMES[i%NAMES.length]).slice(0,14),
      mood:num(v&&v.mood,65,0,100),
      like:LIKES[v&&v.like]?v.like:lk[i%lk.length],
      hate:HATES[v&&v.hate]?v.hate:hk[i%hk.length],
      say:String(v&&v.say||'Journée tranquille.').slice(0,60)
    })):[];
    d.vils=fitVils(rawVils,d.pop);
    return d;
  }

  function evalVil(v,idx,now=Date.now()){
    const cfg=hooks.cfg()||{};
    const c=t=>(cfg.it||[]).filter(i=>i.t===t).length;
    let target=60,reason='';
    if(v.like==='flowers'&&c('flowers')>=2){target+=14;reason='admirer les fleurs'}
    else if(v.like==='palm'&&c('palm')>=2){target+=14;reason='profiter des palmiers'}
    else if(v.like==='lighthouse'&&c('lighthouse')>=1){target+=16;reason='regarder le phare'}
    else if(v.like==='food'&&g.res.f>=40){target+=12;reason='avoir de bonnes réserves'}
    else if(v.like==='sea'&&(cfg.bi==='tropical'||cfg.bi==='sakura'||c('dock')||c('boat'))){target+=10;reason='sentir la brise'}

    if(v.hate==='barracks'&&c('barracks')>=1){target-=15;reason='les casernes sont proches'}
    if(v.hate==='war'&&g.shield>now){target-=20;reason='la récente attaque'}
    if(v.hate==='no_food'&&g.res.f<10){target-=22;reason='le manque de nourriture'}
    if(v.hate==='mine'&&idx===1&&g.job.s>0){target-=12;reason='la carrière est dure'}

    target=Math.max(5,Math.min(100,target));
    v.mood+=(target-v.mood)*0.25;
    v.mood=Math.round(Math.max(0,Math.min(100,v.mood)));
    v.say=v.mood>=75?'Tout va super bien ici !':v.mood<=30?'J\'ai besoin d\'un peu plus de bonheur…':(reason?`Penser à ${reason}`:'Journée tranquille.');
  }
  function avgMood(){
    syncVils();
    if(!g.vils.length)return 65;
    return Math.round(g.vils.reduce((a,v)=>a+(v.mood==null?65:v.mood),0)/g.vils.length);
  }
  function moodFactor(){
    const m=avgMood();
    if(m<30)return 0.65;
    if(m>=70)return 1.15;
    return 1;
  }

  /* version publique (lue sur les autres îles) */
  const pub=o=>{const c=clean(o);const m=c.vils&&c.vils.length?Math.round(c.vils.reduce((a,v)=>a+(v.mood==null?65:v.mood),0)/c.vils.length):65;return{lvl:c.lvl,pres:c.pres,sol:c.sol,res:c.res,shield:c.shield,ally:c.ally,pop:c.pop,prod:c.prod,mood:m}};
  const cnt=t=>(hooks.cfg().it||[]).filter(i=>i.t===t).length;
  const maxPop=()=>3+2*cnt('house'),capSol=()=>4*cnt('barracks'),ships=()=>cnt('warship'),cap=()=>150+40*g.lvl,workers=()=>g.pop-g.sol;
  const idle=()=>workers()-g.job.w-g.job.s-g.job.f;
  const mult=r=>{
    let m=1+(r==='f'?.3*cnt('windmill'):.25*cnt('dock'))+.05*g.ally.length+.1*cnt('market')+(BIO[hooks.cfg().bi]===r?T.biome:0);
    if(g.buff&&Date.now()<g.buff.until)m*=g.buff.m;
    m*=moodFactor();
    return m;
  };
  const rate=r=>g.job[r]*BASE[r]*mult(r)/60;
  const defOf=(sol,cfg)=>{const c=t=>(cfg.it||[]).filter(i=>i.t===t).length;return 10+sol*3+c('lighthouse')*8+c('watchtower')*12};
  const atk=()=>g.sol*3+ships()*10,def=()=>defOf(g.sol,hooks.cfg());
  const unlocked=t=>DECOR[t]!=null&&DECOR[t]<=g.lvl;
  const log=m=>{g.log.unshift({t:Date.now(),m});g.log.length=Math.min(g.log.length,12)};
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
    {t:'Atteins le niveau 10',tab:'pop',ok:()=>g.lvl>=10,xp:0}
  ];
  function checkQuest(){
    let n=0;
    while(QUESTS[g.q]&&n++<5&&QUESTS[g.q].ok()){const q=QUESTS[g.q];g.q++;if(q.xp)gainXp(q.xp);const m=`🎯 Objectif accompli : ${q.t}${q.xp?` (+${q.xp} XP)`:''}`;log(m);hooks.toast(m)}
  }
  const done=()=>{checkQuest();hooks.changed()};

  function unlockText(l){
    const a=[];for(const k in BUILD)if(BUILD[k].lv===l)a.push(BUILD[k].n);
    for(const k in DECOR)if(DECOR[k]===l)a.push(ISL.ITEMS[k]);
    return a.length?' Débloqué : '+a.join(', ')+'.':'';
  }
  function gainXp(n){
    g.xp+=n*(1+.2*cnt('monument'));
    while(g.xp>=need(g.lvl)){
      g.xp-=need(g.lvl);g.lvl++;
      let extra='';if(g.pop<maxPop()){g.pop++;syncVils();extra=' Un nouvel habitant arrive !'}
      const m=`Niveau ${g.lvl} !${unlockText(g.lvl)}${extra}`;log(m);hooks.toast('🎉 '+m);
      if(g.lvl===WAR_LVL)hooks.toast('⚔️ Les guerres sont ouvertes !');
    }
  }
  function tick(now=Date.now()){
    syncVils();
    let dt=(now-g.t)/1e3;g.t=now;if(!(dt>0))return 0;dt=Math.min(dt,12*3600);
    let prod=0;
    for(const r of'wsf'){const a=Math.min(rate(r)*dt,Math.max(0,cap()-g.res[r]));g.res[r]+=a;prod+=a}
    g.vils.forEach((v,idx)=>evalVil(v,idx,now));
    g.prod+=prod;gainXp(prod*T.xp);duelCheck(now);projCheck();checkQuest();return prod;
  }

  /* ---- actions locales ---- */
  function recruit(){
    if(g.pop>=maxPop())return no('Construis une maison pour accueillir plus d\'habitants');
    if(g.res.f<20)return no('Il faut 20 🍖');
    g.res.f-=20;g.pop++;syncVils();
    const r=Object.keys(g.job).sort((a,b)=>g.job[a]-g.job[b])[0];g.job[r]++;gainXp(10);done();return ok('Un nouvel habitant a rejoint ton île');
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

  /* ---- bonus quotidien ---- */
  const day=()=>Math.floor((Date.now()-new Date().getTimezoneOffset()*60000)/864e5);
  const dailyReady=()=>g.dl!==day();
  function claimDaily(){
    if(!dailyReady())return no('Déjà récupéré aujourd\'hui, reviens demain !');
    const d=day();g.st=g.dl===d-1?Math.min(7,g.st+1):1;g.dl=d;
    const k=1+.15*(g.st-1),b=20+g.lvl*8,gain={w:Math.round(b*k),s:Math.round(b*k*.7),f:Math.round(b*k)};
    for(const r of'wsf')g.res[r]+=gain[r];gainXp(15+g.st*5);
    const m=`🎁 Bonus du jour (série ${g.st}) : +${gain.w}🪵 +${gain.s}🪨 +${gain.f}🍖`;log(m);done();return ok(m);
  }
  /* ---- événements aléatoires (pendant que tu es en ligne) ---- */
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

  /* ---- projet commun avec un allié (paliers cumulés des deux îles) ---- */
  function projInfo(uid){
    const mine=g.cont[uid]||0,th=hooks.theirCont(uid)||0,total=mine+th;let tier=0;
    while(PT[tier+1]!=null&&total>=PT[tier+1])tier++;
    return{mine,th,total,tier,from:PT[tier],goal:PT[tier+1]!=null?PT[tier+1]:null};
  }
  function contribute(uid,r,n=25){
    if(!g.ally.includes(uid))return no('Il faut être alliés');if(g.res[r]<n)return no('Pas assez de ressources');
    g.res[r]-=n;g.cont[uid]=(g.cont[uid]||0)+n;gainXp(n/10);done();return ok(`Tu as apporté ${n} ${R[r]} au projet commun`);
  }
  function projCheck(){
    for(const u of g.ally){const i=projInfo(u),have=g.pj[u]||0;
      if(i.tier>have){for(let t=have+1;t<=i.tier;t++){gainXp(150*t);g.pres+=4*t;g.pt++;const m=`🏛️ Projet commun : palier ${t} atteint ! +${4*t} ⭐`;log(m);hooks.toast(m)}g.pj[u]=i.tier;done()}}
  }

  /* ---- diplomatie ---- */
  const myName=()=>hooks.name?hooks.name():'?';
  function gift(to,r,n=20){
    if(g.res[r]<n)return no('Pas assez de ressources');
    g.res[r]-=n;g.gifts++;hooks.event(to,'gift',{r,n});gainXp(2);log(`Cadeau envoyé : ${n} ${R[r]}`);done();return ok(`Cadeau envoyé : ${n} ${R[r]}`);
  }
  function allyReq(to){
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
    if(g.duel)return no('Tu as déjà un défi en cours');
    hooks.event(to,'duel_req',{});return ok('Défi envoyé (24 h, production par habitant)');
  }
  function duelAccept(from){
    const q=g.reqs[from];if(!q)return no('');delete g.reqs[from];
    if(g.duel)return no('Tu as déjà un défi en cours');
    const until=Date.now()+24*H;g.duel={w:from,wn:q.n,start:g.prod,until,mine:null,theirs:null};
    hooks.event(from,'duel_ok',{until});log(`Défi accepté contre ${q.n}`);done();return ok('Défi lancé ! Résultat dans 24 h');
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

  /* ---- guerre : info = {g:publicStateOfTarget, def:numberDefence} ---- */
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

  /* ---- événements reçus ---- */
  function handleEvent(e){
    if(!e||!e.id||g.seen.includes(e.id))return;g.seen.unshift(e.id);g.seen.length=Math.min(g.seen.length,40);
    const d=e.d||{},who=String(e.fn||'Un joueur').slice(0,14),from=e.from;
    switch(e.type){
      case'gift':{const r='wsf'.includes(d.r)?d.r:'w',n=num(d.n,0,0,50);g.res[r]+=n;gainXp(2);const m=`🎁 ${who} t'offre ${n} ${R[r]}`;log(m);hooks.toast(m);break}
      case'ally_req':if(!g.ally.includes(from)){g.reqs[from]={t:'ally',n:who,ts:Date.now()};hooks.toast(`🤝 ${who} te propose une alliance`)}break;
      case'ally_ok':if(g.ally.length<3&&!g.ally.includes(from))g.ally.push(from);gainXp(20);{const m=`🤝 ${who} accepte ton alliance !`;log(m);hooks.toast(m)}break;
      case'ally_end':g.ally=g.ally.filter(x=>x!==from);log(`${who} met fin à votre alliance`);break;
      case'duel_req':g.reqs[from]={t:'duel',n:who,ts:Date.now()};hooks.toast(`🏁 ${who} te lance un défi de 24 h`);break;
      case'duel_ok':if(!g.duel){g.duel={w:from,wn:who,start:g.prod,until:num(d.until,Date.now()+24*H,Date.now(),Date.now()+25*H),mine:null,theirs:null};const m=`🏁 ${who} accepte ton défi !`;log(m);hooks.toast(m)}break;
      case'duel_res':if(g.duel&&g.duel.w===from){g.duel.theirs=num(d.s,0);duelCheck(Date.now())}break;
      case'raid':{
        const dl=Math.min(g.sol,num(d.defLoss,0,0,60)|0);g.sol=g.sol-dl;fix();
        if(d.win){let t='';for(const r of'wsf'){const l=Math.min(g.res[r],num(d.loot&&d.loot[r],0,0,1e5));g.res[r]-=l;t+=` ${Math.round(l)}${R[r]}`}
          g.shield=Date.now()+3*H;g.pres=Math.max(0,g.pres-3);gainXp(15);const m=`🏴‍☠️ ${who} t'a attaqué et pillé :${t}. Bouclier 3 h.`;log(m);hooks.toast(m)}
        else{g.pres+=8;gainXp(50);const m=`🛡️ Tu as repoussé l'attaque de ${who} ! +8 ⭐`;log(m);hooks.toast(m)}
        break}
    }
    done();
  }

  return{T,BIO,PT,LIKES,HATES,avgMood,moodFactor,defOf,day,dailyReady,claimDaily,roll,acceptOffer,refuseOffer,projInfo,contribute,hooks,need,clean,pub,fresh,tick,rate,mult,cap,maxPop,capSol,ships,atk,def,workers,idle,cnt,BUILD,DECOR,R,RN,JOBS,BASE,WAR_LVL,unlocked,
    recruit,setJob,build,buildCheck,train,gift,allyReq,allyAccept,refuse,allyBreak,duelReq,duelAccept,war,warCheck,handleEvent,
    quest:()=>QUESTS[g.q]||null,checkQuest,
    get g(){return g},load(o){g=clean(o);fix();syncVils();return g},export(){const o=JSON.parse(JSON.stringify(g));for(const r of'wsf')o.res[r]=Math.round(o.res[r]*10)/10;o.xp=Math.round(o.xp*10)/10;o.prod=Math.round(o.prod);return o}};
})();

/* ===== Archipel – connexion, base de données, présence, flux de jeu ===== */
(()=>{
  const LS=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}};
  const EMO=['👋','❤️','🔥','⭐','😂'];
  const me={sid:Math.random().toString(36).slice(2,10),name:LS('arch.name')||'',uid:null,cfg:null,slot:null,entered:false,tx:0,ty:0};
  me.h=[...me.sid].reduce((a,c)=>(a*31+c.charCodeAt(0))%360,7);
  let db=null,room=null,user=null,adopted=false,firstPeers=true,lastReact=0;
  const dbIsl=new Map(),peers=new Map();

  /* île locale de secours */
  if(!window.ARCHIPEL_LOGIN)try{const c=JSON.parse(LS('arch.cfg')||'null');if(c){me.cfg=ISL.sanitize(c);me.slot=Math.max(0,parseInt(LS('arch.slot'))||0)}}catch(e){}
  if(!window.ARCHIPEL_LOGIN)try{Game.load(JSON.parse(LS('arch.g')||'null'))}catch(e){Game.load(null)}
  let signedIn=false,firstSnapRes;const firstSnap=new Promise(r=>firstSnapRes=r);
  $('#nameIn').value=me.name;
  const myKey=()=>me.uid||me.sid;
  const setStatus=(on,t)=>{$('#netDot').classList.toggle('on',on);$('#netTxt').textContent=t};
  const updJoin=()=>{$('#joinBtn').textContent=window.ARCHIPEL_LOGIN?'Jouer':(me.cfg?'Reprendre mon île':'Rejoindre le serveur')};
  updJoin();

  /* ---- décor de l'écran d'accueil ---- */
  (()=>{const s=$('#introSea');s.setAttribute('viewBox','-300 -300 600 600');s.setAttribute('preserveAspectRatio','xMidYMid slice');
    let h=ISL.DEFS+wavesSVG(60,420,3);
    [[-190,-170,.62],[190,-60,.5],[-120,200,.55],[170,230,.42]].forEach(([x,y,k],i)=>{const c=ISL.random('');c.tm='day';
      h+=`<g transform="translate(${x} ${y}) scale(${k})"><g class="float" style="animation-delay:${-i*1.3}s">${ISL.render(c,{noRipple:true})}</g></g>`});
    s.innerHTML=h})();

  /* ---- liste des îles à afficher ---- */
  function freeSlot(){
    const used=new Set();
    for(const[u,v]of dbIsl)if(u!==myKey())used.add(v.slot);
    for(const p of peers.values())if(p.cfg&&(p.uid||p.sid)!==myKey())used.add(p.slot);
    let i=0;while(used.has(i))i++;return i;
  }
  function refresh(){
    const list=[],used=new Set(),mk=myKey();
    for(const[u,v]of dbIsl){used.add(u);const mine=u===mk&&me.cfg;list.push({uid:u,cfg:mine?me.cfg:v.cfg,slot:mine?me.slot:v.slot,owner:mine?me.name:v.owner,me:u===mk,lvl:u===mk?Game.g.lvl:v.g&&v.g.lvl,pop:u===mk?Game.g.pop:v.g&&v.g.pop,sol:u===mk?Game.g.sol:v.g&&v.g.sol,job:u===mk?Game.g.job:null})}
    if(me.cfg&&me.entered&&!used.has(mk)){used.add(mk);list.push({uid:mk,cfg:me.cfg,slot:me.slot,owner:me.name,me:true,lvl:Game.g.lvl,pop:Game.g.pop,sol:Game.g.sol,job:Game.g.job})}
    const on=new Set();
    for(const p of peers.values()){const k=p.uid||p.sid;on.add(k);if(p.cfg&&!used.has(k)){used.add(k);list.push({uid:k,cfg:p.cfg,slot:p.slot,owner:p.name,me:false})}}
    if(me.entered){on.add(mk);World.setIslands(list);World.setOnline(on)}
    $('#online').textContent=(peers.size+1)+' en ligne';
  }

  /* ---- base de données (îles persistantes) ---- */
  async function startDb(){
    try{db=await claude.use('db')}catch(e){db=null}
    if(!db||!me.uid){setStatus(!!room,room?'Multijoueur en direct':'Mode solo (non connecté)');firstSnapRes();return}
    const t=setTimeout(()=>setStatus(!!room,'Mode solo (base indisponible)'),10000);
    const onSnap=snap=>{
      clearTimeout(t);dbIsl.clear();setTimeout(firstSnapRes,0);
      for(const d of snap.docs){const v=d.data();if(!v||!v.cfg)continue;
        dbIsl.set(d.id,{cfg:ISL.sanitize(v.cfg),slot:Math.max(0,Math.min(300,parseInt(v.slot)||0)),owner:String(v.name||'?').slice(0,14),raw:v.g||null,g:v.g?Game.pub(v.g):null})}
      const mine=dbIsl.get(me.uid);
      if(!adopted&&mine){adopted=true;me.cfg=mine.cfg;me.slot=mine.slot;if(mine.raw)Game.load(mine.raw);updJoin();subEvents()}
      setStatus(true,`Serveur en ligne · ${dbIsl.size} île${dbIsl.size>1?'s':''}`);
      refresh();
    };
    try{db.collection('islands').onSnapshot(onSnap,()=>setStatus(!!room,'Mode solo (lecture refusée)'))}catch(e){setStatus(!!room,'Mode solo')}
  }

  /* ---- sauvegarde de l'île + état de jeu ---- */
  let lastSave=0,saving=false;
  async function save(force){
    const now=Date.now();if(!me.entered||!me.cfg||(!force&&now-lastSave<8000))return;lastSave=now;
    const g=Game.export();LS('arch.g',JSON.stringify(g));LS('arch.cfg',JSON.stringify(me.cfg));LS('arch.slot',String(me.slot));
    if(db&&me.uid&&!saving){saving=true;try{await db.doc('islands/'+me.uid).set({cfg:me.cfg,slot:me.slot,name:me.name,ts:now,g})}catch(e){}saving=false}
  }
  /* ---- événements entre joueurs (cadeaux, alliances, défis, raids) ---- */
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
  setInterval(()=>{if(me.entered)refresh()},3000);

  /* ---- présence & réactions en direct ---- */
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

  /* ---- navigation du jeu ---- */
  function sail(x,y,quiet){me.tx=x;me.ty=y;World.setBoat('me',{name:me.name,h:me.h,tx:x,ty:y,me:true,uid:myKey()});pubPresence()}
  const shore=u=>{const o=World.isl.get(u);return o?[o.x+(Math.random()*40-20),o.y+o.rad+95]:null};
  function enterWorld(first){
    me.entered=true;show('world');
    const p=Game.tick();if(p>20)toast(`Tes habitants ont produit ${Math.round(p)} ressources en ton absence 🌾`);
    refresh();subEvents();
    const o=World.isl.get(myKey());
    if(o){const[x,y]=shore(myKey());
      if(first!==false){World.setBoat('me',{name:me.name,h:me.h,tx:x-520,ty:y+260,me:true,uid:myKey()});World.boatOf('me').x=x-520;World.boatOf('me').y=y+260}
      sail(x,y);World.focus(o.x,o.y+10,.8);if(first!==false)World.snap()}
    for(const p of peers.values())World.setBoat(p.sid,{name:p.name,h:p.h%360,tx:p.tx,ty:p.ty,uid:p.uid||p.sid});
  }
  async function publish(cfg){
    me.cfg=cfg;if(me.slot==null)me.slot=freeSlot();
    const first=!me.entered;me.entered=true;
    try{await save(true)}catch(e){toast('Sauvegarde refusée : île visible en direct seulement')}
    me.entered=!first;
    if(first)enterWorld(true);else{show('world');refresh();pubPresence();World.focusIsland(myKey(),.9)}
    toast('Île publiée ✨');
  }
  const authMsg=e=>({'auth/weak-password':'Mot de passe trop court (6 caractères minimum)','auth/operation-not-allowed':'Active « E-mail/Mot de passe » dans Firebase > Authentication','auth/network-request-failed':'Pas de connexion internet','auth/unauthorized-domain':'Domaine non autorisé dans Firebase (Authentication > Paramètres)','auth/too-many-requests':'Trop d\'essais, réessaie dans quelques minutes','bad-pass':'Mot de passe incorrect pour ce pseudo'}[e&&e.code]||('Connexion impossible : '+((e&&e.code)||(e&&e.message)||'erreur')));
  function go(n){
    me.name=n;LS('arch.name',n);
    if(me.cfg){if(me.slot==null)me.slot=freeSlot();enterWorld(true)}
    else{const c=ISL.random('Île de '+n);Editor.open(c,{onBack:()=>show('intro'),onPublish:publish})}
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
    $('#pwIn').style.display='block';$('#logoutBtn').style.display='';
    $('#logoutBtn').onclick=async()=>{try{await ArchipelAuth.logout()}catch(e){}location.reload()};
    setStatus(false,'Connecte-toi (ou crée ton compte) pour jouer');
    ArchipelAuth.restore().then(p=>{if(p){signedIn=true;$('#nameIn').value=p;$('#nameIn').readOnly=true;$('#pwIn').style.display='none';setStatus(true,'Connecté : '+p)}}).catch(()=>{});
  }
  for(const id of['#nameIn','#pwIn'])$(id).addEventListener('keydown',e=>{if(e.key==='Enter')$('#joinBtn').click()});
  $('#editBtn').onclick=()=>Editor.open(me.cfg,{onBack:()=>show('world'),onPublish:publish});
  $('#homeBtn').onclick=()=>{closeCard();const o=World.isl.get(myKey());if(o){World.focus(o.x,o.y+10,.85);const s=shore(myKey());sail(s[0],s[1])}};

  /* ---- carte d'île ---- */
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

  /* ---- réactions ---- */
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

/* ===== Archipel – chat général + staff (rôles, mute, ban, signalements) ===== */
const Chat=(()=>{
  const RANK={owner:3,admin:2,mod:1},LBL={owner:'Fondateur',admin:'Admin',mod:'Modo'},ICO={owner:'👑',admin:'🛡️',mod:'🔨'};
  const staff=new Map(),mutes=new Map(),bans=new Map(),reports=new Map();
  let db=null,msgs=[],open=false,unread=0,lastSeen=0,firstChat=true,exp=null,lastSend=0,repSub=false,stTab='rep',tick=0;
  const uid=()=>Net.me.uid,now=()=>Date.now();
  const rank=u=>{const s=staff.get(u);return s&&RANK[s.r]||0};
  const myRank=()=>rank(uid());
  const myRole=()=>{const s=staff.get(uid());return s&&RANK[s.r]?s.r:null};
  const active=m=>m&&(!m.until||m.until>now());
  const muteOf=u=>{const m=mutes.get(u);return m&&m.until>now()?m:null};
  const banOf=u=>{const m=bans.get(u);return active(m)?m:null};
  const badge=u=>{const s=staff.get(u);return s&&RANK[s.r]?`<span class="rb ${s.r}">${ICO[s.r]} ${LBL[s.r]}</span>`:''};
  const canMute=t=>myRank()>=1&&rank(t)<myRank()&&t!==uid();
  const canBan=t=>myRank()>=2&&rank(t)<myRank()&&t!==uid();
  const dur=ms=>{const m=Math.ceil(ms/6e4);return m>=1440?Math.round(m/1440)+' j':m>=60?Math.round(m/60)+' h':m+' min'};
  const hm=ts=>{const d=new Date(ts);return d.getHours()+':'+String(d.getMinutes()).padStart(2,'0')};
  const clean=t=>String(t||'').replace(/[<>]/g,'').replace(/\s+/g,' ').trim().slice(0,120);
  const name=u=>{const m=msgs.find(x=>x.u===u);if(m)return m.n;const o=Net.others().find(x=>x.uid===u);return o?o.name:(staff.get(u)||{}).n||'?'};

  /* ---- affichage du chat ---- */
  function renderChat(){
    const L=$('#chatList');if(!L)return;
    const nb=L.scrollHeight-L.scrollTop-L.clientHeight<60;
    L.innerHTML=msgs.length?msgs.map(m=>{
      const mine=m.u===uid(),ex=exp===m.id;
      let a='';
      if(ex){
        if(!mine)a+=`<button class="btn sec" data-c="rep" data-i="${m.id}">🚩 Signaler</button>`;
        if(myRank()>=1){
          a+=`<button class="btn sec" data-c="del" data-i="${m.id}">🗑️ Supprimer</button>`;
          if(canMute(m.u))a+=['10 min|600000','1 h|3600000','24 h|86400000'].map(x=>{const[l,v]=x.split('|');return`<button class="btn sec" data-c="mute" data-u="${esc(m.u)}" data-d="${v}">🔇 ${l}</button>`}).join('');
          if(canBan(m.u))a+=`<button class="btn sec" data-c="ban" data-u="${esc(m.u)}" data-d="86400000">⛔ Ban 24 h</button>`;
        }
      }
      return`<div class="cm${mine?' me':''}" data-i="${m.id}">${badge(m.u)}<b>${esc(m.n)}</b><span class="tm">${hm(m.ts)}</span><div>${esc(m.t)}</div>${a?`<div class="acts">${a}</div>`:''}</div>`}).join(''):'<div class="muted" style="text-align:center;margin-top:20px">Aucun message. Dis bonjour 👋</div>';
    if(nb||open&&L.dataset.init!=='1'){L.scrollTop=L.scrollHeight;if(open)L.dataset.init='1'}
    inputState();
  }
  function inputState(){
    const i=$('#chatIn'),g=$('#chatGo'),m=muteOf(uid());
    if(!i)return;
    i.disabled=g.disabled=!!m;
    i.placeholder=m?`🔇 Tu es muet encore ${dur(m.until-now())}`:'Écrire un message…';
  }
  function badgeUpd(){const b=$('#chatBadge');b.textContent=unread>9?'9+':unread;b.classList.toggle('on',unread>0&&!open)}
  function openChat(){if($('#dr').classList.contains('on'))$('#drX').click();open=true;$('#chat').classList.add('on');$('#chatList').dataset.init='';unread=0;lastSeen=msgs.length?msgs[msgs.length-1].ts:now();badgeUpd();renderChat()}
  function closeChat(){open=false;$('#chat').classList.remove('on');exp=null;$('#chatIn').blur()}
  function send(){
    const i=$('#chatIn'),t=clean(i.value);if(!t||!db)return;
    if(banOf(uid()))return toast('Tu es banni');
    const m=muteOf(uid());if(m)return toast('Tu es muet encore '+dur(m.until-now()));
    if(now()-lastSend<2000)return toast('Doucement 🙂 (1 message / 2 s)');
    lastSend=now();i.value='';
    const id=now().toString(36)+Math.random().toString(36).slice(2,6);
    db.doc('chat/main/'+id).set({u:uid(),n:Net.me.name,t,ts:now()}).catch(()=>toast('Message refusé'));
  }
  $('#chatGo').onclick=send;$('#chatIn').addEventListener('keydown',e=>{if(e.key==='Enter')send()});
  $('#sayBtn').onclick=()=>open?closeChat():openChat();$('#chatX').onclick=closeChat;
  $('#chatList').addEventListener('click',e=>{
    const b=e.target.closest('[data-c]');
    if(b){const c=b.dataset.c,d=b.dataset;
      if(c==='rep'){const m=msgs.find(x=>x.id===d.i);if(m){report(m);exp=null}}
      else if(c==='del'){delMsg(d.i);exp=null}
      else if(c==='mute'){mute(d.u,+d.d);exp=null}
      else if(c==='ban'){ban(d.u,+d.d);exp=null}
      renderChat();return}
    const m=e.target.closest('.cm');if(m){exp=exp===m.dataset.i?null:m.dataset.i;renderChat()}
  });

  /* ---- actions ---- */
  const ok=p=>p.then(()=>1).catch(()=>{toast('Action refusée par le serveur');return 0});
  function report(m){
    ok(db.doc('reports/'+now().toString(36)+Math.random().toString(36).slice(2,5)).set({from:uid(),fn:Net.me.name,tu:m.u,tn:m.n,mid:m.id,t:m.t,ts:now()})).then(r=>r&&toast('Signalement envoyé au staff 🚩'))}
  const delMsg=id=>ok(db.doc('chat/main/'+id).delete());
  const mute=(u,ms)=>{if(!canMute(u))return;ok(db.doc('mutes/'+u).set({until:now()+ms,by:uid(),bn:Net.me.name,n:name(u)})).then(r=>r&&toast(`🔇 ${name(u)} est muet (${dur(ms)})`))};
  const unmute=u=>ok(db.doc('mutes/'+u).delete());
  const ban=(u,ms)=>{if(!canBan(u))return;ok(db.doc('bans/'+u).set({until:ms?now()+ms:0,by:uid(),bn:Net.me.name,n:name(u)})).then(r=>r&&toast(`⛔ ${name(u)} est banni`))};
  const unban=u=>ok(db.doc('bans/'+u).delete());
  function setRole(u,r){
    const my=myRank();if(u===uid())return;
    if(r){if(!(my===3&&rank(u)<3&&r!=='owner'||my===2&&rank(u)===0&&r==='mod'))return toast('Pas autorisé');
      ok(db.doc('staff/'+u).set({r,n:name(u)})).then(x=>x&&toast(`${name(u)} → ${LBL[r]}`))}
    else{if(!(my===3&&rank(u)<3||my===2&&rank(u)===1))return toast('Pas autorisé');ok(db.doc('staff/'+u).delete())}
  }
  const clearChat=()=>{if(myRank()<2)return;ok(db.doc('chat/main').delete()).then(r=>r&&toast('Chat vidé'))};

  /* ---- panneau staff ---- */
  const TABS={rep:'🚩 Signal.',pl:'👥 Joueurs',sa:'🔇 Sanctions',st:'🛡️ Staff'};
  function renderStaff(){
    const my=myRank();if(!my)return;
    $('#stTabs').innerHTML=Object.entries(TABS).map(([k,v])=>`<button data-t="${k}" class="${k===stTab?'on':''}">${v}</button>`).join('');
    let h='';
    if(stTab==='rep'){
      const rs=[...reports].sort((a,b)=>b[1].ts-a[1].ts);
      h=rs.length?rs.map(([id,r])=>`<div class="box2"><h4>${esc(r.tn||'?')} <span class="tag r">signalé par ${esc(r.fn||'?')}</span></h4><div style="font-weight:700;font-size:14px">« ${esc(r.t||'')} »</div><div class="muted">${hm(r.ts)}</div><div class="acts"><button class="btn sec" data-s="rdel" data-i="${id}" data-m="${esc(r.mid||'')}">🗑️ Supprimer le message</button>${canMute(r.tu)?`<button class="btn sec" data-s="mute" data-u="${esc(r.tu)}" data-d="3600000">🔇 1 h</button>`:''}${canBan(r.tu)?`<button class="btn sec" data-s="ban" data-u="${esc(r.tu)}" data-d="86400000">⛔ 24 h</button>`:''}<button class="btn sec" data-s="rok" data-i="${id}">✔️ Classer</button></div></div>`).join(''):'<div class="muted">Aucun signalement 🎉</div>';
    }else if(stTab==='pl'){
      const pl=Net.others();
      h=pl.length?pl.map(o=>{const rk=rank(o.uid);return`<div class="box2"><h4>${badge(o.uid)}${esc(o.name)} <span class="tag">Niv ${o.g?o.g.lvl:1}</span></h4><div class="acts">${canMute(o.uid)?(muteOf(o.uid)?`<button class="btn sec" data-s="unmute" data-u="${esc(o.uid)}">🔊 Rendre la parole</button>`:`<button class="btn sec" data-s="mute" data-u="${esc(o.uid)}" data-d="3600000">🔇 1 h</button><button class="btn sec" data-s="mute" data-u="${esc(o.uid)}" data-d="86400000">🔇 24 h</button>`):''}${canBan(o.uid)?(banOf(o.uid)?`<button class="btn sec" data-s="unban" data-u="${esc(o.uid)}">✅ Débannir</button>`:`<button class="btn sec" data-s="ban" data-u="${esc(o.uid)}" data-d="86400000">⛔ 24 h</button><button class="btn sec" data-s="ban" data-u="${esc(o.uid)}" data-d="604800000">⛔ 7 j</button><button class="btn sec" data-s="ban" data-u="${esc(o.uid)}" data-d="0">⛔ Définitif</button>`):''}${my===3&&rk<3?`<button class="btn sec" data-s="role" data-u="${esc(o.uid)}" data-r="admin">→ Admin</button><button class="btn sec" data-s="role" data-u="${esc(o.uid)}" data-r="mod">→ Modo</button>`:''}${my===2&&rk===0?`<button class="btn sec" data-s="role" data-u="${esc(o.uid)}" data-r="mod">→ Modo</button>`:''}${(my===3&&rk<3||my===2&&rk===1)&&rk>0?`<button class="btn sec" data-s="role" data-u="${esc(o.uid)}" data-r="">Retirer le rôle</button>`:''}</div></div>`}).join(''):'<div class="muted">Aucun autre joueur.</div>';
    }else if(stTab==='sa'){
      const ms=[...mutes].filter(([,m])=>m.until>now()),bs=[...bans].filter(([,m])=>active(m));
      h=(ms.length+bs.length)?[...ms.map(([u,m])=>`<div class="box2"><h4>🔇 ${esc(m.n||'?')} <span class="tag y">${dur(m.until-now())}</span></h4><div class="muted">par ${esc(m.bn||'?')}</div>${canMute(u)?`<div class="acts"><button class="btn sec" data-s="unmute" data-u="${esc(u)}">Lever</button></div>`:''}</div>`),...bs.map(([u,m])=>`<div class="box2"><h4>⛔ ${esc(m.n||'?')} <span class="tag r">${m.until?dur(m.until-now()):'définitif'}</span></h4><div class="muted">par ${esc(m.bn||'?')}</div>${canBan(u)?`<div class="acts"><button class="btn sec" data-s="unban" data-u="${esc(u)}">Lever</button></div>`:''}</div>`)].join(''):'<div class="muted">Aucune sanction en cours.</div>';
    }else{
      h=`<div class="box2"><h4>Équipe</h4>${[...staff].filter(([,s])=>RANK[s.r]).sort((a,b)=>RANK[b[1].r]-RANK[a[1].r]).map(([u,s])=>`<div class="logl">${badge(u)} ${esc(s.n||'?')}</div>`).join('')||'<div class="muted">Vide</div>'}</div>`;
      if(my>=2)h+=`<div class="box2"><h4>Outils</h4><div class="acts"><button class="btn sec" data-s="clear">🧹 Vider le chat</button></div></div>`;
    }
    $('#stBody').innerHTML=h;
  }
  $('#stTabs').addEventListener('click',e=>{const b=e.target.closest('button');if(b){stTab=b.dataset.t;renderStaff()}});
  $('#staffBtn').onclick=()=>{$('#staff').classList.add('on');renderStaff()};
  $('#stX').onclick=()=>$('#staff').classList.remove('on');
  $('#stBody').addEventListener('click',e=>{
    const b=e.target.closest('[data-s]');if(!b)return;const a=b.dataset.s,d=b.dataset;
    if(a==='mute')mute(d.u,+d.d);else if(a==='unmute')unmute(d.u);
    else if(a==='ban')ban(d.u,+d.d);else if(a==='unban')unban(d.u);
    else if(a==='role')setRole(d.u,d.r);
    else if(a==='rdel'){if(d.m)delMsg(d.m);db.doc('reports/'+d.i).delete().catch(()=>{})}
    else if(a==='rok')db.doc('reports/'+d.i).delete().catch(()=>{});
    else if(a==='clear'){if(confirm('Vider tout le chat ?'))clearChat()}
  });

  /* ---- abonnements ---- */
  const toMap=(M,snap)=>{M.clear();for(const d of snap.docs){const v=d.data();if(v&&typeof v==='object')M.set(d.id,v)}};
  function roleChanged(){
    const r=myRole();$('#staffBtn').style.display=r?'':'none';
    if(r&&!repSub){repSub=true;try{db.collection('reports').onSnapshot(s=>{toMap(reports,s);if($('#staff').classList.contains('on'))renderStaff()},()=>{})}catch(e){}}
  }
  function checkBan(){
    const b=banOf(uid());if(!b)return;
    try{ArchipelAuth.logout()}catch(e){}
    toast('⛔ Tu es banni'+(b.until?' pour '+dur(b.until-now()):' définitivement'));
    setTimeout(()=>location.reload(),2500);
  }
  function init(){
    db=Net.db();
    $('#myId').textContent=uid()||'';
    const sub=(p,fn,q)=>{try{(q||db.collection(p)).onSnapshot(fn,()=>{})}catch(e){}};
    sub('staff',s=>{toMap(staff,s);roleChanged();renderChat();if($('#staff').classList.contains('on'))renderStaff()});
    sub('mutes',s=>{toMap(mutes,s);inputState()});
    sub('bans',s=>{toMap(bans,s);checkBan()});
    sub('',s=>{
      msgs=s.docs.map(d=>{const v=d.data()||{};return{id:d.id,u:String(v.u||''),n:String(v.n||'?').slice(0,14),t:clean(v.t),ts:+v.ts||0}}).filter(m=>m.t).sort((a,b)=>a.ts-b.ts).slice(-60);
      const last=msgs.length?msgs[msgs.length-1].ts:0;
      if(firstChat){firstChat=false;lastSeen=last}
      else if(!open){unread=msgs.filter(m=>m.ts>lastSeen&&m.u!==uid()).length;badgeUpd()}
      else lastSeen=last;
      renderChat();
    },db.collection('chat/main').last(60));
    setInterval(()=>{if(open)inputState();if($('#staff').classList.contains('on')&&++tick%5===0)renderStaff()},1000);
  }
  const t0=setInterval(()=>{if(window.Net&&Net.db&&Net.db()&&Net.me.uid){clearInterval(t0);init()}},400);
  return{close:()=>open&&closeChat(),badge,role:u=>{const s=staff.get(u);return s&&RANK[s.r]?s.r:null},myRole};
})();

/* ===== Archipel – interface de jeu : HUD + tiroir Peuple / Craft / Armée / Diplo ===== */
(()=>{
  const G=()=>Game.g,R=Game.R,fl=n=>Math.floor(n+1e-6);
  let rt=0,tab='pop',open=false,busy=false,busyT,armed=null,armT,n=0,tipped=false;
  const cost=c=>'<span class="cost">'+Object.entries(c).map(([r,v])=>`<span class="${G().res[r]>=v?'':'no'}">${R[r]} ${v}</span>`).join('')+'</span>';
  const ago=ms=>{const m=Math.max(1,Math.ceil(ms/6e4));return m>=60?Math.floor(m/60)+' h '+(m%60)+' min':m+' min'};

  function hud(){
    const g=G(),cap=Game.cap();
    $('#lvN').textContent='Niv '+g.lvl;$('#xpB').style.width=Math.min(100,g.xp/Game.need(g.lvl)*100)+'%';
    const q=Game.quest(),qe=$('#quest');
    if(q){qe.dataset.tab=q.tab;qe.innerHTML=`🎯 <b>${q.t}</b>`+(q.c?' '+cost(q.c):'')}else{qe.dataset.tab='';qe.innerHTML='🏆 Tous les objectifs accomplis !'}
    const dr=Game.dailyReady();$('#dailyBtn').style.display=dr?'':'none';$('#dailyBtn').classList.toggle('pulse',dr);
    $('#resP').innerHTML=['w','s','f'].map(r=>`<span class="${g.res[r]>=cap-1?'full':''}">${R[r]} ${fl(g.res[r])}</span>`).join(' ')+` <span>⭐ ${g.pres}</span>`;
  }

  /* ---- onglets ---- */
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
    h+=`<div class="muted" style="margin-top:6px">Spécialité du biome ${ISL.BIOMES[bi].n} : +${Math.round(Game.T.biome*100)} % ${R[bs]}</div></div>`;

    const am=Game.avgMood(),mIcon=am>=70?'😄':am<30?'😡':'🙂',mf=Game.moodFactor();
    h+=`<div class="box2"><h4>Humeur des citoyens <span class="tag ${am<30?'r':am>=70?'':'y'}">${mIcon} ${am}%</span> <span class="tag">×${mf.toFixed(2)}</span></h4>`;
    h+=(g.vils||[]).map(v=>{
      const ic=v.mood>=70?'😄':v.mood<30?'😡':'🙂';
      return`<div class="logl"><b>${esc(v.n)}</b> ${ic} <b>${v.mood}%</b> · <span class="muted">${Game.LIKES[v.like].l} · ${Game.HATES[v.hate].l}</span><div class="muted">${esc(v.say||'')}</div></div>`;
    }).join('')+`</div>`;

    return h+`<div class="box2"><h4>Progression <span class="tag y">Niveau ${g.lvl}</span></h4><div class="xp" style="width:100%;height:9px"><i style="width:${Math.min(100,g.xp/Game.need(g.lvl)*100)}%"></i></div>
<div class="muted" style="margin-top:6px">${fl(g.xp)} / ${Game.need(g.lvl)} XP · tu en gagnes en produisant, construisant et en relevant des défis.<br>🎁 Bonus du jour : série ${g.st}/7</div></div>`;
  }
  function craft(){
    const g=G();let h='<div class="tip">Construire coûte des ressources. Le bâtiment apparaît sur ton île.</div><div class="box2"><h4>Bâtiments</h4>';
    for(const k in Game.BUILD){const b=Game.BUILD[k],lk=g.lvl<b.lv;
      h+=`<div class="bd ${lk?'lk':''}">${ISL.icon(k,'tropical')}<div class="t"><b>${b.n} <span class="tag">${Game.cnt(k)}/${b.max}</span></b><span class="muted">${b.d}</span><br>${lk?`<span class="tag y">🔒 Niveau ${b.lv}</span>`:cost(b.c)}</div>${lk?'':`<button class="btn pri sm" data-a="build" data-k="${k}">Construire</button>`}</div>`}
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
    return h+'</div>';
  }
  function dip(){
    const g=G(),now=Date.now();
    if(!Net.hasDb())return'<div class="box2"><h4>Diplomatie</h4><div class="muted">La diplomatie demande d\'être connecté au serveur : ouvre le jeu depuis le lien partagé, connecté à ton compte.</div></div>';
    let h='<div class="tip">Rencontre les autres joueurs : cadeaux, alliances, défis de 24 h et guerres.</div>';
    const rq=Object.entries(g.reqs);
    if(rq.length){h+='<div class="box2"><h4>Demandes</h4>';
      for(const[u,q]of rq)h+=`<div class="bd"><div class="t"><b>${esc(q.n)}</b><span class="muted">${q.t==='ally'?'propose une alliance':'te lance un défi de 24 h'}</span></div><button class="btn pri sm" data-a="acc" data-u="${esc(u)}">Accepter</button><button class="btn sec sm" data-a="ref" data-u="${esc(u)}">Refuser</button></div>`;
      h+='</div>'}
    if(g.duel){const d=g.duel;h+=`<div class="box2"><h4>🏁 Défi contre ${esc(d.wn)}</h4><div class="muted">${d.mine==null?`Fin dans ${ago(d.until-now)} · score = production par habitant`:`Ton score : ${d.mine} · en attente de ${esc(d.wn)}…`}</div></div>`}
    for(const u of g.ally){
      const o=Net.others().find(x=>x.uid===u),i=Game.projInfo(u);
      h+=`<div class="box2"><h4>🏛️ Projet commun · ${o?esc(o.cfg.n):'allié'} <span class="tag y">Palier ${i.tier}</span></h4>`+
        (i.goal?`<div class="xp" style="width:100%;height:9px"><i style="width:${Math.min(100,(i.total-i.from)/(i.goal-i.from)*100)}%"></i></div><div class="muted" style="margin-top:6px">${fl(i.total)} / ${i.goal} ressources · toi ${fl(i.mine)} · eux ${fl(i.th)}</div><div class="acts">${['w','s','f'].map(r=>`<button class="btn sec" data-a="contrib" data-u="${esc(u)}" data-r="${r}">+25 ${R[r]}</button>`).join('')}</div>`:'<div class="muted">Projet terminé, bravo ! 🎉</div>')+'</div>';
    }
    const rows=Net.others().map(o=>({...o,lvl:o.g?o.g.lvl:1,pres:o.g?o.g.pres:0,mood:o.g&&o.g.mood!=null?o.g.mood:65}));
    rows.push({me:true,name:'toi',cfg:{n:'Ton île'},lvl:g.lvl,pres:g.pres,mood:Game.avgMood(),g});
    rows.sort((a,b)=>b.pres-a.pres||b.lvl-a.lvl);
    h+='<div class="box2"><h4>Classement &amp; îles</h4>';
    rows.forEach((o,i)=>{
      h+=`<div class="bd"><div class="t"><b>#${i+1} ${esc(o.cfg.n)} ${o.me?Chat.badge(Net.me.uid):Chat.badge(o.uid)}<span class="tag">Niv ${o.lvl}</span><span class="tag y">😊 ${o.mood}%</span>${!o.me&&g.ally.includes(o.uid)?'<span class="tag">Allié</span>':''}${o.lvl<Game.WAR_LVL?'<span class="tag y">🛡️</span>':''}</b><span class="muted">${o.me?'C\'est toi':'par '+esc(o.name)} · ⭐ ${o.pres}</span>`;
      if(!o.me){const w=Game.warCheck(o.uid,o.g),al=g.ally.includes(o.uid);
        h+=`<div class="acts">${['w','s','f'].map(r=>`<button class="btn sec" data-a="gift" data-u="${esc(o.uid)}" data-r="${r}">🎁 ${R[r]}</button>`).join('')}
<button class="btn sec" data-a="${al?'abreak':'areq'}" data-u="${esc(o.uid)}">${al?'💔 Rompre':'🤝 Alliance'}</button>
<button class="btn sec" data-a="duel" data-u="${esc(o.uid)}">🏁 Défi 24 h</button>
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
  function openDr(t){window.Chat&&Chat.close();tab=t;open=true;$('#dr').classList.add('on');$('#world').classList.add('dropen');
    for(const b of $('#dtabs').children)b.classList.toggle('on',b.dataset.t===t);render();$('#dbody').scrollTop=0}
  function closeDr(){open=false;$('#dr').classList.remove('on');$('#world').classList.remove('dropen')}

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
            if(r.ok){const o=World.isl.get(Net.key());if(o){World.focus(o.x,o.y+10,1.1);setTimeout(()=>World.fx('✨',o.x+x,o.y+y-30),350)}}hud();Net.save()}});
        return}
      case'train':res=Game.train();break;
      case'offerOk':res=Game.acceptOffer();break;
      case'offerNo':res=Game.refuseOffer();break;
      case'contrib':res=Game.contribute(d.u,d.r);break;
      case'gift':res=Game.gift(d.u,d.r);break;
      case'areq':res=Game.allyReq(d.u);break;
      case'abreak':res=Game.allyBreak(d.u);res={msg:'Alliance rompue'};break;
      case'acc':{const q=G().reqs[d.u];res=q&&q.t==='duel'?Game.duelAccept(d.u):Game.allyAccept(d.u);break}
      case'ref':Game.refuse(d.u);break;
      case'duel':res=Game.duelReq(d.u);break;
      case'war':{
        const o=Net.others().find(x=>x.uid===d.u),chk=Game.warCheck(d.u,o&&o.g);
        if(!chk.ok){res=chk;break}
        if(armed!==d.u){armed=d.u;clearTimeout(armT);armT=setTimeout(()=>{armed=null;render()},4000);render();return}
        armed=null;res=Game.war(d.u,o.g,Net.defOf(d.u));break}
    }
    if(res&&res.msg)toast(res.msg);
    hud();render();Net.save();
  });

  /* fermer le tiroir quand on touche la carte + infos sur la fiche d'île */
  const s0=World.cb.sea,i0=World.cb.island;
  World.cb.sea=(x,y)=>{closeDr();s0(x,y)};
  World.cb.island=u=>{closeDr();i0(u);const o=Net.others().find(x=>x.uid===u);if(o&&o.g)$('#cSub').textContent+=` · Niv ${o.g.lvl} · ⭐ ${o.g.pres}`};

  setInterval(()=>{
    if(!$('#world').classList.contains('on'))return;
    try{Game.tick();hud();if(++rt%5===0)Game.roll();
    if(open&&!busy&&++n%5===0)render()}catch(e){console.error(e);window.dispatchEvent(new ErrorEvent('error',{message:'HUD : '+e.message,filename:'ui.js',lineno:0}))}
  },1000);
  /* bonus du jour + messages rapides */
  $('#dailyBtn').onclick=()=>{const r=Game.claimDaily();toast(r.msg);hud();Net.save()};
  $('#quest').onclick=e=>{const t=e.currentTarget.dataset.tab;if(t)openDr(t)};
  $('#resP').onclick=()=>openDr('pop');
  $('#lvl').onclick=()=>{const g=G();toast(`Niveau ${g.lvl} · ${fl(g.xp)}/${Game.need(g.lvl)} XP`)};
  const how=()=>{$('#myId').textContent=Net.me.uid||'(hors ligne)';$('#how').classList.add('on')};
  $('#helpBtn').onclick=how;
  $('#howOk').onclick=()=>$('#how').classList.remove('on');
  let shown=false;
  setInterval(()=>{if(!shown&&$('#world').classList.contains('on')){shown=true;try{if(!localStorage.getItem('arch.how')){localStorage.setItem('arch.how','1');setTimeout(how,900)}}catch(e){}}},700);
  hud();
})();

window.__A2=1;
