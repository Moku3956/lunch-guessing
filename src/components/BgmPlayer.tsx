"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { playPopSound } from "./clickSound";
import styles from "./BgmPlayer.module.css";

const BGM_SRC = "/audio/bgm.mp3";
const DEFAULT_VOLUME = 0.35;

export default function BgmPlayer() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const mutedByUserRef = useRef(false);
  const [playing, setPlaying] = useState(false);

  const startPlayback = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !audio.paused) return;
    audio.volume = DEFAULT_VOLUME;
    audio
      .play()
      .then(() => setPlaying(true))
      .catch(() => {
        // 音源未配置やブラウザの自動再生制限時は静かに失敗させる
        setPlaying(false);
      });
  }, []);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!audio.paused) {
      mutedByUserRef.current = true;
      audio.pause();
      setPlaying(false);
    } else {
      mutedByUserRef.current = false;
      startPlayback();
    }
  }, [startPlayback]);

  useEffect(() => {
    const onDocumentClick = (event: MouseEvent) => {
      if (mutedByUserRef.current) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest("[data-bgm-toggle]")) return;
      const clickable = target.closest("button:not(:disabled), a");
      if (clickable) {
        playPopSound();
      }
      if (target.closest('a[href="/play"]')) {
        startPlayback();
      }
    };
    document.addEventListener("click", onDocumentClick, true);
    return () => document.removeEventListener("click", onDocumentClick, true);
  }, [startPlayback]);

  return (
    <>
      <audio ref={audioRef} src={BGM_SRC} loop preload="none" />
      <button
        type="button"
        data-bgm-toggle=""
        className={styles.toggle}
        onClick={toggle}
        aria-pressed={playing}
        aria-label={playing ? "BGMをオフにする" : "BGMをオンにする"}
        title={playing ? "BGMをオフにする" : "BGMをオンにする"}
      >
        {playing ? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
            <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
          </svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <line x1="23" y1="9" x2="17" y2="15" />
            <line x1="17" y1="9" x2="23" y2="15" />
          </svg>
        )}
      </button>
    </>
  );
}
