// The thin line from the page's moments to its sound (src/client/sound.ts). It sits in the main bundle so the growth,
// the fish, the field and the cursor flock can each tell it what happened for nothing while the sound is off, which it
// is until someone presses Sound (src/client/soundcontrol.ts).
import type { SoundEvent } from '../lib/sound'

export const sound: { on: boolean; play: ((e: SoundEvent) => void) | null } = { on: false, play: null }

export function emit(e: SoundEvent): void {
  if (sound.on) sound.play?.(e)
}
