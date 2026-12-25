import { defineEventHandler } from 'h3'
import type { Room } from '~~/types/room'
import { createDevGame } from './createDevGame'

export default defineEventHandler((): Room => createDevGame())
