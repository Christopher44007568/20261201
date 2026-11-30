import { useEffect, useRef, useState } from 'react';

interface LongTaskStats {
  supported: boolean;
  count: number;
  longest: number;
  total: number;
}

export function useLongTasks(): LongTaskStats {
  const [stats, setStats] = useState<LongTaskStats>({
    supported: typeof PerformanceObserver !== 'undefined',
    count: 0,
    longest: 0,
    total: 0,
  });
  const aggregate = useRef({ count: 0, longest: 0, total: 0 });

  useEffect(() => {
    if (typeof PerformanceObserver === 'undefined') return;
    let observer: PerformanceObserver;
    try {
      observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          aggregate.current.count += 1;
          aggregate.current.total += entry.duration;
          aggregate.current.longest = Math.max(aggregate.current.longest, entry.duration);
        }
        setStats({
          supported: true,
          ...aggregate.current,
          longest: Math.round(aggregate.current.longest * 10) / 10,
          total: Math.round(aggregate.current.total),
        });
      });
      observer.observe({ entryTypes: ['longtask'] });
    } catch {
      setStats({ supported: false, count: 0, longest: 0, total: 0 });
      return;
    }
    return () => observer.disconnect();
  }, []);

  return stats;
}
