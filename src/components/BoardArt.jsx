import { useEffect, useRef } from 'react';
import { draw, drawCoin } from './Board.jsx';
import { newState } from '../game/engine.js';

// The real game board with the opening coins, for decoration.
export default function BoardArt() {
  const ref = useRef(null);
  useEffect(() => {
    const c = ref.current.getContext('2d');
    c.setTransform(0.6, 0, 0, 0.6, 0, 0);
    draw(c, true);
    newState().coins.forEach((k) => drawCoin(c, k.x, k.y, 25, k.c));
  }, []);
  return <canvas ref={ref} width="600" height="600" className="board" aria-hidden="true" />;
}
