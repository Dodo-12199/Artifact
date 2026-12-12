/* ===== Archipel – chat général + staff (motif, journal, UX) ===== */
const Chat=(()=>{
  const RANK={owner:3,admin:2,mod:1},LBL={owner:'Fondateur',admin:'Admin',mod:'Modo'},ICO={owner:'👑',admin:'🛡️',mod:'🔨'};
  const staff=new Map(),mutes=new Map(),bans=new Map(),reports=new Map(),logs=[];
  let db=null,msgs=[],open=false,unread=0,lastSeen=0,firstChat=true,exp=null,lastSend=0,repSub=false,logSub=false,stTab='rep',tick=0,confirmClear=false,clearT=null;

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

  const dur=ms=>{const m=Math.max(1,Math.ceil(ms/6e4));return m>=1440?Math.round(m/1440)+' j':m>=60?Math.round(m/60)+' h':m+' min'};
  const hm=ts=>{const d=new Date(ts);return d.getHours()+':'+String(d.getMinutes()).padStart(2,'0')};
  const clean=t=>String(t||'').replace(/[<>]/g,'').replace(/\s+/g,' ').trim().slice(0,120);
  const cleanReason=(r,fb='Aucun motif précisé')=>String(r||'').replace(/[<>]/g,'').replace(/\s+/g,' ').trim().slice(0,80)||fb;

  function name(u){
    if(u===uid())return Net.me.name||'Moi';
    const m=msgs.find(x=>x.u===u);if(m&&m.n)return m.n;
    const o=Net.others().find(x=>x.uid===u);if(o&&o.name)return o.name;
    const st=staff.get(u);if(st&&st.n)return st.n;
    const mu=mutes.get(u);if(mu&&mu.n)return mu.n;
    const ba=bans.get(u);if(ba&&ba.n)return ba.n;
    return u?u.slice(0,8):'?';
  }

  function askReason(targetName,actionLabel,defaultVal=''){
    const raw=prompt(`${actionLabel} — ${targetName}\nMotif (optionnel) :`,defaultVal);
    if(raw===null)return null;
    return cleanReason(raw);
  }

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
      return`<div class="cm${mine?' me':''}" data-i="${m.id}">${badge(m.u)}<b>${esc(m.n)}</b><span class="tm">${hm(m.ts)}</span><div>${esc(m.t)}</div>${a?`<div class="acts">${a}</div>`:''}</div>`
    }).join(''):'<div class="muted" style="text-align:center;margin-top:20px">Aucun message. Dis bonjour 👋</div>';
    if(nb||(open&&L.dataset.init!=='1')){L.scrollTop=L.scrollHeight;if(open)L.dataset.init='1'}
    inputState();
  }

  function inputState(){
    const i=$('#chatIn'),g=$('#chatGo'),m=muteOf(uid());
    if(!i)return;
    i.disabled=g.disabled=!!m;
    i.placeholder=m?`🔇 Tu es muet encore ${dur(m.until-now())}${m.reason?` · ${m.reason}`:''}`:'Écrire un message…';
  }

  function badgeUpd(){const b=$('#chatBadge');b.textContent=unread>9?'9+':unread;b.classList.toggle('on',unread>0&&!open)}
  function staffBadgeUpd(){
    const btn=$('#staffBtn');if(!btn)return;
    const rc=reports.size;
    btn.textContent=rc>0?`🛡️ Staff (${rc})`:'🛡️ Staff';
  }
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

  $('#chatGo').onclick=send;
  $('#chatIn').addEventListener('keydown',e=>{if(e.key==='Enter')send()});
  $('#sayBtn').onclick=()=>open?closeChat():openChat();
  $('#chatX').onclick=closeChat;
  $('#chatList').addEventListener('click',e=>{
    const b=e.target.closest('[data-c]');
    if(b){
      const c=b.dataset.c,d=b.dataset;
      if(c==='rep'){const m=msgs.find(x=>x.id===d.i);if(m){report(m);exp=null}}
      else if(c==='del'){delMsg(d.i);exp=null}
      else if(c==='mute'){mute(d.u,+d.d);exp=null}
      else if(c==='ban'){ban(d.u,+d.d);exp=null}
      renderChat();return;
    }
    const m=e.target.closest('.cm');if(m){exp=exp===m.dataset.i?null:m.dataset.i;renderChat()}
  });

  /* ---- actions + journal de sanctions ---- */
  const ok=p=>p.then(()=>1).catch(()=>{toast('Action refusée par le serveur');return 0});

  function writeLog(type,targetUid,targetName,detail,reason){
    if(!db||myRank()<1)return;
    const id=now().toString(36)+Math.random().toString(36).slice(2,6);
    db.doc('staff_logs/'+id).set({
      by:uid(),
      bn:Net.me.name||'Staff',
      type,
      tu:targetUid||'',
      tn:targetName||'',
      detail:detail||'',
      reason:reason||'',
      ts:now()
    }).catch(()=>{});
  }

  function report(m){
    const rsn=askReason(m.n,'Signaler le message','');
    if(rsn===null)return;
    const finalReason=rsn==='Aucun motif précisé'?'Message signalé':rsn;
    ok(db.doc('reports/'+now().toString(36)+Math.random().toString(36).slice(2,5)).set({
      from:uid(),fn:Net.me.name,tu:m.u,tn:m.n,mid:m.id,t:m.t,reason:finalReason,ts:now()
    })).then(r=>r&&toast('Signalement envoyé au staff 🚩'));
  }

  const delMsg=id=>{
    const m=msgs.find(x=>x.id===id);
    ok(db.doc('chat/main/'+id).delete()).then(r=>{
      if(r)writeLog('del_msg',m?m.u:'',m?m.n:'Message',m?`« ${m.t} »`:id,'Modération du chat');
    });
  };

  const mute=(u,ms,presetReason='')=>{
    if(!canMute(u))return;
    const tn=name(u),dTxt=dur(ms),rsn=askReason(tn,`Mute (${dTxt})`,presetReason);
    if(rsn===null)return;
    ok(db.doc('mutes/'+u).set({until:now()+ms,by:uid(),bn:Net.me.name,n:tn,reason:rsn})).then(r=>{
      if(r){
        writeLog('mute',u,tn,dTxt,rsn);
        toast(`🔇 ${tn} est muet (${dTxt}) · ${rsn}`);
      }
    });
  };

  const unmute=u=>{
    const tn=name(u);
    ok(db.doc('mutes/'+u).delete()).then(r=>{
      if(r){writeLog('unmute',u,tn,'Parole rendue','Sanction levée');toast(`🔊 Parole rendue à ${tn}`)}
    });
  };

  const ban=(u,ms,presetReason='')=>{
    if(!canBan(u))return;
    const tn=name(u),dTxt=ms?dur(ms):'définitif',rsn=askReason(tn,`Ban (${dTxt})`,presetReason);
    if(rsn===null)return;
    ok(db.doc('bans/'+u).set({until:ms?now()+ms:0,by:uid(),bn:Net.me.name,n:tn,reason:rsn})).then(r=>{
      if(r){
        writeLog('ban',u,tn,dTxt,rsn);
        toast(`⛔ ${tn} est banni (${dTxt}) · ${rsn}`);
      }
    });
  };

  const unban=u=>{
    const tn=name(u);
    ok(db.doc('bans/'+u).delete()).then(r=>{
      if(r){writeLog('unban',u,tn,'Ban levé','Sanction levée');toast(`✅ ${tn} débanni`)}
    });
  };

  function setRole(u,r){
    const my=myRank();if(u===uid())return;
    const tn=name(u);
    if(r){
      if(!(my===3&&rank(u)<3&&r!=='owner'||my===2&&rank(u)===0&&r==='mod'))return toast('Pas autorisé');
      ok(db.doc('staff/'+u).set({r,n:tn})).then(x=>{
        if(x){writeLog('role',u,tn,`Rôle → ${LBL[r]}`,'Attribution de rôle');toast(`${tn} → ${LBL[r]}`)}
      });
    }else{
      if(!(my===3&&rank(u)<3||my===2&&rank(u)===1))return toast('Pas autorisé');
      ok(db.doc('staff/'+u).delete()).then(x=>{
        if(x){writeLog('role_rm',u,tn,'Rôle retiré','Retrait de rôle');toast(`Rôle retiré à ${tn}`)}
      });
    }
  }

  const clearChat=()=>{
    if(myRank()<2)return;
    const targets=msgs.map(m=>m.id);
    Promise.all(targets.map(id=>ok(db.doc('chat/main/'+id).delete()))).then(res=>{
      const deleted=res.filter(Boolean).length;
      if(deleted>0){
        writeLog('clear_chat','','Chat général',`${deleted} message(s) supprimé(s)`,'Nettoyage du chat');
        toast(`Chat vidé (${deleted} message(s))`);
      }
    });
  };

  /* ---- panneau staff ---- */
  const TABS={rep:'🚩 Signalements',pl:'👥 Joueurs',sa:'🔇 Sanctions',lg:'📜 Journal',st:'🛡️ Staff'};
  function renderStaff(){
    const my=myRank();if(!my)return;
    $('#stTabs').innerHTML=Object.entries(TABS).map(([k,v])=>{
      const extra=k==='rep'&&reports.size?` (${reports.size})`:'';
      return`<button data-t="${k}" class="${k===stTab?'on':''}">${v}${extra}</button>`;
    }).join('');
    let h='';
    if(stTab==='rep'){
      const rs=[...reports].sort((a,b)=>b[1].ts-a[1].ts);
      h=rs.length?rs.map(([id,r])=>`<div class="box2"><h4>${esc(r.tn||'?')} <span class="tag r">signalé par ${esc(r.fn||'?')}</span></h4><div style="font-weight:700;font-size:14px">« ${esc(r.t||'')} »</div>${r.reason?`<div class="muted">Motif : ${esc(r.reason)}</div>`:''}<div class="muted">${hm(r.ts)}</div><div class="acts"><button class="btn sec" data-s="rdel" data-i="${id}" data-m="${esc(r.mid||'')}">🗑️ Supprimer le message</button>${canMute(r.tu)?`<button class="btn sec" data-s="mute" data-u="${esc(r.tu)}" data-d="3600000" data-r="${esc(r.reason||'')}">🔇 1 h</button>`:''}${canBan(r.tu)?`<button class="btn sec" data-s="ban" data-u="${esc(r.tu)}" data-d="86400000" data-r="${esc(r.reason||'')}">⛔ 24 h</button>`:''}<button class="btn sec" data-s="rok" data-i="${id}">✔️ Classer</button></div></div>`).join(''):'<div class="muted">Aucun signalement 🎉</div>';
    }else if(stTab==='pl'){
      const pl=Net.others();
      h=pl.length?pl.map(o=>{const rk=rank(o.uid);return`<div class="box2"><h4>${badge(o.uid)}${esc(o.name)} <span class="tag">Niv ${o.g?o.g.lvl:1}</span></h4><div class="muted" style="font-size:11px;opacity:.7">ID : ${esc(o.uid)}</div><div class="acts">${canMute(o.uid)?(muteOf(o.uid)?`<button class="btn sec" data-s="unmute" data-u="${esc(o.uid)}">🔊 Rendre la parole</button>`:`<button class="btn sec" data-s="mute" data-u="${esc(o.uid)}" data-d="3600000">🔇 1 h</button><button class="btn sec" data-s="mute" data-u="${esc(o.uid)}" data-d="86400000">🔇 24 h</button>`):''}${canBan(o.uid)?(banOf(o.uid)?`<button class="btn sec" data-s="unban" data-u="${esc(o.uid)}">✅ Débannir</button>`:`<button class="btn sec" data-s="ban" data-u="${esc(o.uid)}" data-d="86400000">⛔ 24 h</button><button class="btn sec" data-s="ban" data-u="${esc(o.uid)}" data-d="604800000">⛔ 7 j</button><button class="btn sec" data-s="ban" data-u="${esc(o.uid)}" data-d="0">⛔ Définitif</button>`):''}${my===3&&rk<3?`<button class="btn sec" data-s="role" data-u="${esc(o.uid)}" data-r="admin">→ Admin</button><button class="btn sec" data-s="role" data-u="${esc(o.uid)}" data-r="mod">→ Modo</button>`:''}${my===2&&rk===0?`<button class="btn sec" data-s="role" data-u="${esc(o.uid)}" data-r="mod">→ Modo</button>`:''}${(my===3&&rk<3||my===2&&rk===1)&&rk>0?`<button class="btn sec" data-s="role" data-u="${esc(o.uid)}" data-r="">Retirer le rôle</button>`:''}</div></div>`}).join(''):'<div class="muted">Aucun autre joueur en ligne.</div>';
    }else if(stTab==='sa'){
      const ms=[...mutes].filter(([,m])=>m.until>now()),bs=[...bans].filter(([,m])=>active(m));
      h=(ms.length+bs.length)?[
        ...ms.map(([u,m])=>`<div class="box2"><h4>🔇 ${esc(m.n||name(u))} <span class="tag y">${dur(m.until-now())}</span></h4><div class="muted">par ${esc(m.bn||'?')} · Motif : <b>${esc(m.reason||'Aucun motif précisé')}</b></div>${canMute(u)?`<div class="acts"><button class="btn sec" data-s="unmute" data-u="${esc(u)}">Lever le mute</button></div>`:''}</div>`),
        ...bs.map(([u,m])=>`<div class="box2"><h4>⛔ ${esc(m.n||name(u))} <span class="tag r">${m.until?dur(m.until-now()):'définitif'}</span></h4><div class="muted">par ${esc(m.bn||'?')} · Motif : <b>${esc(m.reason||'Aucun motif précisé')}</b></div>${canBan(u)?`<div class="acts"><button class="btn sec" data-s="unban" data-u="${esc(u)}">Lever le ban</button></div>`:''}</div>`)
      ].join(''):'<div class="muted">Aucune sanction active.</div>';
    }else if(stTab==='lg'){
      const sorted=[...logs].sort((a,b)=>b.ts-a.ts).slice(0,30);
      h=sorted.length?sorted.map(l=>`<div class="box2"><h4>${esc(l.bn||'?')} <span class="tag">${esc(l.type||'action')}</span> <span class="tm">${hm(l.ts)}</span></h4><div style="font-size:13px">Cible : <b>${esc(l.tn||'-')}</b> · ${esc(l.detail||'')}</div><div class="muted">Motif : ${esc(l.reason||'Aucun motif précisé')}</div></div>`).join(''):'<div class="muted">Aucune action enregistrée dans le journal.</div>';
    }else{
      h=`<div class="box2"><h4>Équipe</h4>${[...staff].filter(([,s])=>RANK[s.r]).sort((a,b)=>RANK[b[1].r]-RANK[a[1].r]).map(([u,s])=>`<div class="logl">${badge(u)} ${esc(s.n||'?')}</div>`).join('')||'<div class="muted">Vide</div>'}</div>`;
      if(my>=2)h+=`<div class="box2"><h4>Outils</h4><div class="acts"><button class="btn sec" data-s="clear">${confirmClear?'⚠️ Confirmer vider le chat ?':'🧹 Vider le chat'}</button></div></div>`;
    }
    $('#stBody').innerHTML=h;
  }

  $('#stTabs').addEventListener('click',e=>{const b=e.target.closest('button');if(b){stTab=b.dataset.t;confirmClear=false;renderStaff()}});
  $('#staffBtn').onclick=()=>{confirmClear=false;$('#staff').classList.add('on');renderStaff()};
  $('#stX').onclick=()=>{confirmClear=false;$('#staff').classList.remove('on')};
  $('#stBody').addEventListener('click',e=>{
    const b=e.target.closest('[data-s]');if(!b)return;const a=b.dataset.s,d=b.dataset;
    if(a==='mute')mute(d.u,+d.d,d.r||'');
    else if(a==='unmute')unmute(d.u);
    else if(a==='ban')ban(d.u,+d.d,d.r||'');
    else if(a==='unban')unban(d.u);
    else if(a==='role')setRole(d.u,d.r);
    else if(a==='rdel'){if(d.m)delMsg(d.m);db.doc('reports/'+d.i).delete().catch(()=>{})}
    else if(a==='rok')db.doc('reports/'+d.i).delete().catch(()=>{});
    else if(a==='clear'){
      if(!confirmClear){
        confirmClear=true;clearTimeout(clearT);
        clearT=setTimeout(()=>{confirmClear=false;if($('#staff').classList.contains('on'))renderStaff()},4000);
        renderStaff();
      }else{
        confirmClear=false;clearTimeout(clearT);clearChat();renderStaff();
      }
    }
  });

  /* ---- abonnements ---- */
  const toMap=(M,snap)=>{M.clear();for(const d of snap.docs){const v=d.data();if(v&&typeof v==='object')M.set(d.id,v)}};

  function roleChanged(){
    const r=myRole();$('#staffBtn').style.display=r?'':'none';
    staffBadgeUpd();
    if(r&&!repSub){
      repSub=true;
      try{db.collection('reports').onSnapshot(s=>{toMap(reports,s);staffBadgeUpd();if($('#staff').classList.contains('on'))renderStaff()},()=>{})}catch(e){}
    }
    if(r&&!logSub){
      logSub=true;
      try{
        db.collection('staff_logs').onSnapshot(s=>{
          logs.length=0;
          for(const d of s.docs){const v=d.data();if(v&&typeof v==='object')logs.push(v)}
          if($('#staff').classList.contains('on')&&stTab==='lg')renderStaff();
        },()=>{});
      }catch(e){}
    }
  }

  function checkBan(){
    const b=banOf(uid());if(!b)return;
    try{ArchipelAuth.logout()}catch(e){}
    toast('⛔ Tu es banni'+(b.until?' pour '+dur(b.until-now()):' définitivement')+(b.reason?' · '+b.reason:''));
    setTimeout(()=>location.reload(),2500);
  }

  function init(){
    db=Net.db();
    $('#myId').textContent=uid()||'';
    const sub=(p,fn,q)=>{try{(q||db.collection(p)).onSnapshot(fn,()=>{})}catch(e){}};
    sub('staff',s=>{toMap(staff,s);roleChanged();renderChat();if($('#staff').classList.contains('on'))renderStaff()});
    sub('mutes',s=>{toMap(mutes,s);inputState();if($('#staff').classList.contains('on')&&stTab==='sa')renderStaff()});
    sub('bans',s=>{toMap(bans,s);checkBan();if($('#staff').classList.contains('on')&&stTab==='sa')renderStaff()});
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
