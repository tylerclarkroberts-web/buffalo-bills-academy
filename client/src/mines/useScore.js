import { useEffect, useRef } from 'react';
import { preferences } from '../valley/preferences.js';
import { ritualAudio } from './ritualAudio.js';

export default function useScore(ctx, sound, still, ready, shot) {
  const score = useRef();
  useEffect(() => {
    if (!sound || !ctx || !ready) return;
    try {
      const track = ritualAudio(ctx, preferences(), still);
      score.current = track;
      track.cue(shot);
      return () => { track.dispose(); score.current = null; };
    } catch { /* The ceremony still works without audio. */ }
  }, [ctx, sound, ready]);

  return score;
}
