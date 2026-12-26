import { IGameInstance } from './types';

export class GameLauncher {
  private activeGame: IGameInstance | null = null;
  private activeGameId: string | null = null;

  public async launch(gameId: string, instance: IGameInstance): Promise<void> {
    this.stopCurrent();
    this.activeGameId = gameId;
    this.activeGame = instance;
    await instance.init();
    instance.start();
  }

  public getActiveGame(): IGameInstance | null {
    return this.activeGame;
  }

  public getActiveGameId(): string | null {
    return this.activeGameId;
  }

  public stopCurrent(): void {
    if (this.activeGame) {
      try {
        this.activeGame.dispose();
      } catch (err) {
        console.warn('[GameLauncher] Error disposing previous game:', err);
      }
      this.activeGame = null;
      this.activeGameId = null;
    }
  }
}

export const gameLauncher = new GameLauncher();
