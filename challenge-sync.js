// One answer path for the automatic dialog, inbox and detail view.
(() => {
    'use strict';
    const C = Challenges;
    const db = firebase.firestore();
    const ref = id => db.collection('challenges').doc(id);
    const uid = () => firebase.auth().currentUser?.uid;
    const ms = v => v?.toMillis?.() ?? (v?.seconds != null
        ? v.seconds * 1000 + (v.nanoseconds || 0)/1e6
        : v ? new Date(v).getTime() : NaN);
    const member = (c,id) => c?.participants?.find(p=>p.id===id);
    const waiting = (c,id) => !!id && c?.status==='pending' &&
        member(c,id)?.accepted===null && !C._checkPendingTimeout(c);
    const show = C._showIncomingModal.bind(C);
    let checking, sending;
    function drop(id) {
        C._incomingQueue = C._incomingQueue.filter(x=>x.id!==id);
        if (checking?.id===id) checking=null;
        if (C._currentIncoming?.id!==id) return;
        C._currentIncoming=null;
        if (C._incomingModalOpen) closeModal('incomingChallengeModal');
        C._incomingModalOpen=false;
    }
    const unsubscribe = C.unsubscribeAll.bind(C);
    C.unsubscribeAll = function() {
        clearTimeout(this._incomingRetryTimer);
        if (this._currentIncoming) drop(this._currentIncoming.id);
        checking=sending=null;
        unsubscribe();
    };
    C._checkIncomingQueue = function() {
        const id=uid(), current=this._currentIncoming;
        const pending=this.list.filter(c=>waiting(c,id));
        if (current && !pending.some(c=>c.id===current.id)) drop(current.id);
        this._incomingQueue=pending.filter(c=>c.id!==this._currentIncoming?.id);
        this._tryShowNextIncoming();
    };
    C._tryShowNextIncoming = function() {
        clearTimeout(this._incomingRetryTimer);
        if (checking || sending || this._incomingModalOpen) return;
        const c=this._currentIncoming || this._incomingQueue[0];
        if (!c) return;
        if (!this._canShowChallengeModal()) {
            this._incomingRetryTimer=setTimeout(()=>this._tryShowNextIncoming(),1000);
            return;
        }
        return this._showIncomingModal(c);
    };
    C._showIncomingModal = async function(c) {
        if (sending || this._incomingModalOpen) return;
        clearTimeout(this._incomingRetryTimer);
        this._incomingQueue=this._incomingQueue.filter(x=>x.id!==c.id);
        this._currentIncoming=c;
        const job=checking={id:c.id,user:uid()};
        try {
            const snap=await ref(c.id).get({source:'server'});
            if (checking!==job || uid()!==job.user) return;
            const data=snap.data();
            if (!waiting(data,job.user)) {
                drop(c.id);
                return this._tryShowNextIncoming();
            }
            this._currentIncoming={...data,id:c.id};
            if (!this._canShowChallengeModal()) return;
            show(this._currentIncoming);
        } catch (error) {
            if (checking!==job) return;
            console.warn('Challenge invitation',error.code);
            drop(c.id);
            showToast('Не удалось проверить приглашение. Откройте уведомления при подключении к сети.');
        } finally {
            if (checking===job) checking=null;
            if (!this._incomingModalOpen && !checking) this._tryShowNextIncoming();
        }
    };

    // Firestore retries with the latest participant list on concurrent answers.
    async function respond(id,user,answer) {
        const doc=ref(id);
        return db.runTransaction(async tx=>{
            const c=(await tx.get(doc)).data();
            if (uid()!==user || !user || c?.status!=='pending') return false;
            const expired=C._checkPendingTimeout(c);
            if (!expired && (answer==null || !waiting(c,user))) return false;
            const participants=expired || c.participants.map(p=>p.id===user?{...p,accepted:answer}:p);
            const next=C._computePendingTransition({...c,participants});
            if (next?.status==='active') {
                for (const p of participants) p.progress=0;
            }
            tx.update(doc,{participants,...next});
            return !expired;
        });
    }
    async function send(answer) {
        const c=C._currentIncoming;
        if (!c || sending || !C._incomingModalOpen) return;
        const job=sending={user:uid()};
        const buttons=document.querySelectorAll('#incomingChallengeModal button');
        buttons.forEach(b=>b.disabled=true);
        try {
            const ok=await respond(c.id,job.user,answer);
            if (sending!==job || job.user!==uid()) return;
            drop(c.id);
            showToast(ok ? (answer?'✅ Вызов принят!':'Вызов отклонён') : 'Приглашение уже обработано или истекло');
        } catch(error) {
            if (sending===job) showToast('Не удалось отправить ответ. Проверьте подключение.');
        } finally {
            buttons.forEach(b=>b.disabled=false);
            if (sending===job) {sending=null;C._tryShowNextIncoming();}
        }
    }
    C.acceptIncoming=()=>send(true);
    C.declineIncoming=()=>send(false);
    const hidden=C._isChallengeHidden.bind(C);
    C._isChallengeHidden=c=>hidden(c) || member(c,uid())?.accepted===false;
    C._getActiveCount=()=>C.list.filter(c=>['pending','active'].includes(c.status) &&
        member(c,uid())?.accepted!==false).length;

    // A local serverTimestamp is null until committed. Never use epoch as a start.
    const validWindow=c=>ms(c.startedAt)>0 && ms(c.endDate)>ms(c.startedAt);
    const keywords={pushups:'отжимани',pullups:'подтягивани',squats:'приседани'};
    function points(w,type) {
        if (w.isSingle || getWorkoutIcon(w)==='charging') return 0;
        if (type==='workouts') return 1;
        if (type==='minutes') return Math.max(0,Number(w.durationSeconds)||0);
        if (!keywords[type]) return 0;
        return (w.exercises||[]).reduce((sum,e)=>e.completed &&
            String(e.name).toLowerCase().includes(keywords[type])
            ? sum+(parseInt(e.sets,10)||0)*(parseFloat(e.reps)||0) : sum,0);
    }
    async function scores(c,players) {
        const start=ms(c.startedAt), end=Math.min(Date.now(),ms(c.endDate));
        const events=[];
        await Promise.all(players.map(async p=>{
            const base=db.collection('workouts').where('userId','==',p.id);
            let query=base.where('createdAt','>',new Date(Math.floor(start))).orderBy('createdAt','desc');
            let cursor;
            do {
                let snap;
                try {
                    snap=await (cursor?query.startAfter(cursor):query).limit(40).get({source:'server'});
                } catch (e) {
                    if (cursor || e.code!=='failed-precondition' || query===base) throw e;
                    // Older projects may lack the userId + createdAt index.
                    query=base;
                    continue;
                }
                if (snap.metadata?.hasPendingWrites) throw Error('Workout not committed');
                snap.forEach(doc=>{
                    const w=doc.data(), at=ms(w.date);
                    if (at>start && at<=end && !(ms(w.createdAt)<=start))
                        events.push({at,id:p.id,value:points(w,c.type)});
                });
                if (snap.size<40) break;
                cursor=snap.docs.at(-1);
            } while (true);
        }));
        events.sort((a,b)=>a.at-b.at);
        const unit=c.type==='minutes'?60:1;
        const totals=new Map(players.map(p=>[p.id,0]));
        let finish=Infinity;
        for (const e of events) {
            if (e.at>finish) break;
            const total=totals.get(e.id)+e.value;
            totals.set(e.id,total);
            if (total>=c.target*unit) finish=e.at;
        }
        return new Map([...totals].map(([id,n])=>[id,Math.min(c.target,Math.floor(n/unit))]));
    }
    C.calcProgress=async (id,type,startedAt,endDate)=>{
        const c={type,startedAt,endDate,target:Infinity};
        return validWindow(c)?(await scores(c,[{id}])).get(id):0;
    };
    C._refreshActiveChallenge=async c=>{
        const user=uid();
        if (!user || c.status!=='active' || !validWindow(c) || !(c.target>0)) return;
        const players=c.participants.filter(p=>p.accepted===true && !p.surrendered);
        if (players.length<2 || !players.some(p=>p.id===user)) return;
        try {
            const expired=Date.now()>=ms(c.endDate);
            const values=await scores(c,players);
            const best=Math.max(...values.values());
            const reached=best>=c.target;
            if (!expired && !reached && players.every(p=>p.progress===values.get(p.id))) return;
            const doc=ref(c.id);
            await db.runTransaction(async tx=>{
                const fresh=(await tx.get(doc)).data();
                if (user!==uid() || fresh?.status!=='active' || ms(fresh.startedAt)!==ms(c.startedAt) ||
                    fresh.target!==c.target || fresh.type!==c.type || ms(fresh.endDate)!==ms(c.endDate) ||
                    fresh.participants.length!==c.participants.length ||
                    fresh.participants.some(p=>{
                        const old=member(c,p.id);
                        return !old || p.accepted!==old.accepted || p.surrendered!==old.surrendered || p.progress!==old.progress;
                    })) return;
                const change={participants:fresh.participants.map(p=>values.has(p.id)?{...p,progress:values.get(p.id)}:p)};
                if (expired || reached) Object.assign(change,{status:'completed',
                    winners:players.filter(p=>values.get(p.id)===best).map(p=>p.id),
                    completedReason:reached?'target':'time',completedAt:firebase.firestore.FieldValue.serverTimestamp()});
                tx.update(doc,change);
            });
        } catch(error) {console.warn('Challenge score',error.code || error.message);}
    };
    C.refreshStatuses=async function() {
        if (this._statusRefreshing || !uid()) return;
        this._statusRefreshing=true;
        const user=uid();
        try {
            for (const c of this.list) {
                if (uid()!==user) break;
                if (this._checkPendingTimeout(c)) {
                    try {await respond(c.id,user,null);} catch(error) {console.warn('Challenge timeout',error.code);}
                } else if (c.status==='active') await this._refreshActiveChallenge(c);
            }
        } finally {this._statusRefreshing=false;}
    };
})();
