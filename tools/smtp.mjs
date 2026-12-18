import { connect } from 'node:tls'
// Connectivity only. No AUTH, MAIL, RCPT or DATA commands, no credentials.
const host = 'smtp-relay.brevo.com'
const start = performance.now()
const socket = connect({ host, servername: host, port: 465, timeout: 8000 })
let received = ''
socket.on('data', (chunk) => {
  received += chunk.toString()
  if (!received.includes('\r\n')) return
  console.log(
    socket.getProtocol(),
    'verified:',
    socket.authorized,
    'SMTP greeting:',
    received.slice(0, 3),
    Math.round(performance.now() - start),
    'ms',
  )
  if (!received.startsWith('220 ')) process.exitCode = 1
  socket.destroy()
})
socket.once('timeout', () => socket.destroy(Error('Timeout')))
socket.once('error', (error) => {
  console.error(error.code || error.message)
  process.exitCode = 1
})
