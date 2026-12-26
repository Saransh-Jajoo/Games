import { GameMetadata } from './types';

export interface RegisteredGame {
  metadata: GameMetadata;
  factory?: (...args: unknown[]) => unknown;
}

class GameRegistryClass {
  private games = new Map<string, RegisteredGame>();

  constructor() {
    this.registerDefaults();
  }

  private registerDefaults(): void {
    this.register({
      metadata: {
        id: 'gilli-danda',
        title: 'Gilli Danda',
        hindiTitle: 'गिल्ली डंडा',
        tagline: 'Flip the gilli, time your midair strike, and send it soaring across the maidan.',
        description:
          'Master the classic Indian street & village sport in full 3D physics. Strike the tapered tip of the gilli to flip it skyward, then swing your danda midair for maximum distance.',
        status: 'playable',
        accentColor: '#FF6B1A',
        gradient: 'linear-gradient(135deg, #FF7A18 0%, #D9381E 55%, #7A1C1C 100%)',
        badge: 'PLAYABLE NOW',
        playersLabel: '1–2 Players',
        category: 'Physics Skill Sport',
      },
    });

    this.register({
      metadata: {
        id: 'lagori',
        title: 'Lagori (Pithoo)',
        hindiTitle: 'लगोरी / पिट्ठू',
        tagline: 'Knock down the seven-stone tower and rebuild it before getting tagged.',
        description:
          'Fast-paced team action combining precision ball throws, dodging, and frantic stone stacking.',
        status: 'coming_soon',
        accentColor: '#EAB308',
        gradient: 'linear-gradient(135deg, #F59E0B 0%, #B45309 100%)',
        badge: 'COMING SOON',
        playersLabel: '2–8 Players',
        category: 'Team Action',
      },
    });

    this.register({
      metadata: {
        id: 'patang',
        title: 'Patang (Kite Flying)',
        hindiTitle: 'पतंगबाज़ी',
        tagline: 'Ride the rooftop winds of Makar Sankranti and cut rival kite strings.',
        description:
          'Real-time wind physics, manjha tension control, and rooftop kite duels.',
        status: 'coming_soon',
        accentColor: '#0EA5E9',
        gradient: 'linear-gradient(135deg, #0284C7 0%, #1D4ED8 100%)',
        badge: 'COMING SOON',
        playersLabel: '1–12 Players',
        category: 'Aerial Duel',
      },
    });

    this.register({
      metadata: {
        id: 'kancha',
        title: 'Kancha (Marbles)',
        hindiTitle: 'कंचे',
        tagline: 'Flick glass marbles with pinpoint spin to claim the circle.',
        description:
          'Authentic knuckle-flick aiming and marble collision physics on village dirt.',
        status: 'coming_soon',
        accentColor: '#10B981',
        gradient: 'linear-gradient(135deg, #10B981 0%, #047857 100%)',
        badge: 'COMING SOON',
        playersLabel: '1–4 Players',
        category: 'Precision',
      },
    });

    this.register({
      metadata: {
        id: 'kabaddi',
        title: 'Kabaddi',
        hindiTitle: 'कबड्डी',
        tagline: 'Raid across the baulk line, tag defenders, and escape on a single breath.',
        description:
          'High-intensity breath-meter raids and coordinated team tackles in the clay arena.',
        status: 'coming_soon',
        accentColor: '#EC4899',
        gradient: 'linear-gradient(135deg, #DB2777 0%, #831843 100%)',
        badge: 'COMING SOON',
        playersLabel: '2–14 Players',
        category: 'Contact Sport',
      },
    });
  }

  public register(entry: RegisteredGame): void {
    this.games.set(entry.metadata.id, entry);
  }

  public get(id: string): RegisteredGame | undefined {
    return this.games.get(id);
  }

  public getAll(): GameMetadata[] {
    return Array.from(this.games.values()).map((g) => g.metadata);
  }

  public getPlayable(): GameMetadata[] {
    return this.getAll().filter((g) => g.status === 'playable');
  }
}

export const GameRegistry = new GameRegistryClass();
