import { ref } from 'vue'
import { defineStore } from 'pinia'
import { defaults, settings } from './kitchen.ts'
import { requireWriter } from './services/writer.ts'
const key = 'foodday:fe-g-preview:prefs:v1'
export const useFooddayStore = defineStore('foodday', () => {
  const tab = ref('home'), prefs = ref(defaults()), ready = ref(false)
  const settingsMessage = ref('偏好只保存在当前浏览器中。')
  let blocked = false
  function init() {
    try {
      const raw = uni.getStorageSync(key)
      if (raw !== '' && raw != null) {
        if (typeof raw !== 'object' || Array.isArray(raw)) throw Error('格式异常')
        settings(raw)
        prefs.value = { ...defaults(), ...raw }
      }
    } catch {
      blocked = true
      settingsMessage.value = '无法读取原偏好，已暂停保存并保留原记录。'
    }
    ready.value = true
  }
  function saveSettings() {
    if (blocked || !ready.value) return
    try {
      requireWriter()
      settings(prefs.value)
      uni.setStorageSync(key, JSON.parse(JSON.stringify(prefs.value)))
      settingsMessage.value = '游客偏好已保存在本机。'
    } catch { settingsMessage.value = '保存失败，请检查输入和本机存储。' }
  }
  return {tab,prefs,ready,settingsMessage,init,saveSettings}
})
