import {useEffect,useRef,useState} from "react";
import {friendlyBridgeError,request,type ZhidaoProgressSnapshot} from "./bridge";

export const ZHIDAO_ACTIVE_INTERVAL_MS=75_000;
export const ZHIDAO_IDLE_INTERVAL_MS=6*60_000;
export const ZHIDAO_FOCUS_COOLDOWN_MS=60_000;
export const ZHIDAO_SETTLE_DELAYS_MS=[5_000,20_000] as const;
export const ZHIDAO_NEAR_COMPLETE_DELAY_MS=18_000;
const MAX_NEAR_COMPLETE_RECHECKS=2;

type Options={
  desktop:boolean;
  connected:boolean;
  enabled:boolean;
  courseId:string;
  running?:boolean;
  onSnapshot:(snapshot:ZhidaoProgressSnapshot)=>void;
};

function unrefTimer(timer:ReturnType<typeof setTimeout>){
  if(typeof timer==="object"&&timer!==null&&"unref" in timer&&typeof (timer as {unref?:()=>void}).unref==="function"){
    (timer as {unref:()=>void}).unref();
  }
  return timer;
}

/**
 * One app-level, read-only poller. Navigation changes which panels are mounted,
 * not whether the selected course is monitored. Closing the app stops the timer.
 * Never generate playback events or claim a lesson was completed.
 */
export function useZhidaoAutoVerify({desktop,connected,enabled,courseId,running=false,onSnapshot}:Options){
  const latestSnapshot=useRef(onSnapshot);
  latestSnapshot.current=onSnapshot;
  // Each connection/course lifecycle owns its request. A request stuck during
  // sleep or login rotation must not block the next lifecycle forever.
  const inFlight=useRef<{generation:number}|null>(null);
  const generation=useRef(0);
  const lastAttempt=useRef({courseId:"",at:0});
  const wasRunning=useRef(false);
  const nearCompleteChecks=useRef(0);
  const [lastError,setLastError]=useState("");

  useEffect(()=>{
    const currentGeneration=++generation.current;
    if(!desktop||!connected||!enabled||!courseId){
      lastAttempt.current={courseId:"",at:0};
      wasRunning.current=false;
      nearCompleteChecks.current=0;
      setLastError("");
      return;
    }
    let active=true;
    const timers=new Set<ReturnType<typeof setTimeout>>();
    const scheduleTimeout=(fn:()=>void,delayMs:number)=>{
      const handle=unrefTimer(setTimeout(()=>{
        timers.delete(handle);
        fn();
      },delayMs));
      timers.add(handle);
    };

    const check=(force=false)=>{
      if(!active||inFlight.current?.generation===currentGeneration)return;
      if(!force&&!running&&typeof document!=="undefined"&&document.hidden)return;
      const now=Date.now();
      const cooldown=running?45_000:ZHIDAO_FOCUS_COOLDOWN_MS;
      if(!force&&lastAttempt.current.courseId===courseId&&now-lastAttempt.current.at<cooldown)return;
      lastAttempt.current={courseId,at:now};
      inFlight.current={generation:currentGeneration};
      void request<ZhidaoProgressSnapshot>({
        operation:"zhidao.progress.verify",course_key:courseId
      }).then(snapshot=>{
        if(!active)return;
        latestSnapshot.current(snapshot);
        setLastError(snapshot.incomplete?"本次服务器核验存在未完成项；仅显示已确认记录。":"");
        const matched=snapshot.courses?.find(item=>item.course_id===courseId);
        const pct=matched?.progress_percent??null;
        if(pct!==null&&pct>=100){
          nearCompleteChecks.current=0;
        }else if(!running&&pct!==null&&pct>=95&&pct<100&&nearCompleteChecks.current<MAX_NEAR_COMPLETE_RECHECKS){
          nearCompleteChecks.current+=1;
          scheduleTimeout(()=>check(true),ZHIDAO_NEAR_COMPLETE_DELAY_MS);
        }
      }).catch(error=>{
        if(active)setLastError(friendlyBridgeError(error));
      }).finally(()=>{
        if(inFlight.current?.generation===currentGeneration)inFlight.current=null;
      });
    };

    const justSettled=wasRunning.current&&!running;
    wasRunning.current=running;
    if(running)nearCompleteChecks.current=0;

    if(justSettled){
      // Bounded post-run settlement checks to cover server persistence lag.
      for(const delayMs of ZHIDAO_SETTLE_DELAYS_MS){
        scheduleTimeout(()=>check(true),delayMs);
      }
    }else{
      check();
    }

    const intervalMs=running?ZHIDAO_ACTIVE_INTERVAL_MS:ZHIDAO_IDLE_INTERVAL_MS;
    const timer=window.setInterval(()=>check(false),intervalMs);
    const onFocus=()=>check(false);
    const onVisibility=()=>{
      if(typeof document!=="undefined"&&!document.hidden)check(false);
    };
    window.addEventListener("focus",onFocus);
    if(typeof document!=="undefined"&&typeof document.addEventListener==="function"){
      document.addEventListener("visibilitychange",onVisibility);
    }
    return ()=>{
      active=false;
      window.clearInterval(timer);
      for(const handle of timers)clearTimeout(handle);
      timers.clear();
      window.removeEventListener("focus",onFocus);
      if(typeof document!=="undefined"&&typeof document.removeEventListener==="function"){
        document.removeEventListener("visibilitychange",onVisibility);
      }
    };
  },[desktop,connected,enabled,courseId,running]);

  return lastError;
}
