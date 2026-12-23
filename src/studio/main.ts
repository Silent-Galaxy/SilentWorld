import '../style.css';
import RAPIER from '@dimforge/rapier3d-compat';
import { GameController } from '../controller/GameController.ts';

async function bootstrapStudio(): Promise<void> {
  await RAPIER.init();
  const root = document.getElementById('studio-app');
  if (!root) {
    throw new Error('Missing #studio-app container');
  }
  const game = new GameController(root, { studioMode: true });
  game.start();
}

void bootstrapStudio();