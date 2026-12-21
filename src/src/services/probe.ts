type Get = (url: string, key: string) => Promise<{ statusCode: number; data?: unknown }>
export async function checkAuth(url: string, key: string, get: Get) {
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) || !/^sb_publishable_[\w-]+$/.test(key))
    return '未配置有效的公开参数'
  try {
    const { statusCode, data } = await get(`${url}/auth/v1/settings`, key)
    if (statusCode !== 200) return `HTTP ${statusCode}`
    const enabled = (data as { external?: { email?: boolean } })?.external?.email
    if (typeof enabled !== 'boolean') return '响应格式异常'
    return enabled ? 'Auth 可达，邮箱已启用' : 'Auth 可达，邮箱未启用'
  } catch {
    return '网络请求失败'
  }
}
