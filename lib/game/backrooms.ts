import * as THREE from 'three'
import { GameModeConfig } from './types'

// Room cluster configuration
const WALL_HEIGHT = 5.5
const DOORWAY_WIDTH = 3.5
const LIGHT_SPACING = 10

// Room template sizes
type RoomSize = 'small' | 'medium' | 'large'
interface RoomTemplate {
  size: RoomSize
  width: number
  depth: number
  doorways: number // max doorways
}

const ROOM_TEMPLATES: Record<RoomSize, RoomTemplate> = {
  small: { size: 'small', width: 8, depth: 8, doorways: 2 },
  medium: { size: 'medium', width: 12, depth: 12, doorways: 3 },
  large: { size: 'large', width: 16, depth: 16, doorways: 4 }
}

interface Room {
  id: string
  x: number
  z: number
  width: number
  depth: number
  doorways: { side: 'north' | 'south' | 'east' | 'west', position: number }[]
  hasColumn: boolean
}

export class BackroomsGenerator {
  private scene: THREE.Scene
  private config: GameModeConfig
  private generatedChunks: Set<string> = new Set()
  private chunkSize = 64
  private lights: { light: THREE.PointLight; fixture: THREE.Mesh; isOn: boolean; flickerPhase: number }[] = []
  private flickerTime = 0
  private maxLights = 32
  
  // Texture canvases
  private wallTexture: THREE.CanvasTexture | null = null
  private floorTexture: THREE.CanvasTexture | null = null
  private ceilingTexture: THREE.CanvasTexture | null = null

  // Room tracking for connections
  private rooms: Map<string, Room[]> = new Map()

  constructor(scene: THREE.Scene, config: GameModeConfig) {
    this.scene = scene
    this.config = config
    this.createTextures()
  }

  private createTextures() {
    this.wallTexture = this.createWallpaperTexture()
    this.floorTexture = this.createFloorTileTexture()
    this.ceilingTexture = this.createCeilingPanelTexture()
  }

  private createWallpaperTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 512
    const ctx = canvas.getContext('2d')!

    const baseColor = this.config.wallColor
    const r = (baseColor >> 16) & 255
    const g = (baseColor >> 8) & 255
    const b = baseColor & 255
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`
    ctx.fillRect(0, 0, 512, 512)

    // Vertical stripes pattern
    ctx.fillStyle = `rgba(0, 0, 0, 0.08)`
    for (let x = 0; x < 512; x += 32) {
      ctx.fillRect(x, 0, 16, 512)
    }

    // Horizontal bands
    ctx.fillStyle = `rgba(0, 0, 0, 0.05)`
    for (let y = 0; y < 512; y += 64) {
      ctx.fillRect(0, y, 512, 2)
    }

    // Stains and wear
    ctx.fillStyle = `rgba(139, 90, 43, 0.15)`
    for (let i = 0; i < 20; i++) {
      const x = Math.random() * 512
      const y = Math.random() * 512
      const size = 20 + Math.random() * 60
      ctx.beginPath()
      ctx.ellipse(x, y, size, size * 0.6, Math.random() * Math.PI, 0, Math.PI * 2)
      ctx.fill()
    }

    // Water damage marks
    ctx.fillStyle = `rgba(80, 60, 40, 0.1)`
    for (let i = 0; i < 5; i++) {
      const x = Math.random() * 512
      ctx.fillRect(x, 0, 30 + Math.random() * 50, 200 + Math.random() * 312)
    }

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(2, 2)
    return texture
  }

  private createFloorTileTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 512
    const ctx = canvas.getContext('2d')!

    const baseColor = this.config.floorColor
    const r = (baseColor >> 16) & 255
    const g = (baseColor >> 8) & 255
    const b = baseColor & 255
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`
    ctx.fillRect(0, 0, 512, 512)

    // Grid pattern for tiles
    ctx.strokeStyle = `rgba(0, 0, 0, 0.2)`
    ctx.lineWidth = 3
    const tileSize = 64
    for (let x = 0; x <= 512; x += tileSize) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, 512)
      ctx.stroke()
    }
    for (let y = 0; y <= 512; y += tileSize) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(512, y)
      ctx.stroke()
    }

    // Carpet-like noise
    for (let i = 0; i < 3000; i++) {
      const x = Math.random() * 512
      const y = Math.random() * 512
      ctx.fillStyle = `rgba(${Math.random() > 0.5 ? 0 : 255}, ${Math.random() > 0.5 ? 0 : 255}, ${Math.random() > 0.5 ? 0 : 255}, 0.03)`
      ctx.fillRect(x, y, 2, 2)
    }

    // Stains
    ctx.fillStyle = `rgba(60, 40, 30, 0.15)`
    for (let i = 0; i < 8; i++) {
      const x = Math.random() * 512
      const y = Math.random() * 512
      const size = 30 + Math.random() * 80
      ctx.beginPath()
      ctx.arc(x, y, size, 0, Math.PI * 2)
      ctx.fill()
    }

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(4, 4)
    return texture
  }

  private createCeilingPanelTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 512
    const ctx = canvas.getContext('2d')!

    const baseColor = this.config.ceilingColor
    const r = (baseColor >> 16) & 255
    const g = (baseColor >> 8) & 255
    const b = baseColor & 255
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`
    ctx.fillRect(0, 0, 512, 512)

    // Ceiling panel grid
    const panelSize = 128
    ctx.strokeStyle = `rgba(0, 0, 0, 0.3)`
    ctx.lineWidth = 4
    for (let x = 0; x <= 512; x += panelSize) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, 512)
      ctx.stroke()
    }
    for (let y = 0; y <= 512; y += panelSize) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(512, y)
      ctx.stroke()
    }

    // Panel texture dots (acoustic ceiling)
    ctx.fillStyle = `rgba(0, 0, 0, 0.05)`
    for (let px = 0; px < 4; px++) {
      for (let py = 0; py < 4; py++) {
        const offsetX = px * panelSize + 10
        const offsetY = py * panelSize + 10
        for (let i = 0; i < 100; i++) {
          const x = offsetX + Math.random() * (panelSize - 20)
          const y = offsetY + Math.random() * (panelSize - 20)
          ctx.beginPath()
          ctx.arc(x, y, 1.5, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }

    // Water stains
    ctx.fillStyle = `rgba(120, 100, 70, 0.12)`
    for (let i = 0; i < 3; i++) {
      const x = Math.random() * 512
      const y = Math.random() * 512
      const size = 40 + Math.random() * 100
      ctx.beginPath()
      ctx.ellipse(x, y, size, size * 0.7, 0, 0, Math.PI * 2)
      ctx.fill()
    }

    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(4, 4)
    return texture
  }

  updateConfig(config: GameModeConfig) {
    this.config = config
    this.createTextures()
    this.updateMaterials()
  }

  private getChunkKey(x: number, z: number): string {
    const chunkX = Math.floor(x / this.chunkSize)
    const chunkZ = Math.floor(z / this.chunkSize)
    return `${chunkX},${chunkZ}`
  }

  private createWallMaterial(): THREE.MeshLambertMaterial {
    return new THREE.MeshLambertMaterial({
      map: this.wallTexture,
      side: THREE.DoubleSide
    })
  }

  private createFloorMaterial(): THREE.MeshLambertMaterial {
    return new THREE.MeshLambertMaterial({
      map: this.floorTexture
    })
  }

  private createCeilingMaterial(): THREE.MeshLambertMaterial {
    return new THREE.MeshLambertMaterial({
      map: this.ceilingTexture
    })
  }

  private updateMaterials() {
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        const mesh = object as THREE.Mesh
        if (mesh.userData.type === 'wall') {
          const mat = mesh.material as THREE.MeshLambertMaterial
          mat.map = this.wallTexture
          mat.needsUpdate = true
        } else if (mesh.userData.type === 'floor') {
          const mat = mesh.material as THREE.MeshLambertMaterial
          mat.map = this.floorTexture
          mat.needsUpdate = true
        } else if (mesh.userData.type === 'ceiling') {
          const mat = mesh.material as THREE.MeshLambertMaterial
          mat.map = this.ceilingTexture
          mat.needsUpdate = true
        }
      }
    })

    this.lights.forEach(({ light, fixture }) => {
      light.color.setHex(this.config.lightColor)
      light.intensity = this.config.lightIntensity
      if (fixture.material instanceof THREE.MeshBasicMaterial) {
        fixture.material.color.setHex(this.config.lightColor)
      }
    })

    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.setHex(this.config.fogColor)
      this.scene.fog.near = this.config.fogNear
      this.scene.fog.far = this.config.fogFar
    }
  }

  generateChunk(playerX: number, playerZ: number) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const checkX = playerX + dx * this.chunkSize
        const checkZ = playerZ + dz * this.chunkSize
        const key = this.getChunkKey(checkX, checkZ)
        
        if (!this.generatedChunks.has(key)) {
          this.createChunkGeometry(key)
          this.generatedChunks.add(key)
        }
      }
    }
  }

  private createChunkGeometry(chunkKey: string) {
    const [chunkXStr, chunkZStr] = chunkKey.split(',')
    const chunkX = parseInt(chunkXStr) * this.chunkSize
    const chunkZ = parseInt(chunkZStr) * this.chunkSize

    // Floor
    const floorGeometry = new THREE.PlaneGeometry(this.chunkSize, this.chunkSize)
    const floorMaterial = this.createFloorMaterial()
    const floor = new THREE.Mesh(floorGeometry, floorMaterial)
    floor.rotation.x = -Math.PI / 2
    floor.position.set(chunkX + this.chunkSize / 2, 0, chunkZ + this.chunkSize / 2)
    floor.userData.type = 'floor'
    this.scene.add(floor)

    // Ceiling
    const ceilingGeometry = new THREE.PlaneGeometry(this.chunkSize, this.chunkSize)
    const ceilingMaterial = this.createCeilingMaterial()
    const ceiling = new THREE.Mesh(ceilingGeometry, ceilingMaterial)
    ceiling.rotation.x = Math.PI / 2
    ceiling.position.set(chunkX + this.chunkSize / 2, WALL_HEIGHT, chunkZ + this.chunkSize / 2)
    ceiling.userData.type = 'ceiling'
    this.scene.add(ceiling)

    // Generate room clusters
    const seed = this.hashCode(chunkKey)
    const random = this.seededRandom(seed)
    
    const chunkRooms = this.generateRoomCluster(chunkX, chunkZ, random)
    this.rooms.set(chunkKey, chunkRooms)

    // Create walls for each room
    chunkRooms.forEach(room => {
      this.createRoomWalls(room, random)
      
      // Add column to larger rooms
      if (room.hasColumn) {
        this.createColumn(room.x + room.width / 2, room.z + room.depth / 2)
      }
    })

    // Add lights distributed across the chunk
    for (let x = LIGHT_SPACING / 2; x < this.chunkSize; x += LIGHT_SPACING) {
      for (let z = LIGHT_SPACING / 2; z < this.chunkSize; z += LIGHT_SPACING) {
        if (this.lights.length < this.maxLights && random() > 0.3) {
          this.createLight(chunkX + x, chunkZ + z)
        }
      }
    }
  }

  private generateRoomCluster(chunkX: number, chunkZ: number, random: () => number): Room[] {
    const rooms: Room[] = []
    const occupiedCells: Set<string> = new Set()
    
    // Grid cell size for room placement (prevents overlap)
    const cellSize = 4
    const gridWidth = Math.floor(this.chunkSize / cellSize)
    
    const isCellOccupied = (x: number, z: number, w: number, d: number): boolean => {
      for (let gx = Math.floor(x / cellSize); gx < Math.floor((x + w) / cellSize); gx++) {
        for (let gz = Math.floor(z / cellSize); gz < Math.floor((z + d) / cellSize); gz++) {
          if (occupiedCells.has(`${gx},${gz}`)) return true
        }
      }
      return false
    }
    
    const markCellsOccupied = (x: number, z: number, w: number, d: number) => {
      for (let gx = Math.floor(x / cellSize); gx < Math.floor((x + w) / cellSize); gx++) {
        for (let gz = Math.floor(z / cellSize); gz < Math.floor((z + d) / cellSize); gz++) {
          occupiedCells.add(`${gx},${gz}`)
        }
      }
    }
    
    // Generate 4-8 rooms per chunk
    const numRooms = 4 + Math.floor(random() * 5)
    let attempts = 0
    const maxAttempts = 100
    
    while (rooms.length < numRooms && attempts < maxAttempts) {
      attempts++
      
      // Pick random room template
      const templateType: RoomSize = random() < 0.4 ? 'small' : (random() < 0.7 ? 'medium' : 'large')
      const template = ROOM_TEMPLATES[templateType]
      
      // Random position within chunk
      const localX = Math.floor(random() * (this.chunkSize - template.width - 4)) + 2
      const localZ = Math.floor(random() * (this.chunkSize - template.depth - 4)) + 2
      
      // Check if space is available
      if (isCellOccupied(localX, localZ, template.width + 2, template.depth + 2)) {
        continue
      }
      
      // Create room
      const room: Room = {
        id: `${chunkX + localX},${chunkZ + localZ}`,
        x: chunkX + localX,
        z: chunkZ + localZ,
        width: template.width,
        depth: template.depth,
        doorways: [],
        hasColumn: templateType === 'large' && random() > 0.5
      }
      
      // Generate doorways (1-4 based on room size)
      const numDoorways = 1 + Math.floor(random() * template.doorways)
      const sides: ('north' | 'south' | 'east' | 'west')[] = ['north', 'south', 'east', 'west']
      
      // Shuffle sides
      for (let i = sides.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [sides[i], sides[j]] = [sides[j], sides[i]]
      }
      
      for (let i = 0; i < numDoorways; i++) {
        const side = sides[i]
        let position: number
        
        if (side === 'north' || side === 'south') {
          position = DOORWAY_WIDTH + random() * (room.width - DOORWAY_WIDTH * 2)
        } else {
          position = DOORWAY_WIDTH + random() * (room.depth - DOORWAY_WIDTH * 2)
        }
        
        room.doorways.push({ side, position })
      }
      
      markCellsOccupied(localX, localZ, template.width + 2, template.depth + 2)
      rooms.push(room)
    }
    
    // Connect nearby rooms with additional doorways
    this.connectNearbyRooms(rooms, random)
    
    return rooms
  }

  private connectNearbyRooms(rooms: Room[], random: () => number) {
    // Find rooms that are adjacent and add connecting doorways
    for (let i = 0; i < rooms.length; i++) {
      for (let j = i + 1; j < rooms.length; j++) {
        const roomA = rooms[i]
        const roomB = rooms[j]
        
        // Check if rooms are adjacent (within 4 units)
        const xOverlap = !(roomA.x + roomA.width + 4 < roomB.x || roomB.x + roomB.width + 4 < roomA.x)
        const zOverlap = !(roomA.z + roomA.depth + 4 < roomB.z || roomB.z + roomB.depth + 4 < roomA.z)
        
        if (xOverlap && zOverlap && random() > 0.4) {
          // Rooms are close enough to potentially connect
          // Add matching doorways if they don't already have one on the connecting side
          if (roomA.x + roomA.width <= roomB.x && roomB.x - (roomA.x + roomA.width) < 6) {
            // roomA is west of roomB
            if (!roomA.doorways.find(d => d.side === 'east')) {
              const zOverlapStart = Math.max(roomA.z, roomB.z)
              const zOverlapEnd = Math.min(roomA.z + roomA.depth, roomB.z + roomB.depth)
              if (zOverlapEnd - zOverlapStart > DOORWAY_WIDTH * 2) {
                const pos = (zOverlapStart + zOverlapEnd) / 2 - roomA.z
                roomA.doorways.push({ side: 'east', position: pos })
                roomB.doorways.push({ side: 'west', position: pos - (roomB.z - roomA.z) })
              }
            }
          }
          
          if (roomA.z + roomA.depth <= roomB.z && roomB.z - (roomA.z + roomA.depth) < 6) {
            // roomA is north of roomB
            if (!roomA.doorways.find(d => d.side === 'south')) {
              const xOverlapStart = Math.max(roomA.x, roomB.x)
              const xOverlapEnd = Math.min(roomA.x + roomA.width, roomB.x + roomB.width)
              if (xOverlapEnd - xOverlapStart > DOORWAY_WIDTH * 2) {
                const pos = (xOverlapStart + xOverlapEnd) / 2 - roomA.x
                roomA.doorways.push({ side: 'south', position: pos })
                roomB.doorways.push({ side: 'north', position: pos - (roomB.x - roomA.x) })
              }
            }
          }
        }
      }
    }
  }

  private createRoomWalls(room: Room, random: () => number) {
    const wallThickness = 0.3
    
    // Create each wall with doorway cutouts
    // North wall (z = room.z)
    this.createWallWithDoorway(
      room.x, room.z, room.width, wallThickness, false,
      room.doorways.filter(d => d.side === 'north')
    )
    
    // South wall (z = room.z + room.depth)
    this.createWallWithDoorway(
      room.x, room.z + room.depth - wallThickness, room.width, wallThickness, false,
      room.doorways.filter(d => d.side === 'south')
    )
    
    // West wall (x = room.x)
    this.createWallWithDoorway(
      room.x, room.z, wallThickness, room.depth, true,
      room.doorways.filter(d => d.side === 'west')
    )
    
    // East wall (x = room.x + room.width)
    this.createWallWithDoorway(
      room.x + room.width - wallThickness, room.z, wallThickness, room.depth, true,
      room.doorways.filter(d => d.side === 'east')
    )
  }

  private createWallWithDoorway(
    x: number, z: number, width: number, depth: number, isVertical: boolean,
    doorways: { side: string, position: number }[]
  ) {
    if (doorways.length === 0) {
      // No doorway, create full wall
      this.createWall(x, z, width, depth, isVertical)
      return
    }
    
    // Sort doorways by position
    doorways.sort((a, b) => a.position - b.position)
    
    const wallLength = isVertical ? depth : width
    let currentPos = 0
    
    for (const doorway of doorways) {
      const doorStart = doorway.position - DOORWAY_WIDTH / 2
      const doorEnd = doorway.position + DOORWAY_WIDTH / 2
      
      // Create wall segment before doorway
      if (doorStart > currentPos) {
        if (isVertical) {
          this.createWall(x, z + currentPos, width, doorStart - currentPos, isVertical)
        } else {
          this.createWall(x + currentPos, z, doorStart - currentPos, depth, isVertical)
        }
      }
      
      currentPos = doorEnd
    }
    
    // Create wall segment after last doorway
    if (currentPos < wallLength) {
      if (isVertical) {
        this.createWall(x, z + currentPos, width, wallLength - currentPos, isVertical)
      } else {
        this.createWall(x + currentPos, z, wallLength - currentPos, depth, isVertical)
      }
    }
  }

  private createWall(x: number, z: number, width: number, depth: number, isVertical: boolean) {
    if (width <= 0 || depth <= 0) return
    
    const geometry = isVertical 
      ? new THREE.BoxGeometry(width, WALL_HEIGHT, depth)
      : new THREE.BoxGeometry(width, WALL_HEIGHT, depth)
    const material = this.createWallMaterial()
    const wall = new THREE.Mesh(geometry, material)
    
    wall.position.set(x + width / 2, WALL_HEIGHT / 2, z + depth / 2)
    
    wall.userData.type = 'wall'
    wall.userData.isCollider = true
    this.scene.add(wall)
  }

  private createColumn(x: number, z: number) {
    const geometry = new THREE.BoxGeometry(0.8, WALL_HEIGHT, 0.8)
    const material = this.createWallMaterial()
    const column = new THREE.Mesh(geometry, material)
    column.position.set(x, WALL_HEIGHT / 2, z)
    column.userData.type = 'wall'
    column.userData.isCollider = true
    this.scene.add(column)
  }

  private createLight(x: number, z: number) {
    // Fluorescent light fixture (rectangular panel)
    const fixtureGeometry = new THREE.BoxGeometry(2.5, 0.15, 0.5)
    const fixtureMaterial = new THREE.MeshBasicMaterial({
      color: this.config.lightColor,
      transparent: true,
      opacity: 0.95
    })
    const fixture = new THREE.Mesh(fixtureGeometry, fixtureMaterial)
    fixture.position.set(x, WALL_HEIGHT - 0.08, z)
    this.scene.add(fixture)

    // Point light with large range
    const light = new THREE.PointLight(this.config.lightColor, this.config.lightIntensity, 50)
    light.position.set(x, WALL_HEIGHT - 0.4, z)
    this.scene.add(light)
    
    this.lights.push({ 
      light, 
      fixture, 
      isOn: true, 
      flickerPhase: Math.random() * Math.PI * 2 
    })
  }

  updateLights(deltaTime: number) {
    this.flickerTime += deltaTime

    this.lights.forEach((lightData, index) => {
      if (this.config.lightFlicker) {
        const flickerValue = Math.sin(this.flickerTime * 8 + lightData.flickerPhase) * 
                           Math.sin(this.flickerTime * 13 + index) *
                           Math.sin(this.flickerTime * 3)
        
        const offThreshold = Math.sin(this.flickerTime * 0.5 + lightData.flickerPhase * 2)
        
        if (offThreshold > 0.7) {
          lightData.light.intensity = 0
          if (lightData.fixture.material instanceof THREE.MeshBasicMaterial) {
            lightData.fixture.material.opacity = 0.1
          }
          lightData.isOn = false
        } else {
          const intensity = this.config.lightIntensity * (0.7 + flickerValue * 0.3 + Math.random() * 0.1)
          lightData.light.intensity = Math.max(0.2, intensity)
          if (lightData.fixture.material instanceof THREE.MeshBasicMaterial) {
            lightData.fixture.material.opacity = 0.5 + Math.min(0.45, intensity / this.config.lightIntensity * 0.45)
          }
          lightData.isOn = true
        }
      } else {
        lightData.light.intensity = this.config.lightIntensity
        if (lightData.fixture.material instanceof THREE.MeshBasicMaterial) {
          lightData.fixture.material.opacity = 0.95
        }
      }
    })
  }

  getColliders(): THREE.Mesh[] {
    const colliders: THREE.Mesh[] = []
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh && object.userData.isCollider) {
        colliders.push(object)
      }
    })
    return colliders
  }

  private hashCode(str: string): number {
    let hash = 0
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i)
      hash = ((hash << 5) - hash) + char
      hash = hash & hash
    }
    return Math.abs(hash)
  }

  private seededRandom(seed: number): () => number {
    return () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      return seed / 0x7fffffff
    }
  }
}
