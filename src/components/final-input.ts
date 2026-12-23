// Uni H5 throttles v-model input events. Blur carries the final value on both platforms.
export function finalInput(event: Event, fallback: string) {
  const detail: unknown = 'detail' in event ? event.detail : null
  return detail && typeof detail === 'object' && 'value' in detail && detail.value != null
    ? String(detail.value)
    : fallback
}
