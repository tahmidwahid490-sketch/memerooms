import { GameMode, GameModeConfig, GAME_MODE_CONFIGS } from './types'

export interface GameEvent {
  id: string
  name: string
  targetMode: GameMode
  duration: number // in seconds
  transitionDuration: number // in seconds
}

interface EventState {
  isTransitioning: boolean
  currentEvent: GameEvent | null
  transitionProgress: number // 0 to 1
  timeSinceLastEvent: number
  nextEventTime: number
}

// Predefined events with descriptive names
const EVENTS: GameEvent[] = [
  { id: 'horror_surge', name: 'Darkness Creeping...', targetMode: 'horror', duration: 30, transitionDuration: 4 },
  { id: 'aura_shift', name: 'Aura Awakening...', targetMode: 'aura', duration: 30, transitionDuration: 4 },
  { id: 'goofy_chaos', name: 'Reality Bending...', targetMode: 'goofy', duration: 25, transitionDuration: 3 },
]

export class GameEventSystem {
  private baseMode: GameMode
  private state: EventState
  private onConfigChange: (config: GameModeConfig, eventName: string | null) => void
  private currentConfig: GameModeConfig
  
  constructor(
    baseMode: GameMode,
    onConfigChange: (config: GameModeConfig, eventName: string | null) => void
  ) {
    this.baseMode = baseMode
    this.onConfigChange = onConfigChange
    this.currentConfig = { ...GAME_MODE_CONFIGS[baseMode] }
    this.state = {
      isTransitioning: false,
      currentEvent: null,
      transitionProgress: 0,
      timeSinceLastEvent: 0,
      nextEventTime: this.getRandomEventTime()
    }
  }

  private getRandomEventTime(): number {
    // 45-90 seconds between events
    return 45 + Math.random() * 45
  }

  setBaseMode(mode: GameMode) {
    this.baseMode = mode
    if (!this.state.currentEvent) {
      this.currentConfig = { ...GAME_MODE_CONFIGS[mode] }
      this.onConfigChange(this.currentConfig, null)
    }
  }

  update(deltaTime: number) {
    this.state.timeSinceLastEvent += deltaTime

    // Check if it's time for a new event
    if (!this.state.currentEvent && this.state.timeSinceLastEvent >= this.state.nextEventTime) {
      this.triggerRandomEvent()
    }

    // Handle active event
    if (this.state.currentEvent) {
      if (this.state.isTransitioning) {
        // Transitioning to event theme
        this.state.transitionProgress += deltaTime / this.state.currentEvent.transitionDuration
        
        if (this.state.transitionProgress >= 1) {
          this.state.transitionProgress = 1
          this.state.isTransitioning = false
        }
        
        this.updateBlendedConfig()
      } else {
        // Event active, count down duration
        this.state.currentEvent.duration -= deltaTime
        
        if (this.state.currentEvent.duration <= 0) {
          // Start transitioning back to base mode
          this.endEvent()
        }
      }
    }
  }

  private triggerRandomEvent() {
    // Pick a random event that isn't the current base mode
    const availableEvents = EVENTS.filter(e => e.targetMode !== this.baseMode)
    
    if (availableEvents.length === 0) return
    
    // 60% chance to pick a random different mode, 40% chance to pick based on base mode
    let selectedEvent: GameEvent
    
    if (Math.random() < 0.6) {
      selectedEvent = availableEvents[Math.floor(Math.random() * availableEvents.length)]
    } else {
      // Pick a thematically contrasting mode
      if (this.baseMode === 'horror') {
        selectedEvent = EVENTS.find(e => e.targetMode === 'goofy') || availableEvents[0]
      } else if (this.baseMode === 'goofy') {
        selectedEvent = EVENTS.find(e => e.targetMode === 'horror') || availableEvents[0]
      } else {
        selectedEvent = availableEvents[Math.floor(Math.random() * availableEvents.length)]
      }
    }

    // Clone the event so we don't modify the original
    this.state.currentEvent = { ...selectedEvent }
    this.state.isTransitioning = true
    this.state.transitionProgress = 0
    this.state.timeSinceLastEvent = 0
    
    this.onConfigChange(this.currentConfig, selectedEvent.name)
  }

  private endEvent() {
    // Start transition back to base mode
    this.state.currentEvent = {
      id: 'return_base',
      name: 'Atmosphere Stabilizing...',
      targetMode: this.baseMode,
      duration: 0,
      transitionDuration: 3
    }
    this.state.isTransitioning = true
    this.state.transitionProgress = 0
  }

  private updateBlendedConfig() {
    if (!this.state.currentEvent) return

    const fromConfig = this.state.currentEvent.id === 'return_base' 
      ? GAME_MODE_CONFIGS[this.getPreviousEventMode()]
      : GAME_MODE_CONFIGS[this.baseMode]
    const toConfig = GAME_MODE_CONFIGS[this.state.currentEvent.targetMode]
    
    const t = this.easeInOutCubic(this.state.transitionProgress)
    
    // Lerp all visual properties
    this.currentConfig = {
      ...fromConfig,
      fogColor: this.lerpColor(fromConfig.fogColor, toConfig.fogColor, t),
      fogNear: this.lerp(fromConfig.fogNear, toConfig.fogNear, t),
      fogFar: this.lerp(fromConfig.fogFar, toConfig.fogFar, t),
      ambientLight: this.lerp(fromConfig.ambientLight, toConfig.ambientLight, t),
      floorColor: this.lerpColor(fromConfig.floorColor, toConfig.floorColor, t),
      wallColor: this.lerpColor(fromConfig.wallColor, toConfig.wallColor, t),
      ceilingColor: this.lerpColor(fromConfig.ceilingColor, toConfig.ceilingColor, t),
      lightColor: this.lerpColor(fromConfig.lightColor, toConfig.lightColor, t),
      lightIntensity: this.lerp(fromConfig.lightIntensity, toConfig.lightIntensity, t),
      lightFlicker: t > 0.5 ? toConfig.lightFlicker : fromConfig.lightFlicker,
      // UI colors - snap at midpoint
      fontFamily: t > 0.5 ? toConfig.fontFamily : fromConfig.fontFamily,
      uiPrimaryColor: t > 0.5 ? toConfig.uiPrimaryColor : fromConfig.uiPrimaryColor,
      uiSecondaryColor: t > 0.5 ? toConfig.uiSecondaryColor : fromConfig.uiSecondaryColor,
      uiAccentColor: t > 0.5 ? toConfig.uiAccentColor : fromConfig.uiAccentColor,
      healthBarColor: t > 0.5 ? toConfig.healthBarColor : fromConfig.healthBarColor,
    }

    this.onConfigChange(
      this.currentConfig, 
      this.state.isTransitioning ? this.state.currentEvent.name : null
    )

    // Check if transition completed and we're returning to base
    if (this.state.transitionProgress >= 1 && this.state.currentEvent.id === 'return_base') {
      this.state.currentEvent = null
      this.state.nextEventTime = this.getRandomEventTime()
      this.onConfigChange(this.currentConfig, null)
    }
  }

  private getPreviousEventMode(): GameMode {
    // When returning to base, we need to know what mode we were transitioning from
    // This is a simplified approach - in reality we'd track this
    const modes: GameMode[] = ['horror', 'aura', 'goofy']
    return modes.find(m => m !== this.baseMode) || this.baseMode
  }

  private lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t
  }

  private lerpColor(colorA: number, colorB: number, t: number): number {
    const rA = (colorA >> 16) & 255
    const gA = (colorA >> 8) & 255
    const bA = colorA & 255
    
    const rB = (colorB >> 16) & 255
    const gB = (colorB >> 8) & 255
    const bB = colorB & 255
    
    const r = Math.round(rA + (rB - rA) * t)
    const g = Math.round(gA + (gB - gA) * t)
    const b = Math.round(bA + (bB - bA) * t)
    
    return (r << 16) | (g << 8) | b
  }

  private easeInOutCubic(t: number): number {
    return t < 0.5 
      ? 4 * t * t * t 
      : 1 - Math.pow(-2 * t + 2, 3) / 2
  }

  getCurrentConfig(): GameModeConfig {
    return this.currentConfig
  }

  isEventActive(): boolean {
    return this.state.currentEvent !== null
  }

  getEventName(): string | null {
    if (this.state.currentEvent && this.state.isTransitioning) {
      return this.state.currentEvent.name
    }
    return null
  }

  // Force trigger a specific event (for testing)
  forceEvent(mode: GameMode) {
    const event = EVENTS.find(e => e.targetMode === mode)
    if (event) {
      this.state.currentEvent = { ...event }
      this.state.isTransitioning = true
      this.state.transitionProgress = 0
      this.onConfigChange(this.currentConfig, event.name)
    }
  }
}
