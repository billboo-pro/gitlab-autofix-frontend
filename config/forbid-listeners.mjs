import { Server } from 'node:net'

// Preloaded in the test runner and its workers. Fail before opening any socket.
Server.prototype.listen = function () {
  throw new Error('HTTP/TCP/IPC listeners are forbidden in the offline verification lane.')
}
