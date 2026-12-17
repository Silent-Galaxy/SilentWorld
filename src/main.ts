import './style.css';
import RAPIER from '@dimforge/rapier3d-compat';
import { GameController } from './controller/GameController.ts';

async function bootstrap(): Promise<void> {
  await RAPIER.init();
  const root = document.getElementById('app');
  if (!root) {
    throw new Error('Missing #app mount container');
  }
  const game = new GameController(root);
  game.start();
}

void bootstrap();