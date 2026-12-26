import { useCallback, useEffect, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { createWinTracker } from './storeReview';

/**
 * Asks for a store review once the player leaves this screen after a win (see
 * lib/storeReview.js).
 *
 * Leaving is read from focus, not from unmount: navigate('MainTabs') pushes
 * the map over the win screen, which stays mounted beneath it.
 *
 * @param {boolean}  isWin        the result on screen is a win.
 * @param {string[]} [landings]   root screens leaving the win may lead to
 *                                (read once). Defaults to MainTabs only.
 * @returns the tracker: call exitingTo(navArgs) before navigating to the map,
 *          and markWin() for a win that never shows a result here.
 */
export function useWinReview(isWin, landings) {
  const ref = useRef(null);
  if (ref.current === null) ref.current = createWinTracker({ landings });
  const tracker = ref.current;
  useEffect(() => { tracker.setWin(isWin); }, [tracker, isWin]);
  useFocusEffect(useCallback(() => () => tracker.left(), [tracker]));
  return tracker;
}
