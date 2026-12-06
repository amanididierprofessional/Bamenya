"use client";
/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ArrowRight, Copy, Heart, Link2, Loader2, LogIn, Music2, Pause, Play, Plus, Search, Sparkles, Users, X, Smile } from "lucide-react";

type QuestionDraft = { prompt: string; options: string[]; correct_option: number };
type SearchVideo = { videoId: string; title: string; channelTitle: string; thumbnail: string };
type Player = { user_id: string; display_name: string; seat: number; hearts: number };
type Room = { id: string; code: string; created_by: string; status: string; current_turn_user_id: string | null; question_index: number; winner_user_id: string | null };
type RoomQuestion = { id: string; prompt: string; options: string[]; sort_order: number };
type Music = { youtube_video_id: string | null; title: string | null; artist: string | null; thumbnail_url: string | null; is_playing: boolean };

const starterQuestion = (): QuestionDraft => ({ prompt: "What's one thing that always makes me smile?", options: ["Receiving a surprise", "Spending time together", "Listening to music", "Getting a compliment"], correct_option: 1 });

export default function BamenyaApp({ initialRoomCode = "" }: { initialRoomCode?: string }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient() as any, []);
  const [session, setSession] = useState<any>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authName, setAuthName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [questions, setQuestions] = useState<RoomQuestion[]>([]);
  const [answers, setAnswers] = useState<any[]>([]);
  const [music, setMusic] = useState<Music | null>(null);
  const [draftQuestions, setDraftQuestions] = useState<QuestionDraft[]>([starterQuestion()]);
  const [showMusic, setShowMusic] = useState(false);
  const [search, setSearch] = useState("");
  const [videos, setVideos] = useState<SearchVideo[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [latestAnswer, setLatestAnswer] = useState<any>(null);
  const isRoomRoute = Boolean(initialRoomCode);
  const isGuest = Boolean(session?.user?.is_anonymous || session?.user?.app_metadata?.provider === "anonymous");
  const myPlayer = players.find((p) => p.user_id === session?.user?.id);
  const isCreator = Boolean(room && session?.user?.id === room.created_by);
  const isMyTurn = Boolean(room && room.current_turn_user_id === session?.user?.id);
  const activeQuestion = questions.find((q) => q.sort_order === room?.question_index);
  const roomLink = typeof window !== "undefined" && room ? `${window.location.origin}/room/${room.code}` : "";

  useEffect(() => {
    if (!supabase) { setAuthReady(true); setError("Supabase is not configured. Check the Vercel environment variables."); return; }
    supabase.auth.getSession().then(({ data }: any) => { setSession(data.session); setAuthReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_event: string, next: any) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, [supabase]);

  const loadRoom = useCallback(async (roomId?: string) => {
    if (!supabase || !session?.user?.id) return;
    let id = roomId || room?.id;
    if (!id && initialRoomCode) {
      const { data: found } = await supabase.from("bamenya_rooms").select("id").eq("code", initialRoomCode.toUpperCase()).maybeSingle();
      id = found?.id;
    }
    if (!id) return;
    const [r, p, q, a, m] = await Promise.all([
      supabase.from("bamenya_rooms").select("*").eq("id", id).single(),
      supabase.from("bamenya_players").select("user_id,display_name,seat,hearts").eq("room_id", id).order("seat"),
      supabase.from("bamenya_questions").select("id,prompt,options,sort_order").eq("room_id", id).order("sort_order"),
      supabase.from("bamenya_answers").select("id,question_id,player_id,selected_option,is_correct,answered_at").eq("room_id", id).order("answered_at"),
      supabase.from("bamenya_music").select("*").eq("room_id", id).maybeSingle()
    ]);
    if (r.error) { setError(r.error.message); return; }
    setRoom(r.data); setPlayers(p.data || []); setQuestions(q.data || []); setAnswers(a.data || []); setMusic(m.data || null);
    setLatestAnswer((a.data || []).slice(-1)[0] || null);
  }, [supabase, session?.user?.id, room?.id, initialRoomCode]);

  useEffect(() => { if (session?.user?.id && isRoomRoute) loadRoom(); }, [session?.user?.id, isRoomRoute, loadRoom]);

  useEffect(() => {
    if (!supabase || !room?.id) return;
    const channel = supabase.channel(`bamenya-room-${room.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "bamenya_rooms", filter: `id=eq.${room.id}` }, () => loadRoom(room.id))
      .on("postgres_changes", { event: "*", schema: "public", table: "bamenya_players", filter: `room_id=eq.${room.id}` }, () => loadRoom(room.id))
      .on("postgres_changes", { event: "*", schema: "public", table: "bamenya_questions", filter: `room_id=eq.${room.id}` }, () => loadRoom(room.id))
      .on("postgres_changes", { event: "*", schema: "public", table: "bamenya_answers", filter: `room_id=eq.${room.id}` }, () => loadRoom(room.id))
      .on("postgres_changes", { event: "*", schema: "public", table: "bamenya_music", filter: `room_id=eq.${room.id}` }, () => loadRoom(room.id))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [supabase, room?.id, loadRoom]);

  useEffect(() => {
    if (!music?.youtube_video_id) return;
    const frame = document.querySelector<HTMLIFrameElement>(".youtube-mini-player iframe");
    frame?.contentWindow?.postMessage(JSON.stringify({ event: "command", func: music.is_playing ? "playVideo" : "pauseVideo", args: [] }), "*");
  }, [music?.youtube_video_id, music?.is_playing]);

  useEffect(() => {
    if (!showMusic || search.trim().length < 2) { setVideos([]); setSearchError(""); return; }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true); setSearchError("");
      try {
        const response = await fetch(`/api/youtube/search?q=${encodeURIComponent(search.trim())}`, { signal: controller.signal });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "YouTube search failed.");
        setVideos(payload.items || []);
      } catch (e: any) { if (e.name !== "AbortError") setSearchError(e.message); }
      finally { setSearching(false); }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [search, showMusic]);

  async function signIn(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      if (authMode === "signup") {
        const { data, error: e } = await supabase.auth.signUp({ email, password, options: { data: { display_name: authName.trim() }, emailRedirectTo: window.location.origin } });
        if (e) throw e;
        if (!data.session) setNotice("Account created. Check your email to confirm your address, then sign in.");
        else setNotice("Your account is ready. Welcome to Bamenya!");
      } else {
        const { error: e } = await supabase.auth.signInWithPassword({ email, password });
        if (e) throw e;
      }
    } catch (e: any) { setError(e.message || "Could not authenticate."); }
    finally { setBusy(false); }
  }

  async function signOut() { await supabase.auth.signOut(); setSession(null); setRoom(null); router.push("/"); }

  async function createRoom(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      if (!session?.user || isGuest) throw new Error("Sign in with your registered account to create a room.");
      const { data, error: e } = await supabase.rpc("bamenya_create_room", { p_display_name: displayName.trim(), p_questions: draftQuestions });
      if (e) throw e;
      router.push(`/room/${data.code}`);
    } catch (e: any) { setError(e.message || "Could not create the room."); }
    finally { setBusy(false); }
  }

  async function joinRoom(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      if (!session) {
        const { error: authError } = await supabase.auth.signInAnonymously({ options: { data: { display_name: displayName.trim() } } });
        if (authError) {
          if (/anonymous|disabled|not enabled/i.test(authError.message)) throw new Error("Guest joining needs Anonymous Sign-Ins enabled in Supabase: Authentication → Sign In / Providers → Anonymous Sign-Ins.");
          throw authError;
        }
        const { data: joined, error: joinError } = await supabase.rpc("bamenya_join_room", { p_code: initialRoomCode.toUpperCase(), p_display_name: displayName.trim() });
        if (joinError) throw joinError;
        await loadRoom(joined.room_id);
      } else {
        const { data, error: joinError } = await supabase.rpc("bamenya_join_room", { p_code: initialRoomCode.toUpperCase(), p_display_name: displayName.trim() });
        if (joinError) throw joinError;
        await loadRoom(data.room_id);
      }
    } catch (e: any) { setError(e.message || "Could not join this room."); }
    finally { setBusy(false); }
  }

  async function startGame() {
    if (!room) return; setBusy(true); setError("");
    const { error: e } = await supabase.rpc("bamenya_start_game", { p_room_id: room.id });
    if (e) setError(e.message); else await loadRoom(room.id);
    setBusy(false);
  }

  async function answerQuestion(index: number) {
    if (!room || !activeQuestion || !isMyTurn) return;
    setBusy(true); setError("");
    const { data, error: e } = await supabase.rpc("bamenya_submit_answer", { p_room_id: room.id, p_question_id: activeQuestion.id, p_selected_option: index });
    if (e) setError(e.message);
    else { setLatestAnswer({ player_id: session.user.id, selected_option: index, is_correct: data.is_correct }); await loadRoom(room.id); }
    setBusy(false);
  }

  async function chooseMusic(video: SearchVideo) {
    if (!room) return;
    setBusy(true);
    const { error: e } = await supabase.rpc("bamenya_set_music", { p_room_id: room.id, p_video_id: video.videoId, p_title: video.title, p_artist: video.channelTitle, p_thumbnail_url: video.thumbnail, p_is_playing: true });
    if (e) setError(e.message); else { await loadRoom(room.id); setShowMusic(false); setSearch(""); }
    setBusy(false);
  }

  async function toggleMusic() {
    if (!room || !music) return;
    const { error: e } = await supabase.rpc("bamenya_toggle_music", { p_room_id: room.id, p_is_playing: !music.is_playing });
    if (e) setError(e.message); else await loadRoom(room.id);
  }

  async function copyText(value: string) {
    try { await navigator.clipboard.writeText(value); setNotice("Copied! Send it to your friend."); }
    catch { setNotice(value); }
  }

  function updateQuestion(qIndex: number, patch: Partial<QuestionDraft>) {
    setDraftQuestions((current) => current.map((q, i) => i === qIndex ? { ...q, ...patch } : q));
  }

  if (!authReady) return <main className="app-loading"><Loader2 className="spin" /> Getting Bamenya ready...</main>;
  if (!supabase) return <main className="app-loading">Connect your Supabase project to continue.</main>;

  if (isRoomRoute && !room) {
    return <main className="page-shell"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">b</span><span>Bamenya<span className="brand-heart">♥</span></span></Link><span className="room-status">PRIVATE ROOM</span><span /></header>
      <section className="auth-card join-card"><div className="eyebrow"><Users size={14}/> YOU HAVE AN INVITATION</div><h1>Join the little game.</h1><p className="auth-subtitle">Room code <b>{initialRoomCode.toUpperCase()}</b>. You don&apos;t need to create an account.</p>
        <form onSubmit={joinRoom} className="auth-form"><label>Your name<input value={displayName} onChange={e=>setDisplayName(e.target.value)} required minLength={1} maxLength={40} placeholder="What should your friend call you?" /></label><button className="primary-button" disabled={busy}>{busy ? <Loader2 className="spin"/> : <ArrowRight size={17}/>} Join room</button></form>
        {error && <p className="error-message">{error}</p>}{notice && <p className="notice-message">{notice}</p>}
        <p className="guest-note"><Sparkles size={14}/> Just your name. No email, password or registration.</p>
      </section></main>;
  }

  if (isRoomRoute && room) {
    const myLatest = latestAnswer?.player_id === session?.user?.id ? latestAnswer : answers.filter((a) => a.player_id === session?.user?.id).slice(-1)[0];
    return <main className="page-shell"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">b</span><span>Bamenya<span className="brand-heart">♥</span></span></Link><div className="room-status"><span className="online-dot"/> ROOM {room.code} <span className="status-divider">·</span> {room.status.toUpperCase()}</div><button className="avatar-button" onClick={signOut} title="Sign out">{(myPlayer?.display_name || "B").slice(0,1).toUpperCase()}</button></header>
      <section className="game-wrap room-game-wrap">
        <div className="room-heading"><div><div className="eyebrow"><Sparkles size={14}/> YOUR PRIVATE LITTLE WORLD</div><h1>Just the <span>two of you.</span></h1><p>Share a little laughter, one question at a time.</p></div><button className="text-button" onClick={()=>copyText(roomLink)}><Copy size={15}/> Copy invite link</button></div>
        <div className="players-row room-players">
          <div className="player-card"><div className="player-avatar blue-avatar">{(players.find(p=>p.seat===1)?.display_name||"A").slice(0,1).toUpperCase()}</div><div><strong>{players.find(p=>p.seat===1)?.display_name||"Player one"}</strong><span>{room.current_turn_user_id===players.find(p=>p.seat===1)?.user_id && room.status==="playing" ? "THEIR TURN" : "PLAYER ONE"}</span></div><div className="hearts">{Array.from({length:players.find(p=>p.seat===1)?.hearts??3},(_,i)=><Heart key={i} size={16} fill="currentColor"/>)}</div></div>
          <div className="versus">VS</div>
          <div className="player-card"><div className="player-avatar yellow-avatar">{(players.find(p=>p.seat===2)?.display_name||"?").slice(0,1).toUpperCase()}</div><div><strong>{players.find(p=>p.seat===2)?.display_name||"Waiting..."}</strong><span>{room.current_turn_user_id===players.find(p=>p.seat===2)?.user_id && room.status==="playing" ? "THEIR TURN" : players.length===2?"PLAYER TWO":"INVITE SENT"}</span></div><div className="hearts yellow-hearts">{Array.from({length:players.find(p=>p.seat===2)?.hearts??3},(_,i)=><Heart key={i} size={16} fill="currentColor"/>)}</div></div>
        </div>
        {room.status==="waiting" ? <article className="question-card waiting-card"><div className="waiting-illustration">💌</div><h2>{players.length===2 ? "Your friend is here!" : "Your room is ready."}</h2><p>{players.length===2 ? "Both of you are in. Let the game begin." : "Send this link to your friend. They can join without creating an account."}</p><div className="invite-code">{room.code}</div><button className="primary-button invite-button" onClick={()=>copyText(roomLink)}><Link2 size={17}/> Copy room invitation</button>{isCreator && <button className="secondary-button" onClick={startGame} disabled={busy||players.length!==2}>{busy?<Loader2 className="spin"/>:<Play size={16}/>} Start the game</button>}{!isCreator && <span className="waiting-hint">Waiting for {players[0]?.display_name || "the host"} to start...</span>}</article>
        : room.status==="finished" ? <article className="question-card waiting-card"><div className="waiting-illustration">🎉</div><h2>{room.winner_user_id===session?.user?.id?"You won!":"What a lovely game!"}</h2><p>{room.winner_user_id ? `${players.find(p=>p.user_id===room.winner_user_id)?.display_name || "Your friend"} won this round.` : "It's a tie. You both know each other so well."}</p><div className="finished-hearts">{players.map(p=><span key={p.user_id}>{p.display_name}: {"♥".repeat(p.hearts)}</span>)}</div><button className="secondary-button" onClick={()=>router.push("/")}>Back to Bamenya</button></article>
        : activeQuestion ? <article className="question-card"><div className="card-topline"><span className="question-count">QUESTION {String(room.question_index+1).padStart(2,"0")} <span>/ {questions.length}</span></span><span className="turn-chip"><span/> {isMyTurn?"YOUR TURN":"FRIEND'S TURN"}</span></div><div className="hug-art"><span className="hug-sun"/><span className="hug-heart">♥</span><span className="hug-person person-one">☺</span><span className="hug-person person-two">☺</span><span className="hug-caption">you + me</span></div><h2>{activeQuestion.prompt}</h2><div className="answers-grid">{activeQuestion.options.map((option,index)=><button key={index} className="answer-option" disabled={!isMyTurn||busy||Boolean(myLatest?.question_id===activeQuestion.id)} onClick={()=>answerQuestion(index)}><span className="answer-letter">{String.fromCharCode(65+index)}</span><span>{option}</span></button>)}</div>{!isMyTurn&&<p className="waiting-hint">Your friend is answering. The next question will appear here automatically.</p>}{myLatest?.question_id===activeQuestion.id&&<p className="notice-message">{myLatest.is_correct?"You got it right! 💛":"Not quite — one heart gone. 💙"} Waiting for the next turn...</p>}<div className="card-footer"><span><Users size={14}/> Both players are connected live</span><span>💙 {players[0]?.hearts??3} <i>·</i> 💛 {players[1]?.hearts??3}</span></div></article>
        : <article className="question-card waiting-card"><h2>Loading your next question...</h2></article>}
        <RoomReactions supabase={supabase} roomId={room.id} userId={session.user.id} players={players} />
        {error&&<p className="error-message centered-error">{error}</p>}{notice&&<p className="notice-message centered-error">{notice}</p>}
        <div className="bottom-note"><span className="tiny-heart">♥</span> A little love, one question at a time.</div>
      </section>
      {music?.youtube_video_id&&<div className="youtube-mini-player"><div className="youtube-player-title"><img src={music.thumbnail_url||""} alt=""/><span><b>{music.title}</b><small>{music.artist}</small></span><button onClick={toggleMusic} aria-label={music.is_playing?"Pause shared music":"Play shared music"}>{music.is_playing?<Pause size={16}/>:<Play size={16}/>}</button><button onClick={()=>setShowMusic(true)} aria-label="Change music"><Search size={16}/></button></div><iframe key={music.youtube_video_id} src={`https://www.youtube-nocookie.com/embed/${music.youtube_video_id}?enablejsapi=1&playsinline=1&controls=0&disablekb=1&autoplay=${music.is_playing?1:0}&origin=${typeof window!=="undefined"?window.location.origin:""}`} title="Shared YouTube music" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen onLoad={e=>{if(music.is_playing)e.currentTarget.contentWindow?.postMessage(JSON.stringify({event:"command",func:"playVideo",args:[]}),"*");}}/></div>}
      <button className="music-pill" onClick={()=>setShowMusic(true)}><span className="music-icon"><Music2 size={15}/></span><span className="music-copy"><strong>{music?.title||"Choose your song"}</strong><small>{music?.artist||"Play something special"}</small></span><span className="music-pill-action"><Search size={14}/></span></button>
      {showMusic&&<MusicSearchModal search={search} setSearch={setSearch} videos={videos} searching={searching} searchError={searchError} onChoose={chooseMusic} onClose={()=>setShowMusic(false)} busy={busy}/>}
    </main>;
  }

  if (!session || isGuest) {
    return <main className="page-shell"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">b</span><span>Bamenya<span className="brand-heart">♥</span></span></Link><span className="room-status">A LITTLE GAME FOR TWO</span><span/></header><section className="auth-card"><div className="eyebrow"><Sparkles size={14}/> YOUR LITTLE GAME STARTS HERE</div><h1>Make a room for <span>your person.</span></h1><p className="auth-subtitle">Create your account, make a private room, then invite your friend with one link. They don&apos;t need an account.</p><div className="auth-tabs"><button className={authMode==="signup"?"active":""} onClick={()=>setAuthMode("signup")}>Create account</button><button className={authMode==="signin"?"active":""} onClick={()=>setAuthMode("signin")}>Sign in</button></div><form onSubmit={signIn} className="auth-form">{authMode==="signup"&&<label>Your name<input value={authName} onChange={e=>setAuthName(e.target.value)} required placeholder="Your display name"/></label>}<label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="you@example.com"/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={6} required placeholder="At least 6 characters"/></label><button className="primary-button" disabled={busy}>{busy?<Loader2 className="spin"/>:authMode==="signup"?<Sparkles size={16}/>:<LogIn size={16}/>} {authMode==="signup"?"Create my account":"Sign in"}</button></form>{error&&<p className="error-message">{error}</p>}{notice&&<p className="notice-message">{notice}</p>}<div className="join-code-divider"><span>OR JOIN A FRIEND</span></div><RoomCodeEntry /><p className="guest-note"><Heart size={14}/> Your friend can join with a room code — no account needed.</p></section></main>;
  }

  return <main className="page-shell"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">b</span><span>Bamenya<span className="brand-heart">♥</span></span></Link><span className="room-status">WELCOME BACK</span><button className="avatar-button" onClick={signOut} title="Sign out">{(session.user.email||"A").slice(0,1).toUpperCase()}</button></header><section className="game-wrap create-wrap"><RoomCodeEntry compact /><div className="game-heading"><div className="eyebrow"><Sparkles size={14}/> A LITTLE GAME FOR TWO</div><h1>How well do you <span>know me?</span></h1><p>Create your private room and invite your person to play.</p></div><form className="create-room-form" onSubmit={createRoom}><div className="field-label">YOUR DISPLAY NAME<input value={displayName} onChange={e=>setDisplayName(e.target.value)} required maxLength={40} placeholder="What should your friend call you?"/></div><div className="question-builder-heading"><div><b>Your questions</b><small>Write questions and choose the right answer.</small></div><span>{draftQuestions.length}/20</span></div>{draftQuestions.map((q,qi)=><div className="draft-question" key={qi}><div className="draft-question-top"><b>QUESTION {String(qi+1).padStart(2,"0")}</b>{draftQuestions.length>1&&<button type="button" onClick={()=>setDraftQuestions(curr=>curr.filter((_,i)=>i!==qi))}><X size={14}/> Remove</button>}</div><input className="question-prompt-input" value={q.prompt} onChange={e=>updateQuestion(qi,{prompt:e.target.value})} required maxLength={240} placeholder="Write a question..."/><div className="draft-options">{q.options.map((option,oi)=><label key={oi} className={q.correct_option===oi?"correct-choice":""}><input type="radio" name={`correct-${qi}`} checked={q.correct_option===oi} onChange={()=>updateQuestion(qi,{correct_option:oi})}/><input value={option} onChange={e=>updateQuestion(qi,{options:q.options.map((v,i)=>i===oi?e.target.value:v)})} required maxLength={100} placeholder={`Answer ${String.fromCharCode(65+oi)}`}/><span>{q.correct_option===oi?"✓":"○"}</span></label>)}</div><small className="correct-hint">Select the circle beside the correct answer.</small></div>)}<button type="button" className="add-question-button" onClick={()=>setDraftQuestions(curr=>curr.length<20?[...curr,starterQuestion()]:curr)} disabled={draftQuestions.length>=20}><Plus size={15}/> Add another question</button><button className="primary-button create-submit" disabled={busy}>{busy?<Loader2 className="spin"/>:<ArrowRight size={17}/>} Create room &amp; get invitation link</button></form>{error&&<p className="error-message centered-error">{error}</p>}{notice&&<p className="notice-message centered-error">{notice}</p>}<p className="guest-note"><Users size={14}/> Your friend joins as a guest — no account needed.</p></section></main>;
}

function MusicSearchModal({ search, setSearch, videos, searching, searchError, onChoose, onClose, busy }: { search: string; setSearch: (v:string)=>void; videos: SearchVideo[]; searching: boolean; searchError: string; onChoose: (v:SearchVideo)=>void; onClose: ()=>void; busy: boolean }) {
  return <div className="modal-backdrop" onClick={onClose}><section className="music-modal youtube-search-modal" onClick={e=>e.stopPropagation()}><div className="modal-header"><div><span className="modal-kicker"><Music2 size={13}/> THE SOUNDTRACK</span><h3>Find your song</h3><p>Search YouTube and choose a video to share.</p></div><button className="close-button" onClick={onClose} aria-label="Close"><X size={19}/></button></div><label className="search-box"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search a song, artist or video..." autoFocus/></label><div className="song-list youtube-results">{searching&&<div className="search-state"><Loader2 className="spin"/> Searching YouTube...</div>}{!searching&&search.trim().length<2&&<div className="search-state">Type at least two characters to search.</div>}{!searching&&searchError&&<div className="search-error">{searchError}</div>}{!searching&&!searchError&&search.trim().length>=2&&videos.length===0&&<div className="search-state">No videos found. Try another search.</div>}{videos.map(video=><button key={video.videoId} className="youtube-result" onClick={()=>onChoose(video)} disabled={busy}><img src={video.thumbnail} alt=""/><span><b>{video.title}</b><small>{video.channelTitle}</small></span><Play size={16}/></button>)}</div><div className="modal-foot">Videos play using the official YouTube embedded player.</div></section></div>;
}


function RoomCodeEntry({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    const normalized = code.replace(/[^a-z0-9]/gi, "").toUpperCase();
    if (normalized.length !== 6) return;
    router.push(`/room/${normalized}`);
  }
  return <section className={compact ? "room-code-entry compact-room-code" : "room-code-entry"}>
    <div><b>Have a room code?</b><span>Join your friend’s game directly.</span></div>
    <form onSubmit={submit}>
      <input aria-label="Six-character room code" value={code} onChange={e => setCode(e.target.value.replace(/[^a-z0-9]/gi, "").slice(0, 6).toUpperCase())} placeholder="ENTER CODE" minLength={6} maxLength={6} required />
      <button className="secondary-button" disabled={code.length !== 6}>Join room <ArrowRight size={15}/></button>
    </form>
  </section>;
}


type GifItem = { id: string; title: string; url: string; preview: string };
type RoomReaction = { id: string; player_id: string; gif_url: string; preview_url: string; description: string; created_at: string };

function RoomReactions({ supabase, roomId, userId, players }: { supabase: any; roomId: string; userId: string; players: Player[] }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [gifs, setGifs] = useState<GifItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [gifError, setGifError] = useState("");
  const [sending, setSending] = useState("");
  const [reactions, setReactions] = useState<RoomReaction[]>([]);
  const [reactionError, setReactionError] = useState("");

  const loadReactions = useCallback(async () => {
    const { data, error } = await supabase.from("bamenya_reactions").select("id,player_id,gif_url,preview_url,description,created_at").eq("room_id", roomId).order("created_at", { ascending: false }).limit(12);
    if (!error) setReactions((data || []).reverse());
    else setReactionError("Reactions are not ready yet. Apply the Bamenya reactions database migration.");
  }, [supabase, roomId]);

  useEffect(() => { loadReactions(); }, [loadReactions]);
  useEffect(() => {
    const channel = supabase.channel(`bamenya-reactions-${roomId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "bamenya_reactions", filter: `room_id=eq.${roomId}` }, (payload: any) => {
        setReactions(current => [...current.filter(item => item.id !== payload.new.id), payload.new as RoomReaction].slice(-12));
      }).subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [supabase, roomId]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true); setGifError("");
      try {
        const endpoint = query.trim().length >= 2 ? `/api/gifs/search?q=${encodeURIComponent(query.trim())}` : "/api/gifs/search";
        const response = await fetch(endpoint, { signal: controller.signal });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "GIF search failed.");
        setGifs(payload.items || []);
      } catch (e: any) { if (e.name !== "AbortError") setGifError(e.message); }
      finally { setLoading(false); }
    }, query.trim().length >= 2 ? 300 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [open, query]);

  async function sendGif(gif: GifItem) {
    setSending(gif.id); setReactionError("");
    const { error } = await supabase.from("bamenya_reactions").insert({
      room_id: roomId, player_id: userId, gif_url: gif.url, preview_url: gif.preview, description: gif.title.slice(0, 120)
    });
    if (error) setReactionError(error.message);
    else { setOpen(false); setQuery(""); }
    setSending("");
  }

  return <section className="reaction-zone">
    <div className="reaction-heading"><div><span className="reaction-kicker"><Sparkles size={13}/> LITTLE MOMENTS</span><h3>React with a GIF</h3><p>Send a funny, sweet or perfectly timed reaction to your person.</p></div><button className="reaction-open-button" onClick={() => setOpen(true)}><Smile size={16}/> Find a GIF</button></div>
    {reactions.length > 0 ? <div className="reaction-stream" aria-live="polite">{reactions.map(item => {
      const sender = players.find(player => player.user_id === item.player_id);
      return <div className={item.player_id === userId ? "reaction-item mine" : "reaction-item"} key={item.id}><div className="reaction-meta"><b>{sender?.display_name || (item.player_id === userId ? "You" : "Your person")}</b><span>{item.player_id === userId ? "YOU" : "SENT A REACTION"}</span></div><img src={item.gif_url} alt={item.description || "GIF reaction"} loading="lazy"/></div>;
    })}</div> : <div className="reaction-empty">Your GIF reactions will appear here 💛</div>}
    {reactionError && <p className="search-error">{reactionError}</p>}
    {open && <div className="modal-backdrop" onClick={() => setOpen(false)}><section className="gif-modal" onClick={e => e.stopPropagation()}>
      <div className="modal-header"><div><span className="modal-kicker"><Sparkles size={13}/> THE REACTION LIBRARY</span><h3>Find the perfect GIF</h3><p>Search any mood, moment, meme or reaction.</p></div><button className="close-button" onClick={() => setOpen(false)} aria-label="Close GIF picker"><X size={19}/></button></div>
      <label className="search-box"><Search size={17}/><input autoFocus value={query} onChange={e => setQuery(e.target.value)} placeholder="Try happy, love, laughing, shocked..."/></label>
      <div className="gif-grid">{loading && <div className="search-state"><Loader2 className="spin"/> Finding GIFs...</div>}{!loading && gifError && <div className="search-error">{gifError}</div>}{!loading && !gifError && gifs.length === 0 && <div className="search-state">No GIFs found. Try another search.</div>}{gifs.map(gif=><button type="button" key={gif.id} className="gif-choice" onClick={()=>sendGif(gif)} disabled={Boolean(sending)} title={gif.title}><img src={gif.preview || gif.url} alt={gif.title} loading="lazy"/>{sending===gif.id&&<span><Loader2 className="spin"/></span>}</button>)}</div>
      <div className="modal-foot">GIFs powered by Tenor. Tap one to share it instantly with your friend.</div>
    </section></div>}
  </section>;
}
