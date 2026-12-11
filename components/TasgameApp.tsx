"use client";
/* eslint-disable @typescript-eslint/no-explicit-any, react/no-unescaped-entities */

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ArrowRight, Check, Copy, Crown, Droplets, Loader2, Medal, Play, Sparkles, Trophy, Users, Waves } from "lucide-react";

type Room = {
  id: string; code: string; created_by: string; status: "waiting" | "playing" | "finished" | "cancelled";
  current_turn_user_id: string | null; winner_user_id: string | null; water_level: number;
  turn_number: number; pour_started_at: string | null; pour_started_by: string | null;
};
type Player = { room_id: string; user_id: string; display_name: string; seat: number; eliminated: boolean; joined_at: string };

export default function TasgameApp({ initialRoomCode = "" }: { initialRoomCode?: string }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient() as any, []);
  const [name, setName] = useState("");
  const [code, setCode] = useState(initialRoomCode);
  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [userId, setUserId] = useState("");
  const [joined, setJoined] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [realtimeStatus, setRealtimeStatus] = useState<"connecting" | "live" | "reconnecting">("connecting");
  const [clock, setClock] = useState(Date.now());
  const refreshInFlight = useRef(false);
  const [localPourStart, setLocalPourStart] = useState<number | null>(null);
  const [isPressing, setIsPressing] = useState(false);
  const beginPromise = useRef<Promise<any> | null>(null);
  const pressStarted = useRef(false);
  const roomLink = typeof window !== "undefined" && room ? window.location.origin + "/room/" + room.code : "";
  const me = players.find((p) => p.user_id === userId);
  const host = Boolean(room && room.created_by === userId);
  const activePlayers = players.filter((p) => !p.eliminated);
  const currentPlayer = players.find((p) => p.user_id === room?.current_turn_user_id);
  const myTurn = Boolean(room && room.status === "playing" && room.current_turn_user_id === userId && !me?.eliminated);
  const startedAt = room?.pour_started_at ? new Date(room.pour_started_at).getTime() : localPourStart;
  const pouring = Boolean(room?.status === "playing" && startedAt);
  const elapsed = pouring && startedAt ? Math.max(0, clock - startedAt) : 0;
  const charge = Math.min(100, (elapsed / 4000) * 100);
  const waterLevel = Math.min(112, Number(room?.water_level || 0) + (pouring ? (elapsed / 1000) * 25 : 0));
  const waterFill = Math.min(100, waterLevel);

  useEffect(() => {
    const saved = window.localStorage.getItem("tasgame-name");
    if (saved) setName(saved);
    if (initialRoomCode) setCode(initialRoomCode.toUpperCase());
  }, [initialRoomCode]);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 45);
    return () => window.clearInterval(timer);
  }, []);

  const ensureGuest = useCallback(async () => {
    if (!supabase) throw new Error("Tasgame is not connected to its game database yet.");
    const { data: current } = await supabase.auth.getSession();
    let session = current.session;
    if (!session) {
      const { data, error: authError } = await supabase.auth.signInAnonymously();
      if (authError) throw new Error("Guest play is not enabled yet in Supabase. Enable Anonymous Sign-Ins, then try again.");
      session = data.session;
    }
    if (!session?.user?.id) throw new Error("Could not start your guest session. Please try again.");
    setUserId(session.user.id);
    return session.user.id as string;
  }, [supabase]);

  const loadRoom = useCallback(async (roomId: string) => {
    const [roomResult, playerResult] = await Promise.all([
      supabase.from("bamenya_rooms").select("*").eq("id", roomId).single(),
      supabase.from("bamenya_players").select("room_id,user_id,display_name,seat,eliminated,joined_at").eq("room_id", roomId).order("seat")
    ]);
    if (roomResult.error) throw roomResult.error;
    if (playerResult.error) throw playerResult.error;
    setRoom(roomResult.data as Room);
    setPlayers((playerResult.data || []) as Player[]);
  }, [supabase]);

  async function createRoom(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const cleanName = name.trim();
      if (!cleanName) throw new Error("Add your name first.");
      window.localStorage.setItem("tasgame-name", cleanName);
      await ensureGuest();
      const { data, error: rpcError } = await supabase.rpc("tasgame_create_room", { p_display_name: cleanName });
      if (rpcError) throw rpcError;
      router.push("/room/" + data.code);
    } catch (e: any) { setError(e.message || "Could not create a room."); }
    finally { setBusy(false); }
  }

  async function joinRoom(event?: FormEvent) {
    event?.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const cleanName = name.trim();
      const cleanCode = code.trim().toUpperCase();
      if (!cleanName) throw new Error("Choose a name to join.");
      if (!/^[A-Z0-9]{6}$/.test(cleanCode)) throw new Error("Enter the 6-character room code.");
      window.localStorage.setItem("tasgame-name", cleanName);
      await ensureGuest();
      const { data, error: rpcError } = await supabase.rpc("tasgame_join_room", { p_code: cleanCode, p_display_name: cleanName });
      if (rpcError) throw rpcError;
      await loadRoom(data.room_id);
      setJoined(true);
      if (!initialRoomCode) window.history.pushState(null, "", "/room/" + cleanCode);
      setNotice("You're in! Get ready for your turn.");
    } catch (e: any) { setError(e.message || "Could not join this room."); }
    finally { setBusy(false); }
  }

  const refreshRoom = useCallback(async (roomId: string) => {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    try { await loadRoom(roomId); }
    catch (refreshError) { console.error("Tasgame live refresh failed:", refreshError); }
    finally { refreshInFlight.current = false; }
  }, [loadRoom]);

  useEffect(() => {
    if (!joined || !room?.id) return;
    let active = true;
    const roomId = room.id;
    setRealtimeStatus("connecting");
    const channel = supabase.channel("tasgame-live-" + roomId, {
      config: { broadcast: { self: false }, presence: { key: userId || "guest" } }
    })
      .on("postgres_changes", { event: "*", schema: "public", table: "bamenya_rooms", filter: "id=eq." + roomId }, () => {
        if (active) void refreshRoom(roomId);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "bamenya_players", filter: "room_id=eq." + roomId }, () => {
        if (active) void refreshRoom(roomId);
      })
      .subscribe((status: string, err?: Error) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          setRealtimeStatus("live");
          void refreshRoom(roomId);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setRealtimeStatus("reconnecting");
          if (err) console.warn("Tasgame Realtime:", status, err.message);
        } else {
          setRealtimeStatus("connecting");
        }
      });

    // Realtime is the primary transport. This lightweight watchdog keeps every
    // screen in sync if a websocket is temporarily unavailable or an event is missed.
    const watchdog = window.setInterval(() => {
      if (!active) return;
      void refreshRoom(roomId);
    }, 5000);

    const onOnline = () => {
      if (active) {
        setRealtimeStatus("connecting");
        void refreshRoom(roomId);
        channel.subscribe();
      }
    };
    window.addEventListener("online", onOnline);
    return () => {
      active = false;
      window.clearInterval(watchdog);
      window.removeEventListener("online", onOnline);
      setRealtimeStatus("connecting");
      supabase.removeChannel(channel);
    };
  }, [supabase, joined, room?.id, userId, refreshRoom]);

  async function startGame() {
    if (!room) return;
    setBusy(true); setError("");
    const { error: rpcError } = await supabase.rpc("tasgame_start_game", { p_room_id: room.id });
    if (rpcError) setError(rpcError.message);
    else await loadRoom(room.id);
    setBusy(false);
  }

  async function rematch() {
    if (!room || !host || busy) return;
    setBusy(true); setError("");
    const { error: rpcError } = await supabase.rpc("tasgame_rematch", { p_room_id: room.id });
    if (rpcError) setError(rpcError.message || "Could not start the rematch.");
    else {
      setLocalPourStart(null);
      setIsPressing(false);
      pressStarted.current = false;
      await loadRoom(room.id);
    }
    setBusy(false);
  }

  function startPour() {
    if (!room || !myTurn || pressStarted.current || room.pour_started_at || busy) return;
    pressStarted.current = true;
    setIsPressing(true);
    setLocalPourStart(Date.now());
    beginPromise.current = supabase.rpc("tasgame_begin_pour", { p_room_id: room.id });
    beginPromise.current?.then(async ({ error: rpcError }: any) => {
      if (rpcError) {
        pressStarted.current = false; setIsPressing(false); setLocalPourStart(null);
        setError(rpcError.message || "Could not start pouring.");
      } else {
        await loadRoom(room.id).catch(() => {});
      }
    });
  }

  async function stopPour() {
    if (!pressStarted.current || !room) return;
    pressStarted.current = false;
    setIsPressing(false);
    const startRequest = beginPromise.current;
    beginPromise.current = null;
    try {
      const { error: beginError } = await (startRequest || Promise.resolve({ error: null }));
      if (beginError) throw beginError;
      const { data, error: finishError } = await supabase.rpc("tasgame_finish_pour", { p_room_id: room.id });
      if (finishError) throw finishError;
      setLocalPourStart(null);
      await loadRoom(room.id);
      if (data?.eliminated) setNotice("Oh no! That pour overflowed the glass. You're out!");
      else setNotice("Nice pour! The next player is up.");
    } catch (e: any) {
      setLocalPourStart(null);
      setError(e.message || "Your pour could not be saved.");
      await loadRoom(room.id).catch(() => {});
    }
  }

  useEffect(() => {
    if (!joined || !myTurn || room?.status !== "playing") return;
    const down = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "BUTTON"].includes(target.tagName)) return;
      event.preventDefault();
      startPour();
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === "Space") { event.preventDefault(); void stopPour(); }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [joined, myTurn, room?.status, room?.id]);

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(roomLink);
      setCopied(true); setNotice("Invite link copied. Send it to your friends!");
      window.setTimeout(() => setCopied(false), 1800);
    } catch { setNotice("Room code: " + room?.code); }
  }

  if (!supabase) return <main className="tas-page"><div className="tas-loading">Connect the Supabase URL and publishable key to start Tasgame.</div></main>;

  if (initialRoomCode && !joined) {
    return <main className="tas-page"><header className="tas-nav"><Link className="tas-brand" href="/">tas<span>game</span><i>●</i></Link><span className="nav-tag">PLAY TOGETHER</span></header>
      <section className="join-panel"><div className="mini-illustration">💦</div><div className="eyebrow">YOU HAVE A GAME INVITE</div><h1>Jump into the <em>splash!</em></h1><p>Enter your name and join room <b>{initialRoomCode.toUpperCase()}</b>. No account needed.</p>
        <form onSubmit={joinRoom} className="tas-form"><label>Your player name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} placeholder="e.g. Amani" required autoComplete="nickname" /></label><button className="green-button" disabled={busy}>{busy ? <Loader2 className="spin" size={18}/> : <ArrowRight size={18}/>} Join game</button></form>
        {error && <p className="tas-error">{error}</p>}<div className="no-account"><Sparkles size={15}/> No email. No password. Just play.</div>
      </section></main>;
  }

  if (!initialRoomCode && !joined) {
    return <main className="tas-page"><header className="tas-nav"><Link className="tas-brand" href="/">tas<span>game</span><i>●</i></Link><span className="nav-tag"><span className="live-pip"/> REAL-TIME MULTIPLAYER</span></header>
      <section className="home-hero"><div className="hero-copy"><div className="eyebrow"><Sparkles size={14}/> THE LAST DROP WINS</div><h1>Hold your nerve.<br/><em>Don't spill!</em></h1><p>Take turns filling one glass. Pour too much and you're out. The last player standing wins.</p>
        <div className="home-features"><span><Users size={16}/> Up to 12 players</span><span><Waves size={16}/> Live turns</span><span><Droplets size={16}/> One shared glass</span></div></div>
        <div className="home-art" aria-hidden="true"><div className="art-spark spark-a">✦</div><div className="art-spark spark-b">✧</div><div className="art-tap"><span/><b/></div><div className="art-glass"><div className="art-water"/></div><div className="art-shadow"/></div></section>
      <section className="home-actions"><form className="create-panel" onSubmit={createRoom}><div className="panel-icon"><Crown size={19}/></div><div className="eyebrow">START A NEW GAME</div><h2>Create a room</h2><p>Pick a name, get a code, and invite your crew.</p><label>Your name<input value={name} onChange={(e)=>setName(e.target.value)} maxLength={24} placeholder="What should we call you?" required autoComplete="nickname"/></label><button className="green-button" disabled={busy}>{busy?<Loader2 className="spin" size={18}/>:<Play size={17} fill="currentColor"/>} Create room</button></form>
        <div className="join-panel home-join"><div className="panel-icon blue-icon"><Users size={19}/></div><div className="eyebrow">JOIN YOUR FRIENDS</div><h2>Have a room code?</h2><p>Enter the 6 letters or numbers your friend shared.</p><label>Room code<input className="code-input" value={code} onChange={(e)=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,6))} maxLength={6} placeholder="ABC123" autoCapitalize="characters"/></label><label>Your name<input value={name} onChange={(e)=>setName(e.target.value)} maxLength={24} placeholder="Your player name" required autoComplete="nickname"/></label><button className="blue-button" onClick={()=>void joinRoom()} disabled={busy}>{busy?<Loader2 className="spin" size={18}/>:<ArrowRight size={18}/>} Join room</button></div></section>
      {error && <p className="home-error">{error}</p>}<footer className="tas-footer">Made for the brave, the careful, and the slightly chaotic. <span>💧</span></footer></main>;
  }

  return <main className="tas-page"><header className="tas-nav"><Link className="tas-brand" href="/">tas<span>game</span><i>●</i></Link><div className="room-nav"><span className={"live-pip "+(realtimeStatus==="live"?"live-pip-connected":"live-pip-reconnecting")}/> {realtimeStatus==="live"?"LIVE":"RECONNECTING"} · ROOM <b>{room?.code || initialRoomCode}</b></div><div className="nav-actions"><button className="leader-icon-button" onClick={()=>setShowLeaderboard(true)} aria-label="Open leaderboard"><Medal size={18}/><span>{players.length}</span></button><button className="share-button" onClick={copyInvite}>{copied?<Check size={16}/>:<Copy size={16}/>} <span>{copied?"Copied":"Invite"}</span></button></div></header>
    {!joined || !room ? <div className="tas-loading"><Loader2 className="spin"/> Loading your game...</div> : <div className="game-layout">
      <section className="game-main"><div className="game-intro"><div><div className="eyebrow">{room.status==="waiting"?"ROOM LOBBY":room.status==="finished"?"GAME OVER":"ROUND "+room.turn_number}</div><h1>{room.status==="waiting"?"The crew is gathering.":room.status==="finished"?"What a splash!":"Easy does it, "+(me?.display_name||"player")+"."}</h1><p>{room.status==="waiting"?"Share the code and wait for everyone to join.":room.status==="finished"?"The last player with a dry seat wins.":"One glass. One tap. One chance to stay in."}</p></div></div>
        <div className={"turn-profile "+(myTurn?"turn-profile-me":"")}><span className="turn-avatar">{(currentPlayer?.display_name||"•").slice(0,1).toUpperCase()}</span><span className="turn-profile-name">{currentPlayer?.display_name||"Waiting"}</span>{myTurn&&<span className="turn-profile-tag">YOUR TURN</span>}</div><div className={"water-board "+(myTurn?"my-turn":"")+(pouring?" is-pouring":"")} onPointerDown={(e)=>{if ((e.target as HTMLElement).closest("button")) return; e.preventDefault(); startPour();}} onPointerUp={()=>void stopPour()} onPointerCancel={()=>void stopPour()} onPointerLeave={()=>void stopPour()} onContextMenu={(e)=>e.preventDefault()}>
          <div className="scene-top"><span className="scene-label"><span className="live-pip"/> LIVE GLASS</span><span className="water-readout">{Math.round(waterFill)}% FULL</span></div>
          <svg className="tap-glass-scene" viewBox="0 0 420 390" role="img" aria-label="Golden tap pouring water into a clear glass">
            <defs>
              <linearGradient id="gold" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#fff0a3"/><stop offset=".22" stopColor="#f6cf55"/><stop offset=".55" stopColor="#d99d22"/><stop offset=".8" stopColor="#ffdf72"/><stop offset="1" stopColor="#b77b14"/></linearGradient>
              <linearGradient id="goldDark" x1="0" x2="1"><stop stopColor="#b77b14"/><stop offset=".45" stopColor="#f5c84d"/><stop offset="1" stopColor="#a66c0d"/></linearGradient>
              <linearGradient id="glass" x1="0" x2="1"><stop stopColor="#fff" stopOpacity=".8"/><stop offset=".2" stopColor="#dceaf0" stopOpacity=".16"/><stop offset=".7" stopColor="#fff" stopOpacity=".08"/><stop offset="1" stopColor="#a9c5d1" stopOpacity=".55"/></linearGradient>
              <linearGradient id="water" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#a5eaff" stopOpacity=".92"/><stop offset=".35" stopColor="#46bde9" stopOpacity=".96"/><stop offset="1" stopColor="#168bd0"/></linearGradient>
              <linearGradient id="stream" x1="0" x2="1"><stop stopColor="#d9f8ff"/><stop offset=".5" stopColor="#54c8f3"/><stop offset="1" stopColor="#b9efff"/></linearGradient>
              <clipPath id="insideGlass"><path d="M124 151 Q210 144 296 151 L277 333 Q210 354 143 333 Z"/></clipPath>
              <filter id="softShadow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
            </defs>
            <ellipse cx="210" cy="360" rx="105" ry="12" fill="#2e5870" opacity=".12" filter="url(#softShadow)"/>
            <g className="tap-model">
              <path d="M176 34 V91 Q176 111 197 111 H210 V94 H204 V51 H238 V34 Z" fill="url(#gold)" stroke="#bd861b" strokeWidth="2"/>
              <path d="M181 40 V89 Q181 104 198 104 H268" fill="none" stroke="#fff1ad" strokeWidth="4" strokeLinecap="round"/>
              <rect x="207" y="17" width="48" height="12" rx="6" fill="url(#gold)" stroke="#bd861b" strokeWidth="1.5"/>
              <path d="M231 17 V5" stroke="#bd861b" strokeWidth="7" strokeLinecap="round"/>
              <path d="M215 5 H247" stroke="#f4cb55" strokeWidth="8" strokeLinecap="round"/>
              
            </g>
            <g className="water-stream" opacity={pouring?1:0}>
              <path d="M210 108 C207 120 213 132 210 149" stroke="url(#stream)" strokeWidth="7" strokeLinecap="round" fill="none"/>
              <path d="M210 110 C210 123 210 136 210 149" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" opacity=".8"/>
              <circle cx="204" cy="124" r="2.6" fill="#8be1ff"/><circle cx="216" cy="139" r="2" fill="#8be1ff"/>
            </g>
            <g clipPath="url(#insideGlass)">
              <rect x="120" y={333-(waterFill/100)*182} width="180" height={(waterFill/100)*182+28} fill="url(#water)"/>
              <path d={`M120 ${333-(waterFill/100)*182} Q165 ${325-(waterFill/100)*182} 210 ${333-(waterFill/100)*182} T300 ${333-(waterFill/100)*182}`} stroke="#e4fbff" strokeWidth="3" fill="none" opacity=".85"/>
              <path d="M135 320 Q210 339 285 320" stroke="#d9f7ff" strokeWidth="3" fill="none" opacity=".4"/>
              {waterFill>4 && <g className="water-bubbles"><circle cx="169" cy="285" r="3" fill="#dffaff" opacity=".7"/><circle cx="252" cy="260" r="2" fill="#fff" opacity=".6"/><circle cx="195" cy="230" r="2.5" fill="#fff" opacity=".55"/></g>}
            </g>
            <path d="M117 149 Q210 139 303 149 L282 333 Q210 356 138 333 Z" fill="url(#glass)" stroke="#b9d3de" strokeWidth="4"/>
            <path d="M125 150 Q210 139 295 150" stroke="#fff" strokeWidth="7" strokeLinecap="round" opacity=".9" fill="none"/>
            <path d="M136 166 L153 318" stroke="#fff" strokeWidth="8" strokeLinecap="round" opacity=".62"/>
            <path d="M284 167 L267 318" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".38"/>
            <path d="M148 331 Q210 344 272 331" stroke="#fff" strokeWidth="5" fill="none" opacity=".7"/>
            {waterLevel>100 && <g className="overflow-splash"><path d="M129 155 Q104 135 91 147 Q105 170 124 169 M292 155 Q315 131 333 145 Q320 169 297 171" fill="none" stroke="#58c9f3" strokeWidth="7" strokeLinecap="round"/><circle cx="94" cy="132" r="5" fill="#58c9f3"/><circle cx="333" cy="132" r="4" fill="#8de4ff"/><circle cx="313" cy="183" r="3" fill="#58c9f3"/></g>}
            <path d="M124 151 Q210 144 296 151" stroke="#faffff" strokeWidth="3" fill="none" opacity=".9"/>
          </svg>
          <div className="pour-meter"><div className="meter-top"><span>{pouring?(myTurn?"KEEP HOLDING...":"POUR IN PROGRESS"):(myTurn?"YOUR TURN — HOLD TO POUR":"WAIT FOR YOUR TURN")}</span><b>{Math.round(charge)}%</b></div><div className="meter-track"><div className="meter-fill" style={{width:charge+"%"}}/></div></div>
          <div className="pour-instruction">{room.status==="waiting"?"Waiting for the host to start":room.status==="finished"?"The game has ended":myTurn?(isPressing?"Release to stop pouring":"Hold here or press SPACE to pour"):(currentPlayer?.display_name||"A player")+" is taking their turn"}</div>
          <div className="board-controls"><span><kbd>SPACE</kbd> hold on desktop</span><span><span className="touch-dot"/> touch & hold on mobile</span></div>
        </div>
        {room.status==="waiting" && <div className="waiting-banner"><div><strong>{players.length<2?"Invite your friends":"Ready when you are!"}</strong><span>{players.length} of 12 players joined. Share the code to fill the room.</span></div>{host&&<button className="green-button start-button" onClick={()=>void startGame()} disabled={busy||players.length<2}>{busy?<Loader2 className="spin" size={17}/>:<Play size={16} fill="currentColor"/>} Start game</button>}</div>}
        
        {error&&<p className="tas-error">{error}</p>}{notice&&room.status!=="finished"&&<p className="tas-notice">{notice}</p>}{room.status==="finished"&&<section className="winner-screen" aria-live="polite"><div className="winner-confetti" aria-hidden="true">{Array.from({length:28},(_,i)=><i key={i} style={{"--i":i} as React.CSSProperties}/>)}</div><div className="winner-crown"><Trophy size={34}/></div><div className="eyebrow">THE LAST DROP WINS</div><h1>{players.find(p=>p.user_id===room.winner_user_id)?.display_name||"Winner"}</h1><p>is the last player standing!</p>{host?<button className="rematch-button" onClick={()=>void rematch()} disabled={busy}>{busy?<Loader2 className="spin" size={19}/>:<Play size={18} fill="currentColor"/>} Rematch</button>:<div className="rematch-wait">Waiting for the host to start a rematch…</div>}</section>}
      </section>
      <aside className={"leaderboard "+(showLeaderboard?"leaderboard-open":"")}><div className="leader-head"><div className="mobile-leader-title"><div className="eyebrow">THE STANDINGS</div><h2>Leaderboard</h2></div><button className="leader-close" onClick={()=>setShowLeaderboard(false)} aria-label="Close leaderboard">×</button><div className="desktop-leader-title"><div className="eyebrow">THE STANDINGS</div><h2>Leaderboard</h2></div><span className="player-count"><Users size={14}/>{players.length}</span></div>
        {room.status==="waiting"&&<div className="code-share"><span>ROOM CODE</span><strong>{room.code}</strong><button onClick={copyInvite}>{copied?<Check size={15}/>:<Copy size={15}/>} {copied?"Copied":"Copy invite"}</button></div>}
        <div className="rank-list">{players.map((player,index)=><div className={"rank-row "+(player.user_id===room.current_turn_user_id&&room.status==="playing"?"active-rank":"")+(player.eliminated?" out-rank":"")} key={player.user_id}><div className={"rank-number rank-"+(index+1)}>{player.eliminated?"×":index===0?<Crown size={14}/>:index===1?<Medal size={14}/>:index+1}</div><div className="rank-avatar">{player.display_name.slice(0,1).toUpperCase()}</div><div className="rank-person"><strong>{player.display_name}{player.user_id===userId?" (you)":""}</strong><span>{player.eliminated?"ELIMINATED":player.user_id===room.current_turn_user_id&&room.status==="playing"?"POURING NOW":"IN THE GAME"}</span></div>{player.user_id===room.winner_user_id&&<Trophy className="rank-trophy" size={16}/>}</div>)}</div>
        <div className="leader-foot"><span className="legend-dot"/>{activePlayers.length} still in the game <span className="foot-spacer"/><span>{players.length-activePlayers.length} out</span></div>
        <div className="tip-card"><div className="tip-icon">💡</div><div><b>Quick tip</b><p>Short pours are safer. Watch the water level and know when to let go!</p></div></div>
      </aside><button className={"leaderboard-backdrop "+(showLeaderboard?"backdrop-open":"")} onClick={()=>setShowLeaderboard(false)} aria-label="Close leaderboard"/>
    </div>}
    <footer className="tas-footer">One glass. One tap. May the best pourer win. <span>💧</span></footer>
  </main>;
}
