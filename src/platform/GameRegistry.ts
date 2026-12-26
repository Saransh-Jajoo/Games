import { GameId, GameMetadata } from './types';

class GameRegistryClass {
  private games = new Map<GameId, GameMetadata>();

  constructor() {
    this.registerDefaults();
  }

  private registerDefaults(): void {
    this.register({
      id: 'gilli-danda',
      title: 'Gilli Danda',
      hindiTitle: 'गिल्ली डंडा',
      tagline: 'Flip the tapered wooden gilli skyward and smash it midair across the village maidan.',
      description:
        'Master timing, aim, and power in full Havok 3D rigid-body physics. Strike the tapered tip to pop the gilli into the air, then drive it downrange past the 75m markers.',
      status: 'playable',
      difficulty: 'Skill-Based',
      accentColor: '#FF6B1A',
      gradient: 'linear-gradient(135deg, #FF7A18 0%, #D9381E 58%, #6B1A12 100%)',
      badge: 'VILLAGE CLASSIC',
      playersLabel: '1–2 Players',
      category: 'Batting & Physics',
      modes: [
        { id: 'practice', label: 'Practice Field', description: 'Unlimited shots with live distance markers.' },
        { id: 'challenge', label: '5-Shot Challenge', description: 'Score maximum points across 5 attempts.' },
        { id: 'multiplayer', label: '2P Multiplayer', description: 'Turn-based authoritative Colyseus match.' },
      ],
      ruleSets: [
        {
          id: 'standard',
          label: 'Maidan Distance Rules',
          description: '10 pts per meter + accuracy & corridor bonuses.',
        },
        {
          id: 'danda-lengths',
          label: 'Traditional Danda-Length Scoring',
          description: 'Distance counted in danda lengths (~0.96m) with strict corridor requirement.',
        },
      ],
      culturalInfo: {
        origins:
          'Played across the Indian subcontinent for centuries (known as Tip-Cat in English, Viti-Dandu in Marathi, and Kitti-Pul in Tamil), Gilli Danda is a beloved rural and street sport requiring minimal equipment and sharp hand-eye coordination.',
        traditionalEquipment:
          'A short double-tapered wooden peg (Gilli, ~15–25 cm) and a longer sturdy wooden striking stick (Danda, ~80–100 cm), traditionally carved from neem, babool, or bamboo.',
        howPlayed:
          'The striker places the gilli over a small oval hollow (guchhi) or circle, taps one tapered end so it flips airborne, and strikes it midair downfield before it touches the ground.',
        regionalVariations:
          'Rules vary widely by state and village: some award extra attempts if the striker misses the first lift, others require the fielder to catch the gilli on the full or throw it back into the strike circle to get the batter out.',
      },
      controlsSummary: [
        { key: 'WASD / Shift', action: 'Move / Run' },
        { key: 'E', action: 'Align batting stance' },
        { key: 'Space', action: 'Strike Gilli tip to lift' },
        { key: 'Hold + Release LMB', action: 'Charge & swing Danda midair' },
        { key: 'RMB Drag / Scroll', action: 'Orbit & zoom camera' },
        { key: 'R', action: 'Reset attempt' },
      ],
    });

    this.register({
      id: 'kancha',
      title: 'Kancha (Marbles)',
      hindiTitle: 'कंचे / गोली',
      tagline: 'Aim, charge, and flick glass marbles with authentic rolling & collision momentum.',
      description:
        'Step into a sunlit sandstone courtyard. Roll gleaming glass marbles with Havok spherical physics to knock target marbles out of the chalk ring with pinpoint spin and rebounds.',
      status: 'playable',
      difficulty: 'Medium',
      accentColor: '#10B981',
      gradient: 'linear-gradient(135deg, #10B981 0%, #0D9488 55%, #064E3B 100%)',
      badge: 'PRECISION PHYSICS',
      playersLabel: '1–2 Players',
      category: 'Courtyard Precision',
      modes: [
        { id: 'practice', label: 'Target Practice', description: 'Free shooting with instant ring reset.' },
        { id: 'challenge', label: 'Circle Challenge', description: 'Clear as many target marbles as possible in 8 shots.' },
        { id: 'multiplayer', label: '1v1 Turn Duel', description: 'Compete turn-by-turn in a Colyseus room.' },
      ],
      ruleSets: [
        {
          id: 'standard',
          label: 'Ring Knockout',
          description: 'Knock any target marble outside the chalk circle to score +100 pts.',
        },
        {
          id: 'called-shot',
          label: 'Called Target (Chakka)',
          description: 'Direct hit on the highlighted target marble awards double points.',
        },
      ],
      culturalInfo: {
        origins:
          'Kancha (also called Goli, Bante, or Gotya) has been played across Indian courtyards and lanes for generations, celebrating steady aim, knuckle-flick control, and spatial geometry.',
        traditionalEquipment:
          'Spherical glass marbles (kanche) in vibrant swirled colors, including a slightly heavier shooter marble called the "striker" or "anta".',
        howPlayed:
          'Players draw a chalk circle on packed earth or sand, place target marbles inside, and flick their striker from behind the baseline to knock target marbles out of the ring.',
        regionalVariations:
          'Regional games include "Ring Kancha" (knocking marbles out of a circle), "Pot/Hole Kancha" (rolling marbles into a shallow dirt pit), and "Called Shot" where players must hit a specific named marble first.',
      },
      controlsSummary: [
        { key: 'A / D or Mouse Move', action: 'Aim shot angle' },
        { key: 'Q / E', action: 'Cycle target marble focus' },
        { key: 'Hold + Release LMB', action: 'Charge flick power & shoot' },
        { key: 'RMB Drag / Scroll', action: 'Inspect ring & zoom' },
        { key: 'R', action: 'Reset striker / ring' },
      ],
    });

    this.register({
      id: 'lagori',
      title: 'Lagori (Seven Stones)',
      hindiTitle: 'लगोरी / पिट्ठू',
      tagline: 'Shatter the seven-stone tower with real physics, dodge throws, and rebuild before getting tagged.',
      description:
        'Fast-paced community playground action! Throw the rubber ball to scatter the Havok-simulated stone stack, sprint to collect and restack all 7 stones while dodging the opposing defender.',
      status: 'playable',
      difficulty: 'Medium',
      accentColor: '#F59E0B',
      gradient: 'linear-gradient(135deg, #F59E0B 0%, #D97706 55%, #78350F 100%)',
      badge: 'TEAM ACTION',
      playersLabel: '1P vs AI · 2P Online',
      category: 'Action & Strategy',
      modes: [
        { id: 'ai', label: 'Solo vs AI Defender', description: 'Break the stack and rebuild all 7 stones while dodging the AI.' },
        { id: 'practice', label: 'Throw & Stack Practice', description: 'Practice breaking and rebuilding with no defender pressure.' },
        { id: 'multiplayer', label: '2P Online Match', description: 'Striker vs Defender rounds over Colyseus.' },
      ],
      ruleSets: [
        {
          id: 'standard',
          label: 'Classic Lagori (3 Lives)',
          description: 'Getting hit while rebuilding costs a life; restack all 7 stones to win the round.',
        },
        {
          id: 'sudden-death',
          label: 'Strict Pithoo (1 Hit Out)',
          description: 'A single clean tag below the shoulders ends the inning immediately.',
        },
      ],
      culturalInfo: {
        origins:
          'Known as Lagori in Maharashtra & Karnataka, Pithoo Garam in North India, Satoliya in Rajasthan, and Ezhu Kallu in Tamil Nadu, Seven Stones is one of India’s most energetic neighborhood team games.',
        traditionalEquipment:
          'Seven flat, graduated river stones or tile discs stacked largest-to-smallest, plus a soft rubber or cloth-wrapped ball.',
        howPlayed:
          'The attacking team throws the ball to topple the tower, then races to restack all seven stones while the defending team retrieves the ball and tries to tag rebuilders.',
        regionalVariations:
          'Some regions allow 3 throws per player to topple the stack; others switch sides if the ball is caught on the first bounce after hitting the stones. Rebuilders shout "Lagori!" upon placing the seventh stone.',
      },
      controlsSummary: [
        { key: 'WASD / Shift / Space', action: 'Move / Sprint / Jump dodge' },
        { key: 'Hold + Release LMB', action: 'Charge & throw ball at stack' },
        { key: 'E', action: 'Pick up nearby stone / Place on pad' },
        { key: 'RMB Drag / Scroll', action: 'Rotate & zoom camera' },
        { key: 'R', action: 'Reset round' },
      ],
    });

    this.register({
      id: 'kite-flying',
      title: 'Patang (Kite Flying)',
      hindiTitle: 'पतंगबाज़ी',
      tagline: 'Ride Makar Sankranti rooftop winds with real aerodynamic lift, drag, and string tension.',
      description:
        'Stand on a sunlit Indian terrace overlooking the skyline. Feel shifting wind gusts, manage your manjha reel tension, steer your diamond patang through sky rings, and master high-altitude flight.',
      status: 'playable',
      difficulty: 'Easy',
      accentColor: '#0EA5E9',
      gradient: 'linear-gradient(135deg, #38BDF8 0%, #0284C7 55%, #1E3A8A 100%)',
      badge: 'AERODYNAMIC FLIGHT',
      playersLabel: '1–2 Players',
      category: 'Sky & Wind Sim',
      modes: [
        { id: 'practice', label: 'Free Rooftop Flight', description: 'Relaxed open-sky flying with wind condition presets.' },
        { id: 'challenge', label: '60s Sky Ring Challenge', description: 'Steer through golden sky rings and hold high altitude.' },
        { id: 'multiplayer', label: '2P Kite Competition', description: 'Compete for highest altitude & ring score online.' },
      ],
      ruleSets: [
        {
          id: 'standard',
          label: 'Breezy Sankranti Wind',
          description: 'Steady 8–12 m/s gusts ideal for smooth soaring and ring maneuvers.',
        },
        {
          id: 'monsoon-gusts',
          label: 'Strong Gust Challenge',
          description: 'Turbulent high winds with sharp direction shifts — watch string tension!',
        },
      ],
      culturalInfo: {
        origins:
          'Patangbazi (kite flying) is an iconic Indian cultural celebration, reaching its peak during Makar Sankranti / Uttarayan in Gujarat, Basant Panchami in Punjab, and Independence Day across North India.',
        traditionalEquipment:
          'A lightweight diamond-shaped paper or cloth kite (patang) braced with thin bamboo spars, flown from a wooden spool (charkhi / firki) wound with taut string.',
        howPlayed:
          'Flyers stand on open rooftops, read the wind direction, release line (dheel) to climb higher, and pull taut (kheench) to steer, swoop, and stabilize the kite in shifting gusts.',
        regionalVariations:
          'In Ahmedabad and Jaipur, rooftops fill with music and friendly sky duels ("Kai Po Che!"), while coastal towns celebrate high-altitude endurance and multi-kite formations.',
      },
      controlsSummary: [
        { key: 'A / D', action: 'Bank & steer kite left / right' },
        { key: 'W / S', action: 'Pitch up (climb) / dive' },
        { key: 'Hold LMB / Space', action: 'Pull string taut (Kheench — climb & turn)' },
        { key: 'Shift / E', action: 'Release line (Dheel — gain reach)' },
        { key: 'RMB Drag', action: 'Look around rooftop & sky' },
      ],
    });
  }

  public register(meta: GameMetadata): void {
    this.games.set(meta.id, meta);
  }

  public get(id: GameId): GameMetadata {
    const found = this.games.get(id);
    if (!found) throw new Error(`Game "${id}" not registered in KhelLok GameRegistry`);
    return found;
  }

  public getAll(): GameMetadata[] {
    return Array.from(this.games.values());
  }
}

export const GameRegistry = new GameRegistryClass();
