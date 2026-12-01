import { useEffect, useRef, useState } from 'react';

/**
 * 残り秒数のカウントダウン。0 になったら onExpire を 1 度だけ呼ぶ。
 * タブが非アクティブでもズレないよう、終了時刻から逆算する。
 */
export function useCountdown(totalSec: number, running: boolean, onExpire: () => void): number {
  const [remaining, setRemaining] = useState(totalSec);
  const endAt = useRef<number | null>(null);
  const expireRef = useRef(onExpire);
  expireRef.current = onExpire;

  useEffect(() => {
    if (!running) return undefined;
    endAt.current ??= Date.now() + totalSec * 1000;
    const tick = () => {
      const left = Math.max(0, Math.round(((endAt.current ?? Date.now()) - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) {
        window.clearInterval(id);
        expireRef.current();
      }
    };
    const id = window.setInterval(tick, 1000);
    tick();
    return () => window.clearInterval(id);
  }, [running, totalSec]);

  return remaining;
}
