import { randomUUID } from 'node:crypto'
import { createError, defineEventHandler, readBody, useSession } from 'h3'
import { getAuthSessionConfig } from '~~/server/utils/authSession'
import { rememberLastLogin } from '~~/server/utils/lastLogin'
import type { PlayerProfile } from '~~/types/player'

export default defineEventHandler(async (event): Promise<PlayerProfile> => {
    // 取得使用者傳入的資料
    const body = await readBody<{ nickname?: unknown } | null>(event)
    // 驗證 & 清洗
    const nickname = typeof body?.nickname === 'string'
        ? body.nickname.trim()
        : ''

    if (!nickname || Array.from(nickname).length > 20) {
        throw createError({
            statusCode: 400,
            statusMessage: 'INVALID_NICKNAME'
        })
    }

    // 取得 session 物件
    const session = await useSession<PlayerProfile>(event, getAuthSessionConfig(event))

    // 如果 provider 是 discord 
    if (session.data.provider === 'discord') {
        throw createError({
            statusCode: 409,
            statusMessage: 'ALREADY_LOGGED_IN'
        })
    }

    // 組裝 profile
    const profile: PlayerProfile = {
        playerId: session.data.playerId ?? randomUUID(),
        provider: 'guest',
        username: nickname,
        avatar: null
    }

    // 更新 session 物件
    await session.update(profile)
    // 記住這次登入，登出後可在登入頁以同一個 playerId 繼續
    await rememberLastLogin(event, profile, getAuthSessionConfig(event).password)

    // 回傳 profile
    return profile;
})