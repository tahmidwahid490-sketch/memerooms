'use client'

import { useRef, useCallback } from 'react'
import * as THREE from 'three'
import { GameMode, GameModeConfig, GAME_MODE_CONFIGS, PlayerState, CustomEntitySettings } from '@/lib/game/types'
import { BackroomsGenerator } from '@/lib/game/backrooms'
import { EntityManager } from '@/lib/game/entities'
import { PlayerController } from '@/lib/game/player'
import { GameEventSystem } from '@/lib/game/events'
import { incrementGamesStarted, addPlayTime, addHighScore } from '@/lib/game/storage'

interface GameEngineProps {
  mode: GameMode
  customTextures: string[]
  youtubeUrl: string | null
  onScoreChange: (score: number) => void
  onHealthChange: (health: number) => void
  onPlayerStateChange: (state: PlayerState) => void
  onGameOver: (finalScore: number) => void
  onEventChange?: (eventName: string | null) => void
  onConfigChange?: (config: GameModeConfig) => void
  customEntitySettings?: CustomEntitySettings
}

export function useGameEngine({
  mode,
  customTextures,
  youtubeUrl,
  onScoreChange,
  onHealthChange,
  onPlayerStateChange,
  onGameOver,
  onEventChange,
  onConfigChange,
  customEntitySettings,
}: GameEngineProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<THREE.Scene | null>(null)
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null)
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null)
  const backroomsRef = useRef<BackroomsGenerator | null>(null)
  const entitiesRef = useRef<EntityManager | null>(null)
  const playerRef = useRef<PlayerController | null>(null)
  const animationFrameRef = useRef<number | null>(null)
  const lastTimeRef = useRef<number>(0)
  const scoreRef = useRef<number>(0)
  const gameStartTimeRef = useRef<number>(0)
  const isInitializedRef = useRef(false)
  const isPausedRef = useRef(false)
  const currentModeRef = useRef<GameMode>(mode)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null)
  const eventSystemRef = useRef<GameEventSystem | null>(null)
  const currentConfigRef = useRef<GameModeConfig>(GAME_MODE_CONFIGS[mode])

  const initScene = useCallback(() => {
    if (!containerRef.current || isInitializedRef.current) return

    const baseConfig = GAME_MODE_CONFIGS[currentModeRef.current]
    
    // Apply custom entity settings if provided
    const config = customEntitySettings ? {
      ...baseConfig,
      entitySpeed: customEntitySettings.speed,
      entityDetectionRange: customEntitySettings.detectionRange,
      entityBehavior: customEntitySettings.behavior,
    } : baseConfig

    // Scene setup
    const scene = new THREE.Scene()
    scene.fog = new THREE.Fog(config.fogColor, config.fogNear, config.fogFar)
    scene.background = new THREE.Color(config.fogColor)
    sceneRef.current = scene

    // Camera setup
    const camera = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    )
    camera.position.set(0, 1.7, 0)
    cameraRef.current = camera

    // Renderer setup
    const renderer = new THREE.WebGLRenderer({ 
      antialias: true,
      powerPreference: 'high-performance'
    })
    renderer.setSize(window.innerWidth, window.innerHeight)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled = false // Disabled for performance
    containerRef.current.appendChild(renderer.domElement)
    rendererRef.current = renderer

    // Ambient light - strong base lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, config.ambientLight + 0.3)
    scene.add(ambientLight)

    // Hemisphere light for sky/ground lighting
    const hemisphereLight = new THREE.HemisphereLight(
      config.lightColor, 
      config.floorColor, 
      0.6
    )
    scene.add(hemisphereLight)

    // Backrooms generator
    const backrooms = new BackroomsGenerator(scene, config)
    backrooms.generateChunk(0, 0)
    backroomsRef.current = backrooms

    // Entity manager
    const entities = new EntityManager(scene, camera, config)
    entities.setCustomTextures(customTextures)
    entitiesRef.current = entities

    // Player controller
    const player = new PlayerController(camera)
    playerRef.current = player

    // Initialize event system
    const eventSystem = new GameEventSystem(
      currentModeRef.current,
      (newConfig, eventName) => {
        currentConfigRef.current = newConfig
        backrooms.updateConfig(newConfig)
        entities.updateConfig(newConfig)
        
        // Update fog and background
        if (scene.fog instanceof THREE.Fog) {
          scene.fog.color.setHex(newConfig.fogColor)
          scene.fog.near = newConfig.fogNear
          scene.fog.far = newConfig.fogFar
        }
        if (scene.background instanceof THREE.Color) {
          scene.background.setHex(newConfig.fogColor)
        }
        
        onEventChange?.(eventName)
        onConfigChange?.(newConfig)
      }
    )
    eventSystemRef.current = eventSystem

    // Set colliders and position player safely away from walls
    const colliders = backrooms.getColliders()
    player.setColliders(colliders)
    player.resetToSpawnPosition(colliders)

    // Spawn initial entities
    entities.spawnInitialEntities(player.getPosition(), 3)

    // Initialize audio
    if (youtubeUrl) {
      // YouTube audio handling - would need YouTube API
      console.log('[v0] YouTube URL provided but requires API setup')
    } else {
      // Load default ambient audio
      const audioElement = new Audio()
      audioElement.src = config.defaultAudio
      audioElement.loop = true
      audioElement.volume = 0.3
      audioRef.current = audioElement
      
      // Try to play audio with user interaction handling
      const playAudio = () => {
        if (audioRef.current && audioRef.current.paused) {
          audioRef.current.play().catch(err => {
            console.log('[v0] Audio playback failed (may require user interaction):', err)
          })
        }
        document.removeEventListener('click', playAudio)
        document.removeEventListener('keydown', playAudio)
      }
      
      document.addEventListener('click', playAudio)
      document.addEventListener('keydown', playAudio)
    }

    // Increment games started
    incrementGamesStarted()
    gameStartTimeRef.current = performance.now()
    scoreRef.current = 0

    isInitializedRef.current = true

    // Start game loop
    lastTimeRef.current = performance.now() / 1000
    gameLoop()

    // Handle resize
    const handleResize = () => {
      if (!cameraRef.current || !rendererRef.current) return
      cameraRef.current.aspect = window.innerWidth / window.innerHeight
      cameraRef.current.updateProjectionMatrix()
      rendererRef.current.setSize(window.innerWidth, window.innerHeight)
    }
    window.addEventListener('resize', handleResize)

    return () => {
      window.removeEventListener('resize', handleResize)
    }
  }, [customTextures, youtubeUrl, customEntitySettings])

  const gameLoop = useCallback(() => {
    if (!isInitializedRef.current) return

    const currentTime = performance.now() / 1000
    const deltaTime = Math.min(currentTime - lastTimeRef.current, 0.1)
    lastTimeRef.current = currentTime

    if (!isPausedRef.current && playerRef.current && backroomsRef.current && entitiesRef.current) {
      // Update event system
      if (eventSystemRef.current) {
        eventSystemRef.current.update(deltaTime)
      }

      const config = GAME_MODE_CONFIGS[currentModeRef.current]

      // Update player
      const playerState = playerRef.current.update(deltaTime, currentTime)
      onPlayerStateChange(playerState)

      // Update colliders for player
      const colliders = backroomsRef.current.getColliders()
      playerRef.current.setColliders(colliders)

      // Generate chunks around player
      const playerPos = playerRef.current.getPosition()
      backroomsRef.current.generateChunk(playerPos.x, playerPos.z)

      // Update light flicker
      backroomsRef.current.updateLights(deltaTime)

      // Update entities
      const { isBeingChased, damageTaken } = entitiesRef.current.update(
        deltaTime,
        playerPos,
        currentTime
      )

      // Update score if being chased
      if (isBeingChased) {
        scoreRef.current += deltaTime
        onScoreChange(Math.floor(scoreRef.current))
      }

      // Handle damage
      if (damageTaken > 0) {
        playerRef.current.takeDamage(damageTaken)
        onHealthChange(playerRef.current.getState().health)

        // Check for game over
        if (!playerRef.current.isAlive()) {
          const finalScore = Math.floor(scoreRef.current)
          addHighScore(finalScore, currentModeRef.current)
          
          // Save play time
          const playTimeMinutes = (performance.now() - gameStartTimeRef.current) / 60000
          addPlayTime(playTimeMinutes)
          
          // Release mouse cursor on game over
          playerRef.current.exitPointerLock()
          
          onGameOver(finalScore)
          return
        }
      }
    }

    // Render
    if (rendererRef.current && sceneRef.current && cameraRef.current) {
      rendererRef.current.render(sceneRef.current, cameraRef.current)
    }

    animationFrameRef.current = requestAnimationFrame(gameLoop)
  }, [onHealthChange, onPlayerStateChange, onScoreChange, onGameOver])

  const setJoystickInput = useCallback((x: number, y: number, active: boolean) => {
    playerRef.current?.setJoystickInput(x, y, active)
  }, [])

  const setMobileJump = useCallback((pressed: boolean) => {
    playerRef.current?.setMobileJump(pressed)
  }, [])

  const requestPointerLock = useCallback(() => {
    playerRef.current?.requestPointerLock()
  }, [])

  const setPaused = useCallback((paused: boolean) => {
    isPausedRef.current = paused
    if (paused) {
      playerRef.current?.exitPointerLock()
    }
  }, [])

  const cleanup = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current)
      animationFrameRef.current = null
    }
    
    if (rendererRef.current && containerRef.current) {
      try {
        containerRef.current.removeChild(rendererRef.current.domElement)
      } catch (e) {
        // Element may already be removed
      }
      rendererRef.current.dispose()
    }

    playerRef.current?.cleanup()
    entitiesRef.current?.clear()
    
    // Clean up audio
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.src = ''
      audioRef.current = null
    }
    
    if (audioSourceRef.current) {
      audioSourceRef.current.stop()
      audioSourceRef.current = null
    }

    sceneRef.current = null
    cameraRef.current = null
    rendererRef.current = null
    backroomsRef.current = null
    entitiesRef.current = null
    playerRef.current = null
    eventSystemRef.current = null
    isInitializedRef.current = false
    scoreRef.current = 0
  }, [])

  const startGame = useCallback((selectedMode: GameMode) => {
    currentModeRef.current = selectedMode
    isPausedRef.current = false
    
    // Clean up any previous game
    cleanup()
    
    // Initialize new game after a short delay
    setTimeout(() => {
      initScene()
    }, 50)
  }, [cleanup, initScene])

  const reset = useCallback(() => {
    cleanup()
    // Reset audio pause state
    if (audioRef.current) {
      audioRef.current.currentTime = 0
    }
    setTimeout(() => {
      initScene()
    }, 100)
  }, [cleanup, initScene])

  return {
    containerRef,
    setJoystickInput,
    setMobileJump,
    requestPointerLock,
    setPaused,
    startGame,
    reset,
    cleanup
  }
}
