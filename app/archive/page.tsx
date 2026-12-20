'use client';
import { useState } from 'react';
import useSWR from 'swr';
import { Database,Download,RefreshCw } from 'lucide-react';
import { Input,Select } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { berlinDateTime, minutePoll } from '@/lib/trading-hours';
type Data={error?:string;configured?:boolean;config:{enabled:boolean;intervalMinutes:number;opensAt:string;closesAt:string;isins:string[]};totalPoints:number;totalFetches:number;points:number;requests:number;failed:number;sdkCalls:number;httpCalls:number;responseBytes:number;insertedPoints:number;returnedPoints:number;storageBytes:number;averageMs:number;persistenceErrorAt:string|null;measurementNote:string;retentionNote:string;quality:{quality:string;_count:{_all:number}}[];streams:{source:string;instrument:string;kind:string;contract:string|null;_count:{_all:number};_min:{sourceAt:string|null;receivedAt:string};_max:{sourceAt:string|null;receivedAt:string}}[];daily:{day:string;calls:number;failed:number;bytes:number}[];lastRuns:{id:string;startedAt:string;finishedAt:string|null;status:string;attempts:number}[];productChanges:{id:string;isin:string;receivedAt:string;metadata:{status:string;observedSymbol?:string|null;futureExpiry?:string|null;barrier?:number|null;strikePrice?:number|null}}[]};
const box='rounded-2xl border border-[#1E1E28] bg-[#141418] p-5';
const day=(d:Date)=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
const time=(s:string|null)=>s?new Date(s).toLocaleString('de-DE',{timeZone:'Europe/Berlin'}):'Quellzeit fehlt';
const num=(n:number)=>n.toLocaleString('de-DE');
const bytes=(n:number)=>n>=1048576?`${(n/1048576).toFixed(1)} MiB`:`${(n/1024).toFixed(1)} KiB`;
const kindName:Record<string,string>={index_quote:'Indexkurs',index_proxy_quote:'VIX3M-Index (Proxy)',market_quote:'Marktkurs',daily_bar:'Tageskerze',intraday_bar:'Intraday-Kerze',certificate_quote:'Zertifikat Geld/Brief',certificate_bid_point:'Zertifikat Geldkurs-Punkt',future_quote:'VX-Einzelkontrakt',unverified_underlying_point:'Basiswertreihe · Kontrakt unklar',strategy_certificate_quote:'Zertifikat · Original-Geld/Brief',strategy_vx_quote:'Geprüfter VX-Einzelkontrakt',strategy_product_status:'Produktstatus / Stammdaten'};
const qualityName:Record<string,string>={fresh:'Frisch beim Erstempfang',stale:'Veraltet beim Erstempfang',missing_timestamp:'Quellzeit fehlt',future_timestamp:'Quellzeit liegt in Zukunft',historical:'Historischer Datenpunkt',unverified_contract:'Kontrakt nicht eindeutig',status_observed:'Produktstatus beobachtet',delayed:'Verzögerter VIX-Kurs'};
const statusName: Record<string, string> = {
 active: 'Aktiv und VX-Zuordnung bestätigt', active_unmapped: 'Aktiv · VX-Zuordnung ungeprüft', inactive: 'Inaktiv', mapping_mismatch: 'VX-Zuordnung abweichend',
 product_ineligible: 'Produkteigenschaften abweichend', unavailable: 'Produktstatus nicht abrufbar',
};
export default function ArchivePage(){
 const [from,setFrom]=useState(() => day(new Date(Date.now()-30*86400000))),[to,setTo]=useState(() => day(new Date()));
 const [source,setSource]=useState(''),[instrument,setInstrument]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const next=new Date(`${to}T00:00:00Z`);next.setUTCDate(next.getUTCDate()+1);
 const params=new URLSearchParams({from:berlinDateTime(from,'00:00').toISOString(),to:new Date(berlinDateTime(next.toISOString().slice(0,10),'00:00').getTime()-1).toISOString(),source,instrument});
 const {data,error,mutate}=useSWR<Data>(`/api/archive?${params}`,url=>fetch(url,{cache:'no-store'}).then(r=>r.json()),{refreshInterval:minutePoll});
 async function action(path:string,body?:unknown){setBusy(true);setMessage('');try{const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const d=await r.json();if(!r.ok)throw new Error(d.error??'Anfrage fehlgeschlagen');await mutate();setMessage(d.reason==='outside_collection_window'?'Außerhalb des Sammelfensters':d.reason==='slot_already_completed'?'Dieses Fünf-Minuten-Intervall wurde bereits gesammelt':d.reason==='collection_paused'?'Datensammlung ist pausiert':'Prüfung abgeschlossen');}catch(e){setMessage(e instanceof Error?e.message:'Fehler');}finally{setBusy(false);}}
 if(error)return <p className="p-6 text-red-400">Archiv nicht erreichbar.</p>;
 if(!data)return <p className="p-6 text-[#8B8FA8]">Archiv wird geladen …</p>;
 if(data.error)return <p role="alert" className="p-6 text-red-400">{data.error}</p>;
 return <div className="mx-auto w-full min-w-0 max-w-6xl space-y-6 p-4 lg:p-8">
  <header className="flex flex-wrap items-start justify-between gap-4"><div><p className="mb-2 text-xs uppercase tracking-[.2em] text-[#B8E15A]">Deine Datenhistorie</p><h1 className="flex items-center gap-3 text-3xl font-bold text-white"><Database/>Datenarchiv</h1></div><Button loading={busy} onClick={()=>action('/api/archive/collect')}><RefreshCw size={16}/>Jetzt sammeln</Button></header>
  {message&&<p role="status" className="rounded-xl border border-[#B8E15A]/20 p-4 text-sm text-[#B8E15A]">{message}</p>}
  <section className={box}>
   <h2 className="font-semibold text-white">Was gesammelt wird</h2>
   <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-[#A6ABC0]">
    <li>Yahoo-VIX mit Quell- und Empfangszeit.</li>
    <li>Vontobel-Geld- und Briefkurse, Produktstatus und, bei bestätigter Zuordnung, der VX-Kontrakt{data.config.isins.length ? ` (${data.config.isins.join(', ')}).` : ' für geprüfte Strategieprodukte.'}</li>
    <li>Technische Abrufzahlen und Fehler je Quelle.</li>
   </ul>
   <p className="mt-4 text-sm text-[#A6ABC0]">{data.config.enabled?'Sammlung aktiv':'Sammlung pausiert'} · alle {data.config.intervalMinutes} Minuten · Mo–Fr {data.config.opensAt}–{data.config.closesAt} Uhr (Berlin)</p>
   <p className="mt-2 text-xs text-[#8B8FA8]">Letzter Sammellauf {data.lastRuns[0]?`${time(data.lastRuns[0].startedAt)} · ${data.lastRuns[0].status}`:'noch keiner'}</p>
   {data.persistenceErrorAt&&<p className="mt-2 text-sm text-red-400">Archiv-Schreibfehler in diesem Serverprozess {time(data.persistenceErrorAt)}</p>}
  </section>
  <section className="grid gap-3 sm:grid-cols-3">{[['Datenpunkte insgesamt',num(data.totalPoints),'Seit Einrichtung'],['Quellenabrufe insgesamt',num(data.totalFetches),'Keine historischen Abrufzahlen geschätzt'],['Archivspeicher',bytes(data.storageBytes),'Tabellen und Indizes']].map(([label,value,sub])=><div className={box} key={label}><p className="text-xs text-[#8B8FA8]">{label}</p><p className="my-2 text-2xl font-semibold text-white">{value}</p><p className="text-xs text-[#8B8FA8]">{sub}</p></div>)}</section>
  <section className={box}><h2 className="font-semibold text-white">Zeitraum und Export</h2><div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><Input label="Von (Berliner Datum)" type="date" value={from} onChange={e=>{if(e.target.value){setFrom(e.target.value);if(e.target.value>to)setTo(e.target.value)}}}/><Input label="Bis einschließlich" type="date" value={to} onChange={e=>{if(e.target.value){setTo(e.target.value);if(e.target.value<from)setFrom(e.target.value)}}}/><Select label="Quelle" value={source} onChange={e=>setSource(e.target.value)} options={[{value:'',label:'Alle Quellen'},{value:'massive',label:'Massive (VIX)'},{value:'yahoo',label:'Yahoo Finance'},{value:'vontobel',label:'Vontobel'}]}/><Input label="Instrument (exakte Kennung)" value={instrument} onChange={e=>setInstrument(e.target.value)} placeholder="z. B. MASSIVE:I:VIX"/></div><div className="mt-5 flex flex-wrap gap-3"><a className="inline-flex items-center gap-2 rounded-xl bg-[#B8E15A] px-4 py-2 text-sm font-semibold text-black" href={`/api/archive/export?${params}&type=quotes`}><Download size={16}/>Kursdaten als CSV</a><a className="inline-flex items-center gap-2 rounded-xl border border-[#2E2E3A] px-4 py-2 text-sm text-white" href={`/api/archive/export?${params}&type=requests`}><Download size={16}/>Einzelabrufe als CSV</a><a className="inline-flex items-center gap-2 rounded-xl border border-[#2E2E3A] px-4 py-2 text-sm text-white" href={`/api/archive/export?${params}&type=days`}><Download size={16}/>Tagesstatistik als CSV</a></div></section>
  <section className="grid gap-3 sm:grid-cols-4">{[['Abrufe im Zeitraum',num(data.requests)],['Fehlgeschlagene Abrufe',num(data.failed)],['Neue Datenpunkte',num(data.insertedPoints)],['Erfasste Antwortdaten',bytes(data.responseBytes)]].map(([label,value])=><div className={box} key={label}><p className="text-xs text-[#8B8FA8]">{label}</p><p className="mt-2 text-xl text-white">{value}</p></div>)}</section>

  <section className={box}><h2 className="font-semibold text-white">Gespeicherte Reihen</h2><p className="mt-2 text-sm text-[#8B8FA8]">Vorhandene VIX3M-, S&P-500- und EUR/USD-Reihen bleiben als Historie erhalten.</p><div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs text-[#8B8FA8]"><tr><th className="pb-3 pr-4">Instrument / Art</th><th className="pb-3 pr-4">Punkte</th><th className="pb-3 pr-4">Erste Kurs- / Statuszeit</th><th className="pb-3">Letzte Kurs- / Statuszeit</th></tr></thead><tbody className="divide-y divide-[#1E1E28]">{data.streams.map((s,i)=><tr key={i}><td className="py-3 pr-4"><span className="text-white">{s.instrument}</span><p className="mt-1 text-xs text-[#8B8FA8]">{s.source} · {kindName[s.kind]??s.kind}</p></td><td className="pr-4 text-white">{num(s._count._all)}</td><td className="pr-4 text-[#8B8FA8]">{time(s._min.sourceAt ?? (s.kind==='strategy_product_status' ? s._min.receivedAt : null))}</td><td className="text-[#8B8FA8]">{time(s._max.sourceAt ?? (s.kind==='strategy_product_status' ? s._max.receivedAt : null))}</td></tr>)}</tbody></table>{!data.streams.length&&<p className="py-4 text-sm text-[#8B8FA8]">Noch keine Daten im gewählten Zeitraum.</p>}</div></section>
  {data.productChanges.length > 0 && <section className={box}>
   <h2 className="font-semibold text-white">Produktänderungen im Zeitraum</h2>
   <ul className="mt-3 divide-y divide-[#1E1E28] text-sm">
    {data.productChanges.map(change => <li key={change.id} className="space-y-1 py-3">
      <p className="text-white">{change.isin} · {statusName[change.metadata.status] ?? change.metadata.status}</p>
      <p className="text-[#8B8FA8]">{time(change.receivedAt)}
        {change.metadata.observedSymbol && ` · ${change.metadata.observedSymbol}`}
        {change.metadata.futureExpiry && ` · VX-Verfall ${change.metadata.futureExpiry}`}
        {change.metadata.barrier != null && ` · Barriere ${num(change.metadata.barrier)}`}
        {change.metadata.strikePrice != null && ` · Basispreis ${num(change.metadata.strikePrice)}`}
      </p>
    </li>)}
   </ul>
  </section>}
  <section className="grid gap-4 lg:grid-cols-2"><div className={box}><h2 className="font-semibold text-white">Abrufmengen pro Tag</h2><div className="mt-3 max-h-72 overflow-auto"><table className="w-full text-left text-sm"><thead className="text-xs text-[#8B8FA8]"><tr><th className="py-2">Tag (Berlin)</th><th>Abrufe</th><th>Fehler</th><th>Antwortdaten</th></tr></thead><tbody>{data.daily.map(d=><tr key={d.day} className="border-t border-[#1E1E28]"><td className="py-2 text-white">{d.day}</td><td className="text-[#8B8FA8]">{num(d.calls)}</td><td className="text-[#8B8FA8]">{num(d.failed)}</td><td className="text-[#8B8FA8]">{bytes(d.bytes)}</td></tr>)}</tbody></table></div><p className="mt-2 text-xs text-[#8B8FA8]">Die Tabelle zeigt bis zu 366 Tage. Die Tagesstatistik als CSV umfasst den gewählten Zeitraum.</p></div><div className={box}><h2 className="font-semibold text-white">Qualität beim ersten Empfang</h2><div className="mt-4 space-y-3">{data.quality.map(q=><div key={q.quality} className="flex justify-between gap-3 text-sm"><span className="text-[#8B8FA8]">{qualityName[q.quality]??q.quality}</span><span className="text-white">{num(q._count._all)}</span></div>)}</div></div></section>
  <details className={box}><summary className="cursor-pointer font-semibold text-white">Hinweise zum Datenarchiv</summary>
   <p className="mt-4 text-sm text-[#8B8FA8]">Filter verwenden den Empfangszeitpunkt; Exporte enthalten zusätzlich Quellzeiten und Qualitätskennzeichen.</p>
   <p className="mt-3 text-sm text-[#8B8FA8]">{data.measurementNote}</p>
   <p className="mt-3 text-sm text-[#8B8FA8]">{num(data.httpCalls)} direkte HTTP-Aufrufe · {num(data.sdkCalls)} SDK-Aufrufe · Ø {Math.round(data.averageMs)} ms · {num(data.returnedPoints)} zurückgelieferte Datenpunkte, davon {num(data.insertedPoints)} neu</p>
   <p className="mt-3 text-sm text-[#8B8FA8]">Veraltete Kurse bleiben gekennzeichnet und werden nicht für Handelssignale freigegeben. Historische Basiswerte ohne eindeutigen Kontrakt bleiben separat.</p>
   <p className="mt-3 text-sm text-[#8B8FA8]">{data.retentionNote}</p>
   <p className="mt-3 text-sm text-[#8B8FA8]">Ein unabhängiges externes Backup ist nicht automatisch eingerichtet. CSV-Exporte ermöglichen eigene Sicherungen.</p>
  </details>
 </div>;
}
