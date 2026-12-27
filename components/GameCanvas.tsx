import React, { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import { gameConfig } from '../game/gameConfig';
import { auth, db } from '../firebase/init';
import { doc, onSnapshot } from 'firebase/firestore';
import { initializeAccount } from '../game/systems/AccountBootstrap';
import { accountSession } from '../game/systems/AccountSession';

const GameCanvas: React.FC = () => {
  const gameRef = useRef<Phaser.Game | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);

  
  // The authenticated profile is the canonical live balance. Ignore old
  // listeners (including callbacks arriving during a sign-in/out transition).
  useEffect(() => {
    let unsubscribeProfile: (() => void) | undefined;
    const unsubscribeAuth = auth.onAuthStateChanged(user => {
      unsubscribeProfile?.();
      if (!user) return;
      unsubscribeProfile = onSnapshot(doc(db, 'users', user.uid), snap => {
        if (!accountSession.canSync(user.uid) || auth.currentUser?.uid !== user.uid) return;
        const coins = snap.data()?.coins;
        if (typeof coins === 'number' && window.UTLW?.state && window.UTLW.state.coins !== coins) {
          window.UTLW.state.coins = coins;
          window.UTLW.save();
        }
      }, error => console.warn("Não foi possível acompanhar o saldo:", error.code));
    });
    return () => { unsubscribeAuth(); unsubscribeProfile?.(); };
  }, []);

  useEffect(() => {
    const handleSceneChange = (e: any) => {
      if (e.detail) {
        setIsLoaded(true);
      }
    };
    const handleProgress = (e: any) => {
      setLoadProgress(Math.max(0, Math.min(100, Number(e.detail) || 0)));
    };
    window.addEventListener('scene-changed', handleSceneChange);
    window.addEventListener('preload-progress', handleProgress);
    return () => {
      window.removeEventListener('scene-changed', handleSceneChange);
      window.removeEventListener('preload-progress', handleProgress);
    };
  }, []);


  useEffect(() => {
    let disposed = false;
    let resizeTimeout: ReturnType<typeof setTimeout>;
    let unsubscribeAuth: (() => void) | undefined;
    const handleResize = () => {
      if (resizeTimeout) clearTimeout(resizeTimeout);
      resizeTimeout = setTimeout(() => gameRef.current?.scale.refresh(), 100);
    };

    void initializeAccount().then(initial => {
      if (disposed || !containerRef.current || gameRef.current) return;
      // A different UID always starts a fresh Phaser state; no scene may
      // continue using another account's in-memory save.
      if ((auth.currentUser?.uid ?? null) !== initial.uid) {
        if (!accountSession.transitioning) window.location.reload();
        return;
      }
      unsubscribeAuth = auth.onAuthStateChanged(user => {
        if ((user?.uid ?? null) !== initial.uid && !accountSession.transitioning) {
          accountSession.beginTransition();
          window.location.reload();
        }
      });
      containerRef.current.innerHTML = '';
      gameRef.current = new Phaser.Game({ ...gameConfig, parent: containerRef.current });
      (window as any).gameInstance = gameRef.current;
      window.addEventListener('resize', handleResize);
      handleResize();
    }).catch(error => {
      console.error("Falha ao inicializar a sessão:", error);
      setIsLoaded(true);
    });
    return () => {
      disposed = true;
      unsubscribeAuth?.();
      clearTimeout(resizeTimeout);
      window.removeEventListener('resize', handleResize);
      if (gameRef.current) {
        gameRef.current.destroy(true);
        gameRef.current = null;
      }
    };
  }, []);

  return (
    <>
      {!isLoaded && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#071026]">
          <div className="w-12 h-12 border-4 border-yellow-500 border-t-transparent rounded-full animate-spin mb-4"></div>
          <p className="text-yellow-500 font-retro tracking-widest animate-pulse">CARREGANDO...</p>
          <div className="w-56 h-2 bg-slate-800 rounded-full overflow-hidden border border-yellow-500/40 mt-4">
            <div
              className="h-full bg-yellow-400 transition-all duration-150 ease-out"
              style={{ width: `${loadProgress}%` }}
            />
          </div>
          {loadProgress > 0 && (
            <p className="text-yellow-300/90 font-mono text-xs mt-2">{loadProgress}%</p>
          )}
        </div>
      )}
      <div
          ref={containerRef}
          id="game-container"
          className="w-full h-full bg-[#071026] overflow-hidden touch-none overscroll-none"
      />
    </>
  );
};

export default GameCanvas;