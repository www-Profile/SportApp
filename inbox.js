(() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const panel = $('inbox'), settings = $('notificationsSettingsItem'), list = $('inboxList');
    const confirmation = $('inboxConfirm');
    const auth = firebase.auth(), db = firebase.firestore();
    const notes = db.collection('notifications');
    const month = 30 * 86400000;
    const time = v => v?.toMillis?.() || (v?.seconds * 1000) || new Date(v || 0).getTime() || 0;
    const text = v => typeof v === 'string' ? v.slice(0,1200) : '';
    let connected, account, busy = false;
    function supported() {
        return 'Notification' in window && 'serviceWorker' in navigator;
    }
    function status() {
        $('notificationsSettingsItem').style.display = 'flex';
        $('notificationsStatus').textContent = !supported() ? 'Недоступны на этом устройстве'
            : Notification.permission === 'denied' ? 'Выключены в браузере'
            : Notification.permission !== 'granted' ? 'Выключены'
            : connected && connected === auth.currentUser?.uid ? 'Включены' : 'Разрешены · подключить устройство';
        $('enablePush').hidden = !supported() || Notification.permission==='denied' ||
            (Notification.permission==='granted' && connected===auth.currentUser?.uid);
    }
    $('enablePush').onclick=e=>{e.stopPropagation();window.onEnableNotificationsClick();};
    window.updateNotificationsSettingsItem = status;
    window.onEnableNotificationsClick = async () => {
        if (!supported()) return showToast('На iPhone откройте SportApp с экрана «Домой». В других браузерах проверьте поддержку push.');
        if (Notification.permission === 'denied') return showToast('Разрешите уведомления в настройках сайта в браузере.');
        if (Notification.permission === 'granted' && connected === auth.currentUser?.uid)
            return showToast('Уведомления включены. Отключить их можно в настройках сайта.');
        try {
            if (await FCM.requestPermission()) showToast('Уведомления включены');
        } catch { showToast('Не удалось подключить уведомления'); }
        status();
    };
    window.addEventListener('push-state', e => { connected = e.detail; status(); });
    window.addEventListener('focus', status);
    document.addEventListener('visibilitychange',status);
    status();

    const types = {
        train:['dumbbell','Совместная тренировка'], challenge:['bolt','Вызов'],
        request:['user-plus','Заявка в друзья'], friend:['user-check','Заявка принята'],
        award:['trophy','Новое достижение'], level:['arrow-trend-up','Новый уровень'],
        streak:['fire','Рекорд серии'], badge:['medal','Награда месяца'],
        premium:['crown','SportApp Premium'], version:['bullhorn','Обновление SportApp'],
        support:['headset','Ответ администрации'], info:['bell','SportApp']
    };
    const current = a => account === a && a.uid === auth.currentUser?.uid;
    const live = t => t > Date.now()-month && t <= Date.now()+60000;
    function fail(a,error) {
        if (!current(a)) return;
        console.warn('SportApp inbox',error.code || error.name);
        $('inboxStatus').textContent = 'Часть истории не синхронизирована';
    }
    // Private copies have their own read markers. Never mark an invitation answered here.
    function write(a,row,changes) {
        if (!current(a)) return;
        Object.assign(row,changes);
        notes.doc(row.id).set({from:a.uid,to:a.uid,type:'inbox_v1',...changes},{merge:true})
            .catch(e=>fail(a,e));
    }
    function add(a,key,kind,body,at,ref='') {
        if (!current(a) || !live(at) || key.length>350) return;
        const id = 'inbox_'+a.uid+'_'+encodeURIComponent(key);
        if (a.rows.has(id)) return;
        const row = {id};
        a.rows.set(id,row);
        write(a,row,{kind,body:text(body),at,ref});
    }
    function watch(a,query,handler) {
        a.off.push(query.onSnapshot({includeMetadataChanges:true},s=>{
            if (!current(a)) return;
            handler(s);
            render();
        },e=>fail(a,e)));
    }
    function social(a,doc) {
        const d=doc.data(), at=time(d.createdAt), name=text(d.fromName)||'Пользователь';
        if (!live(at)) return;
        if (d.type==='train_invite') {
            a.invites.set(doc.id,doc);
            add(a,'train'+doc.id,'train',name+' приглашает Вас на тренировку «'+(text(d.workoutTitle)||'Совместная тренировка')+'».',at,doc.id);
        } else if (d.type==='challenge_invite' && d.challengeId) {
            add(a,'challenge'+d.challengeId,'challenge',name+' приглашает Вас принять вызов.',at,d.challengeId);
        } else if (d.type==='friend_accepted') {
            add(a,'friend'+doc.id,'friend',text(d.message)||name+' принял(а) Вашу заявку.',at,doc.id);
        } else if (['admin_reply','support_reply','support_response'].includes(d.type)) {
            add(a,'reply'+doc.id,'support',text(d.message)||text(d.body),at);
        }
    }
    function subscribe(a) {
        const uid=a.uid;
        watch(a,db.collection('friendRequests').where('to','==',uid),s=>{
            for (const change of s.docChanges()) {
                const doc=change.doc,d=doc.data(),at=time(d.createdAt);
                if (change.type==='removed') { a.requests.delete(doc.id); continue; }
                if (!live(at)) continue;
                a.requests.set(doc.id,d);
                const key='request'+doc.id;
                if (a.rows.has('inbox_'+uid+'_'+encodeURIComponent(key))) continue;
                getUserProfile(d.from).catch(()=>null).then(p=>{
                    const name=text(p?.data?.displayName)||'Пользователь';
                    add(a,key,'request',name+' хочет добавить Вас в друзья.',at,doc.id);
                });
            }
        });
        watch(a,db.collection('challenges').where('participantIds','array-contains',uid),s=>{
            a.challenges.clear();
            s.forEach(doc=>{
                const d=doc.data(),host=d.participants?.[0];
                a.challenges.set(doc.id,d);
                if (host && host.id!==uid && d.participants.some(p=>p.id===uid))
                    add(a,'challenge'+doc.id,'challenge',(text(host.name)||'Пользователь')+' приглашает Вас принять вызов.',time(d.createdAt),doc.id);
            });
        });
        watch(a,db.collection('userEvents').where('userId','==',uid),s=>{
            for (const {doc,type} of s.docChanges()) {
                if (type==='removed') continue;
                const d=doc.data(), at=time(d.timestamp), x=d.data||{};
                if (d.type==='achievement_unlocked') add(a,'award'+x.achievementId,'award',text(x.achievementName),at);
                if (d.type==='level_up' && x.level>1) add(a,'level'+x.level,'level','Вы достигли уровня '+x.level+'!',at);
            }
        });
        watch(a,db.collection('supportMessages').where('userId','==',uid),s=>{
            s.forEach(doc=>{
                const d=doc.data(),reply=d.adminReply||d.reply||d.adminResponse||d.response;
                const body=text(reply)||text(reply?.text)||text(reply?.message);
                const at=time(d.repliedAt||d.answeredAt||reply?.createdAt||d.updatedAt||d.createdAt);
                if (body) add(a,'support'+doc.id+'_'+at,'support',body,at);
            });
        });
        watch(a,db.collection('users').doc(uid),s=>{
            if (!s.exists) return;
            const p=s.data(),now=Date.now(),days=Number(p.streakDays)||0;
            if (p.premium===true && a.premium!==true) {
                const activated=time(p.premiumActivatedAt || p.premiumSince);
                if (activated || a.premium===false)
                    add(a,'premium'+(activated||now),'premium','Вам доступен SportApp Premium.',activated||now);
                else if (![...a.rows.values()].some(r=>r.kind==='premium') && !a.knownPremium)
                    add(a,'premium-active','premium','Вам доступен SportApp Premium.',now);
            }
            try {localStorage.setItem('inbox-premium-'+uid,String(p.premium===true));} catch {}
            a.premium=p.premium===true;
            const max=Math.max(a.best,Number(p.bestStreak)||0);
            if (days>max && days>1 && (a.initialized || a.best>0)) add(a,'record'+days,'streak','Вы тренируетесь '+days+' дн. подряд!',now,String(days));
            if (!a.initialized || days>max) {
                a.best=Math.max(days,max);
                try {localStorage.setItem('inbox-best-'+uid,String(a.best));} catch {}
            }
            a.initialized=true;
            for (const [key,m] of Object.entries(p.monthlyBadges||{})) {
                if (!m.golden) continue;
                const at=time(m.awardedAt||m.closedDays?.slice().sort()[typeof MONTHS_GOAL==='number'?MONTHS_GOAL-1:0]||m.closedDays?.at(-1));
                add(a,'badge'+key,'badge','Золотой значок за '+key,at,key);
            }
        });
        const version=window.CHANGELOG?.VERSIONS?.[0];
        if (version) {
            const [day,m,y]=version.date.split(' ');
            const i='января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split(' ').indexOf(m);
            if(i>=0) add(a,'version'+version.version,'version',version.version+' · '+version.title,new Date(+y,i,+day).getTime());
        }
    }
    function start(user) {
        const uid=user?.emailVerified ? user.uid : null;
        if (uid && account?.uid===uid) return;
        account?.off.forEach(f=>f());
        account=null;
        if(confirmation.open) confirmation.close();
        if(panel.open) panel.close();
        $('inboxStatus').textContent='';
        list.replaceChildren();
        render(); status();
        if (!uid) return;
        const a=account={uid,off:[],rows:new Map(),invites:new Map(),requests:new Map(),challenges:new Map(),best:0};
        try {a.knownPremium=localStorage.getItem('inbox-premium-'+uid)==='true';} catch {}
        try {a.best=Number(localStorage.getItem('inbox-best-'+uid))||0;}catch{}
        watch(a,notes.where('to','==',uid),s=>{
            const incoming=[];
            for(const {doc,type} of s.docChanges()) {
                const d=doc.data();
                if(type==='removed'){a.invites.delete(doc.id);a.rows.delete(doc.id);continue;}
                if(d.type!=='inbox_v1'){incoming.push(doc);continue;}
                if(d.from!==uid || !doc.id.startsWith('inbox_'+uid+'_')) continue;
                if(d.kind==='streak') a.best=Math.max(a.best,Number(d.ref)||0);
                if (d.at < Date.now()-month) {
                    a.rows.delete(doc.id);
                    doc.ref.delete().catch(e=>fail(a,e));
                } else if(Object.hasOwn(types,d.kind) && live(d.at)) a.rows.set(doc.id,{...d,id:doc.id});
            }
            incoming.forEach(doc=>social(a,doc));
            if (!a.started && !s.metadata.fromCache) {a.started=true;subscribe(a);}
        });
    }
    function el(parent,tag,cls,value) {
        const node=document.createElement(tag);
        node.className=cls;
        if(value!=null) node.textContent=value;
        parent.append(node);
        return node;
    }
    function button(parent,cls,label,fn) {
        const node=el(parent,'button',cls,label);
        node.onclick=fn;
        return node;
    }
    function close() {
        panel.close();
    }
    function mark(a,row) {
        if(!row.seen) write(a,row,{seen:true});
    }
    function openEntry(a,r) {
        if(busy || !current(a)) return;
        mark(a,r);
        render();
        if(['train','support','info'].includes(r.kind)) return;
        close();
        switch(r.kind) {
            case 'level': return openLevelInfoModal();
            case 'award': return openAchievementsModal();
            case 'badge': return openMonthBadgeModal(r.ref);
            case 'streak': return openStreakModal();
            case 'premium': return handlePremiumClick();
            case 'version': return openVersionChangelog();
            case 'challenge': {
                const c=Challenges.list.find(x=>x.id===r.ref);
                if(c && c.status==='pending' && Challenges._getMe(c)?.accepted===null) {
                    Challenges._incomingQueue=Challenges._incomingQueue.filter(x=>x.id!==c.id);
                    if(Challenges._currentIncoming && Challenges._currentIncoming.id!==c.id)
                        Challenges._incomingQueue.unshift(Challenges._currentIncoming);
                    Challenges._currentIncoming=c;
                    return Challenges._showIncomingModal(c);
                }
                if(c) return Challenges.openDetail(c.id);
            }
            default: window.navigateTo('profile'); TabManager.profile('friends');
        }
    }
    async function answer(a,r,yes) {
        if(busy || !current(a)) return;
        busy=true;
        render();
        try {
            if(r.kind==='request') {
                const doc=await db.collection('friendRequests').doc(r.ref).get();
                const d=doc.data();
                if(!current(a) || d?.to!==a.uid || d.status!=='pending') throw Error();
                const result=await (yes?acceptFriendRequest(r.ref,d.from):rejectFriendRequest(r.ref));
                if(!result?.success) throw Error();
            } else {
                const note=a.invites.get(r.ref);
                if(!note || note.data().read) throw Error();
                const joined=await answerWorkoutInvite(auth.currentUser,note,yes);
                if(!current(a)) return;
                if(joined) {
                    close();
                    currentSessionId=note.data().sessionId;
                    isHost=false;
                    coopStarted=false;
                    finishPageShown=false;
                    sessionData=joined;
                    window.navigateTo('training-waiting');
                    listenSession(currentSessionId);
                } else if(yes) throw Error();
            }
            if(current(a)) write(a,r,{seen:true,answer:yes?'Принято':'Отклонено'});
        } catch {
            if(current(a)) $('inboxStatus').textContent='Не удалось ответить. Проверьте подключение и актуальность приглашения.';
        } finally {busy=false;render();}
    }
    function card(a,r) {
        const item=el(list,'article',r.seen?'':'unseen');
        const [icon,title]=types[r.kind];
        const box=el(item,'div','');
        const main=button(box,'entry','',()=>openEntry(a,r));
        const header=el(main,'span','entry-head');
        el(header,'i','symbol fa-solid fa-'+icon).setAttribute('aria-hidden','true');
        const meta=el(header,'span','entry-meta');
        el(meta,'strong','',title);
        const sent=new Date(r.at);
        el(meta,'time','',sent.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'})).dateTime=sent.toISOString();
        el(main,'span','entry-body',text(r.body));
        const remove=()=>{
            if(busy) return;
            write(a,r,{hidden:true,seen:true,body:''});
            render();
        };
        
        let x,y;
        item.onpointerdown=e=>{x=e.clientX;y=e.clientY;};
        item.onpointerup=e=>{
            if(x-e.clientX>65 && Math.abs(y-e.clientY)<40) remove();
            x=undefined;
        };
        const req=a.requests.get(r.ref),invite=a.invites.get(r.ref)?.data();
        if(r.kind==='challenge') {
            const c=a.challenges.get(r.ref);
            const me=c?.participants?.find(p=>p.id===a.uid);
            if(c && me?.accepted===null && c.status==='pending')
                button(el(box,'div','actions'),'btn btn-primary','Ответить на вызов',()=>openEntry(a,r));
            else if(c) el(box,'small','',me?.accepted===false?'Вызов отклонён':c.status==='completed'?'Вызов завершён':me?.accepted?'Вызов принят':'Приглашение закрыто');
        }
        if(!['request','train'].includes(r.kind)) return;
        const pending=r.kind==='request'?req?.status==='pending':invite && !invite.read && Date.now()-r.at<SESSION_MAX_AGE_MS;
        if(!pending || r.answer) {
            el(box,'small','',r.answer || (req?.status==='accepted'?'Заявка принята':r.kind==='request'?'Заявка закрыта':'Приглашение закрыто'));
            return;
        }
        const actions=el(box,'div','actions');
        for(const yes of [true,false])
            button(actions,yes?'btn btn-primary':'btn btn-secondary',yes?'Принять':'Отклонить',()=>answer(a,r,yes)).disabled=busy;
    }
    function rows() {
        return [...(account?.rows.values()||[])].filter(r=>!r.hidden && live(r.at)).sort((a,b)=>b.at-a.at);
    }
    function render() {
        const all=rows(), count=all.filter(x=>!x.seen).length;
        $('inboxCount').textContent=count ? 'Новых: '+count : 'Новых нет';
        settings.querySelector('.settings-action').setAttribute('aria-label','Уведомления. Непрочитанных '+count);
        if(!panel.open) return;
        $('inboxRead').disabled=!count || busy;
        $('inboxClear').disabled=!all.length || busy;
        const top=list.scrollTop;
        list.replaceChildren();
        const today=new Date(),yesterday=new Date();
        yesterday.setDate(today.getDate()-1);
        let last='';
        for(const r of all) {
            const d=new Date(r.at),day=d.toDateString();
            if(last!==day) {
                last=day;
                el(list,'h3','',day===today.toDateString()?'Сегодня':day===yesterday.toDateString()?'Вчера':d.toLocaleDateString('ru-RU',{day:'numeric',month:'long'}));
            }
            card(account,r);
        }
        if(!list.children.length) el(list,'p','','Уведомлений пока нет');
        list.scrollTop=top;
    }
    $('inboxRead').onclick=()=>{for(const r of rows()) mark(account,r);render();};
    $('inboxClear').onclick=()=>confirmation.showModal();
    $('clearCancel').onclick=()=>confirmation.close();
    $('clearAccept').onclick=()=>{
        confirmation.close();
        if (!account || !current(account)) return;
        for(const r of rows()) write(account,r,{hidden:true,seen:true,body:''});
        render();
    };
    settings.onclick=()=>{
        status();
        panel.showModal();
        render();
        list.scrollTop=0;
    };
    const canShow=Challenges._canShowChallengeModal;
    Challenges._canShowChallengeModal=function(...args){return !panel.open && canShow.apply(this,args);};
    $('inboxClose').onclick=close;
    panel.onclose=()=>{if(!document.querySelector('.modal-overlay-visible')) settings.querySelector('.settings-action').focus({preventScroll:true});};
    auth.onIdTokenChanged(start);
    window.addEventListener('foreground-push',({detail:p})=>{
        if(!account || !current(account)) return;
        const kind=p.data?.type;
        if(['train_invite','challenge_invite','friend_accepted','friend_request'].includes(kind)) return;
        const body=text(p.notification?.body)||text(p.data?.body)||text(p.notification?.title);
        if(body) add(account,'push'+(p.messageId||Date.now()),/support|admin/.test(kind)?'support':'info',body,Date.now());
    });
    setInterval(()=>{if(!panel.open) render();},60000);
})();
