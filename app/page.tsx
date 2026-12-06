"use client";

import { useMemo, useState } from "react";
import { Heart, Music2, Search, X, Play, Pause, Sparkles, Users, ArrowRight, Volume2 } from "lucide-react";

type Song = { title: string; artist: string; duration: string };
const songs: Song[] = [
  { title: "Perfect", artist: "Ed Sheeran", duration: "4:23" },
  { title: "Until I Found You", artist: "Stephen Sanchez", duration: "2:57" },
  { title: "All of Me", artist: "John Legend", duration: "4:29" },
  { title: "Best Part", artist: "Daniel Caesar ft. H.E.R.", duration: "3:29" },
  { title: "Those Eyes", artist: "New West", duration: "3:40" },
];
const question = { prompt: "What's one thing that always makes me smile?", options: ["Receiving a surprise", "Spending time together", "Listening to music", "Getting a compliment"], correct: 1 };

export default function Home() {
  const [showMusic, setShowMusic] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedSong, setSelectedSong] = useState<Song>(songs[0]);
  const [playing, setPlaying] = useState(false);
  const [choice, setChoice] = useState<number | null>(null);
  const [hearts, setHearts] = useState([3, 3]);
  const [started, setStarted] = useState(false);
  const filteredSongs = useMemo(() => songs.filter((song) => `${song.title} ${song.artist}`.toLowerCase().includes(query.toLowerCase())), [query]);

  function answer(index: number) {
    if (choice !== null) return;
    setChoice(index);
    if (index !== question.correct) setHearts((current) => [current[0], Math.max(0, current[1] - 1)]);
  }

  return (
    <main className="page-shell">
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark">b</span><span>Bamenya<span className="brand-heart">♥</span></span></a>
        <div className="room-status"><span className="online-dot" /> ROOM 8K2P <span className="status-divider">·</span> ONLINE</div>
        <button className="avatar-button" aria-label="Your profile">A</button>
      </header>
      <section className="game-wrap">
        <div className="game-heading">
          <div className="eyebrow"><Sparkles size={14} /> A LITTLE GAME FOR TWO</div>
          <h1>How well do you <span>know me?</span></h1>
          <p>Let&apos;s see how much attention you&apos;ve been paying. 🤭</p>
        </div>
        <div className="players-row">
          <div className="player-card"><div className="player-avatar blue-avatar">A</div><div><strong>Amani</strong><span>{started ? "YOUR TURN" : "PLAYER ONE"}</span></div><div className="hearts">{Array.from({ length: hearts[0] }, (_, i) => <Heart key={i} size={17} fill="currentColor" />)}</div></div>
          <div className="versus">VS</div>
          <div className="player-card"><div className="player-avatar yellow-avatar">Y</div><div><strong>Your girl</strong><span>WAITING FOR YOU</span></div><div className="hearts yellow-hearts">{Array.from({ length: hearts[1] }, (_, i) => <Heart key={i} size={17} fill="currentColor" />)}</div></div>
        </div>
        <article className="question-card">
          <div className="card-topline"><span className="question-count">QUESTION 01 <span>/ 10</span></span><span className="turn-chip"><span /> YOUR TURN</span></div>
          <div className="hug-art" aria-hidden="true"><span className="hug-sun" /><span className="hug-heart">♥</span><span className="hug-person person-one">☺</span><span className="hug-person person-two">☺</span><span className="hug-caption">you + me</span></div>
          <h2>{question.prompt}</h2>
          <div className="answers-grid">
            {question.options.map((option, index) => <button key={option} className={`answer-option ${choice === index ? (index === question.correct ? "correct" : "incorrect") : ""}`} onClick={() => answer(index)} disabled={choice !== null}><span className="answer-letter">{String.fromCharCode(65 + index)}</span><span>{option}</span>{choice === index && <span className="answer-feedback">{index === question.correct ? "♥" : "×"}</span>}</button>)}
          </div>
          {choice !== null && <div className={`answer-note ${choice === question.correct ? "note-correct" : "note-wrong"}`}>{choice === question.correct ? "You know me so well! 💛" : "Aww, not quite. One heart gone! 💙"}<button onClick={() => { setChoice(null); setStarted(true); }}>Next question <ArrowRight size={15} /></button></div>}
          <div className="card-footer"><span><Users size={14} /> Made for two people who know each other</span><span>💙 <b>{hearts[0]}</b> <i>·</i> 💛 <b>{hearts[1]}</b></span></div>
        </article>
        <div className="bottom-note"><span className="tiny-heart">♥</span> A little love, one question at a time.</div>
      </section>
      <button className="music-pill" onClick={() => setShowMusic(true)} aria-label="Choose background music"><span className="music-icon"><Music2 size={15} /></span><span className="music-copy"><strong>{selectedSong.title}</strong><small>{selectedSong.artist}</small></span><span className="music-pill-action" onClick={(event) => { event.stopPropagation(); setPlaying(!playing); }} aria-label={playing ? "Pause music" : "Play music"}>{playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}</span></button>
      {showMusic && <div className="modal-backdrop" onClick={() => setShowMusic(false)}><section className="music-modal" onClick={(event) => event.stopPropagation()} aria-label="Choose your song"><div className="modal-header"><div><span className="modal-kicker"><Music2 size={13} /> THE SOUNDTRACK</span><h3>Choose your song</h3><p>A little music in the background. Nothing gets in the way.</p></div><button className="close-button" onClick={() => setShowMusic(false)} aria-label="Close music search"><X size={19} /></button></div><label className="search-box"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search songs, artists..." autoFocus /></label><div className="song-list">{filteredSongs.map((song, index) => <button className={`song-row ${selectedSong.title === song.title ? "song-selected" : ""}`} key={song.title} onClick={() => { setSelectedSong(song); setPlaying(true); setShowMusic(false); }}><span className={`song-art song-art-${index % 4}`}><Music2 size={17} /></span><span className="song-info"><strong>{song.title}</strong><small>{song.artist}</small></span><span className="song-duration">{song.duration}</span>{selectedSong.title === song.title && <span className="selected-check">✓</span>}</button>)}{filteredSongs.length === 0 && <div className="no-results">No songs found. Try another search.</div>}</div><div className="modal-foot"><Volume2 size={14} /> Live song search and shared playback will be connected after API setup.</div></section></div>}
      <div className="prototype-label">EARLY PREVIEW · MULTIPLAYER NOT CONNECTED YET</div>
    </main>
  );
}
